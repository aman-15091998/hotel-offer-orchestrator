import express from 'express';
import type { Client } from '@temporalio/client';
import type { RedisClientType } from 'redis';
import { createRoutes } from './routes';
import { errorHandler, notFoundHandler } from './controllers';

interface AppDependencies {
  temporalClient: Client;
  redis: RedisClientType;
}

export function createApp(dependencies: AppDependencies) {
  const app = express();

  app.use(express.json());

  // Log each completed HTTP request.
  app.use((request, response, next) => {
    const startedAt = Date.now();

    response.on('finish', () => {
      console.info(
        `[http] ${request.method} ${request.originalUrl} ${response.statusCode} ${Date.now() - startedAt}ms`,
      );
    });

    next();
  });

  app.use(createRoutes(dependencies));
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
