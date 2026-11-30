import { Inject, Injectable } from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import type { HealthResponse } from '@wayside/shared';
import type { Redis } from 'ioredis';
import type { Connection } from 'mongoose';
import { REDIS } from '../infra/redis.module.js';
import { StorageService } from '../infra/storage.service.js';

const PING_TIMEOUT_MS = 2000;
const startedAt = Date.now();

type Status = HealthResponse['dependencies']['mongo'];

async function probe(check: () => Promise<unknown>): Promise<Status> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('timeout')), PING_TIMEOUT_MS);
  });
  try {
    await Promise.race([check(), timeout]);
    return 'up';
  } catch {
    return 'down';
  } finally {
    clearTimeout(timer);
  }
}

@Injectable()
export class HealthService {
  constructor(
    @InjectConnection() private readonly mongo: Connection,
    @Inject(REDIS) private readonly redis: Redis,
    private readonly storage: StorageService,
  ) {}

  async check(): Promise<HealthResponse> {
    const [mongo, redis, storage] = await Promise.all([
      probe(async () => {
        if (!this.mongo.db) throw new Error('not connected');
        await this.mongo.db.admin().ping();
      }),
      probe(() => this.redis.ping()),
      probe(() => this.storage.ping()),
    ]);
    const dependencies = { mongo, redis, storage };
    return {
      status: Object.values(dependencies).every((s) => s === 'up') ? 'ok' : 'degraded',
      version: process.env.npm_package_version ?? '0.0.0',
      uptimeSec: Math.round((Date.now() - startedAt) / 1000),
      dependencies,
    };
  }
}
