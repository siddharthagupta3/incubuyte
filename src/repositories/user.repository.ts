import { ConflictError } from '../errors/app-error.js';
import { UserModel, type UserDocument } from '../models/user.model.js';

export type UserRole = 'user' | 'admin';

export interface UserRecord {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  role: UserRole;
}

export interface CreateUserInput {
  name: string;
  email: string;
  passwordHash: string;
  role: UserRole;
}

export interface UserRepository {
  findByEmail(email: string): Promise<UserRecord | null>;
  create(input: CreateUserInput): Promise<UserRecord>;
}

function toUserRecord(doc: UserDocument): UserRecord {
  return {
    id: doc._id.toString(),
    name: doc.name,
    email: doc.email,
    passwordHash: doc.passwordHash,
    role: doc.role as UserRole,
  };
}

/**
 * Mongoose-backed implementation of UserRepository.
 */
export class MongooseUserRepository implements UserRepository {
  async findByEmail(email: string): Promise<UserRecord | null> {
    const doc = await UserModel.findOne({ email });
    return doc ? toUserRecord(doc) : null;
  }

  async create(input: CreateUserInput): Promise<UserRecord> {
    try {
      const doc = await UserModel.create(input);
      return toUserRecord(doc);
    } catch (error: unknown) {
      // Translate MongoDB duplicate-key error into an HTTP-agnostic domain ConflictError.
      if (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        (error as { code?: number }).code === 11000
      ) {
        throw new ConflictError('Email already registered');
      }
      throw error;
    }
  }
}
