import { Router } from 'express';
import type { createEventController } from '../controllers/event.controller.js';
import { requireAdmin, requireAuth } from '../middleware/auth.middleware.js';
import type { TokenService } from '../services/token.service.js';

/**
 * Express router mounting /api/events endpoints.
 */
export function createEventRouter(
  eventController: ReturnType<typeof createEventController>,
  tokenService: TokenService
): Router {
  const router = Router();
  router.post('/', requireAuth(tokenService), requireAdmin, eventController.create);
  return router;
}
