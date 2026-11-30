import { useQuery } from '@tanstack/react-query';
import { fetchNextSundays } from '@/lib/archivesMeta';
import { Calendar, User, BookOpen } from 'lucide-react';

function formatDate(iso: string): string {
  return new Date(iso + 'T00:00:00').toLocaleDateString('fr-FR', {
    weekday: 'long', day: 'numeric', month: 'long',
  });
}

function daysUntil(iso: string): number {
  const diff = new Date(iso + 'T00:00:00').getTime() - new Date().setHours(0,0,0,0);
  return Math.ceil(diff / 86400000);
}

export default function VideoPlanningPage() {
  const { data: sundays = [], isLoading } = useQuery({
    queryKey: ['next-sundays'],
    queryFn:  fetchNextSundays,
  });

  if (isLoading) {
    return (
      <div className="space-y-3">
        {[...Array(4)].map((_, i) => (
          <div key={i} className="h-16 rounded-xl bg-muted animate-pulse" />
        ))}
      </div>
    );
  }

  if (sundays.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 gap-3 text-muted-foreground">
        <Calendar className="w-10 h-10 opacity-30" />
        <p className="text-sm">Aucun dimanche planifié dans les 8 prochaines semaines</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {sundays.map((s, idx) => {
        const days = daysUntil(s.sunday_date);
        const isNext = idx === 0;
        return (
          <div
            key={s.sunday_id}
            className={`rounded-xl border p-4 flex items-center gap-4
              ${isNext
                ? 'border-primary/30 bg-primary/5'
                : 'border-border bg-card'
              }`}
          >
            {/* Date */}
            <div className="w-32 shrink-0">
              <p className={`text-sm font-semibold capitalize ${isNext ? 'text-primary' : 'text-foreground'}`}>
                {formatDate(s.sunday_date)}
              </p>
              <p className="text-xs text-muted-foreground mt-0.5">
                {days === 0 ? "Aujourd'hui" : days === 1 ? 'Demain' : `J−${days}`}
              </p>
            </div>

            {/* Vidéaste */}
            <div className="flex-1 flex items-center gap-2">
              <User className="w-4 h-4 text-muted-foreground/50 shrink-0" />
              {s.assignment ? (
                <span className="text-sm text-foreground">
                  {s.assignment.first_name} {s.assignment.last_name}
                </span>
              ) : (
                <span className="text-sm text-muted-foreground italic">Non assigné</span>
              )}
            </div>

            {/* Programme badge */}
            <div className="shrink-0">
              {s.has_programme ? (
                <span className="flex items-center gap-1 text-[10px] font-medium text-amber-400 bg-amber-500/10 border border-amber-500/20 rounded-full px-2 py-0.5">
                  <BookOpen className="w-3 h-3" />
                  Programme
                </span>
              ) : (
                <span className="text-[10px] text-muted-foreground/40">—</span>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
