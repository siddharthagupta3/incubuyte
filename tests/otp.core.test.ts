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
import { OtpModel } from '../src/models/otp.model.js';
import { MongooseOtpRepository } from '../src/repositories/otp.repository.js';
import { OtpService } from '../src/services/otp.service.js';

describe('OtpService & OTP persistence', () => {
  let mongoServer: MongoMemoryServer;
  let otpService: OtpService;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri());
  }, 60000);

  afterAll(async () => {
    await mongoose.disconnect();
    await mongoServer.stop();
  });

  beforeEach(async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-12T10:00:00.000Z'));

    const collections = await mongoose.connection.db!.collections();
    for (const collection of collections) {
      await collection.deleteMany({});
    }

    otpService = new OtpService(new MongooseOtpRepository());
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('generates a 6-digit numeric OTP and stores only a hash in MongoDB', async () => {
    const otp = await otpService.issueOtp('Alice@Example.com', 'verify_email');

    expect(otp).toMatch(/^\d{6}$/);

    const stored = await OtpModel.findOne({
      email: 'alice@example.com',
      purpose: 'verify_email',
    }).lean();

    expect(stored).not.toBeNull();
    expect(stored!.otpHash).toBeTruthy();
    expect(stored!.otpHash).not.toBe(otp);
    expect(JSON.stringify(stored)).not.toContain(otp);
  });

  it('verifies a valid OTP once and rejects reuse (single use)', async () => {
    const otp = await otpService.issueOtp('alice@example.com', 'verify_email');

    await expect(
      otpService.verifyOtp('alice@example.com', 'verify_email', otp)
    ).resolves.toBeUndefined();

    await expect(
      otpService.verifyOtp('alice@example.com', 'verify_email', otp)
    ).rejects.toThrow(/invalid|expired/i);
  });

  it('keeps OTPs and cooldowns isolated per purpose', async () => {
    const verifyOtp = await otpService.issueOtp('alice@example.com', 'verify_email');
    const loginOtp = await otpService.issueOtp('alice@example.com', 'login');

    await expect(
      otpService.verifyOtp('alice@example.com', 'login', verifyOtp)
    ).rejects.toThrow(/invalid/i);

    await expect(
      otpService.verifyOtp('alice@example.com', 'reset_password', loginOtp)
    ).rejects.toThrow(/invalid/i);

    await expect(
      otpService.verifyOtp('alice@example.com', 'login', loginOtp)
    ).resolves.toBeUndefined();
  });

  it('expires an OTP after 10 minutes', async () => {
    const otp = await otpService.issueOtp('alice@example.com', 'reset_password');

    vi.advanceTimersByTime(10 * 60 * 1000 + 1);

    await expect(
      otpService.verifyOtp('alice@example.com', 'reset_password', otp)
    ).rejects.toThrow(/expired|invalid/i);
  });

  it('allows up to 4 wrong attempts then succeeds, but invalidates on 5th wrong attempt', async () => {
    const otp = await otpService.issueOtp('alice@example.com', 'login');
    const wrongOtp = otp === '000000' ? '999999' : '000000';

    for (let i = 0; i < 4; i++) {
      await expect(
        otpService.verifyOtp('alice@example.com', 'login', wrongOtp)
      ).rejects.toThrow(/invalid/i);
    }

    // 5th attempt with the real OTP still succeeds.
    await expect(
      otpService.verifyOtp('alice@example.com', 'login', otp)
    ).resolves.toBeUndefined();

    // New OTP: 5 wrong attempts invalidate it permanently.
    vi.advanceTimersByTime(61 * 1000);
    const secondOtp = await otpService.issueOtp('alice@example.com', 'login');
    const secondWrong = secondOtp === '000000' ? '999999' : '000000';

    for (let i = 0; i < 5; i++) {
      await expect(
        otpService.verifyOtp('alice@example.com', 'login', secondWrong)
      ).rejects.toThrow();
    }

    await expect(
      otpService.verifyOtp('alice@example.com', 'login', secondOtp)
    ).rejects.toThrow(/attempts|invalid|expired/i);
  });

  it('enforces a 60-second resend cooldown and invalidates the old OTP on resend', async () => {
    const firstOtp = await otpService.issueOtp('alice@example.com', 'verify_email');

    vi.advanceTimersByTime(30 * 1000);
    await expect(
      otpService.issueOtp('alice@example.com', 'verify_email')
    ).rejects.toThrow(/wait|cooldown/i);

    vi.advanceTimersByTime(31 * 1000);
    const secondOtp = await otpService.issueOtp('alice@example.com', 'verify_email');
    expect(secondOtp).toMatch(/^\d{6}$/);

    if (firstOtp !== secondOtp) {
      await expect(
        otpService.verifyOtp('alice@example.com', 'verify_email', firstOtp)
      ).rejects.toThrow(/invalid/i);
    }

    await expect(
      otpService.verifyOtp('alice@example.com', 'verify_email', secondOtp)
    ).resolves.toBeUndefined();
  });
});
