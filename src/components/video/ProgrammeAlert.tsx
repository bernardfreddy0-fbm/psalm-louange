import { BookOpen } from 'lucide-react';
import type { NextSunday } from '@/lib/archivesMeta';

interface Props {
  sunday: NextSunday | null;
}

export function ProgrammeAlert({ sunday }: Props) {
  if (!sunday) return null;

  if (!sunday.has_programme) {
    return (
      <div className="rounded-xl border border-border bg-muted/30 p-4 flex items-center gap-3">
        <div className="w-8 h-8 rounded-lg bg-muted flex items-center justify-center shrink-0">
          <BookOpen className="w-4 h-4 text-muted-foreground" />
        </div>
        <div>
          <p className="text-sm font-medium text-muted-foreground">Programme du culte</p>
          <p className="text-xs text-muted-foreground/60">Pas encore disponible pour ce dimanche</p>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-amber-500/30 bg-amber-500/8 p-4 flex items-center gap-3">
      <div className="w-8 h-8 rounded-lg bg-amber-500/15 flex items-center justify-center shrink-0">
        <BookOpen className="w-4 h-4 text-amber-400" />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-semibold text-amber-300">Programme du culte disponible</p>
        <p className="text-xs text-amber-400/70 truncate">
          {sunday.sunday_label ?? sunday.sunday_date}
        </p>
      </div>
    </div>
  );
}
