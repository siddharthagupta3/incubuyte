import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { createApp } from '../src/app.js';

describe('GET /api/events/search (Search events)', () => {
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

  function daysAhead(days: number): Date {
    return new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  }

  async function seedEvents() {
    await mongoose.connection.collection('events').insertMany([
      {
        code: 'TECH-BLR',
        title: 'Node.js Summit Bengaluru',
        description: 'Backend conference',
        venue: 'Bengaluru Convention Center',
        category: 'tech',
        startTime: daysAhead(5),
        totalSeats: 100,
        availableSeats: 100,
        price: 500,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        code: 'MUSIC-MUM',
        title: 'Indie Music Night',
        description: 'Live concert',
        venue: 'Mumbai Arena',
        category: 'music',
        startTime: daysAhead(12),
        totalSeats: 300,
        availableSeats: 250,
        price: 1200,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        code: 'FREE-BLR',
        title: 'Open Source Meetup',
        description: 'Community gathering',
        venue: 'Bengaluru Hub',
        category: 'tech',
        startTime: daysAhead(20),
        totalSeats: 60,
        availableSeats: 60,
        price: 0,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ]);
  }

  describe('happy path', () => {
    it('filters by name (case-insensitive partial match on title)', async () => {
      await seedEvents();

      const res = await request(app)
        .get('/api/events/search')
        .query({ name: 'summit' });

      expect(res.status).toBe(200);
      expect(res.body.events).toHaveLength(1);
      expect(res.body.events[0].code).toBe('TECH-BLR');
    });

    it('filters by venue (case-insensitive partial match)', async () => {
      await seedEvents();

      const res = await request(app)
        .get('/api/events/search')
        .query({ venue: 'bengaluru' });

      expect(res.status).toBe(200);
      expect(res.body.events).toHaveLength(2);
      expect(res.body.events.map((e: { code: string }) => e.code)).toEqual([
        'TECH-BLR',
        'FREE-BLR',
      ]);
    });

    it('filters by category (case-insensitive)', async () => {
      await seedEvents();

      const res = await request(app)
        .get('/api/events/search')
        .query({ category: 'MUSIC' });

      expect(res.status).toBe(200);
      expect(res.body.events).toHaveLength(1);
      expect(res.body.events[0].code).toBe('MUSIC-MUM');
    });

    it('filters by date range (startDate and endDate inclusive)', async () => {
      await seedEvents();

      const res = await request(app)
        .get('/api/events/search')
        .query({
          startDate: daysAhead(10).toISOString(),
          endDate: daysAhead(15).toISOString(),
        });

      expect(res.status).toBe(200);
      expect(res.body.events).toHaveLength(1);
      expect(res.body.events[0].code).toBe('MUSIC-MUM');
    });

    it('filters by price range (minPrice and maxPrice inclusive, including free events)', async () => {
      await seedEvents();

      const res = await request(app)
        .get('/api/events/search')
        .query({ minPrice: '0', maxPrice: '500' });

      expect(res.status).toBe(200);
      expect(res.body.events).toHaveLength(2);
      expect(res.body.events.map((e: { code: string }) => e.code)).toEqual([
        'TECH-BLR',
        'FREE-BLR',
      ]);
    });

    it('combines multiple filters together', async () => {
      await seedEvents();

      const res = await request(app)
        .get('/api/events/search')
        .query({
          category: 'tech',
          venue: 'bengaluru',
          minPrice: '100',
          maxPrice: '800',
        });

      expect(res.status).toBe(200);
      expect(res.body.events).toHaveLength(1);
      expect(res.body.events[0].code).toBe('TECH-BLR');
    });
  });

  describe('edge cases', () => {
    it('returns an empty array when no events match the search criteria', async () => {
      await seedEvents();

      const res = await request(app)
        .get('/api/events/search')
        .query({ name: 'nonexistent-keyword' });

      expect(res.status).toBe(200);
      expect(res.body.events).toEqual([]);
    });

    it('supports single-sided price and date bounds and trims string filters', async () => {
      await seedEvents();

      const res = await request(app)
        .get('/api/events/search')
        .query({
          venue: '  Mumbai  ',
          minPrice: '1000',
          startDate: daysAhead(1).toISOString(),
        });

      expect(res.status).toBe(200);
      expect(res.body.events).toHaveLength(1);
      expect(res.body.events[0].code).toBe('MUSIC-MUM');
    });
  });

  describe('error cases (invalid input)', () => {
    it('returns 400 when minPrice or maxPrice is invalid or negative', async () => {
      const invalidRes = await request(app)
        .get('/api/events/search')
        .query({ minPrice: 'not-a-number' });

      expect(invalidRes.status).toBe(400);
      expect(invalidRes.body.error).toBeTruthy();

      const negativeRes = await request(app)
        .get('/api/events/search')
        .query({ maxPrice: '-10' });

      expect(negativeRes.status).toBe(400);
    });

    it('returns 400 when minPrice is greater than maxPrice', async () => {
      const res = await request(app)
        .get('/api/events/search')
        .query({ minPrice: '500', maxPrice: '100' });

      expect(res.status).toBe(400);
      expect(res.body.error).toBeTruthy();
    });

    it('returns 400 when startDate or endDate is invalid or startDate is after endDate', async () => {
      const invalidDateRes = await request(app)
        .get('/api/events/search')
        .query({ startDate: 'invalid-date' });

      expect(invalidDateRes.status).toBe(400);

      const reversedRangeRes = await request(app)
        .get('/api/events/search')
        .query({
          startDate: daysAhead(10).toISOString(),
          endDate: daysAhead(5).toISOString(),
        });

      expect(reversedRangeRes.status).toBe(400);
      expect(reversedRangeRes.body.error).toBeTruthy();
    });
  });
});
