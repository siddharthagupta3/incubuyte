import type { Request, Response } from 'express';
import type { BookingService } from '../services/booking.service.js';
import { getAuthenticatedUserId, getParamId } from '../utils/http.js';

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
    bookForEvent: async (req: Request, res: Response): Promise<void> => {
      const booking = await bookingService.bookTickets(
        getAuthenticatedUserId(req),
        {
          eventId: getParamId(req),
          tickets: (req.body as { tickets?: unknown } | undefined)?.tickets,
        }
      );
      res.status(201).json({ booking });
    },
    myBookings: async (req: Request, res: Response): Promise<void> => {
      const bookings = await bookingService.getMyBookings(
        getAuthenticatedUserId(req)
      );
      res.status(200).json({ bookings });
    },
    cancel: async (req: Request, res: Response): Promise<void> => {
      const booking = await bookingService.cancelBooking(
        getAuthenticatedUserId(req),
        getParamId(req)
      );
      res.status(200).json({ booking });
    },
  };
}
