import { Router } from 'express';
import type { createBookingController } from '../controllers/booking.controller.js';
import { requireAuth } from '../middleware/auth.middleware.js';
import type { TokenService } from '../services/token.service.js';

/**
 * Express router mounting /api/bookings endpoints.
 */
export function createBookingRouter(
  bookingController: ReturnType<typeof createBookingController>,
  tokenService: TokenService
): Router {
  const router = Router();
  router.get('/me', requireAuth(tokenService), bookingController.myBookings);
  router.post('/', requireAuth(tokenService), bookingController.create);
  router.post('/:id/cancel', requireAuth(tokenService), bookingController.cancel);
  return router;
}
