import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { createApp } from '../src/app.js';
import { BookingModel } from '../src/models/booking.model.js';
import { EventModel } from '../src/models/event.model.js';
import { UserModel } from '../src/models/user.model.js';

describe('POST /api/bookings/:id/cancel (Cancel booking)', () => {
  let mongoServer: MongoMemoryServer;
  let previousOtpEnabled: string | undefined;
  const app = createApp();

  beforeAll(async () => {
    previousOtpEnabled = process.env.OTP_ENABLED;
    process.env.OTP_ENABLED = 'false';
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri());
  }, 60000);

  afterAll(async () => {
    if (previousOtpEnabled === undefined) {
      delete process.env.OTP_ENABLED;
    } else {
      process.env.OTP_ENABLED = previousOtpEnabled;
    }
    await mongoose.disconnect();
    await mongoServer.stop();
  });

  beforeEach(async () => {
    const collections = await mongoose.connection.db!.collections();
    for (const collection of collections) {
      await collection.deleteMany({});
    }
  });

  async function createAuthenticatedUser(
    email: string,
    role: 'user' | 'admin' = 'user'
  ) {
    const password = 'password123';
    const passwordHash = await bcrypt.hash(password, 10);
    const user = await UserModel.create({
      name: email.split('@')[0],
      email,
      passwordHash,
      role,
    });

    const loginRes = await request(app)
      .post('/api/auth/login')
      .send({ email, password });

    return {
      token: loginRes.body.token as string,
      userId: user._id.toString(),
    };
  }

  function offsetDays(days: number): Date {
    return new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  }

  async function seedEvent(overrides: Record<string, unknown> = {}) {
    return EventModel.create({
      code: `EVT-${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
      title: 'Cancellable Event',
      venue: 'Bengaluru',
      category: 'tech',
      startTime: offsetDays(7),
      totalSeats: 20,
      availableSeats: 20,
      price: 400,
      ...overrides,
    });
  }

  describe('happy path', () => {
    it('cancels a confirmed booking before event start and returns tickets to availableSeats', async () => {
      const owner = await createAuthenticatedUser('owner@example.com');
      const event = await seedEvent({ totalSeats: 20, availableSeats: 20 });

      const bookRes = await request(app)
        .post('/api/bookings')
        .set('Authorization', `Bearer ${owner.token}`)
        .send({ eventId: event._id.toString(), tickets: 4 });
      expect(bookRes.status).toBe(201);

      const bookingId = bookRes.body.booking.id as string;

      const cancelRes = await request(app)
        .post(`/api/bookings/${bookingId}/cancel`)
        .set('Authorization', `Bearer ${owner.token}`);

      expect(cancelRes.status).toBe(200);
      expect(cancelRes.body.booking).toMatchObject({
        id: bookingId,
        userId: owner.userId,
        eventId: event._id.toString(),
        tickets: 4,
        status: 'cancelled',
      });

      const updatedBooking = await BookingModel.findById(bookingId);
      expect(updatedBooking?.status).toBe('cancelled');

      const updatedEvent = await EventModel.findById(event._id);
      expect(updatedEvent?.availableSeats).toBe(20);
      expect(updatedEvent?.totalSeats).toBe(20);
    });
  });

  describe('edge cases', () => {
    it('cannot cancel the same booking twice and does not double-return seats', async () => {
      const owner = await createAuthenticatedUser('owner@example.com');
      const event = await seedEvent({ totalSeats: 10, availableSeats: 10 });

      const bookRes = await request(app)
        .post('/api/bookings')
        .set('Authorization', `Bearer ${owner.token}`)
        .send({ eventId: event._id.toString(), tickets: 3 });
      const bookingId = bookRes.body.booking.id as string;

      const firstCancel = await request(app)
        .post(`/api/bookings/${bookingId}/cancel`)
        .set('Authorization', `Bearer ${owner.token}`);
      expect(firstCancel.status).toBe(200);

      const secondCancel = await request(app)
        .post(`/api/bookings/${bookingId}/cancel`)
        .set('Authorization', `Bearer ${owner.token}`);
      expect(secondCancel.status).toBe(409);
      expect(secondCancel.body.error).toBeTruthy();

      const updatedEvent = await EventModel.findById(event._id);
      expect(updatedEvent?.availableSeats).toBe(10);
    });

    it('prevents double-refund of seats when two cancel requests arrive concurrently', async () => {
      const owner = await createAuthenticatedUser('owner@example.com');
      const event = await seedEvent({ totalSeats: 10, availableSeats: 10 });

      const bookRes = await request(app)
        .post('/api/bookings')
        .set('Authorization', `Bearer ${owner.token}`)
        .send({ eventId: event._id.toString(), tickets: 4 });
      const bookingId = bookRes.body.booking.id as string;

      const [r1, r2] = await Promise.all([
        request(app)
          .post(`/api/bookings/${bookingId}/cancel`)
          .set('Authorization', `Bearer ${owner.token}`),
        request(app)
          .post(`/api/bookings/${bookingId}/cancel`)
          .set('Authorization', `Bearer ${owner.token}`),
      ]);

      const statuses = [r1.status, r2.status].sort();
      expect(statuses).toEqual([200, 409]);

      const updatedEvent = await EventModel.findById(event._id);
      expect(updatedEvent?.availableSeats).toBe(10);
    });
  });

  describe('error cases (unauthorized, forbidden, past event, invalid id, not found)', () => {
    it('returns 401 when unauthenticated', async () => {
      const owner = await createAuthenticatedUser('owner@example.com');
      const event = await seedEvent();
      const booking = await BookingModel.create({
        userId: owner.userId,
        eventId: event._id,
        tickets: 2,
        totalPrice: 800,
        bookingDate: new Date(),
        status: 'confirmed',
      });

      const res = await request(app).post(
        `/api/bookings/${booking._id.toString()}/cancel`
      );

      expect(res.status).toBe(401);
      expect(res.body.error).toBeTruthy();
    });

    it('returns 403 when another user (even an admin) tries to cancel someone else booking', async () => {
      const owner = await createAuthenticatedUser('owner@example.com', 'user');
      const otherUser = await createAuthenticatedUser('other@example.com', 'user');
      const adminUser = await createAuthenticatedUser('admin@example.com', 'admin');
      const event = await seedEvent({ totalSeats: 10, availableSeats: 8 });

      const booking = await BookingModel.create({
        userId: owner.userId,
        eventId: event._id,
        tickets: 2,
        totalPrice: 800,
        bookingDate: new Date(),
        status: 'confirmed',
      });

      const otherRes = await request(app)
        .post(`/api/bookings/${booking._id.toString()}/cancel`)
        .set('Authorization', `Bearer ${otherUser.token}`);
      expect(otherRes.status).toBe(403);

      const adminRes = await request(app)
        .post(`/api/bookings/${booking._id.toString()}/cancel`)
        .set('Authorization', `Bearer ${adminUser.token}`);
      expect(adminRes.status).toBe(403);

      const unchangedBooking = await BookingModel.findById(booking._id);
      expect(unchangedBooking?.status).toBe('confirmed');
      const unchangedEvent = await EventModel.findById(event._id);
      expect(unchangedEvent?.availableSeats).toBe(8);
    });

    it('returns 400 when trying to cancel after the event has already started', async () => {
      const owner = await createAuthenticatedUser('owner@example.com');
      const startedEvent = await seedEvent({
        startTime: offsetDays(-1),
        totalSeats: 10,
        availableSeats: 7,
      });
      const booking = await BookingModel.create({
        userId: owner.userId,
        eventId: startedEvent._id,
        tickets: 3,
        totalPrice: 1200,
        bookingDate: offsetDays(-3),
        status: 'confirmed',
      });

      const res = await request(app)
        .post(`/api/bookings/${booking._id.toString()}/cancel`)
        .set('Authorization', `Bearer ${owner.token}`);

      expect(res.status).toBe(400);
      expect(res.body.error).toBeTruthy();

      const unchangedBooking = await BookingModel.findById(booking._id);
      expect(unchangedBooking?.status).toBe('confirmed');
      const unchangedEvent = await EventModel.findById(startedEvent._id);
      expect(unchangedEvent?.availableSeats).toBe(7);
    });

    it('returns 400 for invalid booking id and 404 when booking does not exist', async () => {
      const owner = await createAuthenticatedUser('owner@example.com');

      const invalidIdRes = await request(app)
        .post('/api/bookings/not-valid-id/cancel')
        .set('Authorization', `Bearer ${owner.token}`);
      expect(invalidIdRes.status).toBe(400);

      const missingId = new mongoose.Types.ObjectId().toString();
      const notFoundRes = await request(app)
        .post(`/api/bookings/${missingId}/cancel`)
        .set('Authorization', `Bearer ${owner.token}`);
      expect(notFoundRes.status).toBe(404);
    });
  });
});
