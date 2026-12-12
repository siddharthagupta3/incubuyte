import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { createApp } from '../src/app.js';
import { EventModel } from '../src/models/event.model.js';
import { UserModel } from '../src/models/user.model.js';

describe('DELETE /api/events/:id (Delete event, admin only)', () => {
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

  async function seedEvent() {
    return EventModel.create({
      code: 'DEL-2027',
      title: 'Event To Delete',
      venue: 'Bengaluru',
      category: 'tech',
      startTime: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      totalSeats: 100,
      availableSeats: 100,
      price: 250,
    });
  }

  describe('happy path', () => {
    it('deletes an existing event as admin and removes it from the database', async () => {
      const adminToken = await getToken('admin');
      const event = await seedEvent();

      const res = await request(app)
        .delete(`/api/events/${event._id.toString()}`)
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(res.body.message).toBeTruthy();

      const found = await EventModel.findById(event._id);
      expect(found).toBeNull();
    });
  });

  describe('edge cases', () => {
    it('returns 404 when attempting to delete the same event twice', async () => {
      const adminToken = await getToken('admin');
      const event = await seedEvent();
      const id = event._id.toString();

      const firstRes = await request(app)
        .delete(`/api/events/${id}`)
        .set('Authorization', `Bearer ${adminToken}`);
      expect(firstRes.status).toBe(200);

      const secondRes = await request(app)
        .delete(`/api/events/${id}`)
        .set('Authorization', `Bearer ${adminToken}`);
      expect(secondRes.status).toBe(404);
    });
  });

  describe('error cases (unauthorized, forbidden, invalid id, not found)', () => {
    it('returns 401 when unauthenticated', async () => {
      const event = await seedEvent();

      const res = await request(app).delete(`/api/events/${event._id.toString()}`);

      expect(res.status).toBe(401);
    });

    it('returns 403 when caller is not an admin', async () => {
      const userToken = await getToken('user');
      const event = await seedEvent();

      const res = await request(app)
        .delete(`/api/events/${event._id.toString()}`)
        .set('Authorization', `Bearer ${userToken}`);

      expect(res.status).toBe(403);
    });

    it('returns 400 when event id format is invalid', async () => {
      const adminToken = await getToken('admin');

      const res = await request(app)
        .delete('/api/events/invalid-object-id')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(400);
      expect(res.body.error).toBeTruthy();
    });

    it('returns 404 when event does not exist', async () => {
      const adminToken = await getToken('admin');
      const missingId = new mongoose.Types.ObjectId().toString();

      const res = await request(app)
        .delete(`/api/events/${missingId}`)
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(404);
      expect(res.body.error).toBeTruthy();
    });
  });
});
