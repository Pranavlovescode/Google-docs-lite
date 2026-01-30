import { Request, Response, NextFunction } from 'express';
import { WorkspaceService } from './workspaceService';
import { getAuthContext } from '../../auth/jwtMiddleware';
import { z } from 'zod';

const createWorkspaceSchema = z.object({
  name: z.string().min(1).max(255),
});

const updateWorkspaceSchema = z.object({
  name: z.string().min(1).max(255).optional(),
});

const addMemberSchema = z.object({
  email: z.string().email(),
  role: z.enum(['admin', 'member']).optional(),
});

const updateMemberRoleSchema = z.object({
  role: z.enum(['admin', 'member']),
});

export class WorkspaceController {
  constructor(private workspaceService: WorkspaceService) {}

  create = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const auth = getAuthContext(req);
      const body = createWorkspaceSchema.parse(req.body);
      const workspace = await this.workspaceService.create({
        name: body.name,
        ownerId: auth.userId,
      });
      res.status(201).json(workspace);
    } catch (err) {
      next(err);
    }
  };

  getById = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const auth = getAuthContext(req);
      const { id } = req.params;
      const workspace = await this.workspaceService.getById(id, auth.userId);
      res.json(workspace);
    } catch (err) {
      next(err);
    }
  };

  list = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const auth = getAuthContext(req);
      const workspaces = await this.workspaceService.listForUser(auth.userId);
      res.json(workspaces);
    } catch (err) {
      next(err);
    }
  };

  update = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const auth = getAuthContext(req);
      const { id } = req.params;
      const body = updateWorkspaceSchema.parse(req.body);
      const workspace = await this.workspaceService.update(id, body, auth.userId);
      res.json(workspace);
    } catch (err) {
      next(err);
    }
  };

  delete = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const auth = getAuthContext(req);
      const { id } = req.params;
      await this.workspaceService.delete(id, auth.userId);
      res.status(204).send();
    } catch (err) {
      next(err);
    }
  };

  addMember = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const auth = getAuthContext(req);
      const { id } = req.params;
      const body = addMemberSchema.parse(req.body);
      const member = await this.workspaceService.addMember({
        workspaceId: id,
        email: body.email,
        role: body.role,
        invitedBy: auth.userId,
      });
      res.status(201).json(member);
    } catch (err) {
      next(err);
    }
  };

  removeMember = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const auth = getAuthContext(req);
      const { id, memberId } = req.params;
      await this.workspaceService.removeMember(id, memberId, auth.userId);
      res.status(204).send();
    } catch (err) {
      next(err);
    }
  };

  updateMemberRole = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const auth = getAuthContext(req);
      const { id, memberId } = req.params;
      const body = updateMemberRoleSchema.parse(req.body);
      const member = await this.workspaceService.updateMemberRole({
        workspaceId: id,
        userId: memberId,
        role: body.role,
        requestedBy: auth.userId,
      });
      res.json(member);
    } catch (err) {
      next(err);
    }
  };

  getMembers = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const auth = getAuthContext(req);
      const { id } = req.params;
      const members = await this.workspaceService.getMembers(id, auth.userId);
      res.json(members);
    } catch (err) {
      next(err);
    }
  };

  checkHasWorkspace = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const auth = getAuthContext(req);
      const hasWorkspace = await this.workspaceService.hasWorkspace(auth.userId);
      res.json({ hasWorkspace });
    } catch (err) {
      next(err);
    }
  };
}
