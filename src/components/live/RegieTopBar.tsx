import { LivePilotControls } from '@/components/live/LivePilotControls';
import type { UseLiveService } from '@/hooks/useLiveService';

type El = { id: string; songTitle?: string; label?: string; songKey?: string };

function clock(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

function Card({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={'rounded-xl border border-slate-800 bg-slate-900/60 px-3 py-2 ' + className}>{children}</div>
  );
}

/** Barre supérieure du cockpit régie : date · heure · direct + chrono · élément courant · pilotage. */
export function RegieTopBar({ live, sundayId, sundayDate, canPilot }: {
  live: UseLiveService;
  sundayId: number;
  sundayDate?: string;
  canPilot: boolean;
}) {
  const status = live.state?.status ?? 'idle';
  const isLive = status === 'live';
  const startedAt = live.state?.startedAt ?? null;
  const pausedAt = live.state?.pausedAt ?? null;
  const isPaused = !!pausedAt;
  // Même règle que le résolveur : en pause, le temps est gelé à l'instant de pause.
  const elapsedSec = isLive && startedAt ? ((pausedAt ?? live.now) - startedAt) / 1000 : 0;

  const seq = (live.sequences as El[]) ?? [];
  const idx = live.current?.index ?? -1;
  const currentEl = idx >= 0 ? seq[idx] : undefined;
  const currentTitle = currentEl?.songTitle || currentEl?.label || '—';

  const dateLabel = sundayDate
    ? new Date(sundayDate).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })
    : '—';

  return (
    <div className="mb-3 flex flex-wrap items-center gap-2">
      <Card>
        <div className="text-[10px] uppercase tracking-widest text-slate-500">Dimanche</div>
        <div className="text-sm font-bold capitalize text-slate-100">{dateLabel}</div>
      </Card>

      <Card className={
        isPaused ? 'border-amber-500/60 bg-amber-500/10'
        : isLive ? 'border-emerald-600/50 bg-emerald-500/10' : ''
      }>
        <div className="flex items-center gap-2">
          <span className={'h-2 w-2 rounded-full ' + (
            isPaused ? 'bg-amber-400' : isLive ? 'animate-pulse bg-emerald-400' : 'bg-slate-600'
          )} />
          <span className={'text-sm font-black ' + (
            isPaused ? 'text-amber-400' : isLive ? 'text-emerald-400' : 'text-slate-400'
          )}>
            {isPaused ? 'EN PAUSE' : isLive ? 'EN DIRECT' : status === 'ended' ? 'TERMINÉ' : 'EN ATTENTE'}
          </span>
          {isLive && (
            <span className={'tabular-nums text-sm font-bold ' + (isPaused ? 'text-amber-300' : 'text-emerald-300')}>
              {clock(elapsedSec)}
            </span>
          )}
        </div>
      </Card>

      <Card className="min-w-[180px]">
        <div className="text-[10px] uppercase tracking-widest text-slate-500">Élément courant</div>
        <div className="flex items-center gap-2">
          <span className="truncate text-sm font-bold text-slate-100">{currentTitle}</span>
          {currentEl?.songKey && (
            <span className="rounded border border-slate-700 px-1.5 text-[10px] font-semibold text-slate-400">
              {currentEl.songKey}
            </span>
          )}
        </div>
      </Card>

      {canPilot && sundayId > 0 && (
        <div className="ml-auto"><LivePilotControls sundayId={sundayId} live={live} /></div>
      )}
    </div>
  );
}
