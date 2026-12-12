import crypto from 'node:crypto';
import {
  BadRequestError,
  TooManyRequestsError,
} from '../errors/app-error.js';
import type {
  OtpPurpose,
  OtpRecord,
  OtpRepository,
} from '../repositories/otp.repository.js';

const OTP_TTL_MS = 10 * 60 * 1000;
const RESEND_COOLDOWN_MS = 60 * 1000;
const MAX_WRONG_ATTEMPTS = 5;

function sha256Hex(input: string): string {
  return crypto.createHash('sha256').update(input).digest('hex');
}

function hashOtpWithSalt(otp: string, salt: string): string {
  return `${salt}:${sha256Hex(`${salt}:${otp}`)}`;
}

function verifyOtpHash(otp: string, storedHash: string): boolean {
  const [salt, expectedHex] = storedHash.split(':');
  if (!salt || !expectedHex) {
    return false;
  }

  const expectedBuf = Buffer.from(expectedHex, 'hex');
  const actualBuf = Buffer.from(sha256Hex(`${salt}:${otp}`), 'hex');
  if (expectedBuf.length !== actualBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(expectedBuf, actualBuf);
}

function normalizeOtpEmail(rawEmail: string): string {
  return rawEmail.trim().toLowerCase();
}

function assertCooldownElapsed(existing: OtpRecord | null, nowMs: number): void {
  if (!existing) {
    return;
  }
  const elapsed = nowMs - existing.lastSentAt.getTime();
  if (elapsed < RESEND_COOLDOWN_MS) {
    const waitSeconds = Math.ceil((RESEND_COOLDOWN_MS - elapsed) / 1000);
    throw new TooManyRequestsError(
      `Please wait ${waitSeconds}s before requesting another OTP`
    );
  }
}

function assertOtpCanBeVerified(
  record: OtpRecord | null,
  nowMs: number
): asserts record is OtpRecord {
  if (!record || record.usedAt !== null) {
    throw new BadRequestError('Invalid or expired OTP');
  }
  if (record.expiresAt.getTime() <= nowMs) {
    throw new BadRequestError('OTP has expired');
  }
  if (record.attempts >= MAX_WRONG_ATTEMPTS) {
    throw new BadRequestError(
      'Too many invalid OTP attempts; please request a new OTP'
    );
  }
}

/**
 * Application service managing 6-digit OTP generation, hashing, expiry,
 * single-use verification, attempt limits, and resend cooldowns.
 */
export class OtpService {
  constructor(private readonly otpRepository: OtpRepository) {}

  async issueOtp(rawEmail: string, purpose: OtpPurpose): Promise<string> {
    const email = normalizeOtpEmail(rawEmail);
    const nowMs = Date.now();

    const existing = await this.otpRepository.findByEmailAndPurpose(
      email,
      purpose
    );
    assertCooldownElapsed(existing, nowMs);

    const otp = crypto.randomInt(0, 1_000_000).toString().padStart(6, '0');
    const salt = crypto.randomBytes(16).toString('hex');

    await this.otpRepository.upsert({
      email,
      purpose,
      otpHash: hashOtpWithSalt(otp, salt),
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
    const email = normalizeOtpEmail(rawEmail);
    const otp = typeof rawOtp === 'string' ? rawOtp.trim() : '';
    const nowMs = Date.now();

    const record = await this.otpRepository.findByEmailAndPurpose(
      email,
      purpose
    );
    assertOtpCanBeVerified(record, nowMs);

    if (!/^\d{6}$/.test(otp) || !verifyOtpHash(otp, record.otpHash)) {
      await this.otpRepository.incrementAttempts(email, purpose);
      throw new BadRequestError('Invalid OTP');
    }

    await this.otpRepository.markUsed(email, purpose, new Date(nowMs));
  }
}
