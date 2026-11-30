import { useQuery } from '@tanstack/react-query';
import { fetchActiveLive } from '@/lib/youtube';
import { registerWidget, type LiveWidgetProps } from '@/components/live/widgetCatalog';

/**
 * Source du flux de service — le layout ignore d'où vient l'image.
 * - `youtube` : embed du direct (web, disponible partout).
 * - `ndi`     : flux NDI reçu par la coquille desktop (Tauri) — branché plus tard.
 * Voir docs/passation/02-layout-regie-cible.md et 03-spike-resultats.md.
 */
export type ServiceFeedKind = 'youtube' | 'ndi';

export interface ServiceFeedSource {
  kind: ServiceFeedKind;
  label: string;
  available: boolean;
}

/** Détecte la meilleure source disponible à l'exécution. */
export function pickFeedSource(hasYoutubeLive: boolean): ServiceFeedSource {
  // La coquille Tauri exposera `window.__TAURI__` : on basculera alors sur NDI.
  const inDesktopShell = typeof window !== 'undefined' && '__TAURI__' in window;
  if (inDesktopShell) return { kind: 'ndi', label: 'NDI', available: false }; // sonde NDI à venir
  return { kind: 'youtube', label: 'YouTube', available: hasYoutubeLive };
}

export function ServiceFeedWidget(_: LiveWidgetProps) {
  const { data: stream } = useQuery({
    queryKey: ['yt-live'],
    queryFn: fetchActiveLive,
    refetchInterval: 60_000,
  });

  const source = pickFeedSource(!!stream);

  return (
    <div className="h-full flex flex-col">
      <div className="flex items-center gap-2 px-3 pt-2">
        {source.available && (
          <span className="flex items-center gap-1 rounded-full bg-red-600/15 px-2 py-0.5 text-[10px] font-bold text-red-400">
            <span className="h-1.5 w-1.5 rounded-full bg-red-500" /> EN DIRECT
          </span>
        )}
        <span className="ml-auto rounded-full border border-slate-700 px-2 py-0.5 text-[10px] font-semibold text-slate-400">
          {source.label}
        </span>
      </div>

      <div className="mt-2 flex-1 overflow-hidden rounded-lg bg-black">
        {source.kind === 'youtube' && stream ? (
          <iframe
            className="h-full w-full"
            src={`https://www.youtube.com/embed/${stream.videoId}?autoplay=0&mute=1`}
            title="Flux du service"
            allow="accelerometer; encrypted-media; picture-in-picture"
            allowFullScreen
          />
        ) : (
          <div className="flex h-full items-center justify-center px-4 text-center text-xs text-slate-600">
            {source.kind === 'ndi'
              ? 'Source NDI — sonde à brancher dans la coquille desktop'
              : 'Aucune diffusion en direct'}
          </div>
        )}
      </div>
    </div>
  );
}

registerWidget({
  type: 'servicefeed',
  title: 'Flux du service',
  icon: '📺',
  defaultLayout: { w: 4, h: 6, minW: 3, minH: 4 },
  Component: ServiceFeedWidget,
});
