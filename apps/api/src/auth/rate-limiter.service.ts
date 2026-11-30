import { Inject, Injectable } from '@nestjs/common';
import type { Redis } from 'ioredis';
import { ApiException } from '../common/api-exception.js';
import { REDIS } from '../infra/redis.module.js';

/**
 * Fixed-window rate limiting in Redis, so limits hold across API instances
 * (NFR-4, NFR-8). Keys look like `rl:login:ip:127.0.0.1`.
 */
@Injectable()
export class RateLimiterService {
  constructor(@Inject(REDIS) private readonly redis: Redis) {}

  async hit(key: string, limit: number, windowSec: number): Promise<void> {
    const redisKey = `rl:${key}`;
    const [[, count], [, ttl]] = (await this.redis
      .multi()
      .incr(redisKey)
      .ttl(redisKey)
      .exec()) as [[null, number], [null, number]];
    if (ttl < 0) await this.redis.expire(redisKey, windowSec);
    if (count > limit) {
      throw ApiException.tooMany('Too many attempts. Wait a moment and try again.', ttl > 0 ? ttl : windowSec);
    }
  }
}
