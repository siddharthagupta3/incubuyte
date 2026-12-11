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
import {
  assertValidObjectId,
  parseNonNegativeNumber,
  parsePositiveInteger,
  requireNonBlankString,
  trimOptional,
} from '../utils/validation.js';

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

function parseOptionalPrice(raw: unknown, fieldName: string): number | undefined {
  if (raw === undefined || raw === '') {
    return undefined;
  }
  const value = typeof raw === 'number' ? raw : Number(raw);
  return parseNonNegativeNumber(value, fieldName);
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

function buildEventUpdateData(input: UpdateEventInput): UpdateEventData {
  const updateData: UpdateEventData = {};

  if (input.code !== undefined) {
    updateData.code = requireNonBlankString(input.code, 'Event code').toUpperCase();
  }
  if (input.title !== undefined) {
    updateData.title = requireNonBlankString(input.title, 'Title');
  }
  if (input.venue !== undefined) {
    updateData.venue = requireNonBlankString(input.venue, 'Venue');
  }
  if (input.description !== undefined) {
    if (typeof input.description !== 'string') {
      throw new BadRequestError('Description must be a string');
    }
    updateData.description = input.description.trim();
  }
  if (input.category !== undefined) {
    updateData.category = requireNonBlankString(
      input.category,
      'Category'
    ).toLowerCase();
  }
  if (input.startTime !== undefined) {
    updateData.startTime = parseFutureDate(input.startTime);
  }
  if (input.totalSeats !== undefined) {
    updateData.totalSeats = parsePositiveInteger(input.totalSeats, 'totalSeats');
  }
  if (input.price !== undefined) {
    updateData.price = parseNonNegativeNumber(input.price, 'price');
  }

  if (Object.keys(updateData).length === 0) {
    throw new BadRequestError('At least one field is required to update');
  }

  return updateData;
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
    const totalSeats = parsePositiveInteger(input.totalSeats, 'totalSeats');
    const price = parseNonNegativeNumber(input.price, 'price');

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
      totalSeats,
      availableSeats: totalSeats,
      price,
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
    assertValidObjectId(id, 'event');
    const updateData = buildEventUpdateData(input);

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

  async addSeats(id: string, seatsInput: unknown): Promise<PublicEvent> {
    assertValidObjectId(id, 'event');
    const seats = parsePositiveInteger(seatsInput, 'seats');
    const updated = await this.eventRepository.addSeats(id, seats);
    if (!updated) {
      throw new NotFoundError('Event not found');
    }
    return toPublicEvent(updated);
  }

  async deleteEvent(id: string): Promise<void> {
    assertValidObjectId(id, 'event');
    const deleted = await this.eventRepository.deleteById(id);
    if (!deleted) {
      throw new NotFoundError('Event not found');
    }
  }
}
