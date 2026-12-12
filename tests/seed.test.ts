import {
  describe,
  it,
  expect,
  beforeAll,
  afterAll,
  beforeEach,
  afterEach,
  vi,
} from 'vitest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { seedDatabase, SEED_ADMIN, SEED_USER } from '../src/seed.js';
import { EventModel } from '../src/models/event.model.js';
import { UserModel } from '../src/models/user.model.js';

const DAY_MS = 24 * 60 * 60 * 1000;

describe('seedDatabase', () => {
  let mongoServer: MongoMemoryServer;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri());
  }, 60000);

  afterAll(async () => {
    await mongoose.disconnect();
    await mongoServer.stop();
  });

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-12T10:00:00.000Z'));
    await UserModel.deleteMany({});
    await EventModel.deleteMany({});
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('creates one admin and one normal user with documented credentials', async () => {
    await seedDatabase();

    const admin = await UserModel.findOne({ email: SEED_ADMIN.email });
    const user = await UserModel.findOne({ email: SEED_USER.email });

    expect(admin?.role).toBe('admin');
    expect((admin as { isVerified?: boolean } | null)?.isVerified).toBe(true);
    expect(user?.role).toBe('user');
    expect((user as { isVerified?: boolean } | null)?.isVerified).toBe(true);
    expect(await UserModel.countDocuments()).toBe(2);
  });

  it('seeds 10 upcoming events across varied categories', async () => {
    await seedDatabase();

    const events = await EventModel.find({}).sort({ startTime: 1 });
    const now = Date.now();

    expect(events).toHaveLength(10);
    for (const event of events) {
      expect(event.startTime.getTime()).toBeGreaterThan(now);
      expect(event.availableSeats).toBe(event.totalSeats);
    }

    const categories = new Set(events.map((e) => e.category));
    expect(categories.size).toBeGreaterThanOrEqual(3);
  });

  it('is idempotent and does not duplicate users or events', async () => {
    await seedDatabase();
    await seedDatabase();

    expect(await UserModel.countDocuments()).toBe(2);
    expect(await EventModel.countDocuments()).toBe(10);
  });

  it('generates event dates dynamically relative to now (spanning ~3 to 60 days) with no hardcoded dates', async () => {
    vi.setSystemTime(new Date('2028-06-01T10:00:00.000Z'));
    const nowMs = Date.now();

    await seedDatabase();

    const events = await EventModel.find({}).sort({ startTime: 1 });
    expect(events).toHaveLength(10);

    const earliestMs = events[0].startTime.getTime();
    const latestMs = events[events.length - 1].startTime.getTime();

    expect(earliestMs - nowMs).toBeGreaterThanOrEqual(2 * DAY_MS);
    expect(earliestMs - nowMs).toBeLessThanOrEqual(4 * DAY_MS);
    expect(latestMs - nowMs).toBeGreaterThanOrEqual(59 * DAY_MS);
    expect(latestMs - nowMs).toBeLessThanOrEqual(61 * DAY_MS);
  });

  it('upserts by event code and refreshes dates on re-run without overwriting booked seats', async () => {
    await seedDatabase();

    const firstPass = await EventModel.findOne({ code: 'STARTUP-PITCH' });
    expect(firstPass).not.toBeNull();
    const originalStart = firstPass!.startTime.getTime();

    await EventModel.updateOne(
      { code: 'STARTUP-PITCH' },
      { $set: { availableSeats: firstPass!.totalSeats - 5 } }
    );

    vi.advanceTimersByTime(40 * DAY_MS);
    const futureNow = Date.now();

    await seedDatabase();

    expect(await EventModel.countDocuments()).toBe(10);

    const refreshed = await EventModel.findOne({ code: 'STARTUP-PITCH' });
    expect(refreshed).not.toBeNull();
    expect(refreshed!.startTime.getTime()).toBeGreaterThan(originalStart);
    expect(refreshed!.startTime.getTime()).toBeGreaterThan(futureNow);
    expect(refreshed!.availableSeats).toBe(firstPass!.totalSeats - 5);
  });

  it('prints "Seeded N events into <db name>" and returns all seeded events from GET /api/events', async () => {
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    const dbName = mongoose.connection.name;

    await seedDatabase();

    expect(logSpy).toHaveBeenCalledWith(`Seeded 10 events into ${dbName}`);
    logSpy.mockRestore();

    const app = createApp();
    const res = await request(app).get('/api/events');

    expect(res.status).toBe(200);
    expect(res.body.events).toHaveLength(10);
  });
});
