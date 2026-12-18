import { normalizeEmail } from '../domain/types.ts';
import { DataError } from './errors.ts';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** A lower-case email address, or a DataError. */
export function requireEmail(value: string): string {
  const email = normalizeEmail(value);
  if (!EMAIL_PATTERN.test(email)) throw new DataError('invalid-input', `Not an email address: ${value}`);
  return email;
}

/** Trimmed, non-empty text within a length limit, or a DataError. */
export function requireText(value: string, maxLength: number, what: string): string {
  const text = value.trim();
  if (text === '') throw new DataError('invalid-input', `${what} is empty`);
  if (text.length > maxLength) {
    throw new DataError('invalid-input', `${what} is longer than ${maxLength} characters`);
  }
  return text;
}
