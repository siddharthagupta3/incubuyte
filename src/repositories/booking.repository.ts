import { BookingModel, type BookingDocument } from '../models/booking.model.js';

export type BookingStatus = 'confirmed' | 'cancelled';

export interface BookingRecord {
  id: string;
  userId: string;
  eventId: string;
  tickets: number;
  totalPrice: number;
  bookingDate: Date;
  status: BookingStatus;
}

export interface CreateBookingData {
  userId: string;
  eventId: string;
  tickets: number;
  totalPrice: number;
  bookingDate: Date;
  status: BookingStatus;
}

export interface BookingRepository {
  create(data: CreateBookingData): Promise<BookingRecord>;
  findById(id: string): Promise<BookingRecord | null>;
  findByUserId(userId: string): Promise<BookingRecord[]>;
  markCancelledIfConfirmed(id: string): Promise<BookingRecord | null>;
}

function toBookingRecord(doc: BookingDocument): BookingRecord {
  return {
    id: doc._id.toString(),
    userId: doc.userId.toString(),
    eventId: doc.eventId.toString(),
    tickets: doc.tickets,
    totalPrice: doc.totalPrice,
    bookingDate: doc.bookingDate,
    status: doc.status as BookingStatus,
  };
}

/**
 * Mongoose-backed implementation of BookingRepository.
 */
export class MongooseBookingRepository implements BookingRepository {
  async create(data: CreateBookingData): Promise<BookingRecord> {
    const doc = await BookingModel.create(data);
    return toBookingRecord(doc);
  }

  async findById(id: string): Promise<BookingRecord | null> {
    const doc = await BookingModel.findById(id);
    return doc ? toBookingRecord(doc) : null;
  }

  async findByUserId(userId: string): Promise<BookingRecord[]> {
    const docs = await BookingModel.find({ userId }).sort({ bookingDate: -1 });
    return docs.map(toBookingRecord);
  }

  async markCancelledIfConfirmed(id: string): Promise<BookingRecord | null> {
    // Atomic status transition prevents concurrent double-cancellations and double seat refunds.
    const doc = await BookingModel.findOneAndUpdate(
      { _id: id, status: 'confirmed' },
      { $set: { status: 'cancelled' } },
      { new: true }
    );
    return doc ? toBookingRecord(doc) : null;
  }
}
