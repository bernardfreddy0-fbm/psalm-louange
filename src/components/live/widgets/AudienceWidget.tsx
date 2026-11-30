import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { fetchActiveLive, formatCount } from '@/lib/youtube';
import { registerWidget, type LiveWidgetProps } from '@/components/live/widgetCatalog';

const MAX_POINTS = 40;

/** Chemin SVG d'une sparkline normalisée sur la hauteur du bloc. */
function sparkPath(values: number[], w: number, h: number): string {
  if (values.length < 2) return '';
  const max = Math.max(...values);
  const min = Math.min(...values);
  const span = max - min || 1;
  const step = w / (values.length - 1);
  return values
    .map((v, i) => `${i === 0 ? 'M' : 'L'}${(i * step).toFixed(1)},${(h - ((v - min) / span) * h).toFixed(1)}`)
    .join(' ');
}

/** Spectateurs SIMULTANÉS du live YouTube + sparkline de tendance. */
export function AudienceWidget(_: LiveWidgetProps) {
  const { data: stream } = useQuery({
    queryKey: ['yt-live'],
    queryFn: fetchActiveLive,
    refetchInterval: 60_000,
  });

  // Les spectateurs arrivent dans la MÊME réponse que le direct : une requête
  // au lieu de deux, et plus aucun appel à Google depuis le navigateur.
  const viewers = stream?.viewers ?? null;

  // Historique local pour la sparkline (le backend ne stocke pas de série).
  const [history, setHistory] = useState<number[]>([]);
  const lastRef = useRef<number | null>(null);
  useEffect(() => {
    if (typeof viewers !== 'number') return;
    if (lastRef.current === viewers && history.length > 0) return;
    lastRef.current = viewers;
    setHistory(h => [...h, viewers].slice(-MAX_POINTS));
  }, [viewers, history.length]);

  const path = sparkPath(history, 100, 28);

  return (
    <div className="h-full flex flex-col justify-center px-3 py-2">
      {stream ? (
        <>
          <div className="mt-0.5 text-3xl font-black tabular-nums text-slate-100">
            {typeof viewers === 'number' ? formatCount(viewers) : '—'}
          </div>
          {path && (
            <svg viewBox="0 0 100 28" preserveAspectRatio="none" className="mt-1 h-7 w-full">
              <path d={path} fill="none" stroke="#ef4444" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
            </svg>
          )}
          <div className="truncate text-[10px] text-slate-500">{stream.title}</div>
        </>
      ) : (
        <div className="flex-1 flex items-center text-xs text-slate-500">Aucune diffusion en direct</div>
      )}
    </div>
  );
}

registerWidget({
  type: 'audience',
  title: 'Spectateurs YouTube',
  icon: '📊',
  defaultLayout: { w: 4, h: 3, minW: 2, minH: 2 },
  Component: AudienceWidget,
});
