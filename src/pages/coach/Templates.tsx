import { useState } from 'react';
import type { TemplateRecord } from '../../data/records.ts';
import { Header } from '../../ui/Header.tsx';
import { CoachMenu } from './CoachMenu.tsx';
import { TemplateEditor, TemplateList } from './TemplateSheets.tsx';

/** docs/SCREENS.md, C5. */
export function Templates() {
  const [editing, setEditing] = useState<TemplateRecord | 'new' | null>(null);
  return (
    <main className="page tabbed">
      <Header start={<CoachMenu />} title="תבניות">
        <button type="button" className="button small outline" onClick={() => setEditing('new')}>
          + תבנית חדשה
        </button>
      </Header>
      <TemplateList onPick={setEditing} />
      {editing && (
        <TemplateEditor template={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />
      )}
    </main>
  );
}
