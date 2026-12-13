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
  router.get('/', eventController.listUpcoming);
  router.get('/search', eventController.search);
  router.post('/', requireAuth(tokenService), requireAdmin, eventController.create);
  router.patch(
    '/:id',
    requireAuth(tokenService),
    requireAdmin,
    eventController.update
  );
  router.put(
    '/:id',
    requireAuth(tokenService),
    requireAdmin,
    eventController.update
  );
  router.patch(
    '/:id/seats',
    requireAuth(tokenService),
    requireAdmin,
    eventController.addSeats
  );
  router.post(
    '/:id/add-seats',
    requireAuth(tokenService),
    requireAdmin,
    eventController.addSeats
  );
  if (bookingController) {
    router.post(
      '/:id/book',
      requireAuth(tokenService),
      bookingController.bookForEvent
    );
  }
  router.delete(
    '/:id',
    requireAuth(tokenService),
    requireAdmin,
    eventController.remove
  );
  return router;
}
