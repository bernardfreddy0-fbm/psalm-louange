import type { SetlistEntry } from '@/lib/archivesMeta';
import { SetlistEditor } from '@/components/archives/SetlistEditor';
import { CopyButton } from './CopyButton';

/** Onglet « Setlist » : édition des timestamps + copie. */
export function SetlistTab({
  setlist, onSetlistChange,
}: {
  setlist: SetlistEntry[];
  onSetlistChange: (entries: SetlistEntry[]) => void;
}) {
  return (
    <div className="p-5 space-y-4">
      <p className="text-[11px] text-muted-foreground">
        Renseignez les timestamps pour créer la setlist. Format : <span className="font-mono bg-muted px-1 rounded">00:00</span>
      </p>
      <SetlistEditor entries={setlist} onChange={onSetlistChange} />

      {setlist.length > 0 && (
        <div className="border-t border-border pt-4">
          <CopyButton
            text={setlist.map(e => `${e.time} — ${e.title}`).join('\n')}
            label="Copier la setlist"
          />
        </div>
      )}
    </div>
  );
}
