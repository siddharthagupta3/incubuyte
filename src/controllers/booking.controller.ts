import type { Request, Response } from 'express';
import type { BookingService } from '../services/booking.service.js';

/**
 * HTTP handlers for ticket booking endpoints.
 */
export function createBookingController(bookingService: BookingService) {
  return {
    create: async (req: Request, res: Response): Promise<void> => {
      const userId = req.user!.sub;
      const booking = await bookingService.bookTickets(userId, req.body ?? {});
      res.status(201).json({ booking });
    },
  };
}
