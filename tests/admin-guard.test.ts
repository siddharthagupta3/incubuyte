import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { createApp } from '../src/app.js';
import { UserModel } from '../src/models/user.model.js';

describe('Admin-only guard on POST /api/events', () => {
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

  async function createTokenForRole(role: 'user' | 'admin') {
    const email = `${role}@example.com`;
    const password = 'password123';
    const passwordHash = await bcrypt.hash(password, 10);
    const user = await UserModel.create({
      name: role === 'admin' ? 'Admin User' : 'Regular User',
      email,
      passwordHash,
      role,
    });

    const loginRes = await request(app)
      .post('/api/auth/login')
      .send({ email, password });

    return { token: loginRes.body.token as string, userId: user._id.toString() };
  }

  const validEventPayload = {
    code: 'GUARD-2027',
    title: 'Guard Check Event',
    venue: 'Main Hall',
    startTime: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
    totalSeats: 50,
    price: 100,
  };

  describe('unauthorized (401) cases', () => {
    it('returns 401 when Authorization header is missing', async () => {
      const res = await request(app)
        .post('/api/events')
        .send(validEventPayload);

      expect(res.status).toBe(401);
      expect(res.body.error).toBeTruthy();
    });

    it('returns 401 when Authorization header does not use Bearer scheme', async () => {
      const res = await request(app)
        .post('/api/events')
        .set('Authorization', 'Basic dXNlcjpwYXNz')
        .send(validEventPayload);

      expect(res.status).toBe(401);
      expect(res.body.error).toBeTruthy();
    });

    it('returns 401 when Bearer token is malformed or invalid', async () => {
      const res = await request(app)
        .post('/api/events')
        .set('Authorization', 'Bearer not.a.valid.jwt')
        .send(validEventPayload);

      expect(res.status).toBe(401);
      expect(res.body.error).toBeTruthy();
    });

    it('returns 401 when Bearer token is expired', async () => {
      const { userId } = await createTokenForRole('admin');
      const expiredToken = jwt.sign(
        { sub: userId, email: 'admin@example.com', role: 'admin' },
        process.env.JWT_SECRET ?? 'dev-jwt-secret',
        { expiresIn: -10 }
      );

      const res = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${expiredToken}`)
        .send(validEventPayload);

      expect(res.status).toBe(401);
      expect(res.body.error).toBeTruthy();
    });
  });

  describe('forbidden (403) cases', () => {
    it('returns 403 when authenticated user does not have admin role', async () => {
      const { token } = await createTokenForRole('user');

      const res = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${token}`)
        .send(validEventPayload);

      expect(res.status).toBe(403);
      expect(res.body.error).toBeTruthy();
    });
  });

  describe('happy path', () => {
    it('allows requests with a valid admin JWT past the guard', async () => {
      const { token } = await createTokenForRole('admin');

      const res = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${token}`)
        .send(validEventPayload);

      expect(res.status).not.toBe(401);
      expect(res.status).not.toBe(403);
      expect(res.status).not.toBe(404);
    });
  });
});
