import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { createApp } from '../src/app.js';
import { EventModel } from '../src/models/event.model.js';
import { UserModel } from '../src/models/user.model.js';

describe('Incubyte PDF specification routes (/api/events/:id PUT, add-seats, book)', () => {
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

  async function createAuth(role: 'user' | 'admin', email = `${role}@example.com`) {
    const password = 'password123';
    const passwordHash = await bcrypt.hash(password, 10);
    const user = await UserModel.create({
      name: role === 'admin' ? 'Admin' : 'Test User',
      email,
      passwordHash,
      role,
    });
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email, password });
    return { token: res.body.token as string, userId: user._id.toString() };
  }

  async function seedEvent(overrides: Record<string, unknown> = {}) {
    return EventModel.create({
      code: 'PDF-EVT-1',
      title: 'PDF Spec Concert',
      description: 'Live concert',
      venue: 'Main Hall',
      category: 'concert',
      startTime: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      totalSeats: 100,
      availableSeats: 40,
      price: 50,
      ...overrides,
    });
  }

  describe('PUT /api/events/:id', () => {
    it('updates event details as admin and keeps untouched fields intact', async () => {
      const { token } = await createAuth('admin');
      const event = await seedEvent();

      const res = await request(app)
        .put(`/api/events/${event._id.toString()}`)
        .set('Authorization', `Bearer ${token}`)
        .send({ title: 'Updated PDF Concert', price: 75 });

      expect(res.status).toBe(200);
      expect(res.body.event).toMatchObject({
        id: event._id.toString(),
        code: 'PDF-EVT-1',
        title: 'Updated PDF Concert',
        price: 75,
      });
    });

    it('rejects non-admin callers with 403 and unauthenticated callers with 401', async () => {
      const { token } = await createAuth('user');
      const event = await seedEvent();

      const unauth = await request(app)
        .put(`/api/events/${event._id.toString()}`)
        .send({ title: 'Nope' });
      expect(unauth.status).toBe(401);

      const forbidden = await request(app)
        .put(`/api/events/${event._id.toString()}`)
        .set('Authorization', `Bearer ${token}`)
        .send({ title: 'Nope' });
      expect(forbidden.status).toBe(403);
    });
  });

  describe('POST /api/events/:id/add-seats', () => {
    it('adds seats as admin and updates totalSeats and availableSeats', async () => {
      const { token } = await createAuth('admin');
      const event = await seedEvent({ totalSeats: 100, availableSeats: 40 });

      const res = await request(app)
        .post(`/api/events/${event._id.toString()}/add-seats`)
        .set('Authorization', `Bearer ${token}`)
        .send({ seats: 50 });

      expect(res.status).toBe(200);
      expect(res.body.event.totalSeats).toBe(150);
      expect(res.body.event.availableSeats).toBe(90);
    });

    it('returns 403 for non-admin and 400 for invalid seat counts', async () => {
      const { token: userToken } = await createAuth('user');
      const { token: adminToken } = await createAuth('admin');
      const event = await seedEvent();

      const forbidden = await request(app)
        .post(`/api/events/${event._id.toString()}/add-seats`)
        .set('Authorization', `Bearer ${userToken}`)
        .send({ seats: 10 });
      expect(forbidden.status).toBe(403);

      const invalid = await request(app)
        .post(`/api/events/${event._id.toString()}/add-seats`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ seats: 0 });
      expect(invalid.status).toBe(400);
    });
  });

  describe('POST /api/events/:id/book', () => {
    it('books tickets using event id in route param and calculates totalPrice', async () => {
      const { token, userId } = await createAuth('user');
      const event = await seedEvent({ totalSeats: 100, availableSeats: 20, price: 60 });

      const res = await request(app)
        .post(`/api/events/${event._id.toString()}/book`)
        .set('Authorization', `Bearer ${token}`)
        .send({ tickets: 3 });

      expect(res.status).toBe(201);
      expect(res.body.booking).toMatchObject({
        userId,
        eventId: event._id.toString(),
        tickets: 3,
        totalPrice: 180,
        status: 'confirmed',
      });

      const updated = await EventModel.findById(event._id);
      expect(updated?.availableSeats).toBe(17);
    });

    it('rejects unauthenticated, past events, and over-capacity bookings', async () => {
      const { token } = await createAuth('user');
      const upcoming = await seedEvent({ availableSeats: 2 });
      const past = await seedEvent({
        code: 'PAST-1',
        startTime: new Date(Date.now() - 60 * 60 * 1000),
      });

      const unauth = await request(app)
        .post(`/api/events/${upcoming._id.toString()}/book`)
        .send({ tickets: 1 });
      expect(unauth.status).toBe(401);

      const tooMany = await request(app)
        .post(`/api/events/${upcoming._id.toString()}/book`)
        .set('Authorization', `Bearer ${token}`)
        .send({ tickets: 5 });
      expect(tooMany.status).toBe(409);

      const pastRes = await request(app)
        .post(`/api/events/${past._id.toString()}/book`)
        .set('Authorization', `Bearer ${token}`)
        .send({ tickets: 1 });
      expect(pastRes.status).toBe(400);
    });
  });
});
