import crypto from 'node:crypto';
import {
  BadRequestError,
  TooManyRequestsError,
} from '../errors/app-error.js';
import type {
  OtpPurpose,
  OtpRepository,
} from '../repositories/otp.repository.js';

const OTP_TTL_MS = 10 * 60 * 1000;
const RESEND_COOLDOWN_MS = 60 * 1000;
const MAX_WRONG_ATTEMPTS = 5;

function hashOtpWithSalt(otp: string, salt: string): string {
  const digest = crypto.createHash('sha256').update(`${salt}:${otp}`).digest('hex');
  return `${salt}:${digest}`;
}

function verifyOtpHash(otp: string, storedHash: string): boolean {
  const [salt, expectedHex] = storedHash.split(':');
  if (!salt || !expectedHex) {
    return false;
  }
  const actualHex = crypto
    .createHash('sha256')
    .update(`${salt}:${otp}`)
    .digest('hex');

  const expectedBuf = Buffer.from(expectedHex, 'hex');
  const actualBuf = Buffer.from(actualHex, 'hex');
  if (expectedBuf.length !== actualBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(expectedBuf, actualBuf);
}

/**
 * Application service managing 6-digit OTP generation, hashing, expiry,
 * single-use verification, attempt limits, and resend cooldowns.
 */
export class OtpService {
  constructor(private readonly otpRepository: OtpRepository) {}

  async issueOtp(rawEmail: string, purpose: OtpPurpose): Promise<string> {
    const email = rawEmail.trim().toLowerCase();
    const nowMs = Date.now();

    const existing = await this.otpRepository.findByEmailAndPurpose(
      email,
      purpose
    );
    if (existing) {
      const elapsed = nowMs - existing.lastSentAt.getTime();
      if (elapsed < RESEND_COOLDOWN_MS) {
        const waitSeconds = Math.ceil((RESEND_COOLDOWN_MS - elapsed) / 1000);
        throw new TooManyRequestsError(
          `Please wait ${waitSeconds}s before requesting another OTP`
        );
      }
    }

    const otp = crypto.randomInt(0, 1_000_000).toString().padStart(6, '0');
    const salt = crypto.randomBytes(16).toString('hex');
    const otpHash = hashOtpWithSalt(otp, salt);

    await this.otpRepository.upsert({
      email,
      purpose,
      otpHash,
      expiresAt: new Date(nowMs + OTP_TTL_MS),
      lastSentAt: new Date(nowMs),
    });

    return otp;
  }

  async verifyOtp(
    rawEmail: string,
    purpose: OtpPurpose,
    rawOtp: unknown
  ): Promise<void> {
    const email = rawEmail.trim().toLowerCase();
    const otp = typeof rawOtp === 'string' ? rawOtp.trim() : '';

    const record = await this.otpRepository.findByEmailAndPurpose(
      email,
      purpose
    );
    if (!record || record.usedAt !== null) {
      throw new BadRequestError('Invalid or expired OTP');
    }

    const nowMs = Date.now();
    if (record.expiresAt.getTime() <= nowMs) {
      throw new BadRequestError('OTP has expired');
    }

    if (record.attempts >= MAX_WRONG_ATTEMPTS) {
      throw new BadRequestError(
        'Too many invalid OTP attempts; please request a new OTP'
      );
    }

    if (!/^\d{6}$/.test(otp) || !verifyOtpHash(otp, record.otpHash)) {
      await this.otpRepository.incrementAttempts(email, purpose);
      throw new BadRequestError('Invalid OTP');
    }

    await this.otpRepository.markUsed(email, purpose, new Date(nowMs));
  }
}
