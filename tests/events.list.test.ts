import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { createApp } from '../src/app.js';
import { EventModel } from '../src/models/event.model.js';

describe('GET /api/events (List upcoming events)', () => {
  let mongoServer: MongoMemoryServer;
  const app = createApp();

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri());
  }, 60000);

  afterAll(async () => {
    await mongoose.disconnect();
    await mongoServer.stop();
  });

  beforeEach(async () => {
    const collections = await mongoose.connection.db!.collections();
    for (const collection of collections) {
      await collection.deleteMany({});
    }
  });

  function offsetDate(daysFromNow: number): Date {
    return new Date(Date.now() + daysFromNow * 24 * 60 * 60 * 1000);
  }

  describe('happy path', () => {
    it('returns only upcoming events sorted chronologically by startTime', async () => {
      await EventModel.create([
        {
          code: 'PAST-01',
          title: 'Past Conference',
          description: 'Already happened',
          venue: 'Delhi',
          startTime: offsetDate(-2),
          totalSeats: 100,
          availableSeats: 40,
          price: 199,
        },
        {
          code: 'FUTURE-LATER',
          title: 'Later Summit',
          description: 'Happens in 10 days',
          venue: 'Mumbai',
          startTime: offsetDate(10),
          totalSeats: 200,
          availableSeats: 150,
          price: 499,
        },
        {
          code: 'FUTURE-SOON',
          title: 'Sooner Workshop',
          description: 'Happens in 2 days',
          venue: 'Bengaluru',
          startTime: offsetDate(2),
          totalSeats: 50,
          availableSeats: 50,
          price: 299,
        },
      ]);

      const res = await request(app).get('/api/events');

      expect(res.status).toBe(200);
      expect(Array.isArray(res.body.events)).toBe(true);
      expect(res.body.events).toHaveLength(2);
      expect(res.body.events[0]).toMatchObject({
        code: 'FUTURE-SOON',
        title: 'Sooner Workshop',
        venue: 'Bengaluru',
        totalSeats: 50,
        availableSeats: 50,
        price: 299,
      });
      expect(res.body.events[0].id).toBeTruthy();
      expect(res.body.events[1]).toMatchObject({
        code: 'FUTURE-LATER',
        title: 'Later Summit',
        venue: 'Mumbai',
        totalSeats: 200,
        availableSeats: 150,
        price: 499,
      });
    });
  });

  describe('edge cases', () => {
    it('returns an empty array when no events exist', async () => {
      const res = await request(app).get('/api/events');

      expect(res.status).toBe(200);
      expect(res.body.events).toEqual([]);
    });

    it('returns an empty array when only past events exist', async () => {
      await EventModel.create({
        code: 'OLD-01',
        title: 'Yesterday Meetup',
        venue: 'Pune',
        startTime: offsetDate(-1),
        totalSeats: 30,
        availableSeats: 10,
        price: 0,
      });

      const res = await request(app).get('/api/events');

      expect(res.status).toBe(200);
      expect(res.body.events).toEqual([]);
    });
  });
});
