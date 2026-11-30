import { type PipeTransform } from '@nestjs/common';
import type { ZodType } from 'zod';
import { ApiException } from './api-exception.js';

/**
 * Validates and normalizes a request body with a schema from
 * `@wayside/shared`, so the API and the app check input the same way.
 *
 *   @Body(new ZodValidationPipe(loginRequestSchema)) body: LoginRequest
 */
export class ZodValidationPipe<T> implements PipeTransform<unknown, T> {
  constructor(private readonly schema: ZodType<T>) {}

  transform(value: unknown): T {
    const result = this.schema.safeParse(value);
    if (result.success) return result.data;
    const fields = result.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message }));
    throw ApiException.badRequest('VALIDATION_FAILED', fields[0]?.message ?? 'Check the highlighted fields', { fields });
  }
}
