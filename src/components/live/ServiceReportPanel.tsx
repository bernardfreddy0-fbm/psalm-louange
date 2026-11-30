import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getReport } from '@/lib/live';
import { sequencesToTimeline } from '@/lib/liveResolver';
import {
  buildServiceReport, reportTotals, formatSec, formatDelta, type ReportRow,
} from '@/lib/serviceReport';
import { cn } from '@/lib/utils';

/**
 * Bilan d'après-service : ce qui était prévu face à ce qui s'est passé.
 *
 * L'intérêt n'est pas la durée totale — on la connaissait déjà — mais le DÉTAIL
 * par élément : c'est là qu'on voit qu'un bumper de 30 secondes en a duré dix-sept.
 * Sans cette lecture, on ne peut que constater ; avec elle, on corrige la fois
 * suivante.
 */

function fmtHeure(ms: number): string {
  return new Date(ms).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
}

/** Libellé de repli pour un élément jamais atteint : aucun événement ne le nomme. */
function libellesDuDeroule(sequences: unknown[]): Map<string, { label: string; section?: string }> {
  const m = new Map<string, { label: string; section?: string }>();
  for (const raw of Array.isArray(sequences) ? sequences : []) {
    if (!raw || typeof raw !== 'object') continue;
    const e = raw as Record<string, unknown>;
    if (typeof e.id !== 'string') continue;
    const label = (typeof e.songTitle === 'string' && e.songTitle)
      || (typeof e.label === 'string' && e.label) || '—';
    m.set(e.id, { label, section: typeof e.section === 'string' ? e.section : undefined });
  }
  return m;
}

/** Couleur de l'écart : vert si tenu, ambre si notable, rouge si le minutage a cédé. */
function tonDeLEcart(row: ReportRow): string {
  if (row.deltaSec === null || row.plannedSec === null) return 'text-slate-500';
  const ratio = Math.abs(row.deltaSec) / Math.max(row.plannedSec, 30);
  if (ratio < 0.15) return 'text-emerald-400';
  if (ratio < 0.5) return 'text-amber-400';
  return 'text-rose-400';
}

function BarreEcart({ row }: { row: ReportRow }) {
  if (row.plannedSec === null || row.actualSec === null) {
    return <div className="h-1.5 rounded-full bg-slate-800" />;
  }
  const ratio = row.actualSec / row.plannedSec;
  const debordement = ratio > 1.15;
  return (
    <div className="h-1.5 overflow-hidden rounded-full bg-slate-800">
      <div
        className={cn('h-full rounded-full', debordement ? 'bg-rose-500' : 'bg-emerald-500')}
        style={{ width: `${Math.max(4, Math.min(100, ratio * 100))}%` }}
      />
    </div>
  );
}

export function ServiceReportPanel({ sundayId, sequences, endedAt }: {
  sundayId: number;
  /** Déroulé courant, pour les durées prévues et les libellés. */
  sequences: unknown[];
  /** Fin du service ; à défaut, l'instant courant (bilan « en cours »). */
  endedAt?: number | null;
}) {
  const { data, isLoading } = useQuery({
    queryKey: ['live-report', sundayId],
    queryFn: () => getReport(sundayId),
    enabled: sundayId > 0,
  });

  const timeline = useMemo(() => sequencesToTimeline(sequences), [sequences]);
  const noms = useMemo(() => libellesDuDeroule(sequences), [sequences]);

  const rows = useMemo(() => {
    if (!data) return [];
    const fin = data.ended_at ?? endedAt ?? Date.now();
    return buildServiceReport(data.events, timeline, fin);
  }, [data, timeline, endedAt]);

  const totaux = useMemo(() => reportTotals(rows), [rows]);

  if (isLoading) return <div className="mt-4 text-xs text-slate-500">Chargement du bilan…</div>;
  if (!data) return null;

  const aDuDetail = rows.some(r => r.actualSec !== null);

  return (
    <div className="mt-4 rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-sm font-bold text-slate-100">Bilan du service</h2>
        {data.started_at && (
          <span className="text-[11px] text-slate-500">
            {fmtHeure(data.started_at)}{data.ended_at ? ` → ${fmtHeure(data.ended_at)}` : ''}
          </span>
        )}
      </div>

      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl bg-slate-900 px-3 py-2">
          <div className="text-[10px] uppercase tracking-wide text-slate-500">Prévu</div>
          <div className="text-lg font-bold text-slate-200">{formatSec(totaux.plannedSec)}</div>
        </div>
        <div className="rounded-xl bg-slate-900 px-3 py-2">
          <div className="text-[10px] uppercase tracking-wide text-slate-500">Réel</div>
          <div className="text-lg font-bold text-slate-200">{formatSec(totaux.actualSec)}</div>
        </div>
        <div className="rounded-xl bg-slate-900 px-3 py-2">
          <div className="text-[10px] uppercase tracking-wide text-slate-500">Écart</div>
          <div className={cn('text-lg font-bold', totaux.deltaSec > 0 ? 'text-rose-400' : 'text-emerald-400')}>
            {formatDelta(totaux.deltaSec)}
          </div>
        </div>
        <div className="rounded-xl bg-slate-900 px-3 py-2">
          <div className="text-[10px] uppercase tracking-wide text-slate-500">Présents</div>
          <div className="text-lg font-bold text-slate-200">{data.present_count}</div>
        </div>
      </div>

      {!aDuDetail ? (
        <p className="rounded-xl bg-slate-900 px-3 py-3 text-xs text-slate-400">
          Aucun détail par élément pour ce service — les passages n’ont pas été
          enregistrés. Le détail apparaîtra dès le prochain culte piloté depuis le cockpit.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-xs">
            <thead>
              <tr className="text-[10px] uppercase tracking-wide text-slate-500">
                <th className="pb-2 text-left font-semibold">Élément</th>
                <th className="w-28 pb-2 text-left font-semibold">Progression</th>
                <th className="pb-2 text-right font-semibold">Prévu</th>
                <th className="pb-2 text-right font-semibold">Réel</th>
                <th className="pb-2 text-right font-semibold">Écart</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {rows.map(r => {
                const info = noms.get(r.elementId);
                const nom = r.label || info?.label || r.elementId;
                return (
                  <tr key={r.elementId} className={cn(r.actualSec === null && 'opacity-45')}>
                    <td className="py-1.5 pr-3">
                      <div className="flex items-center gap-2">
                        {info?.section && (
                          <span className="shrink-0 rounded border border-slate-700 px-1 py-0.5 text-[9px] uppercase text-slate-500">
                            {info.section}
                          </span>
                        )}
                        <span className="truncate text-slate-200">{nom}</span>
                        {r.visits > 1 && (
                          <span className="shrink-0 text-[9px] text-slate-500" title="Élément repris">×{r.visits}</span>
                        )}
                      </div>
                    </td>
                    <td className="py-1.5 pr-3"><BarreEcart row={r} /></td>
                    <td className="py-1.5 text-right tabular-nums text-slate-400">{formatSec(r.plannedSec)}</td>
                    <td className="py-1.5 text-right tabular-nums text-slate-200">{formatSec(r.actualSec)}</td>
                    <td className={cn('py-1.5 text-right font-semibold tabular-nums', tonDeLEcart(r))}>
                      {formatDelta(r.deltaSec)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <p className="mt-3 text-[10px] text-slate-600">
        {totaux.reached}/{totaux.total} élément(s) atteint(s) · les pauses sont déduites des durées réelles
      </p>
    </div>
  );
}
