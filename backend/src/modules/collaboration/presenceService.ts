import { RedisClientType } from 'redis';
import { logger } from '../../config/logger';

export interface PresenceData {
  userId: string;
  name: string;
  avatarUrl?: string;
  color: string;
  cursor?: {
    position: number;
    selection?: { start: number; end: number };
  };
  lastSeen: number;
}

/**
 * Manages user presence (online status, cursors, selections) using Redis
 */
export class PresenceService {
  constructor(private redis: RedisClientType) {}

  /**
   * Update user presence for a document
   */
  async updatePresence(
    docId: string,
    userId: string,
    data: Omit<PresenceData, 'userId' | 'lastSeen'>,
  ): Promise<void> {
    const key = this.presenceKey(docId);
    const presence: PresenceData = {
      ...data,
      userId,
      lastSeen: Date.now(),
    };
    await this.redis.hSet(key, userId, JSON.stringify(presence));
    // Set TTL on the key (sliding expiration)
    await this.redis.expire(key, 120); // 2 minutes
  }

  /**
   * Remove user presence (on disconnect)
   */
  async removePresence(docId: string, userId: string): Promise<void> {
    const key = this.presenceKey(docId);
    await this.redis.hDel(key, userId);
  }

  /**
   * Get all active users for a document
   */
  async getPresences(docId: string): Promise<PresenceData[]> {
    const key = this.presenceKey(docId);
    const data = await this.redis.hGetAll(key);
    const presences: PresenceData[] = [];
    const now = Date.now();

    for (const [userId, json] of Object.entries(data)) {
      try {
        const presence: PresenceData = JSON.parse(json);
        // Filter out stale presences (> 2 minutes old)
        if (now - presence.lastSeen < 120000) {
          presences.push(presence);
        } else {
          // Clean up stale entry
          await this.redis.hDel(key, userId);
        }
      } catch (err) {
        logger.warn('Failed to parse presence data', { userId, error: err });
      }
    }

    return presences;
  }

  /**
   * Clean up stale presences for a document
   */
  async cleanupStalePresences(docId: string): Promise<void> {
    const presences = await this.getPresences(docId);
    // getPresences already filters stale ones, so this is mainly for logging
    logger.debug('Cleaned up stale presences', { docId, activeCount: presences.length });
  }

  private presenceKey(docId: string): string {
    return `presence:doc:${docId}`;
  }
}
