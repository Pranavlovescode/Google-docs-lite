import * as Y from 'yjs';
import { Mutex } from 'async-mutex';
import { PrismaClient } from '@prisma/client';
import { logger } from '../../config/logger';

interface YDocEntry {
  doc: Y.Doc;
  mutex: Mutex;
  lastAccess: number;
}

/**
 * Manages in-memory Yjs documents per document ID.
 * Handles loading from PostgreSQL snapshots, applying updates,
 * and evicting stale documents from memory.
 */
export class YDocManager {
  private docs = new Map<string, YDocEntry>();
  private readonly ttlMs = 30 * 60 * 1000; // 30 minutes
  private readonly prisma: PrismaClient;

  constructor(prisma: PrismaClient) {
    this.prisma = prisma;
    // Evict stale docs every 5 minutes
    setInterval(() => this.evictStaleDocs(), 5 * 60 * 1000);
  }

  /**
   * Get or load a Yjs document for a given document ID
   */
  async getDoc(docId: string): Promise<Y.Doc> {
    let entry = this.docs.get(docId);
    if (!entry) {
      const doc = await this.loadFromSnapshot(docId);
      entry = { doc, mutex: new Mutex(), lastAccess: Date.now() };
      this.docs.set(docId, entry);
      logger.info('Loaded Yjs document from snapshot', { docId });
    } else {
      entry.lastAccess = Date.now();
    }
    return entry.doc;
  }

  /**
   * Apply a Yjs update to a document (thread-safe)
   */
  async applyUpdate(docId: string, update: Uint8Array): Promise<void> {
    const entry = await this.ensureEntry(docId);
    await entry.mutex.runExclusive(async () => {
      Y.applyUpdate(entry.doc, update);
      entry.lastAccess = Date.now();
    });
  }

  /**
   * Get sync update for a client based on their state vector
   * If no state vector provided, returns full document state
   */
  async getSyncUpdate(docId: string, clientStateVector?: Uint8Array): Promise<Uint8Array> {
    const doc = await this.getDoc(docId);
    if (!clientStateVector) {
      return Y.encodeStateAsUpdate(doc);
    }
    return Y.encodeStateAsUpdate(doc, clientStateVector);
  }

  /**
   * Get current state vector for a document
   */
  async getStateVector(docId: string): Promise<Uint8Array> {
    const doc = await this.getDoc(docId);
    return Y.encodeStateVector(doc);
  }

  /**
   * Create a snapshot of current document state
   * Returns both state vector and full state
   */
  async createSnapshot(docId: string): Promise<{ stateVector: Uint8Array; state: Uint8Array }> {
    const doc = await this.getDoc(docId);
    return {
      stateVector: Y.encodeStateVector(doc),
      state: Y.encodeStateAsUpdate(doc),
    };
  }

  private async ensureEntry(docId: string): Promise<YDocEntry> {
    let entry = this.docs.get(docId);
    if (!entry) {
      const doc = await this.loadFromSnapshot(docId);
      entry = { doc, mutex: new Mutex(), lastAccess: Date.now() };
      this.docs.set(docId, entry);
    }
    return entry;
  }

  /**
   * Load document from PostgreSQL snapshot
   * If no snapshot exists, returns empty Y.Doc
   */
  private async loadFromSnapshot(docId: string): Promise<Y.Doc> {
    const doc = new Y.Doc();
    try {
      const snapshot = await this.prisma.documentSnapshot.findFirst({
        where: { documentId: docId },
        orderBy: { versionNumber: 'desc' },
        select: { state: true },
      });

      if (snapshot) {
        Y.applyUpdate(doc, new Uint8Array(snapshot.state));
        logger.debug('Loaded document snapshot', { docId, size: snapshot.state.length });
      } else {
        logger.debug('No snapshot found, creating empty document', { docId });
      }
    } catch (err) {
      logger.error('Error loading snapshot', { docId, error: err });
      // Return empty doc on error - better than crashing
    }
    return doc;
  }

  /**
   * Evict documents that haven't been accessed recently
   */
  private evictStaleDocs(): void {
    const now = Date.now();
    let evicted = 0;
    for (const [docId, entry] of this.docs.entries()) {
      if (now - entry.lastAccess > this.ttlMs) {
        entry.doc.destroy();
        this.docs.delete(docId);
        evicted++;
      }
    }
    if (evicted > 0) {
      logger.info('Evicted stale Yjs documents', { count: evicted });
    }
  }

  /**
   * Get current number of active documents in memory
   */
  getActiveDocCount(): number {
    return this.docs.size;
  }
}
