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
import { MongoMemoryServer } from 'mongodb-memory-server';
import { createApp } from '../src/app.js';
import { FakeEmailService } from '../src/services/email.service.js';

function extractOtp(text: string): string {
  const match = text.match(/\b(\d{6})\b/);
  if (!match) {
    throw new Error(`No 6-digit OTP found in email content: ${text}`);
  }
  return match[1];
}

describe('Register email verification & resend OTP', () => {
  let mongoServer: MongoMemoryServer;
  let previousOtpEnabled: string | undefined;
  const fakeEmailService = new FakeEmailService();
  // @ts-expect-error createApp options are added in Feature 2 GREEN
  const app = createApp({ emailService: fakeEmailService, otpEnabled: true });

  beforeAll(async () => {
    previousOtpEnabled = process.env.OTP_ENABLED;
    process.env.OTP_ENABLED = 'true';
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

  describe('happy path', () => {
    it('registers an unverified user, sends a 6-digit OTP email, blocks unverified login, and allows login after verify-email', async () => {
      const registerRes = await request(app)
        .post('/api/auth/register')
        .send({
          name: 'Alice',
          email: 'alice@example.com',
          password: 'password123',
        });

      expect(registerRes.status).toBe(201);
      expect(registerRes.body.otpRequired).toBe(true);
      expect(registerRes.body.user).toMatchObject({
        name: 'Alice',
        email: 'alice@example.com',
        role: 'user',
        isVerified: false,
      });

      expect(fakeEmailService.sentEmails).toHaveLength(1);
      expect(fakeEmailService.sentEmails[0].to).toBe('alice@example.com');
      const otp = extractOtp(
        fakeEmailService.sentEmails[0].textContent ??
          fakeEmailService.sentEmails[0].htmlContent
      );

      // Unverified users cannot log in.
      const unverifiedLoginRes = await request(app)
        .post('/api/auth/login')
        .send({
          email: 'alice@example.com',
          password: 'password123',
        });
      expect(unverifiedLoginRes.status).toBe(403);
      expect(unverifiedLoginRes.body.error).toMatch(/verif/i);

      // Verify email with the received OTP.
      const verifyRes = await request(app)
        .post('/api/auth/verify-email')
        .send({
          email: '  ALICE@Example.com ',
          otp,
        });

      expect(verifyRes.status).toBe(200);
      expect(verifyRes.body.user.isVerified).toBe(true);

      // Verified user is no longer blocked by unverified check.
      const verifiedLoginRes = await request(app)
        .post('/api/auth/login')
        .send({
          email: 'alice@example.com',
          password: 'password123',
        });
      expect(verifiedLoginRes.status).toBe(200);
    });
  });

  describe('edge cases (resend cooldown & already verified)', () => {
    it('enforces 60s resend cooldown and invalidates old OTP when resending', async () => {
      await request(app).post('/api/auth/register').send({
        name: 'Alice',
        email: 'alice@example.com',
        password: 'password123',
      });

      const firstOtp = extractOtp(
        fakeEmailService.sentEmails[0].textContent ??
          fakeEmailService.sentEmails[0].htmlContent
      );

      // Resend immediately -> 429 cooldown
      const tooSoonRes = await request(app)
        .post('/api/auth/resend-otp')
        .send({ email: 'alice@example.com', purpose: 'verify_email' });
      expect(tooSoonRes.status).toBe(429);

      // Advance past 60s cooldown
      vi.advanceTimersByTime(61 * 1000);
      const resendRes = await request(app)
        .post('/api/auth/resend-otp')
        .send({ email: 'alice@example.com', purpose: 'verify_email' });
      expect(resendRes.status).toBe(200);
      expect(fakeEmailService.sentEmails).toHaveLength(2);

      const secondOtp = extractOtp(
        fakeEmailService.sentEmails[1].textContent ??
          fakeEmailService.sentEmails[1].htmlContent
      );

      if (firstOtp !== secondOtp) {
        const oldOtpRes = await request(app)
          .post('/api/auth/verify-email')
          .send({ email: 'alice@example.com', otp: firstOtp });
        expect(oldOtpRes.status).toBe(400);
      }

      const newOtpRes = await request(app)
        .post('/api/auth/verify-email')
        .send({ email: 'alice@example.com', otp: secondOtp });
      expect(newOtpRes.status).toBe(200);

      // Resending verify_email for an already verified user fails.
      vi.advanceTimersByTime(61 * 1000);
      const alreadyVerifiedRes = await request(app)
        .post('/api/auth/resend-otp')
        .send({ email: 'alice@example.com', purpose: 'verify_email' });
      expect(alreadyVerifiedRes.status).toBe(400);
    });
  });

  describe('error cases (invalid OTP, expired OTP, unknown user, invalid purpose)', () => {
    it('returns 400 on wrong OTP and leaves user unverified', async () => {
      await request(app).post('/api/auth/register').send({
        name: 'Alice',
        email: 'alice@example.com',
        password: 'password123',
      });

      const otp = extractOtp(
        fakeEmailService.sentEmails[0].textContent ??
          fakeEmailService.sentEmails[0].htmlContent
      );
      const wrongOtp = otp === '000000' ? '999999' : '000000';

      const res = await request(app)
        .post('/api/auth/verify-email')
        .send({ email: 'alice@example.com', otp: wrongOtp });

      expect(res.status).toBe(400);
      expect(res.body.error).toBeTruthy();

      const loginRes = await request(app)
        .post('/api/auth/login')
        .send({ email: 'alice@example.com', password: 'password123' });
      expect(loginRes.status).toBe(403);
    });

    it('returns 400 when verify_email OTP has expired after 10 minutes', async () => {
      await request(app).post('/api/auth/register').send({
        name: 'Alice',
        email: 'alice@example.com',
        password: 'password123',
      });

      const otp = extractOtp(
        fakeEmailService.sentEmails[0].textContent ??
          fakeEmailService.sentEmails[0].htmlContent
      );

      vi.advanceTimersByTime(10 * 60 * 1000 + 1);

      const res = await request(app)
        .post('/api/auth/verify-email')
        .send({ email: 'alice@example.com', otp });
      expect(res.status).toBe(400);
    });

    it('returns 404 for unknown user on verify-email and 400 for invalid resend purpose', async () => {
      const unknownVerifyRes = await request(app)
        .post('/api/auth/verify-email')
        .send({ email: 'nobody@example.com', otp: '123456' });
      expect(unknownVerifyRes.status).toBe(404);

      const badPurposeRes = await request(app)
        .post('/api/auth/resend-otp')
        .send({ email: 'alice@example.com', purpose: 'unknown_purpose' });
      expect(badPurposeRes.status).toBe(400);
    });
  });
});
