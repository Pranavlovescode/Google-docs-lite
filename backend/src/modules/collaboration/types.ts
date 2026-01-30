/**
 * Type definitions for collaboration/WebSocket events
 */

export interface DocJoinPayload {
  docId: string;
  clientId: string;
  stateVectorBase64?: string;
  shareToken?: string;
}

export interface DocUpdatePayload {
  docId: string;
  updateBase64: string;
  clientId: string;
  ts?: number;
}

export interface DocAwarenessPayload {
  docId: string;
  awarenessUpdate?: any; // Yjs awareness update or custom cursor/selection data
  awarenessUpdateBase64?: string; // Binary awareness update encoded as base64
}

export interface Collaborator {
  userId: string;
  name: string;
  avatarUrl?: string;
  color: string;
  cursor?: {
    position: number;
    selection?: { start: number; end: number };
  };
}
