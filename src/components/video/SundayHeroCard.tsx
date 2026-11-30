import { useState } from 'react';
import { Radio, CheckCircle2, Circle } from 'lucide-react';
import type { NextSunday } from '@/lib/archivesMeta';

interface Props {
  sunday: NextSunday | null;
}

const CHECKLIST_ITEMS = [
  { id: 'arrive', time: '9h20', label: 'Arrivée équipe' },
  { id: 'test',   time: '9h30', label: 'Test vidéo + réglages' },
  { id: 'live',   time: '9h55', label: 'Lancement LIVE' },
] as const;

type CheckId = typeof CHECKLIST_ITEMS[number]['id'];

function formatDate(iso: string): string {
  return new Date(iso + 'T00:00:00').toLocaleDateString('fr-FR', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
  });
}

function daysUntil(iso: string): number {
  const diff = new Date(iso + 'T00:00:00').getTime() - new Date().setHours(0,0,0,0);
  return Math.ceil(diff / 86400000);
}

function initials(first: string, last: string): string {
  return `${first[0] ?? ''}${last[0] ?? ''}`.toUpperCase();
}

export function SundayHeroCard({ sunday }: Props) {
  const [checked, setChecked] = useState<Record<CheckId, boolean>>({
    arrive: false, test: false, live: false,
  });

  if (!sunday) {
    return (
      <div className="rounded-xl border border-border bg-card p-5 flex items-center justify-center min-h-[140px]">
        <p className="text-sm text-muted-foreground">Aucun dimanche planifié</p>
      </div>
    );
  }

  const days = daysUntil(sunday.sunday_date);
  const a    = sunday.assignment;

  return (
    <div className="rounded-xl border border-primary/30 bg-gradient-to-br from-primary/8 to-primary/3 p-5">
      {/* Header */}
      <div className="flex items-start justify-between mb-4">
        <div>
          <p className="text-[10px] text-primary uppercase tracking-widest font-semibold mb-0.5 flex items-center gap-1.5">
            <Radio className="w-3 h-3" />
            {days === 0 ? "Aujourd'hui" : days === 1 ? 'Demain' : `Dans ${days} jours`}
          </p>
          <p className="text-base font-bold text-foreground capitalize">
            {formatDate(sunday.sunday_date)}
          </p>
        </div>
        {a ? (
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-full bg-gradient-to-br from-primary to-purple-600 flex items-center justify-center text-xs font-bold text-white shrink-0">
              {initials(a.first_name, a.last_name)}
            </div>
            <div className="text-right hidden sm:block">
              <p className="text-xs font-medium text-foreground">{a.first_name} {a.last_name}</p>
              <p className="text-[10px] text-muted-foreground">Vidéaste</p>
            </div>
          </div>
        ) : (
          <span className="text-[10px] text-muted-foreground border border-border rounded-full px-2 py-0.5">
            Non assigné
          </span>
        )}
      </div>

      {/* Checklist — état local uniquement, remet à zéro au rechargement */}
      <div className="space-y-1.5">
        {CHECKLIST_ITEMS.map(item => (
          <button
            key={item.id}
            onClick={() => setChecked(p => ({ ...p, [item.id]: !p[item.id] }))}
            className="w-full flex items-center gap-2.5 text-left group"
          >
            {checked[item.id]
              ? <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              : <Circle className="w-4 h-4 text-muted-foreground/40 group-hover:text-muted-foreground shrink-0" />
            }
            <span className="text-xs text-muted-foreground w-8 shrink-0">{item.time}</span>
            <span className={`text-xs ${checked[item.id] ? 'text-muted-foreground line-through' : 'text-foreground/80'}`}>
              {item.label}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
