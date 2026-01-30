import { PrismaClient } from '@prisma/client';
import { errors } from '../../utils/httpErrors';
import { PermissionService } from '../documents/permissionService';
import DOMPurify from 'dompurify';
import { JSDOM } from 'jsdom';

const window = new JSDOM('').window;
const purify = DOMPurify(window as any);

export interface CreateCommentDto {
  threadId?: string;
  content: string;
  mentions?: string[];
}

export interface CreateThreadDto {
  documentId: string;
  anchorPath: any; // JSONB path in editor
  anchorText: string;
  content: string;
  mentions?: string[];
}

/**
 * Service for comments and mentions
 */
export class CommentService {
  constructor(
    private prisma: PrismaClient,
    private permissionService: PermissionService,
  ) {}

  async createThread(dto: CreateThreadDto, userId: string) {
    const role = await this.permissionService.getRoleForDoc(dto.documentId, userId);
    if (!this.permissionService.canComment(role)) {
      throw errors.forbidden('No permission to comment');
    }

    const sanitizedContent = purify.sanitize(dto.content);

    // Create thread and initial comment in a transaction
    const result = await this.prisma.$transaction(async (tx) => {
      // Create thread
      const thread = await tx.commentThread.create({
        data: {
          documentId: dto.documentId,
          anchorPath: dto.anchorPath,
          anchorText: dto.anchorText,
          createdBy: userId,
        },
      });

      // Create initial comment
      const comment = await tx.comment.create({
        data: {
          threadId: thread.id,
          authorId: userId,
          content: sanitizedContent,
          mentions: dto.mentions || [],
        },
      });

      // Create notifications for mentions
      if (dto.mentions && dto.mentions.length > 0) {
        await this.createMentionNotifications(
          tx,
          dto.mentions,
          thread.id,
          comment.id,
          userId,
        );
      }

      return { thread, comment };
    });

    return result;
  }

  async addComment(dto: CreateCommentDto, userId: string) {
    if (!dto.threadId) {
      throw errors.validation('threadId is required');
    }

    // Check thread exists and user has access
    const thread = await this.prisma.commentThread.findUnique({
      where: { id: dto.threadId },
      select: { documentId: true },
    });

    if (!thread) {
      throw errors.notFound('Thread not found');
    }

    const documentId = thread.documentId;
    const role = await this.permissionService.getRoleForDoc(documentId, userId);
    if (!this.permissionService.canComment(role)) {
      throw errors.forbidden('No permission to comment');
    }

    const sanitizedContent = purify.sanitize(dto.content);

    const result = await this.prisma.$transaction(async (tx) => {
      const comment = await tx.comment.create({
        data: {
          threadId: dto.threadId!,
          authorId: userId,
          content: sanitizedContent,
          mentions: dto.mentions || [],
        },
      });

      if (dto.mentions && dto.mentions.length > 0) {
        await this.createMentionNotifications(
          tx,
          dto.mentions,
          dto.threadId!,
          comment.id,
          userId,
        );
      }

      await this.createReplyNotifications(tx, dto.threadId!, comment.id, userId);

      return comment;
    });

    return result;
  }

  async listThreads(documentId: string, userId: string | null) {
    const role = await this.permissionService.getRoleForDoc(documentId, userId);
    if (!role) {
      throw errors.forbidden('No access to document');
    }

    const threads = await this.prisma.commentThread.findMany({
      where: { documentId },
      include: {
        comments: {
          orderBy: { createdAt: 'asc' },
          select: {
            id: true,
            authorId: true,
            content: true,
            mentions: true,
            createdAt: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return threads.map((thread) => ({
      ...thread,
      comment_count: thread.comments.length,
      comments: thread.comments,
    }));
  }

  async resolveThread(threadId: string, userId: string | null) {
    const thread = await this.prisma.commentThread.findUnique({
      where: { id: threadId },
      select: { documentId: true },
    });

    if (!thread) {
      throw errors.notFound('Thread not found');
    }

    const role = await this.permissionService.getRoleForDoc(thread.documentId, userId);
    if (!this.permissionService.canComment(role)) {
      throw errors.forbidden('No permission to resolve thread');
    }

    await this.prisma.commentThread.update({
      where: { id: threadId },
      data: {
        resolved: true,
        resolvedBy: userId!,
        resolvedAt: new Date(),
      },
    });
  }

  async unresolveThread(threadId: string, userId: string | null) {
    const thread = await this.prisma.commentThread.findUnique({
      where: { id: threadId },
      select: { documentId: true },
    });

    if (!thread) {
      throw errors.notFound('Thread not found');
    }

    const role = await this.permissionService.getRoleForDoc(thread.documentId, userId);
    if (!this.permissionService.canComment(role)) {
      throw errors.forbidden('No permission to unresolve thread');
    }

    await this.prisma.commentThread.update({
      where: { id: threadId },
      data: {
        resolved: false,
        resolvedBy: null,
        resolvedAt: null,
      },
    });
  }

  private async createMentionNotifications(
    tx: any,
    mentions: string[],
    threadId: string,
    commentId: string,
    authorId: string,
  ): Promise<void> {
    const notifications = mentions
      .filter((mentionedUserId) => mentionedUserId !== authorId)
      .map((mentionedUserId) => ({
        userId: mentionedUserId,
        type: 'mention' as const,
        payload: {
          threadId,
          commentId,
          authorId,
          documentId: null,
        },
      }));

    if (notifications.length > 0) {
      await tx.notification.createMany({
        data: notifications,
      });
    }
  }

  private async createReplyNotifications(
    tx: any,
    threadId: string,
    commentId: string,
    authorId: string,
  ): Promise<void> {
    // Get all unique participants in the thread (except the author)
    const participants = await tx.comment.findMany({
      where: {
        threadId,
        authorId: { not: authorId },
      },
      select: {
        authorId: true,
      },
      distinct: ['authorId'],
    });

    if (participants.length > 0) {
      await tx.notification.createMany({
        data: participants.map((p: any) => ({
          userId: p.authorId,
          type: 'comment_reply' as const,
          payload: {
            threadId,
            commentId,
            authorId,
          },
        })),
      });
    }
  }
}
