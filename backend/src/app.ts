import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { Server as HttpServer } from 'http';
import { config } from './config/env';
import { errorHandler } from './middlewares/errorHandler';
import { apiRateLimiter } from './middlewares/rateLimiter';
import { prisma } from './config/db';
import { getRedisPubClient, getRedisSubClient } from './config/redis';
import { YDocManager } from './modules/collaboration/yDocManager';
import { PresenceService } from './modules/collaboration/presenceService';
import { CollaborationGateway } from './modules/collaboration/wsGateway';
import { PermissionService } from './modules/documents/permissionService';
import { DocumentService } from './modules/documents/documentService';
import { DocumentController } from './modules/documents/documentController';
import { VersionService } from './modules/documents/versionService';
import { CommentService } from './modules/comments/commentService';
import { CommentController } from './modules/comments/commentController';
import { WorkspaceService } from './modules/workspaces/workspaceService';
import { WorkspaceController } from './modules/workspaces/workspaceController';
import { AuthService } from './auth/authService';
import { AuthController } from './auth/authController';
import { jwtMiddleware } from './auth/jwtMiddleware';
import { logger } from './config/logger';

export async function createApp(): Promise<{ app: express.Application; httpServer: HttpServer }> {
  const app = express();
  const httpServer = new HttpServer(app);

  // Middleware
  app.use(helmet());
  app.use(cors({ origin: config.cors.origin, credentials: true }));
  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true }));
  app.use(apiRateLimiter);

  // Initialize services
  const permissionService = new PermissionService(prisma);
  const documentService = new DocumentService(prisma, permissionService);
  const yDocManager = new YDocManager(prisma);
  const redisPub = await getRedisPubClient();
  const redisSub = await getRedisSubClient();
  const presenceService = new PresenceService(redisPub);
  const versionService = new VersionService(prisma, permissionService, yDocManager);
  const commentService = new CommentService(prisma, permissionService);
  const authService = new AuthService(prisma);
  const workspaceService = new WorkspaceService(prisma);

  // Set Redis client for document service (for caching and real-time events)
  documentService.setRedisPub(redisPub);

  // Initialize WebSocket gateway
  const collaborationGateway = new CollaborationGateway(
    httpServer,
    redisPub,
    redisSub,
    yDocManager,
    presenceService,
    permissionService,
  );
  await collaborationGateway.init();

  // Controllers
  const authController = new AuthController(authService);
  const documentController = new DocumentController(documentService);
  const commentController = new CommentController(commentService);
  const workspaceController = new WorkspaceController(workspaceService);

  // Routes
  app.get('/health', (req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
  });

  // Auth routes
  app.post('/api/auth/register', authController.register);
  app.post('/api/auth/login', authController.login);

  // Workspace routes (protected)
  app.get('/api/workspaces', jwtMiddleware, workspaceController.list);
  app.post('/api/workspaces', jwtMiddleware, workspaceController.create);
  app.get('/api/workspaces/check', jwtMiddleware, workspaceController.checkHasWorkspace);
  app.get('/api/workspaces/:id', jwtMiddleware, workspaceController.getById);
  app.patch('/api/workspaces/:id', jwtMiddleware, workspaceController.update);
  app.delete('/api/workspaces/:id', jwtMiddleware, workspaceController.delete);
  app.get('/api/workspaces/:id/members', jwtMiddleware, workspaceController.getMembers);
  app.post('/api/workspaces/:id/members', jwtMiddleware, workspaceController.addMember);
  app.patch('/api/workspaces/:id/members/:memberId', jwtMiddleware, workspaceController.updateMemberRole);
  app.delete('/api/workspaces/:id/members/:memberId', jwtMiddleware, workspaceController.removeMember);

  // Document routes (protected)
  app.get('/api/documents', jwtMiddleware, documentController.list);
  app.post('/api/documents', jwtMiddleware, documentController.create);
  app.get('/api/documents/:id', jwtMiddleware, documentController.getById);
  app.patch('/api/documents/:id', jwtMiddleware, documentController.update);
  app.delete('/api/documents/:id', jwtMiddleware, documentController.delete);
  app.post('/api/documents/:id/star', jwtMiddleware, documentController.star);
  app.delete('/api/documents/:id/star', jwtMiddleware, documentController.unstar);

  // Version routes
  app.get('/api/documents/:id/versions', jwtMiddleware, async (req, res, next) => {
    try {
      const auth = (req as any).user;
      const versions = await versionService.listVersions(req.params.id, auth.userId);
      res.json(versions);
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/documents/:id/versions/:versionNumber/restore', jwtMiddleware, async (req, res, next) => {
    try {
      const auth = (req as any).user;
      await versionService.restoreVersion(req.params.id, parseInt(req.params.versionNumber), auth.userId);
      res.status(204).send();
    } catch (err) {
      next(err);
    }
  });

  // Comment routes
  app.get('/api/documents/:documentId/comments', jwtMiddleware, commentController.listThreads);
  app.post('/api/comments/threads', jwtMiddleware, commentController.createThread);
  app.post('/api/comments', jwtMiddleware, commentController.addComment);
  app.post('/api/comments/threads/:threadId/resolve', jwtMiddleware, commentController.resolveThread);
  app.post('/api/comments/threads/:threadId/unresolve', jwtMiddleware, commentController.unresolveThread);

  // Error handler (must be last)
  app.use(errorHandler);

  return { app, httpServer };
}
