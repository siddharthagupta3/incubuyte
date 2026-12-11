import {
  BadRequestError,
  ConflictError,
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

    if (!reservedEvent) {
      const existingEvent = await this.eventRepository.findById(eventId);
      if (!existingEvent) {
        throw new NotFoundError('Event not found');
      }
      if (existingEvent.startTime.getTime() <= now.getTime()) {
        throw new BadRequestError('Cannot book tickets for a past event');
      }
      throw new ConflictError('Not enough seats available');
    }

    const totalPrice = reservedEvent.price * tickets;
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
}
