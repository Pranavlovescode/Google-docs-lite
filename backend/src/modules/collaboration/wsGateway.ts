import { Server as HttpServer } from 'http';
import { Server, Socket } from 'socket.io';
import { RedisClientType } from 'redis';
import * as Y from 'yjs';
import { YDocManager } from './yDocManager';
import { PresenceService } from './presenceService';
import { PermissionService } from '../documents/permissionService';
import { decodeBase64ToUint8Array, encodeUint8ArrayToBase64 } from '../../utils/binary';
import { verifyWsAuth } from '../../auth/jwtMiddleware';
import { logger } from '../../config/logger';
import { DocJoinPayload, DocUpdatePayload, DocAwarenessPayload } from './types';

interface WorkspaceJoinPayload {
  workspaceId: string;
}

interface SocketData {
  userId: string | null;
  docId?: string;
  role?: 'owner' | 'editor' | 'commenter' | 'viewer' | null;
  clientId?: string;
}

/**
 * WebSocket gateway for real-time collaboration
 * Handles Yjs document sync, presence, and cursor updates
 */
export class CollaborationGateway {
  private io: Server;
  private redisPub: RedisClientType;
  private redisSub: RedisClientType;
  private yDocManager: YDocManager;
  private presenceService: PresenceService;
  private permissionService: PermissionService;

  constructor(
    httpServer: HttpServer,
    redisPub: RedisClientType,
    redisSub: RedisClientType,
    yDocManager: YDocManager,
    presenceService: PresenceService,
    permissionService: PermissionService,
  ) {
    this.io = new Server(httpServer, {
      cors: {
        origin: process.env.CORS_ORIGIN || '*',
        methods: ['GET', 'POST'],
        credentials: true,
      },
      transports: ['websocket', 'polling'],
    });

    this.redisPub = redisPub;
    this.redisSub = redisSub;
    this.yDocManager = yDocManager;
    this.presenceService = presenceService;
    this.permissionService = permissionService;
  }

  async init(): Promise<void> {
    // Subscribe to Redis channels for cross-instance updates
    await this.redisSub.pSubscribe('doc:*:updates', (message, channel) => {
      this.handleRedisUpdate(channel, message);
    });
    await this.redisSub.pSubscribe('doc:*:awareness', (message, channel) => {
      this.handleRedisAwareness(channel, message);
    });
    // Subscribe to workspace events for real-time document list updates
    await this.redisSub.pSubscribe('workspace:*:events', (message, channel) => {
      this.handleWorkspaceEvent(channel, message);
    });

    // WebSocket authentication middleware
    this.io.use(async (socket, next) => {
      try {
        const token = socket.handshake.auth?.token;
        const ctx = await verifyWsAuth(token);
        (socket.data as SocketData).userId = ctx.userId ?? null;
        next();
      } catch (err) {
        logger.warn('WebSocket auth failed', { error: err });
        next(err as Error);
      }
    });

    this.io.on('connection', (socket) => this.onConnection(socket));
    logger.info('Collaboration gateway initialized');
  }

  private onConnection(socket: Socket): void {
    logger.info('WebSocket client connected', {
      socketId: socket.id,
      userId: (socket.data as SocketData).userId,
    });

    // Workspace room handlers
    socket.on('workspace:join', async (payload: WorkspaceJoinPayload) => {
      await this.handleWorkspaceJoin(socket, payload);
    });

    socket.on('workspace:leave', async (payload: WorkspaceJoinPayload) => {
      await this.handleWorkspaceLeave(socket, payload);
    });

    socket.on('doc:join', async (payload: DocJoinPayload) => {
      await this.handleJoin(socket, payload);
    });

    socket.on('doc:update', async (payload: DocUpdatePayload) => {
      await this.handleDocUpdate(socket, payload);
    });

    socket.on('doc:awareness', async (payload: DocAwarenessPayload) => {
      await this.handleAwareness(socket, payload);
    });

    socket.on('disconnect', async () => {
      await this.handleDisconnect(socket);
    });
  }

