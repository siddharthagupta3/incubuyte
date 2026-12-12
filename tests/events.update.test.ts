import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { createApp } from '../src/app.js';
import { EventModel } from '../src/models/event.model.js';
import { UserModel } from '../src/models/user.model.js';

describe('PATCH /api/events/:id (Update event, admin only)', () => {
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

  function daysAhead(days: number): Date {
    return new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  }

  async function seedEvent(overrides: Record<string, unknown> = {}) {
    return EventModel.create({
      code: 'CONF-2027',
      title: 'Original Title',
      description: 'Original description',
      venue: 'Bengaluru',
      category: 'tech',
      startTime: daysAhead(10),
      totalSeats: 100,
      availableSeats: 100,
      price: 500,
      ...overrides,
    });
  }

  describe('happy path', () => {
    it('updates allowed event fields as admin and preserves untouched fields', async () => {
      const adminToken = await getToken('admin');
      const event = await seedEvent();
      const newStart = daysAhead(20).toISOString();

      const res = await request(app)
        .patch(`/api/events/${event._id.toString()}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          title: '  Updated Summit  ',
          venue: '  Mumbai  ',
          category: '  CLOUD  ',
          startTime: newStart,
          price: 750,
        });

      expect(res.status).toBe(200);
      expect(res.body.event).toMatchObject({
        id: event._id.toString(),
        code: 'CONF-2027',
        title: 'Updated Summit',
        venue: 'Mumbai',
        category: 'cloud',
        totalSeats: 100,
        availableSeats: 100,
        price: 750,
      });
      expect(new Date(res.body.event.startTime).toISOString()).toBe(newStart);
    });

    it('updates event code to a new unique normalized code', async () => {
      const adminToken = await getToken('admin');
      const event = await seedEvent({ code: 'OLD-CODE' });

      const res = await request(app)
        .patch(`/api/events/${event._id.toString()}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ code: '  new-code  ' });

      expect(res.status).toBe(200);
      expect(res.body.event.code).toBe('NEW-CODE');
    });
  });

  describe('edge cases', () => {
    it('allows updating an event with its own existing code (case-insensitive)', async () => {
      const adminToken = await getToken('admin');
      const event = await seedEvent({ code: 'CONF-2027' });

      const res = await request(app)
        .patch(`/api/events/${event._id.toString()}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          code: 'conf-2027',
          title: 'Renamed Title',
        });

      expect(res.status).toBe(200);
      expect(res.body.event.code).toBe('CONF-2027');
      expect(res.body.event.title).toBe('Renamed Title');
    });

    it('adjusts availableSeats proportionally when totalSeats is updated and rejects shrinking below booked seats', async () => {
      const adminToken = await getToken('admin');
      // 30 seats already booked (totalSeats 100, availableSeats 70)
      const event = await seedEvent({ totalSeats: 100, availableSeats: 70 });

      const validShrink = await request(app)
        .patch(`/api/events/${event._id.toString()}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ totalSeats: 50 });

      expect(validShrink.status).toBe(200);
      expect(validShrink.body.event.totalSeats).toBe(50);
      expect(validShrink.body.event.availableSeats).toBe(20);

      const invalidShrink = await request(app)
        .patch(`/api/events/${event._id.toString()}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ totalSeats: 20 });

      expect(invalidShrink.status).toBe(400);
    });
  });

  describe('error cases (unauthorized, forbidden, not found, conflict, invalid input)', () => {
    it('returns 401 when unauthenticated', async () => {
      const event = await seedEvent();

      const res = await request(app)
        .patch(`/api/events/${event._id.toString()}`)
        .send({ title: 'Updated' });

      expect(res.status).toBe(401);
    });

    it('returns 403 when caller is not an admin', async () => {
      const userToken = await getToken('user');
      const event = await seedEvent();

      const res = await request(app)
        .patch(`/api/events/${event._id.toString()}`)
        .set('Authorization', `Bearer ${userToken}`)
        .send({ title: 'Updated' });

      expect(res.status).toBe(403);
    });

    it('returns 404 when event does not exist', async () => {
      const adminToken = await getToken('admin');
      const missingId = new mongoose.Types.ObjectId().toString();

      const res = await request(app)
        .patch(`/api/events/${missingId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ title: 'Updated' });

      expect(res.status).toBe(404);
      expect(res.body.error).toBeTruthy();
    });

    it('returns 400 when event id format is invalid', async () => {
      const adminToken = await getToken('admin');

      const res = await request(app)
        .patch('/api/events/not-a-valid-id')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ title: 'Updated' });

      expect(res.status).toBe(400);
      expect(res.body.error).toBeTruthy();
    });

    it('returns 409 when updating code to one already used by another event', async () => {
      const adminToken = await getToken('admin');
      await seedEvent({ code: 'EXISTING-CODE' });
      const second = await seedEvent({ code: 'SECOND-CODE' });

      const res = await request(app)
        .patch(`/api/events/${second._id.toString()}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ code: 'existing-code' });

      expect(res.status).toBe(409);
      expect(res.body.error).toBeTruthy();
    });

    it('returns 400 for empty payload or invalid field values', async () => {
      const adminToken = await getToken('admin');
      const event = await seedEvent();

      const emptyRes = await request(app)
        .patch(`/api/events/${event._id.toString()}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({});
      expect(emptyRes.status).toBe(400);

      const blankTitleRes = await request(app)
        .patch(`/api/events/${event._id.toString()}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ title: '   ' });
      expect(blankTitleRes.status).toBe(400);

      const pastDateRes = await request(app)
        .patch(`/api/events/${event._id.toString()}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ startTime: daysAhead(-1).toISOString() });
      expect(pastDateRes.status).toBe(400);

      const negativePriceRes = await request(app)
        .patch(`/api/events/${event._id.toString()}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ price: -50 });
      expect(negativePriceRes.status).toBe(400);
    });
  });
});
