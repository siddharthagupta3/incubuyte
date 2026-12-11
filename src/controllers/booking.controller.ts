import type { Request, Response } from 'express';
import { UnauthorizedError } from '../errors/app-error.js';
import type { BookingService } from '../services/booking.service.js';

function getAuthenticatedUserId(req: Request): string {
  if (!req.user?.sub) {
    throw new UnauthorizedError('Authentication required');
  }
  return req.user.sub;
}

/**
 * HTTP handlers for ticket booking endpoints.
 */
export function createBookingController(bookingService: BookingService) {
  return {
    create: async (req: Request, res: Response): Promise<void> => {
      const booking = await bookingService.bookTickets(
        getAuthenticatedUserId(req),
        req.body ?? {}
      );
      res.status(201).json({ booking });
    },
  };
}
