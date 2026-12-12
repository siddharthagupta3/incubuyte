import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { createApp } from '../src/app.js';

describe('POST /api/auth/login', () => {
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

  async function registerUser(
    name = 'Alice',
    email = 'alice@example.com',
    password = 'password123'
  ) {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ name, email, password });
    return res.body.user;
  }

  describe('happy path', () => {
    it('logs in a registered user and returns 200 with a JWT token and user details', async () => {
      const registered = await registerUser();

      const res = await request(app)
        .post('/api/auth/login')
        .send({
          email: 'alice@example.com',
          password: 'password123',
        });

      expect(res.status).toBe(200);
      expect(typeof res.body.token).toBe('string');
      const parts = res.body.token.split('.');
      expect(parts).toHaveLength(3);

      const payload = JSON.parse(
        Buffer.from(parts[1], 'base64url').toString('utf8')
      );
      expect(payload).toMatchObject({
        sub: registered.id,
        email: 'alice@example.com',
        role: 'user',
      });
      expect(typeof payload.exp).toBe('number');

      expect(res.body.user).toEqual({
        id: registered.id,
        name: 'Alice',
        email: 'alice@example.com',
        role: 'user',
        isVerified: true,
      });
      expect(res.body.user.password).toBeUndefined();
      expect(res.body.user.passwordHash).toBeUndefined();
    });
  });

  describe('edge cases', () => {
    it('matches email case-insensitively and trims surrounding whitespace', async () => {
      await registerUser('Alice', 'alice@example.com', 'password123');

      const res = await request(app)
        .post('/api/auth/login')
        .send({
          email: '  ALICE@Example.COM  ',
          password: 'password123',
        });

      expect(res.status).toBe(200);
      expect(res.body.token).toBeTruthy();
      expect(res.body.user.email).toBe('alice@example.com');
    });
  });

  describe('error cases (invalid input and unauthorized)', () => {
    it('returns 400 when request body is empty', async () => {
      const res = await request(app)
        .post('/api/auth/login')
        .send({});

      expect(res.status).toBe(400);
      expect(res.body.error).toBeTruthy();
    });

    it('returns 400 when email is missing or invalid', async () => {
      const res = await request(app)
        .post('/api/auth/login')
        .send({
          email: 'not-an-email',
          password: 'password123',
        });

      expect(res.status).toBe(400);
      expect(res.body.error).toBeTruthy();
    });

    it('returns 400 when password is missing or empty', async () => {
      const res = await request(app)
        .post('/api/auth/login')
        .send({
          email: 'alice@example.com',
          password: '',
        });

      expect(res.status).toBe(400);
      expect(res.body.error).toBeTruthy();
    });

    it('returns 401 when user does not exist', async () => {
      const res = await request(app)
        .post('/api/auth/login')
        .send({
          email: 'unknown@example.com',
          password: 'password123',
        });

      expect(res.status).toBe(401);
      expect(res.body.error).toBeTruthy();
    });

    it('returns 401 when password is incorrect', async () => {
      await registerUser('Alice', 'alice@example.com', 'password123');

      const res = await request(app)
        .post('/api/auth/login')
        .send({
          email: 'alice@example.com',
          password: 'wrong-password',
        });

      expect(res.status).toBe(401);
      expect(res.body.error).toBeTruthy();
    });
  });
});
