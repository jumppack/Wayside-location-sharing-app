import { HealthService } from './health.service.js';
import type { StorageService } from '../infra/storage.service.js';
import type { Redis } from 'ioredis';
import type { Connection } from 'mongoose';

const mongoUp = { db: { admin: () => ({ ping: async () => ({ ok: 1 }) }) } } as unknown as Connection;
const mongoDisconnected = { db: undefined } as unknown as Connection;
const redisUp = { ping: async () => 'PONG' } as unknown as Redis;
const redisDown = { ping: async () => { throw new Error('ECONNREFUSED'); } } as unknown as Redis;
const storageUp = { ping: async () => undefined } as unknown as StorageService;
const storageHangs = { ping: () => new Promise(() => {}) } as unknown as StorageService;

describe('HealthService', () => {
  it('reports ok when every dependency answers', async () => {
    const result = await new HealthService(mongoUp, redisUp, storageUp).check();
    expect(result.status).toBe('ok');
    expect(result.dependencies).toEqual({ mongo: 'up', redis: 'up', storage: 'up' });
  });

  it('reports degraded and names the failing dependency', async () => {
    const result = await new HealthService(mongoDisconnected, redisDown, storageUp).check();
    expect(result.status).toBe('degraded');
    expect(result.dependencies).toEqual({ mongo: 'down', redis: 'down', storage: 'up' });
  });

  it('treats a dependency that never answers as down instead of hanging', async () => {
    vi.useFakeTimers();
    const pending = new HealthService(mongoUp, redisUp, storageHangs).check();
    await vi.advanceTimersByTimeAsync(2500);
    const result = await pending;
    vi.useRealTimers();
    expect(result.dependencies.storage).toBe('down');
  });
});
