import { type CanActivate, createParamDecorator, type ExecutionContext, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { ApiException } from '../common/api-exception.js';
import { type AccessClaims, TokensService } from './tokens.service.js';

type AuthedRequest = Request & { auth?: AccessClaims };

/** Requires `Authorization: Bearer <access token>` and exposes the claims as `@CurrentAuth()`. */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private readonly tokens: TokensService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<AuthedRequest>();
    const header = req.headers.authorization ?? '';
    const [scheme, token] = header.split(' ');
    if (scheme !== 'Bearer' || !token) throw ApiException.unauthorized('UNAUTHORIZED', 'Sign in to continue.');
    req.auth = await this.tokens.verifyAccess(token);
    return true;
  }
}

export const CurrentAuth = createParamDecorator((_: unknown, ctx: ExecutionContext): AccessClaims => {
  const auth = ctx.switchToHttp().getRequest<AuthedRequest>().auth;
  if (!auth) throw ApiException.unauthorized('UNAUTHORIZED', 'Sign in to continue.');
  return auth;
});
