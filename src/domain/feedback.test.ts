import { describe, expect, it } from 'vitest';
import { invalidFeedbackFields, normalizeNote, toValidFeedback, type FeedbackDraft } from './feedback.ts';

const range = { min: '2026-12-08', max: '2026-12-15' };
const good: FeedbackDraft = { percent: 75, difficulty: 3, note: '', performedDay: '2026-12-15' };

describe('feedback validation', () => {
  it('accepts a complete draft and drops an empty note', () => {
    expect(invalidFeedbackFields(good, range)).toEqual([]);
    expect(toValidFeedback(good, range)).toEqual({
      percent: 75,
      difficulty: 3,
      performedDay: '2026-12-15',
    });
  });

  it('keeps a trimmed note', () => {
    expect(toValidFeedback({ ...good, note: '  התאמנתי טוב  ' }, range)?.note).toBe('התאמנתי טוב');
  });

  it('rejects percent values outside 25/50/75/100', () => {
    for (const percent of [null, 0, 60, 101]) {
      expect(invalidFeedbackFields({ ...good, percent }, range)).toEqual(['percent']);
    }
  });

  it('rejects difficulty outside whole numbers 1–5', () => {
    for (const difficulty of [null, 0, 6, 2.5]) {
      expect(invalidFeedbackFields({ ...good, difficulty }, range)).toEqual(['difficulty']);
    }
  });

  it('allows a 200-character note and rejects 201', () => {
    expect(invalidFeedbackFields({ ...good, note: 'א'.repeat(200) }, range)).toEqual([]);
    expect(invalidFeedbackFields({ ...good, note: 'א'.repeat(201) }, range)).toEqual(['note']);
  });

  it('rejects a missing day or one outside the allowed range', () => {
    expect(invalidFeedbackFields({ ...good, performedDay: null }, range)).toEqual(['performedDay']);
    expect(invalidFeedbackFields({ ...good, performedDay: '2026-12-16' }, range)).toEqual([
      'performedDay',
    ]);
    expect(toValidFeedback({ ...good, performedDay: '2026-12-07' }, range)).toBeNull();
  });

  it('treats whitespace-only notes as empty', () => {
    expect(normalizeNote('   ')).toBeUndefined();
  });
});
