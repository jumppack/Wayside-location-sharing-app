import { HttpException, HttpStatus } from '@nestjs/common';
import type { AuthErrorCode } from '@wayside/shared';

export type ErrorCode = AuthErrorCode | 'NOT_FOUND' | 'INTERNAL';

/**
 * An error with a stable, machine-readable code. The exception filter turns
 * it into `{ error: { code, message, details? } }` (DESIGN.md §10.5).
 */
export class ApiException extends HttpException {
  constructor(
    readonly code: ErrorCode,
    message: string,
    status: HttpStatus,
    readonly details?: unknown,
  ) {
    super(message, status);
  }

  static badRequest(code: ErrorCode, message: string, details?: unknown) {
    return new ApiException(code, message, HttpStatus.BAD_REQUEST, details);
  }
  static unauthorized(code: ErrorCode, message: string) {
    return new ApiException(code, message, HttpStatus.UNAUTHORIZED);
  }
  static forbidden(code: ErrorCode, message: string, details?: unknown) {
    return new ApiException(code, message, HttpStatus.FORBIDDEN, details);
  }
  static conflict(code: ErrorCode, message: string) {
    return new ApiException(code, message, HttpStatus.CONFLICT);
  }
  static tooMany(message: string, retryAfterSec: number) {
    return new ApiException('RATE_LIMITED', message, HttpStatus.TOO_MANY_REQUESTS, { retryAfterSec });
  }
}
