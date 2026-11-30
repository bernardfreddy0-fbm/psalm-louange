import { useRef, useEffect, useCallback } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { SundayBasic } from '@/lib/api';
import { couleurTypeEvenement } from '@/lib/typesEvenement';

import { isPastSunday, isTodaySunday, getNextSundayId } from '@/lib/dimanches';

// ── Props ─────────────────────────────────────────────────────────────────────

interface SundayCarouselProps {
  sundays: SundayBasic[];
  selectedId: string | null;
  onChange: (id: string) => void;
  /** Optionnel : état du programme sauvegardé par sunday_id */
  programStatus?: Record<string, 'saved' | 'draft'>;
  /** Optionnel : nbre de chants dans le runsheet par sunday_id */
  runsheetCounts?: Record<string, number>;
}

// ── Composant ─────────────────────────────────────────────────────────────────

export default function SundayCarousel({
  sundays,
  selectedId,
  onChange,
  programStatus = {},
  runsheetCounts = {},
}: SundayCarouselProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const cardRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const nextId = getNextSundayId(sundays);

  const scrollToId = useCallback((id: string) => {
    const card = cardRefs.current[id];
    const container = scrollRef.current;
    if (!card || !container) return;
    container.scrollTo({
      left: card.offsetLeft - container.clientWidth / 2 + card.offsetWidth / 2,
      behavior: 'smooth',
    });
  }, []);

  // Auto-centre sur la sélection (ou le prochain dimanche)
  useEffect(() => {
    const target = selectedId || nextId;
    if (target) setTimeout(() => scrollToId(target), 120);
  }, [selectedId, nextId, scrollToId, sundays.length]);

  const scrollBy = (dir: 'left' | 'right') =>
    scrollRef.current?.scrollBy({ left: dir === 'left' ? -300 : 300, behavior: 'smooth' });

  if (!sundays.length) {
    return (
      <div className="h-28 flex items-center justify-center text-sm text-muted-foreground animate-pulse">
        Chargement des dimanches…
      </div>
    );
  }

  return (
    <div className="relative group/carousel select-none">

      {/* Dégradé + flèche gauche */}
      <div className="absolute left-0 top-0 bottom-0 w-12 bg-gradient-to-r from-background to-transparent z-10 pointer-events-none rounded-l-xl" />
      <button
        onClick={() => scrollBy('left')}
        className="absolute left-1.5 top-1/2 -translate-y-1/2 z-20 w-7 h-7 rounded-full bg-card border border-border shadow-sm flex items-center justify-center hover:bg-muted transition-all duration-150 opacity-0 group-hover/carousel:opacity-100"
        aria-label="Dimanches précédents"
      >
        <ChevronLeft size={13} />
      </button>

      {/* Cartes scrollables */}
      <div
        ref={scrollRef}
        className="flex gap-2.5 overflow-x-auto px-10 py-2"
        style={{ scrollbarWidth: 'none', msOverflowStyle: 'none', WebkitOverflowScrolling: 'touch' } as React.CSSProperties}
      >
        {sundays.map(sunday => {
          const past     = isPastSunday(sunday.date);
          const today    = isTodaySunday(sunday.date);
          const isNext   = !past && sunday.id === nextId;
          const selected = selectedId === sunday.id;
          const status   = programStatus[sunday.id];
          const count    = runsheetCounts[sunday.id];

          const d        = new Date(sunday.date + 'T00:00:00');
          const dayStr   = d.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric' });
          const monthStr = d.toLocaleDateString('fr-FR', { month: 'long' });
          const eventColors = sunday.event_id != null ? couleurTypeEvenement(sunday.event_type) : null;

          return (
            <button
              key={sunday.id}
              ref={el => { cardRefs.current[sunday.id] = el; }}
              onClick={() => onChange(sunday.id)}
              className={cn(
                'flex-none w-[128px] rounded-xl border p-3 text-left transition-all duration-200',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50',
                selected
                  ? 'bg-primary text-primary-foreground border-primary shadow-lg scale-[1.05]'
                  : past
                    ? 'bg-muted/20 border-border/30 text-muted-foreground hover:bg-muted/50 opacity-60 hover:opacity-80'
                    : 'bg-card border-border hover:border-primary/40 hover:shadow-md'
              )}
            >
              {/* Badge contextuel */}
              <div className="h-4 mb-1.5 flex items-center gap-1.5 overflow-hidden">
                {today && (
                  <span className={cn('text-[9px] font-extrabold uppercase tracking-wider truncate', selected ? 'text-white/80' : 'text-emerald-500')}>
                    Aujourd'hui
                  </span>
                )}
                {!today && isNext && (
                  <span className={cn('text-[9px] font-extrabold uppercase tracking-wider truncate', selected ? 'text-white/80' : 'text-primary')}>
                    Prochain
                  </span>
                )}
                {past && !today && (
                  <span className={cn('text-[9px] uppercase tracking-wider truncate', selected ? 'text-white/50' : 'text-muted-foreground/50')}>
                    Passé
                  </span>
                )}
                {sunday.is_jeunesse ? <span className="text-[11px] ml-auto shrink-0">🎉</span> : null}
              </div>

              {/* Date */}
              <p className={cn('text-[13px] font-bold capitalize leading-snug', selected ? 'text-white' : 'text-foreground')}>
                {dayStr}
              </p>
              <p className={cn('text-[11px] capitalize', selected ? 'text-white/70' : 'text-muted-foreground')}>
                {monthStr}
              </p>

              {/* Label optionnel */}
              {sunday.label && (
                <p className={cn('text-[10px] mt-0.5 truncate', selected ? 'text-white/60' : 'text-muted-foreground/70')}>
                  {sunday.label}
                </p>
              )}

              {/* Badge d'événement — le service est rattaché à une conférence, un camp… */}
              {eventColors && (
                <p
                  className={cn(
                    'text-[9px] mt-0.5 truncate font-semibold px-1 py-0.5 rounded border w-fit max-w-full',
                    selected
                      ? 'bg-white/15 text-white/90 border-white/20'
                      : `${eventColors.fond} ${eventColors.texte} ${eventColors.bordure}`
                  )}
                >
                  {sunday.event_title}
                </p>
              )}

              {/* Indicateurs */}
              <div className="mt-2 space-y-0.5">
                {status && (
                  <p className={cn(
                    'text-[10px] font-medium leading-none',
                    selected ? 'text-white/70' : status === 'saved' ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-500'
                  )}>
                    {status === 'saved' ? '✓ Programme' : '⏳ En cours'}
                  </p>
                )}
                {count !== undefined && (
                  <p className={cn('text-[10px] leading-none', selected ? 'text-white/60' : 'text-muted-foreground')}>
                    ♪ {count} chant{count !== 1 ? 's' : ''}
                  </p>
                )}
              </div>
            </button>
          );
        })}
      </div>

      {/* Dégradé + flèche droite */}
      <div className="absolute right-0 top-0 bottom-0 w-12 bg-gradient-to-l from-background to-transparent z-10 pointer-events-none rounded-r-xl" />
      <button
        onClick={() => scrollBy('right')}
        className="absolute right-1.5 top-1/2 -translate-y-1/2 z-20 w-7 h-7 rounded-full bg-card border border-border shadow-sm flex items-center justify-center hover:bg-muted transition-all duration-150 opacity-0 group-hover/carousel:opacity-100"
        aria-label="Dimanches suivants"
      >
        <ChevronRight size={13} />
      </button>
    </div>
  );
}
