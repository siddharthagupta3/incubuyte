import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { createApp } from '../src/app.js';
import { EventModel } from '../src/models/event.model.js';
import { UserModel } from '../src/models/user.model.js';

describe('PATCH /api/events/:id/seats (Add seats, admin only)', () => {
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

  async function getToken(role: 'user' | 'admin'): Promise<string> {
    const email = `${role}@example.com`;
    const password = 'password123';
    const passwordHash = await bcrypt.hash(password, 10);
    await UserModel.create({
      name: role === 'admin' ? 'Admin' : 'User',
      email,
      passwordHash,
      role,
    });

    const res = await request(app)
      .post('/api/auth/login')
      .send({ email, password });

    return res.body.token;
  }

  async function seedEvent(totalSeats = 100, availableSeats = 40) {
    return EventModel.create({
      code: 'SEAT-2027',
      title: 'Expandable Event',
      venue: 'Bengaluru',
      category: 'tech',
      startTime: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      totalSeats,
      availableSeats,
      price: 300,
    });
  }

  describe('happy path', () => {
    it('increases both totalSeats and availableSeats as admin', async () => {
      const adminToken = await getToken('admin');
      const event = await seedEvent(100, 40);

      const res = await request(app)
        .patch(`/api/events/${event._id.toString()}/seats`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ seats: 25 });

      expect(res.status).toBe(200);
      expect(res.body.event).toMatchObject({
        id: event._id.toString(),
        totalSeats: 125,
        availableSeats: 65,
      });

      const updated = await EventModel.findById(event._id);
      expect(updated?.totalSeats).toBe(125);
      expect(updated?.availableSeats).toBe(65);
    });
  });

  describe('edge cases', () => {
    it('allows adding a single seat (minimum boundary of 1)', async () => {
      const adminToken = await getToken('admin');
      const event = await seedEvent(10, 0);

      const res = await request(app)
        .patch(`/api/events/${event._id.toString()}/seats`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ seats: 1 });

      expect(res.status).toBe(200);
      expect(res.body.event.totalSeats).toBe(11);
      expect(res.body.event.availableSeats).toBe(1);
    });
  });

  describe('error cases (unauthorized, forbidden, invalid input, not found)', () => {
    it('returns 401 when unauthenticated', async () => {
      const event = await seedEvent();

      const res = await request(app)
        .patch(`/api/events/${event._id.toString()}/seats`)
        .send({ seats: 10 });

      expect(res.status).toBe(401);
    });

    it('returns 403 when caller is not an admin', async () => {
      const userToken = await getToken('user');
      const event = await seedEvent();

      const res = await request(app)
        .patch(`/api/events/${event._id.toString()}/seats`)
        .set('Authorization', `Bearer ${userToken}`)
        .send({ seats: 10 });

      expect(res.status).toBe(403);
    });

    it('returns 400 when seats is not a positive whole number and leaves seats unchanged', async () => {
      const adminToken = await getToken('admin');
      const event = await seedEvent(50, 20);

      for (const invalidSeats of [0, -5, 2.5, '10', undefined]) {
        const res = await request(app)
          .patch(`/api/events/${event._id.toString()}/seats`)
          .set('Authorization', `Bearer ${adminToken}`)
          .send({ seats: invalidSeats });

        expect(res.status).toBe(400);
        expect(res.body.error).toBeTruthy();
      }

      const unchanged = await EventModel.findById(event._id);
      expect(unchanged?.totalSeats).toBe(50);
      expect(unchanged?.availableSeats).toBe(20);
    });

    it('returns 400 for invalid event id and 404 when event does not exist', async () => {
      const adminToken = await getToken('admin');

      const invalidIdRes = await request(app)
        .patch('/api/events/not-valid-id/seats')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ seats: 10 });
      expect(invalidIdRes.status).toBe(400);

      const missingId = new mongoose.Types.ObjectId().toString();
      const notFoundRes = await request(app)
        .patch(`/api/events/${missingId}/seats`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ seats: 10 });
      expect(notFoundRes.status).toBe(404);
    });
  });
});
