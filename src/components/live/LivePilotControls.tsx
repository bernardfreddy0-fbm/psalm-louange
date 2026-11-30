import { useQueryClient } from '@tanstack/react-query';
import { toast } from '@/components/ui/toast';
import { startLive, endLive, setLiveAnchor, resetLive, pauseLive, resumeLive } from '@/lib/live';
import type { UseLiveService } from '@/hooks/useLiveService';

type El = { id: string };

export function LivePilotControls({ sundayId, live }: { sundayId: number; live: UseLiveService }) {
  const qc = useQueryClient();
  const seq = (live.sequences as El[]) ?? [];
  const idx = live.current?.index ?? -1;
  const status = live.state?.status ?? 'idle';
  const isPaused = !!live.state?.pausedAt;

  const invalidate = () => qc.invalidateQueries({ queryKey: ['live', sundayId] });

  async function run(fn: () => Promise<unknown>, ok: string) {
    try { await fn(); await invalidate(); toast.success(ok); }
    catch { toast.error('Action impossible'); }
  }

  const goTo = (i: number) => {
    if (i < 0 || i >= seq.length) return;
    return run(() => setLiveAnchor(sundayId, seq[i].id), 'Position mise à jour');
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      {status !== 'live' ? (
        <>
          <button onClick={() => run(() => startLive(sundayId), 'Service démarré')}
            className="px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-bold">▶ Démarrer</button>
          {status === 'ended' && (
            <button onClick={() => { if (confirm('Réinitialiser ce service (efface le bilan) ?')) run(() => resetLive(sundayId), 'Service réinitialisé'); }}
              className="px-3 py-1.5 rounded-lg border text-xs font-semibold">↺ Réinitialiser</button>
          )}
        </>
      ) : (
        <>
          <button onClick={() => goTo(idx - 1)} disabled={idx <= 0}
            className="px-3 py-1.5 rounded-lg border text-xs font-semibold disabled:opacity-40">◀ Préc</button>
          <button onClick={() => goTo(idx + 1)} disabled={idx < 0 || idx >= seq.length - 1}
            className="px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-bold disabled:opacity-40">Suivant ▶</button>
          <button onClick={() => goTo(idx < 0 ? 0 : idx)}
            className="px-3 py-1.5 rounded-lg border text-xs font-semibold">⟳ Nous sommes ici</button>
          {isPaused ? (
            <button onClick={() => run(() => resumeLive(sundayId), 'Service repris')}
              className="px-3 py-1.5 rounded-lg bg-amber-500 text-white text-xs font-bold">▶ Reprendre</button>
          ) : (
            <button onClick={() => run(() => pauseLive(sundayId), 'Chrono en pause')}
              className="px-3 py-1.5 rounded-lg border border-amber-500/60 text-amber-500 text-xs font-semibold">⏸ Pause</button>
          )}
          <button onClick={() => { if (confirm('Annuler le service en cours (aucun bilan) ?')) run(() => resetLive(sundayId), 'Service annulé'); }}
            className="px-3 py-1.5 rounded-lg border text-xs font-semibold ml-auto">✕ Annuler</button>
          <button onClick={() => { if (confirm('Terminer le service ?')) run(() => endLive(sundayId), 'Service terminé'); }}
            className="px-3 py-1.5 rounded-lg border text-xs font-semibold">⏹ Terminer</button>
        </>
      )}
    </div>
  );
}
