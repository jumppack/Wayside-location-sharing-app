import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { healthResponseSchema } from '@wayside/shared';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';

// Requires the local infrastructure: `pnpm infra:up`.
describe('GET /v1/health (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = configureApp(moduleRef.createNestApplication());
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
  });

  it('reports every dependency up, with the shared response shape', async () => {
    const res = await request(app.getHttpServer()).get('/v1/health').expect(200);
    const body = healthResponseSchema.parse(res.body);
    expect(body.status).toBe('ok');
    expect(body.dependencies).toEqual({ mongo: 'up', redis: 'up', storage: 'up' });
  });
});