  private async handleJoin(socket: Socket, payload: DocJoinPayload): Promise<void> {
    const { docId, clientId, stateVectorBase64, shareToken } = payload;
    const userId: string | null = (socket.data as SocketData).userId ?? null;

    try {
      // Check permissions
      const role = await this.permissionService.getRoleForDoc(docId, userId, shareToken);
      if (!role || !this.permissionService.canView(role)) {
        socket.emit('error', { code: 'FORBIDDEN', message: 'No access to document' });
        socket.disconnect();
        return;
      }

      // Store socket metadata
      (socket.data as SocketData).docId = docId;
      (socket.data as SocketData).role = role;
      (socket.data as SocketData).clientId = clientId;

      // Join Socket.IO room
      socket.join(this.docRoom(docId));

      // Get sync update based on client's state vector
      const stateVector = stateVectorBase64
        ? decodeBase64ToUint8Array(stateVectorBase64)
        : undefined;
      const update = await this.yDocManager.getSyncUpdate(docId, stateVector);
      const updateBase64 = encodeUint8ArrayToBase64(update);

      // Get current presences
      const presences = await this.presenceService.getPresences(docId);

      // Update this user's presence
      if (userId) {
        const userColor = this.getUserColor(userId);
        await this.presenceService.updatePresence(docId, userId, {
          name: 'User', // TODO: Fetch from DB
          color: userColor,
        });
      }

      // Send initial sync
      socket.emit('doc:init', {
        updateBase64,
        role,
        presences,
      });

      // Notify others of new user
      socket.to(this.docRoom(docId)).emit('doc:user-joined', {
        userId,
        clientId,
      });

      logger.info('User joined document', { docId, userId, clientId });
    } catch (err) {
      logger.error('Error handling doc:join', { error: err, docId, userId });
      socket.emit('error', { code: 'INTERNAL_ERROR', message: 'Failed to join document' });
    }
  }

  private async handleDocUpdate(socket: Socket, payload: DocUpdatePayload): Promise<void> {
    const userId: string | null = (socket.data as SocketData).userId ?? null;
    const docId: string | undefined = (socket.data as SocketData).docId;
    const role = (socket.data as SocketData).role;

    if (!docId || !payload.updateBase64) {
      return;
    }

    try {
      // Check edit permission
      if (!this.permissionService.canEdit(role)) {
        socket.emit('error', { code: 'FORBIDDEN', message: 'Read-only access' });
        return;
      }

      const update = decodeBase64ToUint8Array(payload.updateBase64);

      // Apply update to local Y.Doc
      await this.yDocManager.applyUpdate(docId, update);

      const message = JSON.stringify({
        docId,
        userId,
        updateBase64: payload.updateBase64,
        ts: Date.now(),
      });

      // Broadcast to local room (excluding sender)
      socket.to(this.docRoom(docId)).emit('doc:update', {
        updateBase64: payload.updateBase64,
        userId,
        ts: Date.now(),
      });

      // Publish to Redis for cross-instance propagation
      await this.redisPub.publish(this.docUpdatesChannel(docId), message);
    } catch (err) {
      logger.error('Error handling doc:update', { error: err, docId, userId });
      socket.emit('error', { code: 'INTERNAL_ERROR', message: 'Failed to apply update' });
    }
  }

  private async handleAwareness(socket: Socket, payload: DocAwarenessPayload): Promise<void> {
    const docId: string | undefined = (socket.data as SocketData).docId;
    const userId: string | null = (socket.data as SocketData).userId;
    if (!docId) return;

    try {
      // Handle binary awareness protocol (from y-protocols/awareness)
      if (payload.awarenessUpdateBase64) {
        const message = JSON.stringify({
          docId,
          userId,
          awarenessUpdateBase64: payload.awarenessUpdateBase64,
          ts: Date.now(),
        });

        // Broadcast to local room (excluding sender)
        socket.to(this.docRoom(docId)).emit('doc:awareness', {
          awarenessUpdateBase64: payload.awarenessUpdateBase64,
          userId,
          ts: Date.now(),
        });

        // Publish to Redis for cross-instance propagation
        await this.redisPub.publish(this.docAwarenessChannel(docId), message);
        return;
      }

      // Handle legacy/custom awareness format
      if (userId && payload.awarenessUpdate) {
        const awareness = payload.awarenessUpdate;
        const userColor = this.getUserColor(userId);
        await this.presenceService.updatePresence(docId, userId, {
          name: awareness.user?.name || 'User',
          color: awareness.user?.color || userColor,
          cursor: awareness.cursor,
        });

        const message = JSON.stringify({
          docId,
          userId,
          awarenessUpdate: payload.awarenessUpdate,
          ts: Date.now(),
        });

        // Broadcast to local room
        socket.to(this.docRoom(docId)).emit('doc:awareness', {
          awarenessUpdate: payload.awarenessUpdate,
          userId,
          ts: Date.now(),
        });

        // Publish to Redis
        await this.redisPub.publish(this.docAwarenessChannel(docId), message);
      }
    } catch (err) {
      logger.error('Error handling doc:awareness', { error: err, docId, userId });
    }
  }

