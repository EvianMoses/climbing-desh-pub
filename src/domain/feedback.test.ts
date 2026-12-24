import { describe, expect, it } from 'vitest';
import {
  invalidFeedbackFields,
  normalizeNote,
  percentDone,
  toValidFeedback,
  workoutLines,
  type FeedbackDraft,
} from './feedback.ts';

const range = { min: '2026-12-08', max: '2026-12-15' };
const good: FeedbackDraft = {
  lines: [
    { done: true, note: '' },
    { done: false, note: '  האצבעות כאבו  ' },
    { done: true, note: '' },
  ],
  difficulty: 3,
  performedDay: '2026-12-15',
};

describe('the parts of a workout', () => {
  it('are its lines that are not empty, trimmed', () => {
    expect(workoutLines('חימום 15 דק׳\n\n  4×4 בולדרים \n   \nמתיחות')).toEqual(['חימום 15 דק׳', '4×4 בולדרים', 'מתיחות']);
  });
});

describe('feedback validation', () => {
  it('accepts a complete draft, keeps trimmed notes and drops empty ones', () => {
    expect(invalidFeedbackFields(good, range, 3)).toEqual([]);
    expect(toValidFeedback(good, range, 3)).toEqual({
      percent: 67,
      difficulty: 3,
      lines: [{ done: true }, { done: false, note: 'האצבעות כאבו' }, { done: true }],
      performedDay: '2026-12-15',
    });
  });

  it('works out the percent from the checks', () => {
    expect(percentDone([{ done: false }, { done: false }])).toBe(0);
    expect(percentDone([{ done: true }, { done: false }])).toBe(50);
    expect(percentDone([{ done: true }])).toBe(100);
    expect(percentDone([])).toBe(0);
  });

  it('accepts a workout where nothing was done', () => {
    const none = { ...good, lines: good.lines.map((l) => ({ ...l, done: false })) };
    expect(toValidFeedback(none, range, 3)?.percent).toBe(0);
  });

  it('needs one entry for each line', () => {
    expect(invalidFeedbackFields(good, range, 4)).toEqual(['lines']);
    expect(invalidFeedbackFields({ ...good, lines: [] }, range, 0)).toEqual(['lines']);
  });

  it('rejects difficulty outside whole numbers 1–5', () => {
    for (const difficulty of [null, 0, 6, 2.5]) {
      expect(invalidFeedbackFields({ ...good, difficulty }, range, 3)).toEqual(['difficulty']);
    }
  });

  it('allows a 200-character note on a line and rejects 201', () => {
    const withNote = (note: string) => ({ ...good, lines: [{ done: true, note }, ...good.lines.slice(1)] });
    expect(invalidFeedbackFields(withNote('א'.repeat(200)), range, 3)).toEqual([]);
    expect(invalidFeedbackFields(withNote('א'.repeat(201)), range, 3)).toEqual(['note']);
  });

  it('rejects a missing day or one outside the allowed range', () => {
    expect(invalidFeedbackFields({ ...good, performedDay: null }, range, 3)).toEqual(['performedDay']);
    expect(invalidFeedbackFields({ ...good, performedDay: '2026-12-16' }, range, 3)).toEqual(['performedDay']);
    expect(toValidFeedback({ ...good, performedDay: '2026-12-07' }, range, 3)).toBeNull();
  });

  it('treats whitespace-only notes as empty', () => {
    expect(normalizeNote('   ')).toBeUndefined();
  });
});
