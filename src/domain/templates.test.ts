import { describe, expect, it } from 'vitest';
import { insertTemplate, suggestTemplateName } from './templates.ts';

describe('insertTemplate', () => {
  it('fills an empty editor with the template', () => {
    expect(insertTemplate('', 'תלייה 5x10\nחימום')).toBe('תלייה 5x10\nחימום');
    expect(insertTemplate('  \n ', '  תלייה  ')).toBe('תלייה');
  });

  it('adds the template after text that is already written', () => {
    expect(insertTemplate('חימום 15 דק׳\n', 'תלייה 5x10')).toBe('חימום 15 דק׳\n\nתלייה 5x10');
  });

  it('leaves the text alone when the template is empty', () => {
    expect(insertTemplate('חימום', '   ')).toBe('חימום');
  });
});

describe('suggestTemplateName', () => {
  it('uses the first non-empty line', () => {
    expect(suggestTemplateName('\n  כוח אצבעות  \nתלייה')).toBe('כוח אצבעות');
  });

  it('shortens long lines', () => {
    expect(suggestTemplateName('א'.repeat(50), 10)).toBe(`${'א'.repeat(9)}…`);
  });
});
