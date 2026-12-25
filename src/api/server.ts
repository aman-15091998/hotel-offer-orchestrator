import { Connection, Client } from '@temporalio/client';
import { env } from '../config/env';
import { connectRedis, redisClient } from '../redis/client';
import { createApp } from './app';

async function startServer(): Promise<void> {
  await connectRedis();

  const temporalConnection = await Connection.connect({
    address: env.temporalAddress,
  });

  const temporalClient = new Client({
    connection: temporalConnection,
    namespace: env.temporalNamespace,
  });

  const app = createApp({ temporalClient, redis: redisClient });
  const server = app.listen(env.port, '0.0.0.0', () => {
    console.info(`[api] listening on http://localhost:${env.port}`);
  });

  const shutdown = () => {
    console.info('[api] shutdown requested');
    server.close(() => {
      void Promise.all([redisClient.quit(), temporalConnection.close()]).finally(() => {
        process.exit(0);
      });
    });
  };

  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
}

startServer().catch((error: unknown) => {
  console.error('[api] fatal startup error', error);
  process.exit(1);
});
