import type { Request, Response, ErrorRequestHandler, RequestHandler } from 'express';
import type { Client } from '@temporalio/client';
import type { RedisClientType } from 'redis';
import { randomUUID } from 'node:crypto';
import { env } from '../config/env';
import { getMockSupplierHotels } from './mock-supplier-data';
import { getHotelsByPrice } from '../redis/hotel-repository';
import type { HotelWorkflowResult } from '../types/hotel';

interface ControllerDependencies {
  temporalClient: Client;
  redis: RedisClientType;
}

export class HttpError extends Error {
  constructor(
    public readonly statusCode: number,
    message: string,
  ) {
    super(message);
    this.name = 'HttpError';
  }
}

function parsePrice(value: unknown, parameterName: string): number | undefined {
  if (value === undefined) return undefined;

  if (typeof value !== 'string' || value.trim() === '') {
    throw new HttpError(400, `${parameterName} must be a valid non-negative number`);
  }

  const price = Number(value);
  if (!Number.isFinite(price) || price < 0) {
    throw new HttpError(400, `${parameterName} must be a valid non-negative number`);
  }

  return price;
}

function normalizeCity(value: unknown): string {
  if (typeof value !== 'string' || !value.trim()) {
    throw new HttpError(400, 'Query parameter "city" is required');
  }

  return value.trim().toLowerCase();
}

export function createControllers({ temporalClient, redis }: ControllerDependencies) {
  const health: RequestHandler = async (_request, response) => {
    const checkSupplier = async (path: string): Promise<'up' | 'down'> => {
      try {
        const result = await fetch(`http://127.0.0.1:${env.port}${path}`, {
          signal: AbortSignal.timeout(1_500),
        });
        return result.ok ? 'up' : 'down';
      } catch {
        return 'down';
      }
    };

    const [supplierA, supplierB, redisStatus] = await Promise.all([
      checkSupplier('/supplierA/health'),
      checkSupplier('/supplierB/health'),
      redis.ping().then(() => 'up' as const).catch(() => 'down' as const),
    ]);

    const healthy = supplierA === 'up' && supplierB === 'up' && redisStatus === 'up';

    response.status(healthy ? 200 : 503).json({
      status: healthy ? 'ok' : 'degraded',
      suppliers: {
        supplierA: { status: supplierA },
        supplierB: { status: supplierB },
      },
      redis: { status: redisStatus },
    });
  };

  const healthLive: RequestHandler = (_request, response) => {
    response.status(200).json({ status: 'ok' });
  };

  const supplierAHealth: RequestHandler = (_request, response) => {
    response.status(env.supplierAEnabled ? 200 : 503).json({
      supplier: 'Supplier A',
      status: env.supplierAEnabled ? 'up' : 'down',
    });
  };

  const supplierBHealth: RequestHandler = (_request, response) => {
    response.status(env.supplierBEnabled ? 200 : 503).json({
      supplier: 'Supplier B',
      status: env.supplierBEnabled ? 'up' : 'down',
    });
  };

  const supplierAHotels: RequestHandler = (request, response) => {
    if (!env.supplierAEnabled) {
      throw new HttpError(503, 'Supplier A is temporarily unavailable');
    }

    const city = normalizeCity(request.query.city);
    response.json(getMockSupplierHotels('A', city));
  };

  const supplierBHotels: RequestHandler = (request, response) => {
    if (!env.supplierBEnabled) {
      throw new HttpError(503, 'Supplier B is temporarily unavailable');
    }

    const city = normalizeCity(request.query.city);
    response.json(getMockSupplierHotels('B', city));
  };

  const getHotels: RequestHandler = async (request, response) => {
    const city = normalizeCity(request.query.city);
    const minPrice = parsePrice(request.query.minPrice, 'minPrice');
    const maxPrice = parsePrice(request.query.maxPrice, 'maxPrice');

    if (minPrice !== undefined && maxPrice !== undefined && minPrice > maxPrice) {
      throw new HttpError(400, 'minPrice must be less than or equal to maxPrice');
    }

    const workflow = await temporalClient.workflow.start('aggregateHotelOffers', {
      taskQueue: env.temporalTaskQueue,
      workflowId: `hotel-offers-${city}-${randomUUID()}`,
      workflowExecutionTimeout: '2 minutes',
      args: [city],
    });

    try {
      const result = (await workflow.result()) as HotelWorkflowResult;
      if (result.warnings?.length) {
        console.warn(`[api] partial supplier results for city=${city}`, result.warnings);
      }
    } catch (error) {
      console.error(`[api] hotel aggregation workflow failed for city=${city}`, error);
      throw new HttpError(502, 'Unable to retrieve hotel offers from the suppliers');
    }

    // Redis performs the price filtering using its Sorted Set.
    const hotels = await getHotelsByPrice(redis, city, minPrice, maxPrice);
    response.status(200).json(hotels);
  };

  return {
    health,
    healthLive,
    supplierAHealth,
    supplierBHealth,
    supplierAHotels,
    supplierBHotels,
    getHotels,
  };
}

export const notFoundHandler: RequestHandler = (_request, _response, next) => {
  next(new HttpError(404, 'Route not found'));
};

export const errorHandler: ErrorRequestHandler = (error, _request, response, _next) => {
  const statusCode = error instanceof HttpError ? error.statusCode : 500;
  const message = error instanceof Error ? error.message : 'Unexpected server error';

  if (statusCode >= 500) {
    console.error('[api] request failed', error);
  }

  response.status(statusCode).json({
    error: statusCode === 500 ? 'Internal server error' : message,
  });
};
