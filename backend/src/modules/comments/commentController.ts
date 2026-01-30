import { Request, Response, NextFunction } from 'express';
import { CommentService, CreateThreadDto, CreateCommentDto } from './commentService';
import { getAuthContext } from '../../auth/jwtMiddleware';
import { z } from 'zod';

const createThreadSchema = z.object({
  documentId: z.string().uuid(),
  anchorPath: z.any(),
  anchorText: z.string(),
  content: z.string().min(1),
  mentions: z.array(z.string().uuid()).optional(),
});

const createCommentSchema = z.object({
  threadId: z.string().uuid().optional(),
  content: z.string().min(1),
  mentions: z.array(z.string().uuid()).optional(),
});

export class CommentController {
  constructor(private commentService: CommentService) {}

  createThread = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const auth = getAuthContext(req);
      const body = createThreadSchema.parse(req.body);
      const result = await this.commentService.createThread(body, auth.userId);
      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  };

  addComment = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const auth = getAuthContext(req);
      const body = createCommentSchema.parse(req.body);
      const comment = await this.commentService.addComment(body, auth.userId);
      res.status(201).json(comment);
    } catch (err) {
      next(err);
    }
  };

  listThreads = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const auth = getAuthContext(req);
      const { documentId } = req.params;
      const threads = await this.commentService.listThreads(documentId, auth.userId);
      res.json(threads);
    } catch (err) {
      next(err);
    }
  };

  resolveThread = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const auth = getAuthContext(req);
      const { threadId } = req.params;
      await this.commentService.resolveThread(threadId, auth.userId);
      res.status(204).send();
    } catch (err) {
      next(err);
    }
  };

  unresolveThread = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const auth = getAuthContext(req);
      const { threadId } = req.params;
      await this.commentService.unresolveThread(threadId, auth.userId);
      res.status(204).send();
    } catch (err) {
      next(err);
    }
  };
}
