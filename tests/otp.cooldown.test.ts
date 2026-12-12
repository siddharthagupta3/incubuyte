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
import request from 'supertest';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { createApp } from '../src/app.js';
import { UserModel } from '../src/models/user.model.js';
import { MongooseOtpRepository } from '../src/repositories/otp.repository.js';
import { FakeEmailService } from '../src/services/email.service.js';
import { OtpService } from '../src/services/otp.service.js';

describe('Configurable OTP resend cooldown (OTP_RESEND_COOLDOWN_SECONDS)', () => {
  let mongoServer: MongoMemoryServer;
  let previousCooldownEnv: string | undefined;
  const fakeEmailService = new FakeEmailService();
  const app = createApp({ emailService: fakeEmailService, otpEnabled: true });

  beforeAll(async () => {
    previousCooldownEnv = process.env.OTP_RESEND_COOLDOWN_SECONDS;
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri());
  }, 60000);

  afterAll(async () => {
    if (previousCooldownEnv === undefined) {
      delete process.env.OTP_RESEND_COOLDOWN_SECONDS;
    } else {
      process.env.OTP_RESEND_COOLDOWN_SECONDS = previousCooldownEnv;
    }
    await mongoose.disconnect();
    await mongoServer.stop();
  });

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-12T10:00:00.000Z'));
    fakeEmailService.clear();
    delete process.env.OTP_RESEND_COOLDOWN_SECONDS;

    const collections = await mongoose.connection.db!.collections();
    for (const collection of collections) {
      await collection.deleteMany({});
    }
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('uses OTP_RESEND_COOLDOWN_SECONDS in OtpService and rejects within that window', async () => {
    process.env.OTP_RESEND_COOLDOWN_SECONDS = '10';
    const otpService = new OtpService(new MongooseOtpRepository());

    await otpService.issueOtp('alice@example.com', 'verify_email');

    vi.advanceTimersByTime(6_000);
    await expect(
      otpService.issueOtp('alice@example.com', 'verify_email')
    ).rejects.toThrow(/wait 4s/i);

    vi.advanceTimersByTime(4_001);
    await expect(
      otpService.issueOtp('alice@example.com', 'verify_email')
    ).resolves.toMatch(/^\d{6}$/);
  });

  it('returns resendCooldownSeconds from register and resend-otp using OTP_RESEND_COOLDOWN_SECONDS', async () => {
    process.env.OTP_RESEND_COOLDOWN_SECONDS = '10';

    const registerRes = await request(app).post('/api/auth/register').send({
      name: 'Alice',
      email: 'alice@example.com',
      password: 'password123',
    });

    expect(registerRes.status).toBe(201);
    expect(registerRes.body.resendCooldownSeconds).toBe(10);

    vi.advanceTimersByTime(3_000);
    const tooSoonRes = await request(app)
      .post('/api/auth/resend-otp')
      .send({ email: 'alice@example.com', purpose: 'verify_email' });

    expect(tooSoonRes.status).toBe(429);
    expect(tooSoonRes.body.error).toMatch(/7s/);

    vi.advanceTimersByTime(8_000);
    const resendRes = await request(app)
      .post('/api/auth/resend-otp')
      .send({ email: 'alice@example.com', purpose: 'verify_email' });

    expect(resendRes.status).toBe(200);
    expect(resendRes.body.resendCooldownSeconds).toBe(10);
  });

  it('returns resendCooldownSeconds from login and forgot-password endpoints', async () => {
    process.env.OTP_RESEND_COOLDOWN_SECONDS = '10';

    const passwordHash = await bcrypt.hash('password123', 10);
    await UserModel.create({
      name: 'Alice',
      email: 'alice@example.com',
      passwordHash,
      role: 'user',
      isVerified: true,
    });

    const loginRes = await request(app)
      .post('/api/auth/login')
      .send({ email: 'alice@example.com', password: 'password123' });

    expect(loginRes.status).toBe(200);
    expect(loginRes.body).toEqual({
      otpRequired: true,
      resendCooldownSeconds: 10,
    });

    const forgotRes = await request(app)
      .post('/api/auth/forgot-password')
      .send({ email: 'alice@example.com' });

    expect(forgotRes.status).toBe(200);
    expect(forgotRes.body.resendCooldownSeconds).toBe(10);

    const unknownForgotRes = await request(app)
      .post('/api/auth/forgot-password')
      .send({ email: 'unknown@example.com' });

    expect(unknownForgotRes.status).toBe(200);
    expect(unknownForgotRes.body.resendCooldownSeconds).toBe(10);
  });

  it('defaults OTP_RESEND_COOLDOWN_SECONDS to 60 when env variable is not set', async () => {
    const registerRes = await request(app).post('/api/auth/register').send({
      name: 'Alice',
      email: 'alice@example.com',
      password: 'password123',
    });

    expect(registerRes.status).toBe(201);
    expect(registerRes.body.resendCooldownSeconds).toBe(60);
  });
});
