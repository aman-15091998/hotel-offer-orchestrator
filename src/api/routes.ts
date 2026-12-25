import { Router } from 'express';
import { createControllers } from './controllers';
import type { Client } from '@temporalio/client';
import type { RedisClientType } from 'redis';

interface RouteDependencies {
  temporalClient: Client;
  redis: RedisClientType;
}

export function createRoutes(dependencies: RouteDependencies) {
  const router = Router();
  const controllers = createControllers(dependencies);

  router.get('/health/live', controllers.healthLive);
  router.get('/health', controllers.health);

  router.get('/supplierA/health', controllers.supplierAHealth);
  router.get('/supplierB/health', controllers.supplierBHealth);
  router.get('/supplierA/hotels', controllers.supplierAHotels);
  router.get('/supplierB/hotels', controllers.supplierBHotels);

  router.get('/api/hotels', controllers.getHotels);

  return router;
}