  private async handleDisconnect(socket: Socket): Promise<void> {
    const userId: string | null = (socket.data as SocketData).userId ?? null;
    const docId: string | undefined = (socket.data as SocketData).docId;

    if (docId && userId) {
      // Remove presence after a short delay (in case of reconnect)
      setTimeout(async () => {
        await this.presenceService.removePresence(docId, userId);
        this.io.to(this.docRoom(docId)).emit('doc:user-left', { userId });
      }, 5000); // 5 second grace period
    }

    logger.info('WebSocket client disconnected', {
      socketId: socket.id,
      userId,
      docId,
    });
  }

  private async handleWorkspaceJoin(socket: Socket, payload: WorkspaceJoinPayload): Promise<void> {
    const { workspaceId } = payload;
    const userId = (socket.data as SocketData).userId;

    if (!userId) {
      socket.emit('error', { code: 'UNAUTHORIZED', message: 'Authentication required' });
      return;
    }

    // Join workspace room for real-time updates
    socket.join(this.workspaceRoom(workspaceId));
    logger.info('User joined workspace room', { workspaceId, userId });

    socket.emit('workspace:joined', { workspaceId });
  }

  private async handleWorkspaceLeave(socket: Socket, payload: WorkspaceJoinPayload): Promise<void> {
    const { workspaceId } = payload;
    socket.leave(this.workspaceRoom(workspaceId));
    logger.info('User left workspace room', { workspaceId, userId: (socket.data as SocketData).userId });
  }

  private async handleWorkspaceEvent(channel: string, message: string): Promise<void> {
    try {
      const parsed = JSON.parse(message);
      const { event, data, ts } = parsed;

      // Extract workspace ID from channel (workspace:{workspaceId}:events)
      const match = channel.match(/^workspace:([^:]+):events$/);
      if (!match) {
        logger.warn('Invalid workspace event channel', { channel });
        return;
      }
      const workspaceId = match[1];

      // Broadcast to all users in the workspace room
      this.io.to(this.workspaceRoom(workspaceId)).emit(event, {
        ...data,
        ts,
      });

      logger.debug('Broadcasted workspace event', { workspaceId, event });
    } catch (err) {
      logger.error('Error handling workspace event', { error: err, channel });
    }
  }

  private async handleRedisUpdate(channel: string, message: string): Promise<void> {
    try {
      const parsed = JSON.parse(message);
      const { docId, updateBase64, userId } = parsed;

      // Apply update to local Y.Doc
      const update = decodeBase64ToUint8Array(updateBase64);
      await this.yDocManager.applyUpdate(docId, update);

      // Broadcast to local Socket.IO room
      this.io.to(this.docRoom(docId)).emit('doc:update', {
        updateBase64,
        userId,
        ts: parsed.ts,
      });
    } catch (err) {
      logger.error('Error handling Redis update', { error: err, channel });
    }
  }

  private async handleRedisAwareness(channel: string, message: string): Promise<void> {
    try {
      const parsed = JSON.parse(message);
      const { docId, awarenessUpdate, awarenessUpdateBase64, userId, ts } = parsed;

      // Broadcast to local Socket.IO room - include both formats
      this.io.to(this.docRoom(docId)).emit('doc:awareness', {
        awarenessUpdate,
        awarenessUpdateBase64,
        userId,
        ts,
      });
    } catch (err) {
      logger.error('Error handling Redis awareness', { error: err, channel });
    }
  }

  private docRoom(docId: string): string {
    return `doc:${docId}`;
  }

  private workspaceRoom(workspaceId: string): string {
    return `workspace:${workspaceId}`;
  }

  private docUpdatesChannel(docId: string): string {
    return `doc:${docId}:updates`;
  }

  private docAwarenessChannel(docId: string): string {
    return `doc:${docId}:awareness`;
  }

  /**
   * Generate stable color for a user (deterministic based on userId)
   */
  private getUserColor(userId: string): string {
    const colors = [
      '#FF6B6B', '#4ECDC4', '#45B7D1', '#FFA07A', '#98D8C8',
      '#F7DC6F', '#BB8FCE', '#85C1E2', '#F8B739', '#52BE80',
    ];
    // Simple hash function
    let hash = 0;
    for (let i = 0; i < userId.length; i++) {
      hash = userId.charCodeAt(i) + ((hash << 5) - hash);
    }
    return colors[Math.abs(hash) % colors.length];
  }
}
