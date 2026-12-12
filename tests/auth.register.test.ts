import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { createApp } from '../src/app.js';

describe('POST /api/auth/register', () => {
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

  describe('happy path', () => {
    it('registers a new user and returns 201 without exposing the password', async () => {
      const res = await request(app)
        .post('/api/auth/register')
        .send({
          name: 'Alice',
          email: 'alice@example.com',
          password: 'password123',
        });

      expect(res.status).toBe(201);
      expect(res.body.user).toMatchObject({
        name: 'Alice',
        email: 'alice@example.com',
        role: 'user',
      });
      expect(res.body.user.id).toBeTruthy();
      expect(res.body.user.password).toBeUndefined();
      expect(res.body.user.passwordHash).toBeUndefined();
    });
  });

  describe('edge cases', () => {
    it('normalizes email to lowercase and trims whitespace from name and email', async () => {
      const res = await request(app)
        .post('/api/auth/register')
        .send({
          name: '  Bob Smith  ',
          email: '  BOB@Example.COM  ',
          password: 'password123',
        });

      expect(res.status).toBe(201);
      expect(res.body.user.name).toBe('Bob Smith');
      expect(res.body.user.email).toBe('bob@example.com');
    });

    it('returns 409 when registering with an already existing email (case-insensitive)', async () => {
      await request(app)
        .post('/api/auth/register')
        .send({
          name: 'Alice',
          email: 'alice@example.com',
          password: 'password123',
        });

      const res = await request(app)
        .post('/api/auth/register')
        .send({
          name: 'Alice Two',
          email: 'ALICE@example.com',
          password: 'anotherpassword',
        });

      expect(res.status).toBe(409);
      expect(res.body.error).toBeTruthy();
    });

    it('assigns role "user" even if a different role is sent in the payload', async () => {
      const res = await request(app)
        .post('/api/auth/register')
        .send({
          name: 'Mallory',
          email: 'mallory@example.com',
          password: 'password123',
          role: 'admin',
        });

      expect(res.status).toBe(201);
      expect(res.body.user.role).toBe('user');
    });
  });

  describe('error cases (invalid input)', () => {
    it('returns 400 when request body is empty', async () => {
      const res = await request(app)
        .post('/api/auth/register')
        .send({});

      expect(res.status).toBe(400);
      expect(res.body.error).toBeTruthy();
    });

    it('returns 400 when name is missing or blank', async () => {
      const res = await request(app)
        .post('/api/auth/register')
        .send({
          name: '   ',
          email: 'alice@example.com',
          password: 'password123',
        });

      expect(res.status).toBe(400);
      expect(res.body.error).toBeTruthy();
    });

    it('returns 400 when email is missing or invalid', async () => {
      const res = await request(app)
        .post('/api/auth/register')
        .send({
          name: 'Alice',
          email: 'not-an-email',
          password: 'password123',
        });

      expect(res.status).toBe(400);
      expect(res.body.error).toBeTruthy();
    });

    it('returns 400 when password is missing or shorter than 6 characters', async () => {
      const res = await request(app)
        .post('/api/auth/register')
        .send({
          name: 'Alice',
          email: 'alice@example.com',
          password: '12345',
        });

      expect(res.status).toBe(400);
      expect(res.body.error).toBeTruthy();
    });
  });
});
