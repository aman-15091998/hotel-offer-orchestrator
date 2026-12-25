import { NativeConnection, Worker } from '@temporalio/worker';
import { env } from '../config/env';
import { connectRedis, redisClient } from '../redis/client';
import * as activities from './activities';

async function connectWithRetry<T>(
  label: string,
  connect: () => Promise<T>,
  attempts = 10,
): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      return await connect();
    } catch (error) {
      lastError = error;
      console.warn(`[worker] ${label} not ready (attempt ${attempt}/${attempts})`);
      await new Promise((resolve) => setTimeout(resolve, 2_000));
    }
  }
  throw lastError instanceof Error ? lastError : new Error(`${label} connection failed`);
}

async function runWorker(): Promise<void> {
  await connectWithRetry('Redis', connectRedis);
  const connection = await connectWithRetry('Temporal', () =>
    NativeConnection.connect({ address: env.temporalAddress }),
  );

  const worker = await Worker.create({
    connection,
    namespace: env.temporalNamespace,
    taskQueue: env.temporalTaskQueue,
    workflowsPath: require.resolve('./workflows'),
    activities,
  });

  const shutdown = () => {
    console.info('[worker] shutdown requested');
    worker.shutdown();
  };
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);

  console.info(`[worker] polling task queue: ${env.temporalTaskQueue}`);
  try {
    await worker.run();
  } finally {
    await redisClient.quit();
    await connection.close();
  }
}

runWorker().catch((error: unknown) => {
  console.error('[worker] fatal error', error);
  process.exitCode = 1;
});
