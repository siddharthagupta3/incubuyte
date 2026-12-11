import type { Request } from 'express';
import { UnauthorizedError } from '../errors/app-error.js';

/**
 * Extracts a string `:id` route parameter safely from an Express request.
 */
export function getParamId(req: Request): string {
  return typeof req.params.id === 'string' ? req.params.id : '';
}

/**
 * Returns the authenticated user's id from `req.user` or throws UnauthorizedError.
 */
export function getAuthenticatedUserId(req: Request): string {
  if (!req.user?.sub) {
    throw new UnauthorizedError('Authentication required');
  }
  return req.user.sub;
}
