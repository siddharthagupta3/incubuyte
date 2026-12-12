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
import { FakeEmailService } from '../src/services/email.service.js';

function extractOtp(text: string): string {
  const match = text.match(/\b(\d{6})\b/);
  if (!match) {
    throw new Error(`No 6-digit OTP found in email content: ${text}`);
  }
  return match[1];
}

describe('Forgot & Reset Password (POST /api/auth/forgot-password & /api/auth/reset-password)', () => {
  let mongoServer: MongoMemoryServer;
  const fakeEmailService = new FakeEmailService();
  const app = createApp({ emailService: fakeEmailService, otpEnabled: true });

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
    fakeEmailService.clear();

    const collections = await mongoose.connection.db!.collections();
    for (const collection of collections) {
      await collection.deleteMany({});
    }
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  async function seedUser({
    email = 'alice@example.com',
    password = 'oldpassword123',
    isVerified = true,
  } = {}) {
    const passwordHash = await bcrypt.hash(password, 10);
    return UserModel.create({
      name: 'Alice',
      email,
      passwordHash,
      role: 'user',
      isVerified,
    });
  }

  describe('happy path', () => {
    it('sends reset OTP via forgot-password, resets password via reset-password, invalidates old password, and accepts new password', async () => {
      await seedUser();

      const forgotRes = await request(app)
        .post('/api/auth/forgot-password')
        .send({ email: '  ALICE@Example.com ' });

      expect(forgotRes.status).toBe(200);
      expect(typeof forgotRes.body.message).toBe('string');

      expect(fakeEmailService.sentEmails).toHaveLength(1);
      expect(fakeEmailService.sentEmails[0].to).toBe('alice@example.com');
      const resetOtp = extractOtp(
        fakeEmailService.sentEmails[0].textContent ??
          fakeEmailService.sentEmails[0].htmlContent
      );

      const resetRes = await request(app).post('/api/auth/reset-password').send({
        email: 'alice@example.com',
        otp: resetOtp,
        newPassword: 'newSecurePassword1',
      });

      expect(resetRes.status).toBe(200);
      expect(typeof resetRes.body.message).toBe('string');

      const updatedUser = await UserModel.findOne({ email: 'alice@example.com' });
      expect(updatedUser).not.toBeNull();
      expect(
        await bcrypt.compare('newSecurePassword1', updatedUser!.passwordHash)
      ).toBe(true);
      expect(
        await bcrypt.compare('oldpassword123', updatedUser!.passwordHash)
      ).toBe(false);

      const oldLoginRes = await request(app)
        .post('/api/auth/login')
        .send({ email: 'alice@example.com', password: 'oldpassword123' });
      expect(oldLoginRes.status).toBe(401);

      const newLoginRes = await request(app)
        .post('/api/auth/login')
        .send({ email: 'alice@example.com', password: 'newSecurePassword1' });
      expect(newLoginRes.status).toBe(200);
      expect(newLoginRes.body).toMatchObject({ otpRequired: true });
    });
  });

  describe('anti-enumeration & edge cases', () => {
    it('returns the exact same generic 200 response for an unknown email without sending an email', async () => {
      await seedUser();

      const knownRes = await request(app)
        .post('/api/auth/forgot-password')
        .send({ email: 'alice@example.com' });

      const unknownRes = await request(app)
        .post('/api/auth/forgot-password')
        .send({ email: 'nobody@example.com' });

      expect(knownRes.status).toBe(200);
      expect(unknownRes.status).toBe(200);
      expect(unknownRes.body).toEqual(knownRes.body);
      expect(fakeEmailService.sentEmails).toHaveLength(1);
    });

    it('rejects reusing the same reset OTP twice (single use)', async () => {
      await seedUser();

      await request(app)
        .post('/api/auth/forgot-password')
        .send({ email: 'alice@example.com' });
      const otp = extractOtp(
        fakeEmailService.sentEmails[0].textContent ??
          fakeEmailService.sentEmails[0].htmlContent
      );

      const firstReset = await request(app)
        .post('/api/auth/reset-password')
        .send({
          email: 'alice@example.com',
          otp,
          newPassword: 'firstNewPassword',
        });
      expect(firstReset.status).toBe(200);

      const secondReset = await request(app)
        .post('/api/auth/reset-password')
        .send({
          email: 'alice@example.com',
          otp,
          newPassword: 'secondNewPassword',
        });
      expect(secondReset.status).toBe(400);
    });

    it('enforces purpose isolation so a login OTP cannot reset a password', async () => {
      await seedUser();

      await request(app)
        .post('/api/auth/login')
        .send({ email: 'alice@example.com', password: 'oldpassword123' });

      const loginOtp = extractOtp(
        fakeEmailService.sentEmails[0].textContent ??
          fakeEmailService.sentEmails[0].htmlContent
      );

      const resetRes = await request(app)
        .post('/api/auth/reset-password')
        .send({
          email: 'alice@example.com',
          otp: loginOtp,
          newPassword: 'hackedPassword1',
        });

      expect(resetRes.status).toBe(400);
      const user = await UserModel.findOne({ email: 'alice@example.com' });
      expect(await bcrypt.compare('oldpassword123', user!.passwordHash)).toBe(true);
    });

    it('enforces 60s cooldown on repeated forgot-password requests and allows after 60s', async () => {
      await seedUser();

      const first = await request(app)
        .post('/api/auth/forgot-password')
        .send({ email: 'alice@example.com' });
      expect(first.status).toBe(200);

      const tooSoon = await request(app)
        .post('/api/auth/forgot-password')
        .send({ email: 'alice@example.com' });
      expect(tooSoon.status).toBe(429);

      vi.advanceTimersByTime(61_000);

      const afterCooldown = await request(app)
        .post('/api/auth/forgot-password')
        .send({ email: 'alice@example.com' });
      expect(afterCooldown.status).toBe(200);
      expect(fakeEmailService.sentEmails).toHaveLength(2);
    });
  });

  describe('error cases (validation, wrong OTP attempts, expiry)', () => {
    it('returns 400 for invalid email on forgot-password', async () => {
      const res = await request(app)
        .post('/api/auth/forgot-password')
        .send({ email: 'not-an-email' });

      expect(res.status).toBe(400);
      expect(fakeEmailService.sentEmails).toHaveLength(0);
    });

    it('returns 400 when newPassword is shorter than 6 characters without consuming OTP', async () => {
      await seedUser();

      await request(app)
        .post('/api/auth/forgot-password')
        .send({ email: 'alice@example.com' });
      const otp = extractOtp(
        fakeEmailService.sentEmails[0].textContent ??
          fakeEmailService.sentEmails[0].htmlContent
      );

      const shortRes = await request(app)
        .post('/api/auth/reset-password')
        .send({
          email: 'alice@example.com',
          otp,
          newPassword: '12345',
        });

      expect(shortRes.status).toBe(400);

      const validRes = await request(app)
        .post('/api/auth/reset-password')
        .send({
          email: 'alice@example.com',
          otp,
          newPassword: 'validPassword1',
        });
      expect(validRes.status).toBe(200);
    });

    it('invalidates OTP after 5 wrong attempts and rejects expired OTPs after 10 minutes', async () => {
      await seedUser();

      await request(app)
        .post('/api/auth/forgot-password')
        .send({ email: 'alice@example.com' });
      const otp = extractOtp(
        fakeEmailService.sentEmails[0].textContent ??
          fakeEmailService.sentEmails[0].htmlContent
      );
      const wrongOtp = otp === '000000' ? '111111' : '000000';

      for (let i = 0; i < 5; i += 1) {
        const res = await request(app).post('/api/auth/reset-password').send({
          email: 'alice@example.com',
          otp: wrongOtp,
          newPassword: 'newPassword123',
        });
        expect(res.status).toBe(400);
      }

      const lockedRes = await request(app)
        .post('/api/auth/reset-password')
        .send({
          email: 'alice@example.com',
          otp,
          newPassword: 'newPassword123',
        });
      expect(lockedRes.status).toBe(400);

      vi.advanceTimersByTime(61_000);
      await request(app)
        .post('/api/auth/forgot-password')
        .send({ email: 'alice@example.com' });
      const freshOtp = extractOtp(
        fakeEmailService.sentEmails[1].textContent ??
          fakeEmailService.sentEmails[1].htmlContent
      );

      vi.advanceTimersByTime(10 * 60 * 1000 + 1000);
      const expiredRes = await request(app)
        .post('/api/auth/reset-password')
        .send({
          email: 'alice@example.com',
          otp: freshOtp,
          newPassword: 'newPassword123',
        });
      expect(expiredRes.status).toBe(400);
    });
  });
});
