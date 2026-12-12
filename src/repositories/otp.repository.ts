import { OtpModel, type OtpDocument } from '../models/otp.model.js';

export type OtpPurpose = 'verify_email' | 'login' | 'reset_password';

export interface OtpRecord {
  id: string;
  email: string;
  purpose: OtpPurpose;
  otpHash: string;
  attempts: number;
  expiresAt: Date;
  usedAt: Date | null;
  lastSentAt: Date;
}

export interface UpsertOtpData {
  email: string;
  purpose: OtpPurpose;
  otpHash: string;
  expiresAt: Date;
  lastSentAt: Date;
}

export interface OtpRepository {
  findByEmailAndPurpose(
    email: string,
    purpose: OtpPurpose
  ): Promise<OtpRecord | null>;
  upsert(data: UpsertOtpData): Promise<OtpRecord>;
  incrementAttempts(email: string, purpose: OtpPurpose): Promise<void>;
  markUsed(email: string, purpose: OtpPurpose, usedAt: Date): Promise<void>;
}

function toOtpRecord(doc: OtpDocument): OtpRecord {
  return {
    id: doc._id.toString(),
    email: doc.email,
    purpose: doc.purpose as OtpPurpose,
    otpHash: doc.otpHash,
    attempts: doc.attempts,
    expiresAt: doc.expiresAt,
    usedAt: doc.usedAt ?? null,
    lastSentAt: doc.lastSentAt,
  };
}

/**
 * Mongoose-backed implementation of OtpRepository.
 */
export class MongooseOtpRepository implements OtpRepository {
  async findByEmailAndPurpose(
    email: string,
    purpose: OtpPurpose
  ): Promise<OtpRecord | null> {
    const doc = await OtpModel.findOne({ email, purpose });
    return doc ? toOtpRecord(doc) : null;
  }

  async upsert(data: UpsertOtpData): Promise<OtpRecord> {
    const doc = await OtpModel.findOneAndUpdate(
      { email: data.email, purpose: data.purpose },
      {
        $set: {
          otpHash: data.otpHash,
          attempts: 0,
          expiresAt: data.expiresAt,
          usedAt: null,
          lastSentAt: data.lastSentAt,
        },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
    return toOtpRecord(doc);
  }

  async incrementAttempts(email: string, purpose: OtpPurpose): Promise<void> {
    await OtpModel.updateOne({ email, purpose }, { $inc: { attempts: 1 } });
  }

  async markUsed(
    email: string,
    purpose: OtpPurpose,
    usedAt: Date
  ): Promise<void> {
    await OtpModel.updateOne({ email, purpose }, { $set: { usedAt } });
  }
}
