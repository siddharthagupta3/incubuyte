import { ConflictError } from '../errors/app-error.js';
import { EventModel, type EventDocument } from '../models/event.model.js';
import { isDuplicateKeyError } from './mongo-errors.js';

export interface EventRecord {
  id: string;
  code: string;
  title: string;
  description: string;
  venue: string;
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
  startTime: Date;
  totalSeats: number;
  availableSeats: number;
  price: number;
}

export interface EventRepository {
  findByCode(code: string): Promise<EventRecord | null>;
  create(data: CreateEventData): Promise<EventRecord>;
}

function toEventRecord(doc: EventDocument): EventRecord {
  return {
    id: doc._id.toString(),
    code: doc.code,
    title: doc.title,
    description: doc.description,
    venue: doc.venue,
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
