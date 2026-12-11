import bcrypt from 'bcryptjs';
import { BadRequestError, ConflictError } from '../errors/app-error.js';
import type { UserRepository, UserRole } from '../repositories/user.repository.js';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD_LENGTH = 6;
const BCRYPT_ROUNDS = 10;

export interface RegisterInput {
  name?: unknown;
  email?: unknown;
  password?: unknown;
}

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
}

/**
 * Application service encapsulating user authentication and registration rules.
 */
export class AuthService {
  constructor(private readonly userRepository: UserRepository) {}

  async register(input: RegisterInput): Promise<PublicUser> {
    const name = typeof input.name === 'string' ? input.name.trim() : '';
    const email =
      typeof input.email === 'string' ? input.email.trim().toLowerCase() : '';
    const password = input.password;

    if (!name) {
      throw new BadRequestError('Name is required');
    }

    if (!EMAIL_REGEX.test(email)) {
      throw new BadRequestError('Valid email is required');
    }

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
    // Public registration always assigns the standard 'user' role regardless of payload.
    const created = await this.userRepository.create({
      name,
      email,
      passwordHash,
      role: 'user',
    });

    return {
      id: created.id,
      name: created.name,
      email: created.email,
      role: created.role,
    };
  }
}
