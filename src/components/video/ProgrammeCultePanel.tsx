import { SEQUENCE_TYPE_LABELS, type ProgrammeCulte } from '@/lib/archivesMeta';

/** Affiche les séquences du programme du culte associé au dimanche. */
export function ProgrammeCultePanel({ programme }: { programme: ProgrammeCulte }) {
  return (
    <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-4 space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold text-amber-300 uppercase tracking-wide">
          Programme du culte
        </p>
        <p className="text-[10px] text-muted-foreground">
          par {programme.submitted_by_name}
        </p>
      </div>
      <div className="space-y-1.5">
        {programme.sequences.map((seq, idx) => (
          <div key={idx} className="flex items-start gap-2 text-sm">
            <span className="text-muted-foreground/50 text-xs w-4 mt-0.5">{seq.ordre}.</span>
            <span className="text-xs font-medium text-amber-300/80 w-20 shrink-0">
              {SEQUENCE_TYPE_LABELS[seq.type]}
            </span>
            <span className="text-xs text-foreground/70 flex-1">
              {seq.titre || seq.notes || '—'}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
