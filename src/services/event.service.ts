import {
  BadRequestError,
  ConflictError,
  NotFoundError,
} from '../errors/app-error.js';
import type {
  EventRecord,
  EventRepository,
  EventSearchFilters,
  UpdateEventData,
} from '../repositories/event.repository.js';

const OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;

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

export interface UpdateEventInput {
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

function trimOptional(raw: unknown): string | undefined {
  if (typeof raw !== 'string') {
    return undefined;
  }
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : undefined;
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

function parseFutureDate(raw: unknown): Date {
  const startTime =
    typeof raw === 'string' || raw instanceof Date ? new Date(raw) : new Date(NaN);
  if (Number.isNaN(startTime.getTime()) || startTime.getTime() <= Date.now()) {
    throw new BadRequestError('Start time must be a valid future date');
  }
  return startTime;
}

function assertValidEventId(id: string): void {
  if (!OBJECT_ID_REGEX.test(id)) {
    throw new BadRequestError('Invalid event id');
  }
}

/**
 * Application service encapsulating event management rules.
 */
export class EventService {
  constructor(private readonly eventRepository: EventRepository) {}

  async createEvent(input: CreateEventInput): Promise<PublicEvent> {
    const code = trimOptional(input.code)?.toUpperCase() ?? '';
    const title = trimOptional(input.title) ?? '';
    const venue = trimOptional(input.venue) ?? '';
    const description = trimOptional(input.description) ?? '';
    const category = trimOptional(input.category)?.toLowerCase() ?? 'general';

    if (!code || !title || !venue) {
      throw new BadRequestError('Code, title, and venue are required');
    }

    const startTime = parseFutureDate(input.startTime);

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

    const filters: EventSearchFilters = {
      name: trimOptional(input.name),
      venue: trimOptional(input.venue),
      category: trimOptional(input.category)?.toLowerCase(),
      startDate,
      endDate,
      minPrice,
      maxPrice,
    };

    const events = await this.eventRepository.search(filters);
    return events.map(toPublicEvent);
  }

  async updateEvent(id: string, input: UpdateEventInput): Promise<PublicEvent> {
    assertValidEventId(id);

    const updateData: UpdateEventData = {};

    if (input.code !== undefined) {
      const code = trimOptional(input.code)?.toUpperCase();
      if (!code) {
        throw new BadRequestError('Event code cannot be blank');
      }
      updateData.code = code;
    }

    if (input.title !== undefined) {
      const title = trimOptional(input.title);
      if (!title) {
        throw new BadRequestError('Title cannot be blank');
      }
      updateData.title = title;
    }

    if (input.venue !== undefined) {
      const venue = trimOptional(input.venue);
      if (!venue) {
        throw new BadRequestError('Venue cannot be blank');
      }
      updateData.venue = venue;
    }

    if (input.description !== undefined) {
      if (typeof input.description !== 'string') {
        throw new BadRequestError('Description must be a string');
      }
      updateData.description = input.description.trim();
    }

    if (input.category !== undefined) {
      const category = trimOptional(input.category)?.toLowerCase();
      if (!category) {
        throw new BadRequestError('Category cannot be blank');
      }
      updateData.category = category;
    }

    if (input.startTime !== undefined) {
      updateData.startTime = parseFutureDate(input.startTime);
    }

    if (input.totalSeats !== undefined) {
      if (
        typeof input.totalSeats !== 'number' ||
        !Number.isInteger(input.totalSeats) ||
        input.totalSeats < 1
      ) {
        throw new BadRequestError('totalSeats must be an integer of at least 1');
      }
      updateData.totalSeats = input.totalSeats;
    }

    if (input.price !== undefined) {
      if (
        typeof input.price !== 'number' ||
        !Number.isFinite(input.price) ||
        input.price < 0
      ) {
        throw new BadRequestError('price must be a non-negative number');
      }
      updateData.price = input.price;
    }

    if (Object.keys(updateData).length === 0) {
      throw new BadRequestError('At least one field is required to update');
    }

    const existing = await this.eventRepository.findById(id);
    if (!existing) {
      throw new NotFoundError('Event not found');
    }

    if (updateData.code && updateData.code !== existing.code) {
      const conflict = await this.eventRepository.findByCode(updateData.code);
      if (conflict && conflict.id !== existing.id) {
        throw new ConflictError('Event code already exists');
      }
    }

    if (updateData.totalSeats !== undefined) {
      const bookedSeats = existing.totalSeats - existing.availableSeats;
      if (updateData.totalSeats < bookedSeats) {
        throw new BadRequestError(
          'totalSeats cannot be less than already booked seats'
        );
      }
      updateData.availableSeats = updateData.totalSeats - bookedSeats;
    }

    const updated = await this.eventRepository.updateById(id, updateData);
    if (!updated) {
      throw new NotFoundError('Event not found');
    }

    return toPublicEvent(updated);
  }

  async deleteEvent(id: string): Promise<void> {
    assertValidEventId(id);
    const deleted = await this.eventRepository.deleteById(id);
    if (!deleted) {
      throw new NotFoundError('Event not found');
    }
  }
}
