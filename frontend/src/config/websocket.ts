import { io, Socket } from 'socket.io-client';

const WS_URL = import.meta.env.VITE_WS_URL || 'http://localhost:8080';

let socket: Socket | null = null;

export function getSocket(): Socket {
  if (!socket) {
    const token = localStorage.getItem('auth_token');
    socket = io(WS_URL, {
      auth: { token },
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: 5,
      reconnectionDelay: 1000,
    });

    socket.on('connect', () => {
      console.log('WebSocket connected');
    });

    socket.on('disconnect', (reason) => {
      console.log('WebSocket disconnected:', reason);
    });

    socket.on('connect_error', (error) => {
      console.error('WebSocket connection error:', error);
    });
  }
  return socket;
}

export function reconnectSocket(): void {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
  // Reconnect with fresh token
  getSocket();
}

export function disconnectSocket(): void {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
}

// Workspace room management
export function joinWorkspaceRoom(workspaceId: string): void {
  const s = getSocket();
  s.emit('workspace:join', { workspaceId });
}

export function leaveWorkspaceRoom(workspaceId: string): void {
  const s = getSocket();
  s.emit('workspace:leave', { workspaceId });
}

// Subscribe to workspace events
export function onDocumentCreated(callback: (data: any) => void): () => void {
  const s = getSocket();
  s.on('document:created', callback);
  return () => s.off('document:created', callback);
}

export function onDocumentUpdated(callback: (data: any) => void): () => void {
  const s = getSocket();
  s.on('document:updated', callback);
  return () => s.off('document:updated', callback);
}

export function onDocumentDeleted(callback: (data: any) => void): () => void {
  const s = getSocket();
  s.on('document:deleted', callback);
  return () => s.off('document:deleted', callback);
}
