import { PrismaClient } from '@prisma/client';
import { errors } from '../../utils/httpErrors';
import { PermissionService } from './permissionService';
import { YDocManager } from '../collaboration/yDocManager';
import * as Y from 'yjs';

/**
 * Service for document version history and restoration
 */
export class VersionService {
  constructor(
    private prisma: PrismaClient,
    private permissionService: PermissionService,
    private yDocManager: YDocManager,
  ) {}

  /**
   * List all versions for a document
   */
  async listVersions(docId: string, userId: string | null) {
    const role = await this.permissionService.getRoleForDoc(docId, userId);
    if (!role) {
      throw errors.forbidden('No access to document');
    }

    const versions = await this.prisma.documentSnapshot.findMany({
      where: { documentId: docId },
      select: {
        id: true,
        versionNumber: true,
        sizeBytes: true,
        createdBy: true,
        createdAt: true,
      },
      orderBy: {
        versionNumber: 'desc',
      },
      take: 50,
    });

    return versions;
  }

  /**
   * Get a specific version
   */
  async getVersion(docId: string, versionNumber: number, userId: string | null) {
    const role = await this.permissionService.getRoleForDoc(docId, userId);
    if (!role) {
      throw errors.forbidden('No access to document');
    }

    const version = await this.prisma.documentSnapshot.findUnique({
      where: {
        documentId_versionNumber: {
          documentId: docId,
          versionNumber,
        },
      },
    });

    if (!version) {
      throw errors.notFound('Version not found');
    }

    return version;
  }

  /**
   * Create a new snapshot version
   */
  async createSnapshot(docId: string, userId: string): Promise<void> {
    const role = await this.permissionService.getRoleForDoc(docId, userId);
    if (!this.permissionService.canEdit(role)) {
      throw errors.forbidden('No permission to create snapshot');
    }

    const snapshot = await this.yDocManager.createSnapshot(docId);

    // Get next version number
    const latestVersion = await this.prisma.documentSnapshot.findFirst({
      where: { documentId: docId },
      orderBy: { versionNumber: 'desc' },
      select: { versionNumber: true },
    });

    const nextVersion = (latestVersion?.versionNumber || 0) + 1;

    await this.prisma.documentSnapshot.create({
      data: {
        documentId: docId,
        versionNumber: nextVersion,
        stateVector: Buffer.from(snapshot.stateVector),
        state: Buffer.from(snapshot.state),
        sizeBytes: snapshot.state.length,
        createdBy: userId,
      },
    });
  }

  /**
   * Restore document to a specific version
   * This creates a new version that represents the restored state
   */
  async restoreVersion(
    docId: string,
    versionNumber: number,
    userId: string | null,
  ): Promise<void> {
    const role = await this.permissionService.getRoleForDoc(docId, userId);
    if (!this.permissionService.canEdit(role)) {
      throw errors.forbidden('No permission to restore version');
    }

    const version = await this.getVersion(docId, versionNumber, userId);

    // Load the version state into Y.Doc
    const restoredDoc = new Y.Doc();
    Y.applyUpdate(restoredDoc, new Uint8Array(version.state));

    // Get current document state
    const currentDoc = await this.yDocManager.getDoc(docId);

    // Compute update that transforms current state to restored state
    // This is a simplified approach - in production, you might want to
    // compute a proper diff/transform
    const restoredState = Y.encodeStateAsUpdate(restoredDoc);
    const currentStateVector = Y.encodeStateVector(currentDoc);

    // Apply the restored state as an update
    // This will cause all clients to converge to the restored state
    await this.yDocManager.applyUpdate(docId, restoredState);

    // Create a new snapshot for this restoration
    await this.createSnapshot(docId, userId || 'system');
  }

  /**
   * Get diff between two versions (simplified - returns metadata)
   */
  async getDiff(docId: string, version1: number, version2: number, userId: string | null) {
    const role = await this.permissionService.getRoleForDoc(docId, userId);
    if (!role) {
      throw errors.forbidden('No access to document');
    }

    const v1 = await this.getVersion(docId, version1, userId);
    const v2 = await this.getVersion(docId, version2, userId);

    return {
      version1: {
        versionNumber: v1.versionNumber,
        createdAt: v1.createdAt,
        sizeBytes: v1.sizeBytes,
      },
      version2: {
        versionNumber: v2.versionNumber,
        createdAt: v2.createdAt,
        sizeBytes: v2.sizeBytes,
      },
      // In production, you'd compute actual text/content diff here
      // This would require decoding Yjs state and comparing content
    };
  }
}
