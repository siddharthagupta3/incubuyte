import { Router } from 'express';
import type { createBookingController } from '../controllers/booking.controller.js';
import type { createEventController } from '../controllers/event.controller.js';
import { requireAdmin, requireAuth } from '../middleware/auth.middleware.js';
import type { TokenService } from '../services/token.service.js';

/**
 * Express router mounting /api/events endpoints.
 */
export function createEventRouter(
  eventController: ReturnType<typeof createEventController>,
  tokenService: TokenService,
  bookingController?: ReturnType<typeof createBookingController>
): Router {
  const router = Router();
  const authenticate = requireAuth(tokenService);
  const adminOnly = [authenticate, requireAdmin];

  router.get('/', eventController.listUpcoming);
  router.get('/search', eventController.search);
  router.post('/', ...adminOnly, eventController.create);
  router.patch('/:id', ...adminOnly, eventController.update);
  router.put('/:id', ...adminOnly, eventController.update);
  router.patch('/:id/seats', ...adminOnly, eventController.addSeats);
  router.post('/:id/add-seats', ...adminOnly, eventController.addSeats);
  if (bookingController) {
    router.post('/:id/book', authenticate, bookingController.bookForEvent);
  }
  router.delete('/:id', ...adminOnly, eventController.remove);
  return router;
}
