import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { seedDatabase, SEED_ADMIN, SEED_USER } from '../src/seed.js';
import { EventModel } from '../src/models/event.model.js';
import { UserModel } from '../src/models/user.model.js';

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
    await UserModel.deleteMany({});
    await EventModel.deleteMany({});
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
});
