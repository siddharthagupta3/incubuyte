import { ConflictError } from '../errors/app-error.js';
import { UserModel, type UserDocument } from '../models/user.model.js';
import { isDuplicateKeyError } from './mongo-errors.js';

export type UserRole = 'user' | 'admin';

export interface UserRecord {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  role: UserRole;
  isVerified: boolean;
}

export interface CreateUserInput {
  name: string;
  email: string;
  passwordHash: string;
  role: UserRole;
  isVerified?: boolean;
}

export interface UserRepository {
  findByEmail(email: string): Promise<UserRecord | null>;
  create(input: CreateUserInput): Promise<UserRecord>;
  markVerified(email: string): Promise<UserRecord | null>;
  updatePasswordHash(email: string, passwordHash: string): Promise<UserRecord | null>;
}

function toUserRecord(doc: UserDocument): UserRecord {
  return {
    id: doc._id.toString(),
    name: doc.name,
    email: doc.email,
    passwordHash: doc.passwordHash,
    role: doc.role as UserRole,
    isVerified: Boolean(doc.isVerified),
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
      if (isDuplicateKeyError(error)) {
        throw new ConflictError('Email already registered');
      }
      throw error;
    }
  }

  async markVerified(email: string): Promise<UserRecord | null> {
    const doc = await UserModel.findOneAndUpdate(
      { email },
      { $set: { isVerified: true } },
      { new: true }
    );
    return doc ? toUserRecord(doc) : null;
  }

  async updatePasswordHash(
    email: string,
    passwordHash: string
  ): Promise<UserRecord | null> {
    const doc = await UserModel.findOneAndUpdate(
      { email },
      { $set: { passwordHash } },
      { new: true }
    );
    return doc ? toUserRecord(doc) : null;
  }
}
