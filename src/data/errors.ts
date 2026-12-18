import type { FeedbackField } from '../domain/feedback.ts';

export type DataErrorCode =
  | 'invalid-input' // the input breaks a rule the app checks before writing
  | 'already-exists' // adding a trainee or coach whose email is already there
  | 'not-found'
  | 'not-open'; // confirming a workout that is not the trainee's open workout

/** Errors the data layer raises itself. Permission errors from Firestore pass through unchanged. */
export class DataError extends Error {
  readonly code: DataErrorCode;
  /** For invalid feedback: which fields are wrong. */
  readonly fields: FeedbackField[];

  constructor(code: DataErrorCode, message: string, fields: FeedbackField[] = []) {
    super(message);
    this.name = 'DataError';
    this.code = code;
    this.fields = fields;
  }
}
