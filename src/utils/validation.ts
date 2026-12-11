import { BadRequestError } from '../errors/app-error.js';

const OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;

/**
 * Validates that a value is a 24-character hex MongoDB ObjectId string.
 */
export function assertValidObjectId(raw: unknown, resourceLabel: string): string {
  const id = typeof raw === 'string' ? raw : '';
  if (!OBJECT_ID_REGEX.test(id)) {
    throw new BadRequestError(`Invalid ${resourceLabel} id`);
  }
  return id;
}

/**
 * Trims a string value and returns undefined when empty or non-string.
 */
export function trimOptional(raw: unknown): string | undefined {
  if (typeof raw !== 'string') {
    return undefined;
  }
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

/**
 * Ensures a field is a non-blank string and returns its trimmed value.
 */
export function requireNonBlankString(raw: unknown, fieldLabel: string): string {
  const value = trimOptional(raw);
  if (!value) {
    throw new BadRequestError(`${fieldLabel} cannot be blank`);
  }
  return value;
}

/**
 * Ensures a numeric field is a whole integer >= 1.
 */
export function parsePositiveInteger(raw: unknown, fieldName: string): number {
  if (typeof raw !== 'number' || !Number.isInteger(raw) || raw < 1) {
    throw new BadRequestError(
      `${fieldName} must be a whole number of at least 1`
    );
  }
  return raw;
}

/**
 * Ensures a numeric field is finite and >= 0.
 */
export function parseNonNegativeNumber(raw: unknown, fieldName: string): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw) || raw < 0) {
    throw new BadRequestError(`${fieldName} must be a non-negative number`);
  }
  return raw;
}
