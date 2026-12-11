import { ConflictError } from '../errors/app-error.js';
import { EventModel, type EventDocument } from '../models/event.model.js';
import { isDuplicateKeyError } from './mongo-errors.js';

export interface EventRecord {
  id: string;
  code: string;
  title: string;
  description: string;
  venue: string;
  category: string;
  startTime: Date;
  totalSeats: number;
  availableSeats: number;
  price: number;
}

export interface CreateEventData {
  code: string;
  title: string;
  description: string;
  venue: string;
  category: string;
  startTime: Date;
  totalSeats: number;
  availableSeats: number;
  price: number;
}

export interface EventSearchFilters {
  name?: string;
  venue?: string;
  category?: string;
  startDate?: Date;
  endDate?: Date;
  minPrice?: number;
  maxPrice?: number;
}

export interface UpdateEventData {
  code?: string;
  title?: string;
  description?: string;
  venue?: string;
  category?: string;
  startTime?: Date;
  totalSeats?: number;
  availableSeats?: number;
  price?: number;
}

export interface EventRepository {
  findById(id: string): Promise<EventRecord | null>;
  findByCode(code: string): Promise<EventRecord | null>;
  findUpcoming(now: Date): Promise<EventRecord[]>;
  search(filters: EventSearchFilters): Promise<EventRecord[]>;
  create(data: CreateEventData): Promise<EventRecord>;
  updateById(id: string, data: UpdateEventData): Promise<EventRecord | null>;
  addSeats(id: string, seats: number): Promise<EventRecord | null>;
  reserveSeats(
    id: string,
    tickets: number,
    now: Date
  ): Promise<EventRecord | null>;
  releaseSeats(id: string, tickets: number): Promise<EventRecord | null>;
  deleteById(id: string): Promise<boolean>;
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildRangeQuery<T>(min?: T, max?: T): Record<string, T> | undefined {
  if (min === undefined && max === undefined) {
    return undefined;
  }
  const range: Record<string, T> = {};
  if (min !== undefined) {
    range.$gte = min;
  }
  if (max !== undefined) {
    range.$lte = max;
  }
  return range;
}

function buildSearchQuery(filters: EventSearchFilters): Record<string, unknown> {
  const query: Record<string, unknown> = {};

  if (filters.name) {
    query.title = { $regex: escapeRegex(filters.name), $options: 'i' };
  }
  if (filters.venue) {
    query.venue = { $regex: escapeRegex(filters.venue), $options: 'i' };
  }
  if (filters.category) {
    query.category = {
      $regex: `^${escapeRegex(filters.category)}$`,
      $options: 'i',
    };
  }

  const startTimeRange = buildRangeQuery(filters.startDate, filters.endDate);
  if (startTimeRange) {
    query.startTime = startTimeRange;
  }

  const priceRange = buildRangeQuery(filters.minPrice, filters.maxPrice);
  if (priceRange) {
    query.price = priceRange;
  }

  return query;
}

function toEventRecord(doc: EventDocument): EventRecord {
  return {
    id: doc._id.toString(),
    code: doc.code,
    title: doc.title,
    description: doc.description,
    venue: doc.venue,
    category: doc.category,
    startTime: doc.startTime,
    totalSeats: doc.totalSeats,
    availableSeats: doc.availableSeats,
    price: doc.price,
  };
}

/**
 * Mongoose-backed implementation of EventRepository.
 */
export class MongooseEventRepository implements EventRepository {
  async findById(id: string): Promise<EventRecord | null> {
    const doc = await EventModel.findById(id);
    return doc ? toEventRecord(doc) : null;
  }

  async findByCode(code: string): Promise<EventRecord | null> {
    const doc = await EventModel.findOne({ code });
    return doc ? toEventRecord(doc) : null;
  }

  async findUpcoming(now: Date): Promise<EventRecord[]> {
    const docs = await EventModel.find({ startTime: { $gt: now } }).sort({
      startTime: 1,
    });
    return docs.map(toEventRecord);
  }

  async search(filters: EventSearchFilters): Promise<EventRecord[]> {
    const query = buildSearchQuery(filters);
    const docs = await EventModel.find(query).sort({ startTime: 1 });
    return docs.map(toEventRecord);
  }

  async create(data: CreateEventData): Promise<EventRecord> {
    try {
      const doc = await EventModel.create(data);
      return toEventRecord(doc);
    } catch (error: unknown) {
      if (isDuplicateKeyError(error)) {
        throw new ConflictError('Event code already exists');
      }
      throw error;
    }
  }

  async updateById(
    id: string,
    data: UpdateEventData
  ): Promise<EventRecord | null> {
    try {
      const doc = await EventModel.findByIdAndUpdate(
        id,
        { $set: data },
        { new: true, runValidators: true }
      );
      return doc ? toEventRecord(doc) : null;
    } catch (error: unknown) {
      if (isDuplicateKeyError(error)) {
        throw new ConflictError('Event code already exists');
      }
      throw error;
    }
  }

  async addSeats(id: string, seats: number): Promise<EventRecord | null> {
    const doc = await EventModel.findByIdAndUpdate(
      id,
      { $inc: { totalSeats: seats, availableSeats: seats } },
      { new: true }
    );
    return doc ? toEventRecord(doc) : null;
  }

  async reserveSeats(
    id: string,
    tickets: number,
    now: Date
  ): Promise<EventRecord | null> {
    // Atomic conditional decrement guarantees no overbooking under concurrent requests.
    const doc = await EventModel.findOneAndUpdate(
      {
        _id: id,
        startTime: { $gt: now },
        availableSeats: { $gte: tickets },
      },
      { $inc: { availableSeats: -tickets } },
      { new: true }
    );
    return doc ? toEventRecord(doc) : null;
  }

  async releaseSeats(id: string, tickets: number): Promise<EventRecord | null> {
    const doc = await EventModel.findByIdAndUpdate(
      id,
      { $inc: { availableSeats: tickets } },
      { new: true }
    );
    return doc ? toEventRecord(doc) : null;
  }

  async deleteById(id: string): Promise<boolean> {
    const deleted = await EventModel.findByIdAndDelete(id);
    return deleted !== null;
  }
}
