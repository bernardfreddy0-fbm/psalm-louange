import { Plus, Trash2 } from 'lucide-react';
import type { SetlistEntry } from '@/lib/archivesMeta';

interface SetlistEditorProps {
  entries: SetlistEntry[];
  onChange: (entries: SetlistEntry[]) => void;
}

export function SetlistEditor({ entries, onChange }: SetlistEditorProps) {
  function update(index: number, field: keyof SetlistEntry, value: string) {
    const next = entries.map((e, i) => i === index ? { ...e, [field]: value } : e);
    onChange(next);
  }

  function add() {
    onChange([...entries, { time: '', title: '' }]);
  }

  function remove(index: number) {
    onChange(entries.filter((_, i) => i !== index));
  }

  function moveUp(index: number) {
    if (index === 0) return;
    const next = [...entries];
    [next[index - 1], next[index]] = [next[index], next[index - 1]];
    onChange(next);
  }

  function moveDown(index: number) {
    if (index === entries.length - 1) return;
    const next = [...entries];
    [next[index], next[index + 1]] = [next[index + 1], next[index]];
    onChange(next);
  }

  return (
    <div className="space-y-2">
      {entries.length === 0 && (
        <p className="text-xs text-muted-foreground italic text-center py-4">
          Aucune entrée. Ajoutez des timestamps pour la setlist.
        </p>
      )}

      {entries.map((entry, i) => (
        <div key={i} className="flex items-center gap-2">
          {/* Drag handle (décoratif, réordonnement via boutons) */}
          <div className="flex flex-col gap-0.5 shrink-0">
            <button
              type="button"
              onClick={() => moveUp(i)}
              disabled={i === 0}
              className="w-4 h-3 flex items-center justify-center text-muted-foreground hover:text-foreground disabled:opacity-20 transition-colors"
              aria-label="Monter"
            >
              <svg viewBox="0 0 10 6" width="10" height="6" fill="none" stroke="currentColor" strokeWidth="1.5">
                <path d="M1 5L5 1L9 5" />
              </svg>
            </button>
            <button
              type="button"
              onClick={() => moveDown(i)}
              disabled={i === entries.length - 1}
              className="w-4 h-3 flex items-center justify-center text-muted-foreground hover:text-foreground disabled:opacity-20 transition-colors"
              aria-label="Descendre"
            >
              <svg viewBox="0 0 10 6" width="10" height="6" fill="none" stroke="currentColor" strokeWidth="1.5">
                <path d="M1 1L5 5L9 1" />
              </svg>
            </button>
          </div>

          {/* Timestamp */}
          <input
            type="text"
            value={entry.time}
            onChange={e => update(i, 'time', e.target.value)}
            placeholder="00:00"
            className="w-16 shrink-0 text-xs font-mono bg-muted border border-border rounded-lg px-2 py-1.5 text-foreground focus:outline-none focus:ring-1 focus:ring-primary text-center"
          />

          {/* Titre */}
          <input
            type="text"
            value={entry.title}
            onChange={e => update(i, 'title', e.target.value)}
            placeholder="Titre du chant / moment"
            className="flex-1 text-xs bg-muted border border-border rounded-lg px-2.5 py-1.5 text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
          />

          <button
            type="button"
            onClick={() => remove(i)}
            className="w-7 h-7 shrink-0 flex items-center justify-center rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors"
            aria-label="Supprimer"
          >
            <Trash2 size={13} />
          </button>
        </div>
      ))}

      <button
        type="button"
        onClick={add}
        className="flex items-center gap-1.5 text-xs text-primary hover:text-primary/80 font-medium mt-1 transition-colors"
      >
        <Plus size={13} />
        Ajouter une entrée
      </button>
    </div>
  );
}
