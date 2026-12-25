import express from 'express';
import type { Client } from '@temporalio/client';
import type { RedisClientType } from 'redis';


export function createApp() {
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


  return app;
}
