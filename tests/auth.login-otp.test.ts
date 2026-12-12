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

describe('Login with OTP (POST /api/auth/login & /api/auth/login/verify)', () => {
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
    password = 'password123',
    isVerified = true,
    role = 'user' as 'user' | 'admin',
  } = {}) {
    const passwordHash = await bcrypt.hash(password, 10);
    return UserModel.create({
      name: 'Alice',
      email,
      passwordHash,
      role,
      isVerified,
    });
  }

  describe('happy path', () => {
    it('sends login OTP and returns { otpRequired: true } on valid password, then returns JWT on /login/verify', async () => {
      const user = await seedUser();

      const loginRes = await request(app)
        .post('/api/auth/login')
        .send({ email: 'alice@example.com', password: 'password123' });

      expect(loginRes.status).toBe(200);
      expect(loginRes.body).toEqual({
        otpRequired: true,
        resendCooldownSeconds: 60,
      });
      expect(loginRes.body.token).toBeUndefined();

      expect(fakeEmailService.sentEmails).toHaveLength(1);
      const otp = extractOtp(
        fakeEmailService.sentEmails[0].textContent ??
          fakeEmailService.sentEmails[0].htmlContent
      );

      const verifyRes = await request(app)
        .post('/api/auth/login/verify')
        .send({ email: '  ALICE@Example.com ', otp });

      expect(verifyRes.status).toBe(200);
      expect(typeof verifyRes.body.token).toBe('string');
      expect(verifyRes.body.token.split('.')).toHaveLength(3);
      expect(verifyRes.body.user).toEqual({
        id: user._id.toString(),
        name: 'Alice',
        email: 'alice@example.com',
        role: 'user',
        isVerified: true,
      });
    });
  });

  describe('edge cases (single use, resend cooldown, purpose isolation)', () => {
    it('rejects reusing the same login OTP twice', async () => {
      await seedUser();

      await request(app)
        .post('/api/auth/login')
        .send({ email: 'alice@example.com', password: 'password123' });

      const otp = extractOtp(
        fakeEmailService.sentEmails[0].textContent ??
          fakeEmailService.sentEmails[0].htmlContent
      );

      const first = await request(app)
        .post('/api/auth/login/verify')
        .send({ email: 'alice@example.com', otp });
      expect(first.status).toBe(200);

      const second = await request(app)
        .post('/api/auth/login/verify')
        .send({ email: 'alice@example.com', otp });
      expect(second.status).toBe(400);
    });

    it('supports resending login OTP after 60s cooldown', async () => {
      await seedUser();

      await request(app)
        .post('/api/auth/login')
        .send({ email: 'alice@example.com', password: 'password123' });

      const tooSoon = await request(app)
        .post('/api/auth/resend-otp')
        .send({ email: 'alice@example.com', purpose: 'login' });
      expect(tooSoon.status).toBe(429);

      vi.advanceTimersByTime(61 * 1000);
      const resendRes = await request(app)
        .post('/api/auth/resend-otp')
        .send({ email: 'alice@example.com', purpose: 'login' });
      expect(resendRes.status).toBe(200);
      expect(fakeEmailService.sentEmails).toHaveLength(2);

      const newOtp = extractOtp(
        fakeEmailService.sentEmails[1].textContent ??
          fakeEmailService.sentEmails[1].htmlContent
      );
      const verifyRes = await request(app)
        .post('/api/auth/login/verify')
        .send({ email: 'alice@example.com', otp: newOtp });
      expect(verifyRes.status).toBe(200);
    });

    it('does not accept a verify_email OTP at /api/auth/login/verify', async () => {
      await request(app).post('/api/auth/register').send({
        name: 'Alice',
        email: 'alice@example.com',
        password: 'password123',
      });
      const verifyEmailOtp = extractOtp(
        fakeEmailService.sentEmails[0].textContent ??
          fakeEmailService.sentEmails[0].htmlContent
      );
      await UserModel.updateOne(
        { email: 'alice@example.com' },
        { $set: { isVerified: true } }
      );

      const res = await request(app)
        .post('/api/auth/login/verify')
        .send({ email: 'alice@example.com', otp: verifyEmailOtp });
      expect(res.status).toBe(400);
    });
  });

  describe('error cases (wrong password, unverified, wrong/expired OTP, not found)', () => {
    it('returns 401 on wrong password or unknown email without sending an OTP', async () => {
      await seedUser();

      const wrongPassRes = await request(app)
        .post('/api/auth/login')
        .send({ email: 'alice@example.com', password: 'wrong-password' });
      expect(wrongPassRes.status).toBe(401);

      const unknownRes = await request(app)
        .post('/api/auth/login')
        .send({ email: 'nobody@example.com', password: 'password123' });
      expect(unknownRes.status).toBe(401);

      expect(fakeEmailService.sentEmails).toHaveLength(0);
    });

    it('returns 403 for unverified user without sending login OTP', async () => {
      await seedUser({ isVerified: false });

      const res = await request(app)
        .post('/api/auth/login')
        .send({ email: 'alice@example.com', password: 'password123' });

      expect(res.status).toBe(403);
      expect(fakeEmailService.sentEmails).toHaveLength(0);
    });

    it('returns 400 on wrong or expired OTP and invalidates after 5 wrong attempts', async () => {
      await seedUser();

      await request(app)
        .post('/api/auth/login')
        .send({ email: 'alice@example.com', password: 'password123' });

      const otp = extractOtp(
        fakeEmailService.sentEmails[0].textContent ??
          fakeEmailService.sentEmails[0].htmlContent
      );
      const wrongOtp = otp === '000000' ? '999999' : '000000';

      for (let i = 0; i < 5; i++) {
        const res = await request(app)
          .post('/api/auth/login/verify')
          .send({ email: 'alice@example.com', otp: wrongOtp });
        expect(res.status).toBe(400);
      }

      const sixthWithCorrect = await request(app)
        .post('/api/auth/login/verify')
        .send({ email: 'alice@example.com', otp });
      expect(sixthWithCorrect.status).toBe(400);
    });

    it('returns 400 when login OTP has expired and 404 when user does not exist on verify', async () => {
      await seedUser();
      await request(app)
        .post('/api/auth/login')
        .send({ email: 'alice@example.com', password: 'password123' });
      const otp = extractOtp(
        fakeEmailService.sentEmails[0].textContent ??
          fakeEmailService.sentEmails[0].htmlContent
      );

      vi.advanceTimersByTime(10 * 60 * 1000 + 1);
      const expiredRes = await request(app)
        .post('/api/auth/login/verify')
        .send({ email: 'alice@example.com', otp });
      expect(expiredRes.status).toBe(400);

      const notFoundRes = await request(app)
        .post('/api/auth/login/verify')
        .send({ email: 'nobody@example.com', otp: '123456' });
      expect(notFoundRes.status).toBe(404);
    });
  });
});
