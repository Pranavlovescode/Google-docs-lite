import { PrismaClient } from '@prisma/client';
import { RedisClientType } from 'redis';
import { errors } from '../../utils/httpErrors';
import { PermissionService } from './permissionService';
import { logger } from '../../config/logger';

const CACHE_TTL = 300; // 5 minutes
const DOCUMENT_LIST_CACHE_KEY = (workspaceId: string) => `docs:list:${workspaceId}`;
const DOCUMENT_CACHE_KEY = (docId: string) => `docs:${docId}`;

export interface CreateDocumentDto {
  title: string;
  workspaceId: string;
  folderId?: string;
  userId: string;
}

export interface UpdateDocumentDto {
  title?: string;
  folderId?: string | null;
  isTrashed?: boolean;
}

/**
 * Service for document CRUD operations
 */
export class DocumentService {
  private redisPub: RedisClientType | null = null;

  constructor(
    private prisma: PrismaClient,
    private permissionService: PermissionService,
  ) {}

  setRedisPub(redisPub: RedisClientType) {
    this.redisPub = redisPub;
  }

  private async invalidateCache(workspaceId: string, docId?: string) {
    if (!this.redisPub) return;
    try {
      await this.redisPub.del(DOCUMENT_LIST_CACHE_KEY(workspaceId));
      if (docId) {
        await this.redisPub.del(DOCUMENT_CACHE_KEY(docId));
      }
    } catch (err) {
      logger.error('Failed to invalidate cache', { error: err });
    }
  }

  private async cacheDocumentList(workspaceId: string, documents: any[]) {
    if (!this.redisPub) return;
    try {
      await this.redisPub.setEx(
        DOCUMENT_LIST_CACHE_KEY(workspaceId),
        CACHE_TTL,
        JSON.stringify(documents)
      );
    } catch (err) {
      logger.error('Failed to cache document list', { error: err });
    }
  }

  private async getCachedDocumentList(workspaceId: string): Promise<any[] | null> {
    if (!this.redisPub) return null;
    try {
      const cached = await this.redisPub.get(DOCUMENT_LIST_CACHE_KEY(workspaceId));
      if (cached) {
        logger.debug('Cache hit for document list', { workspaceId });
        return JSON.parse(cached);
      }
    } catch (err) {
      logger.error('Failed to get cached document list', { error: err });
    }
    return null;
  }

  private async emitWorkspaceEvent(workspaceId: string, event: string, data: any) {
    if (!this.redisPub) return;
    try {
      await this.redisPub.publish(
        `workspace:${workspaceId}:events`,
        JSON.stringify({ event, data, ts: Date.now() })
      );
      logger.debug('Published workspace event', { workspaceId, event });
    } catch (err) {
      logger.error('Failed to publish workspace event', { error: err });
    }
  }

  async create(dto: CreateDocumentDto) {
    // Check workspace access
    const workspaceMember = await this.prisma.workspaceMember.findUnique({
      where: {
        workspaceId_userId: {
          workspaceId: dto.workspaceId,
          userId: dto.userId,
        },
      },
    });

    if (!workspaceMember) {
      throw errors.forbidden('No access to workspace');
    }

    // Create document with related records in a transaction
    const document = await this.prisma.$transaction(async (tx) => {
      // Create document
      const doc = await tx.document.create({
        data: {
          workspaceId: dto.workspaceId,
          folderId: dto.folderId || null,
          title: dto.title,
          createdBy: dto.userId,
          updatedBy: dto.userId,
        },
      });

      // Create initial snapshot (empty document)
      await tx.documentSnapshot.create({
        data: {
          documentId: doc.id,
          versionNumber: 1,
          stateVector: Buffer.from([]),
          state: Buffer.from([]),
          sizeBytes: 0,
          createdBy: dto.userId,
        },
      });

      // Grant owner role to creator
      await tx.documentRole.create({
        data: {
          documentId: doc.id,
          userId: dto.userId,
          role: 'owner',
        },
      });

      return doc;
    });

    // Invalidate cache and emit event for real-time updates
    await this.invalidateCache(dto.workspaceId);
    await this.emitWorkspaceEvent(dto.workspaceId, 'document:created', {
      document: {
        id: document.id,
        title: document.title,
        workspaceId: document.workspaceId,
        createdAt: document.createdAt,
        updatedAt: document.updatedAt,
        createdBy: dto.userId,
      },
    });

    return document;
  }

