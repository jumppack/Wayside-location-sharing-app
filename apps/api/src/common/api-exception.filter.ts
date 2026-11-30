import { type ArgumentsHost, Catch, type ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';
import type { Response } from 'express';
import { ApiException } from './api-exception.js';

/** Every error leaves the API in one shape: `{ error: { code, message, details? } }`. */
@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(ApiExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>();

    if (exception instanceof ApiException) {
      const retryAfter = (exception.details as { retryAfterSec?: number } | undefined)?.retryAfterSec;
      if (retryAfter) res.setHeader('Retry-After', String(retryAfter));
      res.status(exception.getStatus()).json({
        error: { code: exception.code, message: exception.message, ...(exception.details !== undefined && { details: exception.details }) },
      });
      return;
    }

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      res.status(status).json({
        error: { code: status === HttpStatus.NOT_FOUND ? 'NOT_FOUND' : 'HTTP_ERROR', message: exception.message },
      });
      return;
    }

    // Never leak internals to clients (DESIGN.md content rules: no raw exception strings).
    this.logger.error(exception instanceof Error ? exception.stack : String(exception));
    res.status(HttpStatus.INTERNAL_SERVER_ERROR).json({
      error: { code: 'INTERNAL', message: "Something went wrong on our side. Try again." },
    });
  }
}
