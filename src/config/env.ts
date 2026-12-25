import 'dotenv/config';

function readBoolean(value: string | undefined, fallback: boolean): boolean {
  if (value === undefined) return fallback;
  return value.toLowerCase() === 'true';
}

function readPositiveInteger(value: string | undefined, fallback: number): number {
  if (!value) return fallback;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error(`Expected a positive integer, received: ${value}`);
  }
  return parsed;
}

export const env = {
  nodeEnv: process.env.NODE_ENV ?? 'development',
  port: readPositiveInteger(process.env.PORT, 3000),
  temporalAddress: process.env.TEMPORAL_ADDRESS ?? 'localhost:7233',
  temporalNamespace: process.env.TEMPORAL_NAMESPACE ?? 'default',
  temporalTaskQueue: process.env.TEMPORAL_TASK_QUEUE ?? 'hotel-offer-task-queue',
  redisUrl: process.env.REDIS_URL ?? 'redis://localhost:6379',
  supplierBaseUrl: (process.env.SUPPLIER_BASE_URL ?? 'http://localhost:3000').replace(/\/$/, ''),
  supplierAEnabled: readBoolean(process.env.SUPPLIER_A_ENABLED, true),
  supplierBEnabled: readBoolean(process.env.SUPPLIER_B_ENABLED, true),
  redisCacheTtlSeconds: readPositiveInteger(process.env.REDIS_CACHE_TTL_SECONDS, 3600),
};
