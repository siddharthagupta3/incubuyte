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

const PURPOSE_SUBJECT_LABELS: Record<OtpPurpose, string> = {
  verify_email: 'Verify your email',
  login: 'Your login OTP',
  reset_password: 'Reset your password',
};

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

export interface VerifyLoginInput {
  email?: unknown;
  otp?: unknown;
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
  resendCooldownSeconds?: number;
}

export type LoginResult =
  | { otpRequired: true; resendCooldownSeconds: number }
  | {
      token: string;
      user: PublicUser;
    };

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

function isOtpPurpose(value: unknown): value is OtpPurpose {
  return (
    typeof value === 'string' &&
    Object.prototype.hasOwnProperty.call(PURPOSE_SUBJECT_LABELS, value)
  );
}

function buildOtpEmail(to: string, otp: string, purpose: OtpPurpose) {
  const label = PURPOSE_SUBJECT_LABELS[purpose];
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

  private async sendOtp(email: string, purpose: OtpPurpose): Promise<number> {
    const otp = await this.otpService.issueOtp(email, purpose);
    await this.emailService.sendEmail(buildOtpEmail(email, otp, purpose));
    return this.otpService.getResendCooldownSeconds();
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
      const resendCooldownSeconds = await this.sendOtp(email, 'verify_email');
      return {
        user: toPublicUser(created),
        otpRequired: true,
        resendCooldownSeconds,
      };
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

  async resendOtp(
    input: ResendOtpInput
  ): Promise<{ message: string; resendCooldownSeconds: number }> {
    const email = normalizeEmail(input.email);
    if (!isOtpPurpose(input.purpose)) {
      throw new BadRequestError('Invalid OTP purpose');
    }
    const purpose = input.purpose;

    const user = await this.userRepository.findByEmail(email);
    if (purpose === 'reset_password') {
      const resendCooldownSeconds = user
        ? await this.sendOtp(email, purpose)
        : this.otpService.getResendCooldownSeconds();
      return {
        message: 'If an account exists, an OTP has been sent',
        resendCooldownSeconds,
      };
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

    const resendCooldownSeconds = await this.sendOtp(email, purpose);
    return {
      message: 'OTP sent',
      resendCooldownSeconds,
    };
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

    if (this.isOtpEnabled()) {
      if (!user.isVerified) {
        throw new ForbiddenError(
          'Email not verified. Please verify your email before logging in.'
        );
      }
      const resendCooldownSeconds = await this.sendOtp(email, 'login');
      return {
        otpRequired: true,
        resendCooldownSeconds,
      };
    }

    return this.issueTokenResult(user);
  }

  async verifyLogin(
    input: VerifyLoginInput
  ): Promise<{ token: string; user: PublicUser }> {
    const email = normalizeEmail(input.email);
    const user = await this.userRepository.findByEmail(email);
    if (!user) {
      throw new NotFoundError('User not found');
    }

    if (!user.isVerified) {
      throw new ForbiddenError('Email not verified');
    }

    await this.otpService.verifyOtp(email, 'login', input.otp);

    return this.issueTokenResult(user);
  }

  async forgotPassword(input: {
    email?: unknown;
  }): Promise<{ message: string; resendCooldownSeconds: number }> {
    const email = this.parseValidEmail(input.email);

    const user = await this.userRepository.findByEmail(email);
    const resendCooldownSeconds = user
      ? await this.sendOtp(email, 'reset_password')
      : this.otpService.getResendCooldownSeconds();

    return {
      message:
        'If an account with that email exists, a password reset code has been sent.',
      resendCooldownSeconds,
    };
  }

  async resetPassword(input: {
    email?: unknown;
    otp?: unknown;
    newPassword?: unknown;
  }): Promise<{ message: string }> {
    const email = this.parseValidEmail(input.email);
    const newPassword = this.parseValidPassword(input.newPassword);

    await this.otpService.verifyOtp(email, 'reset_password', input.otp);

    const user = await this.userRepository.findByEmail(email);
    if (!user) {
      throw new NotFoundError('User not found');
    }

    const passwordHash = await bcrypt.hash(newPassword, 10);
    await this.userRepository.updatePasswordHash(email, passwordHash);

    return { message: 'Password has been reset successfully.' };
  }

  private parseValidEmail(rawEmail: unknown): string {
    const email = normalizeEmail(rawEmail);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new BadRequestError('Valid email is required');
    }
    return email;
  }

  private parseValidPassword(rawPassword: unknown): string {
    if (typeof rawPassword !== 'string' || rawPassword.length < 6) {
      throw new BadRequestError('Password must be at least 6 characters');
    }
    return rawPassword;
  }

  private issueTokenResult(user: UserRecord): { token: string; user: PublicUser } {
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
