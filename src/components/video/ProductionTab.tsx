import { Check } from 'lucide-react';
import {
  STATUS_LABELS, STATUS_COLORS,
  type Checklist, type VideoStatus, type AEFVMember,
} from '@/lib/archivesMeta';

const CHECKLIST_LABELS: { key: keyof Checklist; label: string }[] = [
  { key: 'montage',        label: 'Montage terminé' },
  { key: 'subtitles',      label: 'Sous-titres ajoutés' },
  { key: 'thumbnail',      label: 'Miniature validée' },
  { key: 'description_yt', label: 'Description YouTube mise à jour' },
  { key: 'published',      label: 'Vidéo publiée' },
];

/** Onglet « Production » : statut, équipe, checklist post-prod, notes internes. */
export function ProductionTab({
  status, onStatusChange,
  team,
  filmedBy, onFilmedByChange,
  assignedTo, onAssignedToChange,
  checklist, onToggleChecklist, doneCount,
  notes, onNotesChange,
}: {
  status: VideoStatus;
  onStatusChange: (s: VideoStatus) => void;
  team: AEFVMember[];
  filmedBy: string | null;
  onFilmedByChange: (id: string | null) => void;
  assignedTo: string | null;
  onAssignedToChange: (id: string | null) => void;
  checklist: Checklist;
  onToggleChecklist: (key: keyof Checklist) => void;
  doneCount: number;
  notes: string;
  onNotesChange: (v: string) => void;
}) {
  return (
    <div className="p-5 space-y-6">

      {/* Statut */}
      <div className="space-y-2">
        <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wide">
          Statut de production
        </p>
        <div className="grid grid-cols-2 gap-1.5">
          {(['brut', 'montage', 'validation', 'publie'] as VideoStatus[]).map(s => (
            <button
              key={s}
              type="button"
              onClick={() => onStatusChange(s)}
              className={`text-xs font-semibold py-2 px-3 rounded-lg border-2 transition-colors ${
                status === s
                  ? `${STATUS_COLORS[s]} border-current`
                  : 'border-border text-muted-foreground hover:border-border/80'
              }`}
            >
              {STATUS_LABELS[s]}
            </button>
          ))}
        </div>
      </div>

      {/* Équipe assignée */}
      {team.length > 0 && (
        <div className="space-y-3">
          <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wide">
            Équipe
          </p>
          <div className="space-y-1.5">
            <label className="text-[11px] text-muted-foreground">A filmé</label>
            <select
              value={filmedBy ?? ''}
              onChange={e => onFilmedByChange(e.target.value || null)}
              className="w-full text-sm bg-muted border border-border rounded-lg px-3 py-2 text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
            >
              <option value="">— Non renseigné</option>
              {team.map(m => (
                <option key={m.id} value={m.id}>
                  {m.first_name} {m.last_name}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <label className="text-[11px] text-muted-foreground">Responsable montage</label>
            <select
              value={assignedTo ?? ''}
              onChange={e => onAssignedToChange(e.target.value || null)}
              className="w-full text-sm bg-muted border border-border rounded-lg px-3 py-2 text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
            >
              <option value="">— Non assigné</option>
              {team.map(m => (
                <option key={m.id} value={m.id}>
                  {m.first_name} {m.last_name}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}

      {/* Checklist */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wide">
            Checklist de post-production
          </p>
          <span className={`text-[11px] font-bold ${doneCount === 5 ? 'text-success' : doneCount > 0 ? 'text-warning' : 'text-muted-foreground'}`}>
            {doneCount}/5
          </span>
        </div>
        <div className="h-1.5 bg-muted rounded-full overflow-hidden mb-4">
          <div
            className={`h-full rounded-full transition-all duration-300 ${doneCount === 5 ? 'bg-success' : 'bg-primary'}`}
            style={{ width: `${(doneCount / 5) * 100}%` }}
          />
        </div>
        <div className="space-y-3">
          {CHECKLIST_LABELS.map(({ key, label }) => (
            <label key={key} className="flex items-center gap-3 cursor-pointer group">
              <div
                onClick={() => onToggleChecklist(key)}
                className={`w-5 h-5 rounded-md border-2 flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                  checklist[key]
                    ? 'bg-success border-success'
                    : 'border-border group-hover:border-primary'
                }`}
              >
                {checklist[key] && <Check size={11} className="text-white" strokeWidth={2.5} />}
              </div>
              <span className={`text-sm transition-colors ${checklist[key] ? 'line-through text-muted-foreground' : 'text-foreground'}`}>
                {label}
              </span>
            </label>
          ))}
        </div>
      </div>

      {/* Notes */}
      <div className="space-y-1.5">
        <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wide">
          Notes internes (équipe)
        </label>
        <textarea
          value={notes}
          onChange={e => onNotesChange(e.target.value)}
          rows={4}
          placeholder="Remarques, retours techniques, points à corriger…"
          className="w-full text-sm bg-muted border border-border rounded-lg px-3 py-2 text-foreground resize-y focus:outline-none focus:ring-1 focus:ring-primary leading-relaxed"
        />
        <p className="text-[10px] text-muted-foreground">
          Notes internes uniquement — non publiées sur YouTube.
        </p>
      </div>
    </div>
  );
}
