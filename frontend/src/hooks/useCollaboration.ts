import { useEffect, useRef, useState, useCallback } from 'react';
import * as Y from 'yjs';
import { Awareness, encodeAwarenessUpdate, applyAwarenessUpdate } from 'y-protocols/awareness';
import { getSocket } from '../config/websocket';
import { encodeUint8ArrayToBase64, decodeBase64ToUint8Array } from '../utils/yjs';

interface Collaborator {
  clientId: number;
  name: string;
  color: string;
  cursor?: any;
}

/**
 * Hook for managing Yjs document collaboration via WebSocket
 */
export function useCollaboration(docId: string | null) {
  const [doc, setDoc] = useState<Y.Doc | null>(null);
  const [awareness, setAwareness] = useState<Awareness | null>(null);
  const [collaborators, setCollaborators] = useState<Collaborator[]>([]);
  const [isConnected, setIsConnected] = useState(false);
  const docRef = useRef<Y.Doc | null>(null);
  const awarenessRef = useRef<Awareness | null>(null);
  const socketRef = useRef<any>(null);
  const isRemoteUpdate = useRef(false);

  useEffect(() => {
    if (!docId) return;

    const socket = getSocket();
    socketRef.current = socket;

    // Create Yjs document and awareness
    const yDoc = new Y.Doc();
    const yAwareness = new Awareness(yDoc);
    
    docRef.current = yDoc;
    awarenessRef.current = yAwareness;
    setDoc(yDoc);
    setAwareness(yAwareness);

    // Handle awareness changes from local user
    const handleAwarenessChange = ({ added, updated, removed }: { added: number[]; updated: number[]; removed: number[] }) => {
      const changedClients = added.concat(updated).concat(removed);
      
      // Send awareness update to server
      if (changedClients.length > 0) {
        const update = encodeAwarenessUpdate(yAwareness, changedClients);
        socket.emit('doc:awareness', {
          docId,
          awarenessUpdateBase64: encodeUint8ArrayToBase64(update),
        });
      }

      // Update collaborators list
      const states = yAwareness.getStates();
      const collabs: Collaborator[] = [];
      states.forEach((state, clientId) => {
        if (clientId !== yDoc.clientID && state.user) {
          collabs.push({
            clientId,
            name: state.user.name || 'Anonymous',
            color: state.user.color || '#888888',
            cursor: state.cursor,
          });
        }
      });
      setCollaborators(collabs);
    };

    yAwareness.on('change', handleAwarenessChange);

    const handleConnect = () => {
      setIsConnected(true);
      // Join document room
      const stateVector = Y.encodeStateVector(yDoc);
      socket.emit('doc:join', {
        docId,
        clientId: yDoc.clientID.toString(),
        stateVectorBase64: encodeUint8ArrayToBase64(stateVector),
      });
    };

    const handleDisconnect = () => {
      setIsConnected(false);
    };

    // Handle initial sync
    const handleInit = (data: { updateBase64: string; presences: any[]; awarenessStatesBase64?: string }) => {
      isRemoteUpdate.current = true;
      const update = decodeBase64ToUint8Array(data.updateBase64);
      Y.applyUpdate(yDoc, update, 'remote');
      isRemoteUpdate.current = false;
      
      // Apply initial awareness states if provided
      if (data.awarenessStatesBase64) {
        const awarenessUpdate = decodeBase64ToUint8Array(data.awarenessStatesBase64);
        applyAwarenessUpdate(yAwareness, awarenessUpdate, 'remote');
      }
    };

    // Handle document updates from other users
    const handleUpdate = (data: { updateBase64: string; userId: string }) => {
      isRemoteUpdate.current = true;
      const update = decodeBase64ToUint8Array(data.updateBase64);
      Y.applyUpdate(yDoc, update, 'remote');
      isRemoteUpdate.current = false;
    };

    // Handle awareness (cursors, selections) from other users
    const handleAwarenessRemote = (data: { awarenessUpdateBase64?: string; awarenessUpdate?: any; userId: string }) => {
      if (data.awarenessUpdateBase64) {
        // Binary awareness protocol
        const update = decodeBase64ToUint8Array(data.awarenessUpdateBase64);
        applyAwarenessUpdate(yAwareness, update, 'remote');
      }
    };

    // Handle user leave
    const handleUserLeft = (data: { userId: string }) => {
      // The awareness will be cleaned up automatically when the user disconnects
      console.log('User left:', data.userId);
    };

    const handleError = (error: { code: string; message: string }) => {
      console.error('WebSocket error:', error);
    };

    // Listen for local Yjs updates and send to server
    const handleYjsUpdate = (update: Uint8Array, origin: any) => {
      // Only send updates that originated locally (not from remote)
      if (!isRemoteUpdate.current && origin !== 'remote') {
        socket.emit('doc:update', {
          docId,
          updateBase64: encodeUint8ArrayToBase64(update),
        });
      }
    };

    yDoc.on('update', handleYjsUpdate);

    if (socket.connected) {
      handleConnect();
    } else {
      socket.on('connect', handleConnect);
    }

    socket.on('disconnect', handleDisconnect);
    socket.on('doc:init', handleInit);
    socket.on('doc:update', handleUpdate);
    socket.on('doc:awareness', handleAwarenessRemote);
    socket.on('doc:user-left', handleUserLeft);
    socket.on('error', handleError);

    return () => {
      // Clean up awareness
      yAwareness.off('change', handleAwarenessChange);
      yDoc.off('update', handleYjsUpdate);
      socket.off('connect', handleConnect);
      socket.off('disconnect', handleDisconnect);
      socket.off('doc:init', handleInit);
      socket.off('doc:update', handleUpdate);
      socket.off('doc:awareness', handleAwarenessRemote);
      socket.off('doc:user-left', handleUserLeft);
      socket.off('error', handleError);
      
      // Remove user from awareness before destroying
      yAwareness.setLocalState(null);
      yAwareness.destroy();
      yDoc.destroy();
    };
  }, [docId]);

  /**
   * Set local user info for awareness
   */
  const setUser = useCallback((user: { name: string; color: string }) => {
    if (awarenessRef.current) {
      awarenessRef.current.setLocalStateField('user', user);
    }
  }, []);

  return {
    doc,
    awareness,
    collaborators,
    isConnected,
    setUser,
  };
}
