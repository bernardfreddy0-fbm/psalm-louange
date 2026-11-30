import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { X } from 'lucide-react';
import { fetchActiveLive } from '@/lib/youtube';

export function LiveBanner() {
  const [dismissed, setDismissed] = useState(false);

  const { data: live } = useQuery({
    queryKey: ['yt-live'],
    queryFn: fetchActiveLive,
    refetchInterval: 5 * 60 * 1000,
    staleTime: 4 * 60 * 1000,
    // Plus de garde sur `VITE_YOUTUBE_API_KEY` : la détection du direct passe
    // par notre API (`GET /youtube/direct`), et la clé a quitté le bundle.
  });

  if (!live || dismissed) return null;

  // Ne pas réafficher le même live si déjà dismissé
  const storageKey = `live-dismissed-${live.videoId}`;
  if (typeof window !== 'undefined' && localStorage.getItem(storageKey)) return null;

  function handleDismiss() {
    if (live) localStorage.setItem(`live-dismissed-${live.videoId}`, '1');
    setDismissed(true);
  }

  return (
    <div className="flex items-center justify-between gap-3 px-4 py-2.5 mb-4 rounded-xl bg-red-600 text-white text-sm font-medium shadow-md">
      <span className="flex-1 truncate">
        🔴 Culte en direct — {live.title}
      </span>
      <div className="flex items-center gap-2 shrink-0">
        <a
          href={live.url}
          target="_blank"
          rel="noopener noreferrer"
          className="px-3 py-1 rounded-lg bg-white text-red-600 text-xs font-bold hover:bg-red-50 transition-colors"
        >
          Regarder
        </a>
        <button
          onClick={handleDismiss}
          className="w-6 h-6 rounded-full bg-red-700 flex items-center justify-center hover:bg-red-800 transition-colors"
        >
          <X size={12} />
        </button>
      </div>
    </div>
  );
}
