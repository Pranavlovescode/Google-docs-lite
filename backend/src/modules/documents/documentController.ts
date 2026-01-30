import { Request, Response, NextFunction } from 'express';
import { DocumentService, CreateDocumentDto, UpdateDocumentDto } from './documentService';
import { getAuthContext } from '../../auth/jwtMiddleware';
import { z } from 'zod';

const createDocumentSchema = z.object({
  title: z.string().min(1).max(255),
  workspaceId: z.string().uuid(),
  folderId: z.string().uuid().optional(),
});

const updateDocumentSchema = z.object({
  title: z.string().min(1).max(255).optional(),
  folderId: z.string().uuid().nullable().optional(),
  isTrashed: z.boolean().optional(),
});

export class DocumentController {
  constructor(private documentService: DocumentService) {}

  create = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const auth = getAuthContext(req);
      const body = createDocumentSchema.parse(req.body);
      const document = await this.documentService.create({
        ...body,
        userId: auth.userId,
      });
      res.status(201).json(document);
    } catch (err) {
      next(err);
    }
  };

  getById = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const auth = getAuthContext(req);
      const { id } = req.params;
      const document = await this.documentService.getById(id, auth.userId);
      res.json(document);
    } catch (err) {
      next(err);
    }
  };

  list = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const auth = getAuthContext(req);
      const workspaceId = req.query.workspaceId as string;
      const folderId = req.query.folderId as string | undefined;
      const documents = await this.documentService.list(workspaceId, auth.userId, folderId);
      res.json(documents);
    } catch (err) {
      next(err);
    }
  };

  update = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const auth = getAuthContext(req);
      const { id } = req.params;
      const body = updateDocumentSchema.parse(req.body);
      const document = await this.documentService.update(id, body, auth.userId);
      res.json(document);
    } catch (err) {
      next(err);
    }
  };

  delete = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const auth = getAuthContext(req);
      const { id } = req.params;
      await this.documentService.delete(id, auth.userId);
      res.status(204).send();
    } catch (err) {
      next(err);
    }
  };

  star = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const auth = getAuthContext(req);
      const { id } = req.params;
      await this.documentService.star(id, auth.userId);
      res.status(204).send();
    } catch (err) {
      next(err);
    }
  };

  unstar = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const auth = getAuthContext(req);
      const { id } = req.params;
      await this.documentService.unstar(id, auth.userId);
      res.status(204).send();
    } catch (err) {
      next(err);
    }
  };
}
