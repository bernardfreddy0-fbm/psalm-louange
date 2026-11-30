import { useState, useEffect } from 'react';
import { registerWidget, type LiveWidgetProps } from '@/components/live/widgetCatalog';
import { saveNotes } from '@/lib/live';

export function NotesWidget({ live, sundayId, canPilot }: LiveWidgetProps) {
  const [text, setText] = useState('');
  useEffect(() => { setText(live.data?.notes ?? ''); }, [live.data?.notes]);
  return (
    <div className="p-3 text-sm flex flex-col h-full">
      <textarea
        className="flex-1 mt-1 w-full resize-none rounded-lg border bg-transparent p-2 text-xs"
        value={text} readOnly={!canPilot} onChange={e => setText(e.target.value)}
        onBlur={() => canPilot && saveNotes(sundayId, text)}
        placeholder={canPilot ? 'Note pour l\'équipe…' : 'Aucune note'} />
    </div>
  );
}

registerWidget({ type: 'notes', title: 'Notes', icon: '📝', defaultLayout: { w: 3, h: 4, minW: 2, minH: 2 }, Component: NotesWidget });
