import { PrismaClient } from '@prisma/client';
import { errors } from '../../utils/httpErrors';

export interface CreateWorkspaceDto {
  name: string;
  ownerId: string;
}

export interface UpdateWorkspaceDto {
  name?: string;
}

export interface AddMemberDto {
  workspaceId: string;
  email: string;
  role?: string;
  invitedBy: string;
}

export interface UpdateMemberRoleDto {
  workspaceId: string;
  userId: string;
  role: string;
  requestedBy: string;
}

/**
 * Service for workspace management
 */
export class WorkspaceService {
  constructor(private prisma: PrismaClient) {}

  async create(dto: CreateWorkspaceDto) {
    const workspace = await this.prisma.$transaction(async (tx) => {
      // Create the workspace
      const ws = await tx.workspace.create({
        data: {
          name: dto.name,
          ownerId: dto.ownerId,
        },
      });

      // Add owner as a member with 'owner' role
      await tx.workspaceMember.create({
        data: {
          workspaceId: ws.id,
          userId: dto.ownerId,
          role: 'owner',
        },
      });

      return ws;
    });

    return workspace;
  }

  async getById(workspaceId: string, userId: string) {
    const workspace = await this.prisma.workspace.findFirst({
      where: {
        id: workspaceId,
        members: {
          some: { userId },
        },
      },
      include: {
        owner: {
          select: { id: true, name: true, email: true, avatarUrl: true },
        },
        members: {
          include: {
            user: {
              select: { id: true, name: true, email: true, avatarUrl: true },
            },
          },
        },
        _count: {
          select: { documents: true },
        },
      },
    });

    if (!workspace) {
      throw errors.notFound('Workspace not found or no access');
    }

    return workspace;
  }

  async listForUser(userId: string) {
    const workspaces = await this.prisma.workspace.findMany({
      where: {
        members: {
          some: { userId },
        },
      },
      include: {
        owner: {
          select: { id: true, name: true, email: true, avatarUrl: true },
        },
        _count: {
          select: { documents: true, members: true },
        },
      },
      orderBy: {
        updatedAt: 'desc',
      },
    });

    return workspaces;
  }

  async update(workspaceId: string, dto: UpdateWorkspaceDto, userId: string) {
    // Check if user is owner or admin
    const member = await this.prisma.workspaceMember.findUnique({
      where: {
        workspaceId_userId: {
          workspaceId,
          userId,
        },
      },
    });

    if (!member || !['owner', 'admin'].includes(member.role)) {
      throw errors.forbidden('No permission to update workspace');
    }

    const workspace = await this.prisma.workspace.update({
      where: { id: workspaceId },
      data: dto,
    });

    return workspace;
  }

  async delete(workspaceId: string, userId: string) {
    // Only owner can delete
    const workspace = await this.prisma.workspace.findFirst({
      where: {
        id: workspaceId,
        ownerId: userId,
      },
    });

    if (!workspace) {
      throw errors.forbidden('Only workspace owner can delete');
    }

    await this.prisma.workspace.delete({
      where: { id: workspaceId },
    });
  }

  async addMember(dto: AddMemberDto) {
    // Check if inviter has permission
    const inviterMember = await this.prisma.workspaceMember.findUnique({
      where: {
        workspaceId_userId: {
          workspaceId: dto.workspaceId,
          userId: dto.invitedBy,
        },
      },
    });

    if (!inviterMember || !['owner', 'admin'].includes(inviterMember.role)) {
      throw errors.forbidden('No permission to add members');
    }

    // Find user by email
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email },
      select: { id: true, email: true, name: true },
    });

    if (!user) {
      throw errors.notFound('User not found with this email');
    }

    // Check if already a member
    const existingMember = await this.prisma.workspaceMember.findUnique({
      where: {
        workspaceId_userId: {
          workspaceId: dto.workspaceId,
          userId: user.id,
        },
      },
    });

    if (existingMember) {
      throw errors.conflict('User is already a member of this workspace');
    }

    // Add member
    const member = await this.prisma.workspaceMember.create({
      data: {
        workspaceId: dto.workspaceId,
        userId: user.id,
        role: dto.role || 'member',
      },
      include: {
        user: {
          select: { id: true, name: true, email: true, avatarUrl: true },
        },
      },
    });

    return member;
  }

  async removeMember(workspaceId: string, memberId: string, requestedBy: string) {
    // Check requester permission
    const requesterMember = await this.prisma.workspaceMember.findUnique({
      where: {
        workspaceId_userId: {
          workspaceId,
          userId: requestedBy,
        },
      },
    });

    if (!requesterMember || !['owner', 'admin'].includes(requesterMember.role)) {
      throw errors.forbidden('No permission to remove members');
    }

    // Can't remove the owner
    const workspace = await this.prisma.workspace.findUnique({
      where: { id: workspaceId },
      select: { ownerId: true },
    });

    if (workspace?.ownerId === memberId) {
      throw errors.forbidden('Cannot remove workspace owner');
    }

    // Remove member
    await this.prisma.workspaceMember.delete({
      where: {
        workspaceId_userId: {
          workspaceId,
          userId: memberId,
        },
      },
    });
  }

  async updateMemberRole(dto: UpdateMemberRoleDto) {
    // Check requester permission
    const requesterMember = await this.prisma.workspaceMember.findUnique({
      where: {
        workspaceId_userId: {
          workspaceId: dto.workspaceId,
          userId: dto.requestedBy,
        },
      },
    });

    if (!requesterMember || requesterMember.role !== 'owner') {
      throw errors.forbidden('Only workspace owner can change roles');
    }

    // Can't change owner's role
    const workspace = await this.prisma.workspace.findUnique({
      where: { id: dto.workspaceId },
      select: { ownerId: true },
    });

    if (workspace?.ownerId === dto.userId) {
      throw errors.forbidden('Cannot change owner role');
    }

    const member = await this.prisma.workspaceMember.update({
      where: {
        workspaceId_userId: {
          workspaceId: dto.workspaceId,
          userId: dto.userId,
        },
      },
      data: { role: dto.role },
      include: {
        user: {
          select: { id: true, name: true, email: true, avatarUrl: true },
        },
      },
    });

    return member;
  }

  async getMembers(workspaceId: string, userId: string) {
    // Check if user is a member
    const member = await this.prisma.workspaceMember.findUnique({
      where: {
        workspaceId_userId: {
          workspaceId,
          userId,
        },
      },
    });

    if (!member) {
      throw errors.forbidden('No access to workspace');
    }

    const members = await this.prisma.workspaceMember.findMany({
      where: { workspaceId },
      include: {
        user: {
          select: { id: true, name: true, email: true, avatarUrl: true },
        },
      },
      orderBy: { createdAt: 'asc' },
    });

    return members;
  }

  async hasWorkspace(userId: string): Promise<boolean> {
    const count = await this.prisma.workspaceMember.count({
      where: { userId },
    });
    return count > 0;
  }
}
