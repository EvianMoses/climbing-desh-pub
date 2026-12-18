import { useId, useState } from 'react';
import { insertTemplate, suggestTemplateName } from '../../domain/templates.ts';
import { WORKOUT_TEXT_MAX_LENGTH } from '../../domain/types.ts';
import { TemplateEditor, TemplatePicker } from './TemplateSheets.tsx';

export interface Draft {
  text: string;
  /** The template it started from, when it was loaded into an empty box. */
  templateId?: string;
}

interface Props {
  label: string;
  draft: Draft;
  onChange: (draft: Draft) => void;
  /** The trainee's previous workout, to copy. */
  previous?: string;
}

/** The box a workout is written in, with loading and saving templates (docs/SCREENS.md, C3 and C9; ADR-013). */
export function WorkoutText({ label, draft, onChange, previous }: Props) {
  const id = useId();
  const [sheet, setSheet] = useState<'none' | 'pick' | 'save'>('none');
  const empty = draft.text.trim() === '';

  const insert = (text: string, templateId?: string) => {
    onChange({
      text: insertTemplate(draft.text, text).slice(0, WORKOUT_TEXT_MAX_LENGTH),
      templateId: empty ? templateId : draft.templateId,
    });
  };

  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="tools">
        <button type="button" className="button small quiet" onClick={() => setSheet('pick')}>
          טעינת תבנית
        </button>
        {previous && (
          <button type="button" className="button small quiet" onClick={() => insert(previous)}>
            העתקת האימון הקודם
          </button>
        )}
        {!empty && (
          <button type="button" className="button small quiet" onClick={() => setSheet('save')}>
            שמירה כתבנית
          </button>
        )}
      </div>
      <textarea
        id={id}
        className="writing"
        rows={6}
        placeholder="כל תרגיל בשורה"
        maxLength={WORKOUT_TEXT_MAX_LENGTH}
        value={draft.text}
        onChange={(e) => {
          const text = e.target.value;
          onChange({ text, templateId: text.trim() === '' ? undefined : draft.templateId });
        }}
      />
      {sheet === 'pick' && (
        <TemplatePicker
          onClose={() => setSheet('none')}
          onPick={(t) => {
            insert(t.text, t.id);
            setSheet('none');
          }}
        />
      )}
      {sheet === 'save' && (
        <TemplateEditor
          start={{ name: suggestTemplateName(draft.text), text: draft.text }}
          onClose={() => setSheet('none')}
        />
      )}
    </div>
  );
}
