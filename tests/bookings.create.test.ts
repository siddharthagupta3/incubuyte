import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { createApp } from '../src/app.js';
import { EventModel } from '../src/models/event.model.js';
import { UserModel } from '../src/models/user.model.js';

describe('POST /api/bookings (Book tickets)', () => {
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
    email = 'user@example.com',
    role: 'user' | 'admin' = 'user'
  ): Promise<{ token: string; userId: string }> {
    const password = 'password123';
    const passwordHash = await bcrypt.hash(password, 10);
    const user = await UserModel.create({
      name: role === 'admin' ? 'Admin' : 'Test User',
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

  function daysAhead(days: number): Date {
    return new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  }

  async function seedEvent(overrides: Record<string, unknown> = {}) {
    return EventModel.create({
      code: `EVT-${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
      title: 'Concert Night',
      venue: 'Bengaluru',
      category: 'music',
      startTime: daysAhead(7),
      totalSeats: 10,
      availableSeats: 10,
      price: 500,
      ...overrides,
    });
  }

  describe('happy path', () => {
    it('books tickets, stores total price and booking details, and decrements availableSeats', async () => {
      const { token, userId } = await createAuthenticatedUser();
      const event = await seedEvent({
        totalSeats: 10,
        availableSeats: 10,
        price: 500,
      });

      const res = await request(app)
        .post('/api/bookings')
        .set('Authorization', `Bearer ${token}`)
        .send({ eventId: event._id.toString(), tickets: 3 });

      expect(res.status).toBe(201);
      expect(res.body.booking).toMatchObject({
        userId,
        eventId: event._id.toString(),
        tickets: 3,
        totalPrice: 1500,
        status: 'confirmed',
      });
      expect(res.body.booking.id).toBeTruthy();
      expect(Number.isNaN(Date.parse(res.body.booking.bookingDate))).toBe(false);

      const updatedEvent = await EventModel.findById(event._id);
      expect(updatedEvent?.availableSeats).toBe(7);
      expect(updatedEvent?.totalSeats).toBe(10);
    });
  });

  describe('edge cases', () => {
    it('preserves the booking totalPrice even if event price changes later', async () => {
      const { token: userToken } = await createAuthenticatedUser('buyer@example.com', 'user');
      const { token: adminToken } = await createAuthenticatedUser('admin@example.com', 'admin');
      const event = await seedEvent({ price: 250, totalSeats: 10, availableSeats: 10 });

      const bookingRes = await request(app)
        .post('/api/bookings')
        .set('Authorization', `Bearer ${userToken}`)
        .send({ eventId: event._id.toString(), tickets: 2 });

      expect(bookingRes.status).toBe(201);
      expect(bookingRes.body.booking.totalPrice).toBe(500);

      const updateRes = await request(app)
        .patch(`/api/events/${event._id.toString()}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ price: 999 });
      expect(updateRes.status).toBe(200);

      const stored = await mongoose.connection
        .collection('bookings')
        .findOne({ _id: new mongoose.Types.ObjectId(bookingRes.body.booking.id) });
      expect(stored?.totalPrice).toBe(500);
    });

    it('allows booking exact remaining seats and free events (price 0)', async () => {
      const { token } = await createAuthenticatedUser();
      const event = await seedEvent({ totalSeats: 4, availableSeats: 4, price: 0 });

      const res = await request(app)
        .post('/api/bookings')
        .set('Authorization', `Bearer ${token}`)
        .send({ eventId: event._id.toString(), tickets: 4 });

      expect(res.status).toBe(201);
      expect(res.body.booking.totalPrice).toBe(0);

      const updatedEvent = await EventModel.findById(event._id);
      expect(updatedEvent?.availableSeats).toBe(0);
    });

    it('prevents overbooking when concurrent requests compete for limited seats', async () => {
      const event = await seedEvent({ totalSeats: 5, availableSeats: 5, price: 100 });
      const users = await Promise.all([
        createAuthenticatedUser('u1@example.com'),
        createAuthenticatedUser('u2@example.com'),
        createAuthenticatedUser('u3@example.com'),
        createAuthenticatedUser('u4@example.com'),
      ]);

      // 4 concurrent requests each trying to book 2 tickets (8 requested for 5 seats)
      const responses = await Promise.all(
        users.map(({ token }) =>
          request(app)
            .post('/api/bookings')
            .set('Authorization', `Bearer ${token}`)
            .send({ eventId: event._id.toString(), tickets: 2 })
        )
      );

      const succeeded = responses.filter((r) => r.status === 201);
      const conflicted = responses.filter((r) => r.status === 409);

      expect(succeeded).toHaveLength(2);
      expect(conflicted).toHaveLength(2);

      const updatedEvent = await EventModel.findById(event._id);
      expect(updatedEvent?.availableSeats).toBe(1);
    });
  });

  describe('error cases (unauthorized, invalid input, past event, insufficient seats, not found)', () => {
    it('returns 401 when unauthenticated', async () => {
      const event = await seedEvent();

      const res = await request(app)
        .post('/api/bookings')
        .send({ eventId: event._id.toString(), tickets: 1 });

      expect(res.status).toBe(401);
    });

    it('returns 400 when tickets is not a whole number >= 1 and leaves seats unchanged', async () => {
      const { token } = await createAuthenticatedUser();
      const event = await seedEvent({ totalSeats: 10, availableSeats: 10 });

      for (const invalidTickets of [0, -2, 1.5, '2', null, undefined]) {
        const res = await request(app)
          .post('/api/bookings')
          .set('Authorization', `Bearer ${token}`)
          .send({ eventId: event._id.toString(), tickets: invalidTickets });

        expect(res.status).toBe(400);
        expect(res.body.error).toBeTruthy();
      }

      const unchanged = await EventModel.findById(event._id);
      expect(unchanged?.availableSeats).toBe(10);
    });

    it('returns 409 when requesting more tickets than availableSeats and leaves seats unchanged', async () => {
      const { token } = await createAuthenticatedUser();
      const event = await seedEvent({ totalSeats: 10, availableSeats: 3 });

      const res = await request(app)
        .post('/api/bookings')
        .set('Authorization', `Bearer ${token}`)
        .send({ eventId: event._id.toString(), tickets: 4 });

      expect(res.status).toBe(409);
      expect(res.body.error).toBeTruthy();

      const unchanged = await EventModel.findById(event._id);
      expect(unchanged?.availableSeats).toBe(3);
    });

    it('returns 400 when trying to book a past event and leaves seats unchanged', async () => {
      const { token } = await createAuthenticatedUser();
      const pastEvent = await seedEvent({
        startTime: daysAhead(-1),
        totalSeats: 10,
        availableSeats: 10,
      });

      const res = await request(app)
        .post('/api/bookings')
        .set('Authorization', `Bearer ${token}`)
        .send({ eventId: pastEvent._id.toString(), tickets: 2 });

      expect(res.status).toBe(400);
      expect(res.body.error).toBeTruthy();

      const unchanged = await EventModel.findById(pastEvent._id);
      expect(unchanged?.availableSeats).toBe(10);
    });

    it('returns 400 for invalid eventId and 404 when event does not exist', async () => {
      const { token } = await createAuthenticatedUser();

      const invalidIdRes = await request(app)
        .post('/api/bookings')
        .set('Authorization', `Bearer ${token}`)
        .send({ eventId: 'not-a-valid-id', tickets: 1 });
      expect(invalidIdRes.status).toBe(400);

      const missingId = new mongoose.Types.ObjectId().toString();
      const notFoundRes = await request(app)
        .post('/api/bookings')
        .set('Authorization', `Bearer ${token}`)
        .send({ eventId: missingId, tickets: 1 });
      expect(notFoundRes.status).toBe(404);
    });
  });
});
