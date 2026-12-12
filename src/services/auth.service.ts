import bcrypt from 'bcryptjs';
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
} from '../errors/app-error.js';
import type { OtpPurpose } from '../repositories/otp.repository.js';
import type {
  UserRecord,
  UserRepository,
  UserRole,
} from '../repositories/user.repository.js';
import type { EmailService } from './email.service.js';
import type { OtpService } from './otp.service.js';
import type { TokenService } from './token.service.js';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD_LENGTH = 6;
const BCRYPT_ROUNDS = 10;
const VALID_PURPOSES = new Set<OtpPurpose>([
  'verify_email',
  'login',
  'reset_password',
]);

export interface RegisterInput {
  name?: unknown;
  email?: unknown;
  password?: unknown;
}

export interface LoginInput {
  email?: unknown;
  password?: unknown;
}

export interface VerifyEmailInput {
  email?: unknown;
  otp?: unknown;
}

export interface ResendOtpInput {
  email?: unknown;
  purpose?: unknown;
}

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  isVerified: boolean;
}

export interface RegisterResult {
  user: PublicUser;
  otpRequired?: boolean;
}

export interface LoginResult {
  token: string;
  user: PublicUser;
}

export interface AuthServiceOptions {
  otpService: OtpService;
  emailService: EmailService;
  otpEnabled?: boolean;
}

function normalizeEmail(rawEmail: unknown): string {
  const email = typeof rawEmail === 'string' ? rawEmail.trim().toLowerCase() : '';
  if (!EMAIL_REGEX.test(email)) {
    throw new BadRequestError('Valid email is required');
  }
  return email;
}

function toPublicUser(user: UserRecord): PublicUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    isVerified: user.isVerified,
  };
}

function buildOtpEmail(to: string, otp: string, purpose: OtpPurpose) {
  const label =
    purpose === 'verify_email'
      ? 'Verify your email'
      : purpose === 'login'
        ? 'Your login OTP'
        : 'Reset your password';
  return {
    to,
    subject: `${label} — IncubyteTickets`,
    htmlContent: `<p>Your IncubyteTickets verification code is <strong>${otp}</strong>. It expires in 10 minutes.</p>`,
    textContent: `Your IncubyteTickets verification code is ${otp}. It expires in 10 minutes.`,
  };
}

/**
 * Application service encapsulating user authentication, registration, and OTP rules.
 */
export class AuthService {
  private readonly otpService: OtpService;
  private readonly emailService: EmailService;
  private readonly otpEnabledOverride?: boolean;

  constructor(
    private readonly userRepository: UserRepository,
    private readonly tokenService: TokenService,
    options: AuthServiceOptions
  ) {
    this.otpService = options.otpService;
    this.emailService = options.emailService;
    this.otpEnabledOverride = options.otpEnabled;
  }

  private isOtpEnabled(): boolean {
    return this.otpEnabledOverride ?? process.env.OTP_ENABLED !== 'false';
  }

  async register(input: RegisterInput): Promise<RegisterResult> {
    const name = typeof input.name === 'string' ? input.name.trim() : '';
    if (!name) {
      throw new BadRequestError('Name is required');
    }

    const email = normalizeEmail(input.email);
    const password = input.password;

    if (typeof password !== 'string' || password.length < MIN_PASSWORD_LENGTH) {
      throw new BadRequestError(
        `Password must be at least ${MIN_PASSWORD_LENGTH} characters long`
      );
    }

    const existingUser = await this.userRepository.findByEmail(email);
    if (existingUser) {
      throw new ConflictError('Email already registered');
    }

    const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
    const otpEnabled = this.isOtpEnabled();

    // Public registration always assigns the standard 'user' role regardless of payload.
    const created = await this.userRepository.create({
      name,
      email,
      passwordHash,
      role: 'user',
      isVerified: !otpEnabled,
    });

    if (otpEnabled) {
      const otp = await this.otpService.issueOtp(email, 'verify_email');
      await this.emailService.sendEmail(
        buildOtpEmail(email, otp, 'verify_email')
      );
      return { user: toPublicUser(created), otpRequired: true };
    }

    return { user: toPublicUser(created) };
  }

  async verifyEmail(
    input: VerifyEmailInput
  ): Promise<{ message: string; user: PublicUser }> {
    const email = normalizeEmail(input.email);
    const user = await this.userRepository.findByEmail(email);
    if (!user) {
      throw new NotFoundError('User not found');
    }

    if (user.isVerified) {
      throw new BadRequestError('Email is already verified');
    }

    await this.otpService.verifyOtp(email, 'verify_email', input.otp);
    const updated = await this.userRepository.markVerified(email);
    if (!updated) {
      throw new NotFoundError('User not found');
    }

    return {
      message: 'Email verified successfully',
      user: toPublicUser(updated),
    };
  }

  async resendOtp(input: ResendOtpInput): Promise<{ message: string }> {
    const email = normalizeEmail(input.email);
    const purpose = input.purpose as OtpPurpose;
    if (!VALID_PURPOSES.has(purpose)) {
      throw new BadRequestError('Invalid OTP purpose');
    }

    const user = await this.userRepository.findByEmail(email);
    if (purpose === 'reset_password') {
      if (user) {
        const otp = await this.otpService.issueOtp(email, purpose);
        await this.emailService.sendEmail(buildOtpEmail(email, otp, purpose));
      }
      return { message: 'If an account exists, an OTP has been sent' };
    }

    if (!user) {
      throw new NotFoundError('User not found');
    }
    if (purpose === 'verify_email' && user.isVerified) {
      throw new BadRequestError('Email is already verified');
    }
    if (purpose === 'login' && !user.isVerified) {
      throw new ForbiddenError('Email not verified');
    }

    const otp = await this.otpService.issueOtp(email, purpose);
    await this.emailService.sendEmail(buildOtpEmail(email, otp, purpose));
    return { message: 'OTP sent' };
  }

  async login(input: LoginInput): Promise<LoginResult> {
    const email = normalizeEmail(input.email);
    const password = input.password;

    if (typeof password !== 'string' || password.length === 0) {
      throw new BadRequestError('Password is required');
    }

    const user = await this.userRepository.findByEmail(email);
    if (!user) {
      throw new UnauthorizedError('Invalid email or password');
    }

    const isPasswordValid = await bcrypt.compare(password, user.passwordHash);
    if (!isPasswordValid) {
      throw new UnauthorizedError('Invalid email or password');
    }

    if (this.isOtpEnabled() && !user.isVerified) {
      throw new ForbiddenError(
        'Email not verified. Please verify your email before logging in.'
      );
    }

    const token = this.tokenService.sign({
      sub: user.id,
      email: user.email,
      role: user.role,
    });

    return {
      token,
      user: toPublicUser(user),
    };
  }
}
