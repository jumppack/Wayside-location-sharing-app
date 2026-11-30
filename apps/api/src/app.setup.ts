import type { INestApplication } from '@nestjs/common';
import { ApiExceptionFilter } from './common/api-exception.filter.js';

/** Shared by main.ts and the e2e tests, so both run the same app configuration. */
export function configureApp<T extends INestApplication>(app: T): T {
  app.setGlobalPrefix('v1');
  app.useGlobalFilters(new ApiExceptionFilter());
  app.enableShutdownHooks();
  return app;
}
