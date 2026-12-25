import { env } from '../config/env';
import { connectRedis, redisClient } from '../redis/client';
import { createApp } from './app';

async function startServer(): Promise<void> {
  await connectRedis();

  const app = createApp();
  const server = app.listen(env.port, '0.0.0.0', () => {
    console.info(`[api] listening on http://localhost:${env.port}`);
  });
}

startServer().catch((error: unknown) => {
  console.error('[api] fatal startup error', error);
  process.exit(1);
});