  async getById(docId: string, userId: string | null) {
    const role = await this.permissionService.getRoleForDoc(docId, userId);
    if (!role) {
      throw errors.forbidden('No access to document');
    }

    const document = await this.prisma.document.findFirst({
      where: {
        id: docId,
        isTrashed: false,
      },
      include: {
        stars: userId
          ? {
              where: { userId },
              select: { id: true },
            }
          : false,
      },
    });

    if (!document) {
      throw errors.notFound('Document not found');
    }

    return {
      ...document,
      is_starred: userId ? document.stars.length > 0 : false,
      role,
    };
  }

  async list(workspaceId: string, userId: string, folderId?: string | null) {
    // Try to get from cache (only for root folder without specific folder filter)
    if (folderId === undefined) {
      const cached = await this.getCachedDocumentList(workspaceId);
      if (cached) {
        return cached;
      }
    }

    const documents = await this.prisma.document.findMany({
      where: {
        workspaceId,
        isTrashed: false,
        folderId: folderId === undefined ? undefined : folderId || null,
        workspace: {
          members: {
            some: {
              userId,
            },
          },
        },
      },
      include: {
        stars: {
          where: { userId },
          select: { id: true },
        },
      },
      orderBy: {
        updatedAt: 'desc',
      },
    });

    const result = documents.map((doc) => ({
      ...doc,
      is_starred: doc.stars.length > 0,
    }));

    // Cache the result
    if (folderId === undefined) {
      await this.cacheDocumentList(workspaceId, result);
    }

    return result;
  }

  async update(docId: string, dto: UpdateDocumentDto, userId: string | null) {
    const role = await this.permissionService.getRoleForDoc(docId, userId);
    if (!this.permissionService.canEdit(role)) {
      throw errors.forbidden('No permission to edit document');
    }

    const updateData: any = {
      updatedBy: userId!,
    };

    if (dto.title !== undefined) {
      updateData.title = dto.title;
    }
    if (dto.folderId !== undefined) {
      updateData.folderId = dto.folderId;
    }
    if (dto.isTrashed !== undefined) {
      updateData.isTrashed = dto.isTrashed;
    }

    const document = await this.prisma.document.update({
      where: { id: docId },
      data: updateData,
    });

    // Invalidate cache and emit event
    await this.invalidateCache(document.workspaceId, docId);
    await this.emitWorkspaceEvent(document.workspaceId, 'document:updated', {
      document: {
        id: document.id,
        title: document.title,
        workspaceId: document.workspaceId,
        updatedAt: document.updatedAt,
      },
    });

    return document;
  }

  async delete(docId: string, userId: string | null) {
    const role = await this.permissionService.getRoleForDoc(docId, userId);
    if (role !== 'owner') {
      throw errors.forbidden('Only owner can delete document');
    }

    const document = await this.prisma.document.update({
      where: { id: docId },
      data: { isTrashed: true },
    });

    // Invalidate cache and emit event
    await this.invalidateCache(document.workspaceId, docId);
    await this.emitWorkspaceEvent(document.workspaceId, 'document:deleted', {
      documentId: docId,
    });
  }

  async star(docId: string, userId: string) {
    await this.prisma.documentStar.upsert({
      where: {
        documentId_userId: {
          documentId: docId,
          userId,
        },
      },
      create: {
        documentId: docId,
        userId,
      },
      update: {},
    });
  }

  async unstar(docId: string, userId: string) {
    await this.prisma.documentStar.deleteMany({
      where: {
        documentId: docId,
        userId,
      },
    });
  }
}
