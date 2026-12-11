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

export interface EventRepository {
  findByCode(code: string): Promise<EventRecord | null>;
  findUpcoming(now: Date): Promise<EventRecord[]>;
  search(filters: EventSearchFilters): Promise<EventRecord[]>;
  create(data: CreateEventData): Promise<EventRecord>;
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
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

    if (filters.startDate || filters.endDate) {
      const startTimeRange: Record<string, Date> = {};
      if (filters.startDate) {
        startTimeRange.$gte = filters.startDate;
      }
      if (filters.endDate) {
        startTimeRange.$lte = filters.endDate;
      }
      query.startTime = startTimeRange;
    }

    if (filters.minPrice !== undefined || filters.maxPrice !== undefined) {
      const priceRange: Record<string, number> = {};
      if (filters.minPrice !== undefined) {
        priceRange.$gte = filters.minPrice;
      }
      if (filters.maxPrice !== undefined) {
        priceRange.$lte = filters.maxPrice;
      }
      query.price = priceRange;
    }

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
}
