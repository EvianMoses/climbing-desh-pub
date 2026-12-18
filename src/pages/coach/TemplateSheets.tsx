import { useId, useState } from 'react';
import type { TemplateRecord } from '../../data/records.ts';
import { createTemplate, deleteTemplate, updateTemplate } from '../../data/templates.ts';
import { WORKOUT_TEXT_MAX_LENGTH } from '../../domain/types.ts';
import { db } from '../../firebase.ts';
import { ConfirmButton } from '../../ui/ConfirmButton.tsx';
import { Sheet } from '../../ui/Sheet.tsx';
import { useCoach } from './context.ts';

const firstLine = (text: string) => text.split('\n').find((line) => line.trim() !== '') ?? '';

/** The templates with a search box: for managing them (C5) and for loading one (C3). */
export function TemplateList({ onPick }: { onPick: (template: TemplateRecord) => void }) {
  const { templates } = useCoach();
  const [search, setSearch] = useState('');
  const term = search.trim();
  const found = templates.filter((t) => t.name.includes(term) || t.text.includes(term));
  return (
    <>
      <input
        type="search"
        className="search"
        aria-label="חיפוש תבנית"
        placeholder="חיפוש תבנית"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />
      <div className="panel glass clear">
        {found.map((t) => (
          <button key={t.id} type="button" className="list-row" onClick={() => onPick(t)}>
            <span className="list-main">
              <strong>{t.name}</strong>
              <span className="muted one-line">{firstLine(t.text)}</span>
            </span>
          </button>
        ))}
        {found.length === 0 && (
          <p className="empty">{templates.length === 0 ? 'עוד אין תבניות.' : 'אין תבנית כזו.'}</p>
        )}
      </div>
    </>
  );
}

/** Choosing a template to load into the workout being written. */
export function TemplatePicker({ onPick, onClose }: { onPick: (t: TemplateRecord) => void; onClose: () => void }) {
  return (
    <Sheet label="טעינת תבנית" onClose={onClose}>
      <div className="sheet-head">
        <h2>טעינת תבנית</h2>
        <button type="button" className="text-button" onClick={onClose}>
          סגירה
        </button>
      </div>
      <TemplateList onPick={onPick} />
    </Sheet>
  );
}

interface EditorProps {
  /** An existing template to change. */
  template?: TemplateRecord;
  /** What a new one starts with, for "save as template". */
  start?: { name: string; text: string };
  onClose: () => void;
}

export function TemplateEditor({ template, start, onClose }: EditorProps) {
  const { follow } = useCoach();
  const id = useId();
  const [name, setName] = useState(template?.name ?? start?.name ?? '');
  const [text, setText] = useState(template?.text ?? start?.text ?? '');
  const title = template ? 'עריכת תבנית' : start ? 'שמירה כתבנית' : 'תבנית חדשה';

  const save = () => {
    const saving = template ? updateTemplate(db, template.id, { name, text }) : createTemplate(db, { name, text });
    follow(saving, `התבנית ״${name.trim()}״ לא נשמרה.`);
    onClose();
  };

  return (
    <Sheet label={title} onClose={onClose}>
      <div className="sheet-head">
        <h2>{title}</h2>
        <button type="button" className="text-button" onClick={onClose}>
          ביטול
        </button>
      </div>
      <div className="field">
        <label htmlFor={`${id}-name`}>שם התבנית</label>
        <input id={`${id}-name`} maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
      </div>
      <div className="field">
        <label htmlFor={`${id}-text`}>טקסט</label>
        <textarea
          id={`${id}-text`}
          className="writing"
          rows={6}
          maxLength={WORKOUT_TEXT_MAX_LENGTH}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
      </div>
      <button type="button" className="button" disabled={name.trim() === '' || text.trim() === ''} onClick={save}>
        שמירה
      </button>
      {template && (
        <ConfirmButton
          label="מחיקת התבנית"
          question={`למחוק את ״${template.name}״? אימונים שנכתבו ממנה לא משתנים.`}
          action="מחיקה"
          onConfirm={() => {
            follow(deleteTemplate(db, template.id), `המחיקה של ״${template.name}״ לא הצליחה.`);
            onClose();
          }}
        />
      )}
    </Sheet>
  );
}
