import { useQuery } from '@tanstack/react-query';
import { fetchActiveLive } from '@/lib/youtube';
import { registerWidget, type LiveWidgetProps } from '@/components/live/widgetCatalog';

export function LivestreamWidget(_: LiveWidgetProps) {
  const { data: live } = useQuery({ queryKey: ['yt-live'], queryFn: fetchActiveLive, refetchInterval: 60_000 });
  return (
    <div className="p-3 text-sm flex flex-col h-full">
      <div className="text-[10px] uppercase tracking-wide text-muted-foreground">🔴 Livestream YouTube</div>
      {live ? (
        <a href={live.url} target="_blank" rel="noopener noreferrer" className="mt-1">
          <div className="text-sm font-bold text-red-600">● En direct</div>
          <div className="text-xs truncate">{live.title}</div>
        </a>
      ) : <div className="flex-1 flex items-center justify-center text-xs text-muted-foreground">Pas de direct</div>}
    </div>
  );
}

registerWidget({ type: 'livestream', title: 'Livestream', icon: '🔴', defaultLayout: { w: 2, h: 3, minW: 2, minH: 2 }, Component: LivestreamWidget });
