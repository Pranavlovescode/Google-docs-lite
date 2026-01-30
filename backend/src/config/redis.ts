import { createClient, RedisClientType } from 'redis';
import { config } from './env';
import { logger } from './logger';

let pubClient: RedisClientType | null = null;
let subClient: RedisClientType | null = null;

export async function getRedisPubClient(): Promise<RedisClientType> {
  if (!pubClient) {
    pubClient = createClient({ url: config.redis.url });
    pubClient.on('error', (err) => logger.error('Redis pub client error', { error: err }));
    await pubClient.connect();
    logger.info('Redis pub client connected');
  }
  return pubClient;
}

export async function getRedisSubClient(): Promise<RedisClientType> {
  if (!subClient) {
    subClient = createClient({ url: config.redis.url });
    subClient.on('error', (err) => logger.error('Redis sub client error', { error: err }));
    await subClient.connect();
    logger.info('Redis sub client connected');
  }
  return subClient;
}

export async function closeRedisClients(): Promise<void> {
  if (pubClient) {
    await pubClient.quit();
    pubClient = null;
  }
  if (subClient) {
    await subClient.quit();
    subClient = null;
  }
}
