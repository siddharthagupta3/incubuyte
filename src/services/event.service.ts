import { BadRequestError, ConflictError } from '../errors/app-error.js';
import type {
  EventRecord,
  EventRepository,
  EventSearchFilters,
} from '../repositories/event.repository.js';

export interface CreateEventInput {
  code?: unknown;
  title?: unknown;
  description?: unknown;
  venue?: unknown;
  category?: unknown;
  startTime?: unknown;
  totalSeats?: unknown;
  price?: unknown;
}

export interface SearchEventsInput {
  name?: unknown;
  venue?: unknown;
  category?: unknown;
  startDate?: unknown;
  endDate?: unknown;
  minPrice?: unknown;
  maxPrice?: unknown;
}

export interface PublicEvent {
  id: string;
  code: string;
  title: string;
  description: string;
  venue: string;
  category: string;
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
    category: event.category,
    startTime: event.startTime.toISOString(),
    totalSeats: event.totalSeats,
    availableSeats: event.availableSeats,
    price: event.price,
  };
}

function parseOptionalPrice(raw: unknown, fieldName: string): number | undefined {
  if (raw === undefined || raw === '') {
    return undefined;
  }
  const value = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isFinite(value) || value < 0) {
    throw new BadRequestError(`${fieldName} must be a non-negative number`);
  }
  return value;
}

function parseOptionalDate(raw: unknown, fieldName: string): Date | undefined {
  if (raw === undefined || raw === '') {
    return undefined;
  }
  if (typeof raw !== 'string') {
    throw new BadRequestError(`${fieldName} must be a valid date`);
  }
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) {
    throw new BadRequestError(`${fieldName} must be a valid date`);
  }
  return date;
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
    const category =
      typeof input.category === 'string' && input.category.trim()
        ? input.category.trim().toLowerCase()
        : 'general';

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
      category,
      startTime,
      totalSeats: input.totalSeats,
      availableSeats: input.totalSeats,
      price: input.price,
    });

    return toPublicEvent(created);
  }

  async listUpcomingEvents(): Promise<PublicEvent[]> {
    const events = await this.eventRepository.findUpcoming(new Date());
    return events.map(toPublicEvent);
  }

  async searchEvents(input: SearchEventsInput): Promise<PublicEvent[]> {
    const minPrice = parseOptionalPrice(input.minPrice, 'minPrice');
    const maxPrice = parseOptionalPrice(input.maxPrice, 'maxPrice');
    if (minPrice !== undefined && maxPrice !== undefined && minPrice > maxPrice) {
      throw new BadRequestError('minPrice cannot exceed maxPrice');
    }

    const startDate = parseOptionalDate(input.startDate, 'startDate');
    const endDate = parseOptionalDate(input.endDate, 'endDate');
    if (startDate && endDate && startDate.getTime() > endDate.getTime()) {
      throw new BadRequestError('startDate cannot be after endDate');
    }

    const filters: EventSearchFilters = {};
    if (typeof input.name === 'string' && input.name.trim()) {
      filters.name = input.name.trim();
    }
    if (typeof input.venue === 'string' && input.venue.trim()) {
      filters.venue = input.venue.trim();
    }
    if (typeof input.category === 'string' && input.category.trim()) {
      filters.category = input.category.trim().toLowerCase();
    }
    if (startDate) {
      filters.startDate = startDate;
    }
    if (endDate) {
      filters.endDate = endDate;
    }
    if (minPrice !== undefined) {
      filters.minPrice = minPrice;
    }
    if (maxPrice !== undefined) {
      filters.maxPrice = maxPrice;
    }

    const events = await this.eventRepository.search(filters);
    return events.map(toPublicEvent);
  }
}
