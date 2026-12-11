import { BadRequestError, ConflictError } from '../errors/app-error.js';
import type { EventRecord, EventRepository } from '../repositories/event.repository.js';

export interface CreateEventInput {
  code?: unknown;
  title?: unknown;
  description?: unknown;
  venue?: unknown;
  startTime?: unknown;
  totalSeats?: unknown;
  price?: unknown;
}

export interface PublicEvent {
  id: string;
  code: string;
  title: string;
  description: string;
  venue: string;
  startTime: string;
  totalSeats: number;
  availableSeats: number;
  price: number;
}

function toPublicEvent(event: EventRecord): PublicEvent {
  return {
    id: event.id,
    code: event.code,
    title: event.title,
    description: event.description,
    venue: event.venue,
    startTime: event.startTime.toISOString(),
    totalSeats: event.totalSeats,
    availableSeats: event.availableSeats,
    price: event.price,
  };
}

/**
 * Application service encapsulating event management rules.
 */
export class EventService {
  constructor(private readonly eventRepository: EventRepository) {}

  async createEvent(input: CreateEventInput): Promise<PublicEvent> {
    const code =
      typeof input.code === 'string' ? input.code.trim().toUpperCase() : '';
    const title = typeof input.title === 'string' ? input.title.trim() : '';
    const venue = typeof input.venue === 'string' ? input.venue.trim() : '';
    const description =
      typeof input.description === 'string' ? input.description.trim() : '';

    if (!code || !title || !venue) {
      throw new BadRequestError('Code, title, and venue are required');
    }

    const startTime =
      typeof input.startTime === 'string' || input.startTime instanceof Date
        ? new Date(input.startTime)
        : new Date(NaN);
    if (Number.isNaN(startTime.getTime()) || startTime.getTime() <= Date.now()) {
      throw new BadRequestError('Start time must be a valid future date');
    }

    if (
      typeof input.totalSeats !== 'number' ||
      !Number.isInteger(input.totalSeats) ||
      input.totalSeats < 1
    ) {
      throw new BadRequestError('totalSeats must be an integer of at least 1');
    }

    if (
      typeof input.price !== 'number' ||
      !Number.isFinite(input.price) ||
      input.price < 0
    ) {
      throw new BadRequestError('price must be a non-negative number');
    }

    const existing = await this.eventRepository.findByCode(code);
    if (existing) {
      throw new ConflictError('Event code already exists');
    }

    const created = await this.eventRepository.create({
      code,
      title,
      description,
      venue,
      startTime,
      totalSeats: input.totalSeats,
      availableSeats: input.totalSeats,
      price: input.price,
    });

    return toPublicEvent(created);
  }
}
