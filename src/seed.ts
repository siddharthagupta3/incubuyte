import 'dotenv/config';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { pathToFileURL } from 'node:url';
import { EventModel } from './models/event.model.js';
import { UserModel } from './models/user.model.js';

export const SEED_ADMIN = {
  name: 'Admin User',
  email: 'admin@incubyte.dev',
  password: 'admin123',
  role: 'admin' as const,
};

export const SEED_USER = {
  name: 'Demo User',
  email: 'user@incubyte.dev',
  password: 'user123',
  role: 'user' as const,
};

interface SeedEvent {
  code: string;
  title: string;
  description: string;
  venue: string;
  category: string;
  startTime: Date;
  totalSeats: number;
  price: number;
}

function daysFromNow(days: number, hour = 19): Date {
  const date = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  date.setHours(hour, 0, 0, 0);
  return date;
}

function buildSeedEvents(): SeedEvent[] {
  return [
    {
      code: 'NEON-NIGHTS',
      title: 'Neon Nights Music Festival',
      description: 'A two-stage electronic music festival featuring local and international artists.',
      venue: 'Riverside Amphitheatre',
      category: 'concert',
      startTime: daysFromNow(14, 18),
      totalSeats: 5000,
      price: 89.99,
    },
    {
      code: 'JAZZ-UNDER-STARS',
      title: 'Jazz Under the Stars',
      description: 'An evening of smooth jazz performed by the Capital City Jazz Ensemble.',
      venue: 'Botanical Garden Pavilion',
      category: 'concert',
      startTime: daysFromNow(7, 20),
      totalSeats: 300,
      price: 45,
    },
    {
      code: 'ROCK-REVIVAL',
      title: 'Rock Revival Tour',
      description: 'Classic rock anthems performed live with a full backing band.',
      venue: 'Downtown Arena',
      category: 'concert',
      startTime: daysFromNow(45, 19),
      totalSeats: 8000,
      price: 120,
    },
    {
      code: 'TECH-SUMMIT',
      title: 'Global Tech Summit',
      description: 'Keynotes and workshops on AI, distributed systems, and product engineering.',
      venue: 'Convention Centre Hall A',
      category: 'conference',
      startTime: daysFromNow(21, 9),
      totalSeats: 1200,
      price: 250,
    },
    {
      code: 'DEV-CONF',
      title: 'Developer Conference',
      description: 'A full day of talks for frontend, backend, and DevOps engineers.',
      venue: 'University Tech Campus',
      category: 'conference',
      startTime: daysFromNow(30, 8),
      totalSeats: 600,
      price: 99,
    },
    {
      code: 'STARTUP-PITCH',
      title: 'Startup Pitch Night',
      description: 'Watch early-stage founders pitch to a panel of investors.',
      venue: 'Innovation Hub Coworking',
      category: 'conference',
      startTime: daysFromNow(3, 18),
      totalSeats: 150,
      price: 25,
    },
    {
      code: 'CITY-UNITED-VS-RIVALS',
      title: 'City United vs Riverside Rivals',
      description: 'Top-of-the-table clash in the regional football league.',
      venue: 'City Stadium',
      category: 'sports',
      startTime: daysFromNow(5, 17),
      totalSeats: 25000,
      price: 60,
    },
    {
      code: 'MARATHON-10K',
      title: 'Riverside 10K Marathon',
      description: 'Annual charity run along the river with live music and post-race festival.',
      venue: 'Riverside Park Start Line',
      category: 'sports',
      startTime: daysFromNow(60, 7),
      totalSeats: 3000,
      price: 35,
    },
    {
      code: 'HAMLET-OPEN-AIR',
      title: 'Hamlet — Open Air Theatre',
      description: 'Shakespeare’s tragedy performed under the stars in the historic garden theatre.',
      venue: 'Heritage Garden Theatre',
      category: 'theatre',
      startTime: daysFromNow(10, 19),
      totalSeats: 400,
      price: 55,
    },
    {
      code: 'MAGIC-SHOW',
      title: 'The Grand Illusion',
      description: 'An evening of stage magic and mind-bending illusions for all ages.',
      venue: 'Palace Theatre',
      category: 'theatre',
      startTime: daysFromNow(18, 20),
      totalSeats: 900,
      price: 70,
    },
  ];
}

interface SeedUser {
  name: string;
  email: string;
  password: string;
  role: 'user' | 'admin';
}

const UPSERT_OPTIONS = {
  upsert: true,
  new: true,
  setDefaultsOnInsert: true,
} as const;

async function seedUser(input: SeedUser): Promise<void> {
  const passwordHash = await bcrypt.hash(input.password, 10);
  await UserModel.findOneAndUpdate(
    { email: input.email },
    { name: input.name, passwordHash, role: input.role, isVerified: true },
    UPSERT_OPTIONS
  );
}

async function seedEvent(event: SeedEvent): Promise<void> {
  await EventModel.findOneAndUpdate(
    { code: event.code },
    {
      $set: event,
      $setOnInsert: { availableSeats: event.totalSeats },
    },
    UPSERT_OPTIONS
  );
}

/**
 * Idempotently seeds demo users and upcoming events. Safe to run multiple times.
 */
export async function seedDatabase(): Promise<{
  eventsSeeded: number;
  dbName: string;
}> {
  await seedUser(SEED_ADMIN);
  await seedUser(SEED_USER);

  const events = buildSeedEvents();
  for (const event of events) {
    await seedEvent(event);
  }
  const dbName = mongoose.connection.name || 'unknown';
  console.log(`Seeded ${events.length} events into ${dbName}`);
  return { eventsSeeded: events.length, dbName };
}

async function runSeedCli(): Promise<void> {
  const mongoUri = process.env.MONGO_URI;
  if (!mongoUri) {
    console.error('MONGO_URI is required to run the seed script.');
    process.exit(1);
  }

  await mongoose.connect(mongoUri);
  try {
    await seedDatabase();
  } finally {
    await mongoose.disconnect();
  }
}

const invokedAsScript =
  process.argv[1] !== undefined &&
  import.meta.url === pathToFileURL(process.argv[1]).href;

if (invokedAsScript) {
  await runSeedCli();
}
