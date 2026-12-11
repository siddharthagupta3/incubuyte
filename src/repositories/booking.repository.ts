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
}
