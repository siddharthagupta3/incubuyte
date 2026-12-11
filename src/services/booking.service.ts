import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from '../errors/app-error.js';
import type {
  BookingRecord,
  BookingRepository,
  BookingStatus,
} from '../repositories/booking.repository.js';
import type { EventRepository } from '../repositories/event.repository.js';
import {
  assertValidObjectId,
  parsePositiveInteger,
} from '../utils/validation.js';

export interface BookTicketsInput {
  eventId?: unknown;
  tickets?: unknown;
}

export interface PublicBooking {
  id: string;
  userId: string;
  eventId: string;
  tickets: number;
  totalPrice: number;
  bookingDate: string;
  status: BookingStatus;
}

function toPublicBooking(booking: BookingRecord): PublicBooking {
  return {
    id: booking.id,
    userId: booking.userId,
    eventId: booking.eventId,
    tickets: booking.tickets,
    totalPrice: booking.totalPrice,
    bookingDate: booking.bookingDate.toISOString(),
    status: booking.status,
  };
}

/**
 * Application service encapsulating ticket booking rules.
 */
export class BookingService {
  constructor(
    private readonly bookingRepository: BookingRepository,
    private readonly eventRepository: EventRepository
  ) {}

  async bookTickets(
    userId: string,
    input: BookTicketsInput
  ): Promise<PublicBooking> {
    const eventId = assertValidObjectId(input.eventId, 'event');
    const tickets = parsePositiveInteger(input.tickets, 'tickets');

    const now = new Date();
    const reservedEvent = await this.eventRepository.reserveSeats(
      eventId,
      tickets,
      now
    );

    const targetEvent =
      reservedEvent ?? (await this.throwReservationFailure(eventId, now));

    const totalPrice = targetEvent.price * tickets;
    const booking = await this.bookingRepository.create({
      userId,
      eventId,
      tickets,
      totalPrice,
      bookingDate: now,
      status: 'confirmed',
    });

    return toPublicBooking(booking);
  }

  async getMyBookings(userId: string): Promise<PublicBooking[]> {
    const bookings = await this.bookingRepository.findByUserId(userId);
    return bookings.map(toPublicBooking);
  }

  async cancelBooking(
    userId: string,
    bookingIdInput: string
  ): Promise<PublicBooking> {
    const bookingId = assertValidObjectId(bookingIdInput, 'booking');
    const existingBooking = await this.findBookingOrThrow(bookingId);

    if (existingBooking.userId !== userId) {
      throw new ForbiddenError('Only the booking owner can cancel this booking');
    }

    if (existingBooking.status === 'cancelled') {
      throw new ConflictError('Booking is already cancelled');
    }

    await this.assertEventHasNotStarted(existingBooking.eventId);

    const cancelled =
      await this.bookingRepository.markCancelledIfConfirmed(bookingId);
    if (!cancelled) {
      throw new ConflictError('Booking is already cancelled');
    }

    await this.eventRepository.releaseSeats(
      existingBooking.eventId,
      cancelled.tickets
    );

    return toPublicBooking(cancelled);
  }

  private async throwReservationFailure(
    eventId: string,
    now: Date
  ): Promise<never> {
    const existingEvent = await this.eventRepository.findById(eventId);
    if (!existingEvent) {
      throw new NotFoundError('Event not found');
    }
    if (existingEvent.startTime.getTime() <= now.getTime()) {
      throw new BadRequestError('Cannot book tickets for a past event');
    }
    throw new ConflictError('Not enough seats available');
  }

  private async findBookingOrThrow(bookingId: string): Promise<BookingRecord> {
    const booking = await this.bookingRepository.findById(bookingId);
    if (!booking) {
      throw new NotFoundError('Booking not found');
    }
    return booking;
  }

  private async assertEventHasNotStarted(eventId: string): Promise<void> {
    const event = await this.eventRepository.findById(eventId);
    if (!event) {
      throw new NotFoundError('Event not found');
    }
    if (event.startTime.getTime() <= Date.now()) {
      throw new BadRequestError('Cannot cancel booking after event has started');
    }
  }
}
