import { PrismaClient } from '@prisma/client';
import { logger } from '../../config/logger';

export type DocumentRole = 'owner' | 'editor' | 'commenter' | 'viewer';
export type WorkspaceRole = 'owner' | 'admin' | 'member' | 'guest';

/**
 * Service for checking document permissions
 * Handles role-based access control at both workspace and document levels
 */
export class PermissionService {
  constructor(private prisma: PrismaClient) {}

  /**
   * Get effective role for a user on a document
   * Checks document-specific roles first, then falls back to workspace role
   */
  async getRoleForDoc(
    docId: string,
    userId: string | null,
    shareToken?: string,
  ): Promise<DocumentRole | null> {
    // If share token provided, check document_shares
    if (shareToken) {
      const share = await this.prisma.documentShare.findFirst({
        where: {
          token: shareToken,
          documentId: docId,
        },
        select: {
          role: true,
          expiresAt: true,
        },
      });

      if (!share) {
        return null; // Invalid token
      }

      if (share.expiresAt && share.expiresAt < new Date()) {
        return null; // Expired
      }

      return share.role as DocumentRole;
    }

    if (!userId) {
      return null;
    }

    // Check document-specific role
    const docRole = await this.prisma.documentRole.findUnique({
      where: {
        documentId_userId: {
          documentId: docId,
          userId,
        },
      },
      select: {
        role: true,
      },
    });

    if (docRole) {
      return docRole.role as DocumentRole;
    }

    // Fall back to workspace role
    const document = await this.prisma.document.findUnique({
      where: { id: docId },
      select: {
        workspaceId: true,
        createdBy: true,
        workspace: {
          select: {
            members: {
              where: { userId },
              select: { role: true },
            },
          },
        },
      },
    });

    if (!document) {
      return null;
    }

    // Document owner always has owner role
    if (document.createdBy === userId) {
      return 'owner';
    }

    // Map workspace role to document role
    const workspaceMember = document.workspace.members[0];
    if (!workspaceMember) {
      return null;
    }

    return this.mapWorkspaceRoleToDocumentRole(workspaceMember.role as WorkspaceRole);
  }

  /**
   * Check if role allows viewing
   */
  canView(role: DocumentRole | null): boolean {
    return role !== null;
  }

  /**
   * Check if role allows editing
   */
  canEdit(role: DocumentRole | null): boolean {
    return role === 'owner' || role === 'editor';
  }

  /**
   * Check if role allows commenting
   */
  canComment(role: DocumentRole | null): boolean {
    return role === 'owner' || role === 'editor' || role === 'commenter';
  }

  /**
   * Check if role allows sharing/managing
   */
  canShare(role: DocumentRole | null): boolean {
    return role === 'owner' || role === 'editor';
  }

  /**
   * Map workspace role to default document role
   */
  private mapWorkspaceRoleToDocumentRole(workspaceRole: WorkspaceRole): DocumentRole {
    switch (workspaceRole) {
      case 'owner':
      case 'admin':
        return 'editor';
      case 'member':
        return 'commenter';
      case 'guest':
        return 'viewer';
      default:
        return 'viewer';
    }
  }
}
