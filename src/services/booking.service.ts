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

const OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;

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
    const eventId = typeof input.eventId === 'string' ? input.eventId : '';
    if (!OBJECT_ID_REGEX.test(eventId)) {
      throw new BadRequestError('Invalid event id');
    }

    if (
      typeof input.tickets !== 'number' ||
      !Number.isInteger(input.tickets) ||
      input.tickets < 1
    ) {
      throw new BadRequestError('tickets must be a whole number of at least 1');
    }

    const now = new Date();
    const reservedEvent = await this.eventRepository.reserveSeats(
      eventId,
      input.tickets,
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

    const totalPrice = reservedEvent.price * input.tickets;
    const booking = await this.bookingRepository.create({
      userId,
      eventId,
      tickets: input.tickets,
      totalPrice,
      bookingDate: now,
      status: 'confirmed',
    });

    return toPublicBooking(booking);
  }
}
