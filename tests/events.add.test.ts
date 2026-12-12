import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { createApp } from '../src/app.js';
import { UserModel } from '../src/models/user.model.js';

describe('POST /api/events (Add event with unique code)', () => {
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

  function futureDateIso(daysAhead = 7): string {
    return new Date(Date.now() + daysAhead * 24 * 60 * 60 * 1000).toISOString();
  }

  describe('happy path', () => {
    it('creates an event as admin and sets availableSeats equal to totalSeats', async () => {
      const adminToken = await getToken('admin');
      const startTime = futureDateIso(10);

      const res = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          code: 'CONF-2027',
          title: 'Tech Summit 2027',
          description: 'Annual engineering summit',
          venue: 'Bengaluru Convention Center',
          startTime,
          totalSeats: 100,
          price: 499,
        });

      expect(res.status).toBe(201);
      expect(res.body.event).toMatchObject({
        code: 'CONF-2027',
        title: 'Tech Summit 2027',
        description: 'Annual engineering summit',
        venue: 'Bengaluru Convention Center',
        totalSeats: 100,
        availableSeats: 100,
        price: 499,
      });
      expect(res.body.event.id).toBeTruthy();
      expect(new Date(res.body.event.startTime).toISOString()).toBe(startTime);
    });
  });

  describe('edge cases', () => {
    it('normalizes event code to uppercase and trims text fields', async () => {
      const adminToken = await getToken('admin');

      const res = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          code: '  summit-01  ',
          title: '  Cloud Conf  ',
          venue: '  Mumbai  ',
          startTime: futureDateIso(5),
          totalSeats: 1,
          price: 0,
        });

      expect(res.status).toBe(201);
      expect(res.body.event.code).toBe('SUMMIT-01');
      expect(res.body.event.title).toBe('Cloud Conf');
      expect(res.body.event.venue).toBe('Mumbai');
      expect(res.body.event.totalSeats).toBe(1);
      expect(res.body.event.availableSeats).toBe(1);
      expect(res.body.event.price).toBe(0);
    });

    it('returns 409 when creating an event with a duplicate code (case-insensitive)', async () => {
      const adminToken = await getToken('admin');

      await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          code: 'CONF-2027',
          title: 'First Event',
          venue: 'Delhi',
          startTime: futureDateIso(5),
          totalSeats: 50,
          price: 200,
        });

      const res = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          code: 'conf-2027',
          title: 'Duplicate Event',
          venue: 'Pune',
          startTime: futureDateIso(6),
          totalSeats: 80,
          price: 300,
        });

      expect(res.status).toBe(409);
      expect(res.body.error).toBeTruthy();
    });
  });

  describe('error cases (unauthorized, forbidden, invalid input)', () => {
    it('returns 401 when unauthenticated', async () => {
      const res = await request(app)
        .post('/api/events')
        .send({
          code: 'CONF-2027',
          title: 'Tech Summit',
          venue: 'Bengaluru',
          startTime: futureDateIso(),
          totalSeats: 50,
          price: 100,
        });

      expect(res.status).toBe(401);
    });

    it('returns 403 when caller is not an admin', async () => {
      const userToken = await getToken('user');

      const res = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${userToken}`)
        .send({
          code: 'CONF-2027',
          title: 'Tech Summit',
          venue: 'Bengaluru',
          startTime: futureDateIso(),
          totalSeats: 50,
          price: 100,
        });

      expect(res.status).toBe(403);
    });

    it('returns 400 when required fields (code, title, venue) are missing or blank', async () => {
      const adminToken = await getToken('admin');

      const res = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          code: '   ',
          title: '',
          venue: 'Bengaluru',
          startTime: futureDateIso(),
          totalSeats: 50,
          price: 100,
        });

      expect(res.status).toBe(400);
      expect(res.body.error).toBeTruthy();
    });

    it('returns 400 when startTime is invalid or in the past', async () => {
      const adminToken = await getToken('admin');

      const invalidDateRes = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          code: 'PAST-01',
          title: 'Invalid Date Event',
          venue: 'Bengaluru',
          startTime: 'not-a-date',
          totalSeats: 50,
          price: 100,
        });

      expect(invalidDateRes.status).toBe(400);

      const pastDateRes = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          code: 'PAST-02',
          title: 'Past Event',
          venue: 'Bengaluru',
          startTime: new Date(Date.now() - 60 * 60 * 1000).toISOString(),
          totalSeats: 50,
          price: 100,
        });

      expect(pastDateRes.status).toBe(400);
    });

    it('returns 400 when totalSeats is not a positive integer', async () => {
      const adminToken = await getToken('admin');

      const zeroSeats = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          code: 'SEATS-0',
          title: 'Zero Seats',
          venue: 'Bengaluru',
          startTime: futureDateIso(),
          totalSeats: 0,
          price: 100,
        });

      expect(zeroSeats.status).toBe(400);

      const fractionalSeats = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          code: 'SEATS-FRAC',
          title: 'Fractional Seats',
          venue: 'Bengaluru',
          startTime: futureDateIso(),
          totalSeats: 10.5,
          price: 100,
        });

      expect(fractionalSeats.status).toBe(400);
    });

    it('returns 400 when price is negative or not a valid number', async () => {
      const adminToken = await getToken('admin');

      const res = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          code: 'PRICE-NEG',
          title: 'Negative Price',
          venue: 'Bengaluru',
          startTime: futureDateIso(),
          totalSeats: 10,
          price: -1,
        });

      expect(res.status).toBe(400);
      expect(res.body.error).toBeTruthy();
    });
  });
});
