import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { createApp } from '../src/app.js';
import { BookingModel } from '../src/models/booking.model.js';
import { EventModel } from '../src/models/event.model.js';
import { UserModel } from '../src/models/user.model.js';

describe('GET /api/bookings/me (My bookings)', () => {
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

  async function createAuthenticatedUser(email: string) {
    const password = 'password123';
    const passwordHash = await bcrypt.hash(password, 10);
    const user = await UserModel.create({
      name: email.split('@')[0],
      email,
      passwordHash,
      role: 'user',
    });

    const loginRes = await request(app)
      .post('/api/auth/login')
      .send({ email, password });

    return {
      token: loginRes.body.token as string,
      userId: user._id.toString(),
    };
  }

  async function seedEvent(code: string, price = 300) {
    return EventModel.create({
      code,
      title: `Event ${code}`,
      venue: 'Bengaluru',
      category: 'tech',
      startTime: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      totalSeats: 50,
      availableSeats: 50,
      price,
    });
  }

  describe('happy path', () => {
    it('returns only the logged-in user bookings', async () => {
      const alice = await createAuthenticatedUser('alice@example.com');
      const bob = await createAuthenticatedUser('bob@example.com');
      const eventA = await seedEvent('EVT-A', 200);
      const eventB = await seedEvent('EVT-B', 500);

      await request(app)
        .post('/api/bookings')
        .set('Authorization', `Bearer ${alice.token}`)
        .send({ eventId: eventA._id.toString(), tickets: 2 });

      await request(app)
        .post('/api/bookings')
        .set('Authorization', `Bearer ${bob.token}`)
        .send({ eventId: eventB._id.toString(), tickets: 3 });

      const res = await request(app)
        .get('/api/bookings/me')
        .set('Authorization', `Bearer ${alice.token}`);

      expect(res.status).toBe(200);
      expect(Array.isArray(res.body.bookings)).toBe(true);
      expect(res.body.bookings).toHaveLength(1);
      expect(res.body.bookings[0]).toMatchObject({
        userId: alice.userId,
        eventId: eventA._id.toString(),
        tickets: 2,
        totalPrice: 400,
        status: 'confirmed',
      });
      expect(res.body.bookings[0].id).toBeTruthy();
      expect(Number.isNaN(Date.parse(res.body.bookings[0].bookingDate))).toBe(false);
    });
  });

  describe('edge cases', () => {
    it('returns an empty array when the logged-in user has no bookings', async () => {
      const alice = await createAuthenticatedUser('alice@example.com');
      const bob = await createAuthenticatedUser('bob@example.com');
      const event = await seedEvent('EVT-ONLY-BOB');

      await request(app)
        .post('/api/bookings')
        .set('Authorization', `Bearer ${bob.token}`)
        .send({ eventId: event._id.toString(), tickets: 1 });

      const res = await request(app)
        .get('/api/bookings/me')
        .set('Authorization', `Bearer ${alice.token}`);

      expect(res.status).toBe(200);
      expect(res.body.bookings).toEqual([]);
    });

    it('includes both confirmed and cancelled bookings belonging to the user', async () => {
      const alice = await createAuthenticatedUser('alice@example.com');
      const event = await seedEvent('EVT-MIX', 150);

      await BookingModel.create([
        {
          userId: alice.userId,
          eventId: event._id,
          tickets: 1,
          totalPrice: 150,
          bookingDate: new Date(),
          status: 'confirmed',
        },
        {
          userId: alice.userId,
          eventId: event._id,
          tickets: 2,
          totalPrice: 300,
          bookingDate: new Date(),
          status: 'cancelled',
        },
      ]);

      const res = await request(app)
        .get('/api/bookings/me')
        .set('Authorization', `Bearer ${alice.token}`);

      expect(res.status).toBe(200);
      expect(res.body.bookings).toHaveLength(2);
      const statuses = res.body.bookings.map(
        (b: { status: string }) => b.status
      );
      expect(statuses).toContain('confirmed');
      expect(statuses).toContain('cancelled');
    });
  });

  describe('error cases (unauthorized)', () => {
    it('returns 401 when unauthenticated', async () => {
      const res = await request(app).get('/api/bookings/me');

      expect(res.status).toBe(401);
      expect(res.body.error).toBeTruthy();
    });
  });
});
