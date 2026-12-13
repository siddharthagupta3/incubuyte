import type { Request, Response } from 'express';
import type { BookingService } from '../services/booking.service.js';
import { getAuthenticatedUserId, getParamId } from '../utils/http.js';

/**
 * HTTP handlers for ticket booking endpoints.
 */
export function createBookingController(bookingService: BookingService) {
  async function createFromInput(
    req: Request,
    res: Response,
    input: { eventId?: unknown; tickets?: unknown }
  ): Promise<void> {
    const booking = await bookingService.bookTickets(
      getAuthenticatedUserId(req),
      input
    );
    res.status(201).json({ booking });
  }

  return {
    create: async (req: Request, res: Response): Promise<void> => {
      await createFromInput(req, res, req.body ?? {});
    },
    bookForEvent: async (req: Request, res: Response): Promise<void> => {
      await createFromInput(req, res, {
        eventId: getParamId(req),
        tickets: (req.body as { tickets?: unknown } | undefined)?.tickets,
      });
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
