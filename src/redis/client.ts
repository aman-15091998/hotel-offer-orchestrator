import { createClient } from 'redis';
import { env } from '../config/env';

export const redisClient = createClient({ url: env.redisUrl, RESP: 2 });

redisClient.on('error', (error: Error) => {
  console.error('[redis] client error', error);
});

export async function connectRedis(): Promise<void> {
  if (!redisClient.isOpen) {
    await redisClient.connect();
  }
}
