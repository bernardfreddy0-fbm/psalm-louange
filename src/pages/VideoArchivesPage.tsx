import { useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { fetchAllMeta, STATUS_LABELS, type VideoStatus } from '@/lib/archivesMeta';
import { StatusBadge } from '@/components/video/StatusBadge';
import { Search, Video } from 'lucide-react';

const STATUSES: VideoStatus[] = ['brut', 'montage', 'validation', 'publie'];

export default function VideoArchivesPage() {
  const [filterStatus, setFilterStatus] = useState<VideoStatus | 'all'>('all');
  const [search, setSearch] = useState('');

  const { data: videos = [], isLoading } = useQuery({
    queryKey: ['video-meta-all'],
    queryFn:  fetchAllMeta,
  });

  const filtered = useMemo(() => {
    return videos.filter(v => {
      if (filterStatus !== 'all' && v.status !== filterStatus) return false;
      if (search) {
        const q = search.toLowerCase();
        return (
          v.video_id.toLowerCase().includes(q) ||
          (v.theme ?? '').toLowerCase().includes(q) ||
          (v.preacher ?? '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [videos, filterStatus, search]);

  return (
    <div className="space-y-4">
      {/* Filtres */}
      <div className="flex flex-wrap gap-2 items-center">
        <div className="relative flex-1 min-w-[160px] max-w-xs">
          <Search className="absolute left-2.5 top-2.5 w-4 h-4 text-muted-foreground" />
          <input
            className="w-full pl-8 h-9 text-sm rounded-lg border border-border bg-muted px-3 focus:outline-none focus:ring-1 focus:ring-primary"
            placeholder="Rechercher…"
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
        </div>
        <div className="flex gap-1">
          <button
            onClick={() => setFilterStatus('all')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors
              ${filterStatus === 'all' ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground hover:text-foreground'}`}
          >
            Tous ({videos.length})
          </button>
          {STATUSES.map(s => (
            <button
              key={s}
              onClick={() => setFilterStatus(s)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors
                ${filterStatus === s ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground hover:text-foreground'}`}
            >
              {STATUS_LABELS[s]} ({videos.filter(v => v.status === s).length})
            </button>
          ))}
        </div>
      </div>

      {/* Grille */}
      {isLoading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          {[...Array(8)].map((_, i) => (
            <div key={i} className="rounded-xl bg-muted animate-pulse h-36" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 gap-3 text-muted-foreground">
          <Video className="w-10 h-10 opacity-30" />
          <p className="text-sm">Aucune vidéo pour ce filtre</p>
          <button
            onClick={() => { setFilterStatus('all'); setSearch(''); }}
            className="text-xs text-primary hover:underline"
          >
            Réinitialiser les filtres
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          {filtered.map(v => (
            <Link
              key={v.video_id}
              to={`/video/archives/${v.video_id}`}
              className="group rounded-xl border border-border bg-card overflow-hidden hover:border-primary/40 transition-colors"
            >
              <div className="relative">
                <img
                  src={`https://img.youtube.com/vi/${v.video_id}/mqdefault.jpg`}
                  alt=""
                  className="w-full aspect-video object-cover"
                  onError={e => { (e.target as HTMLImageElement).src = ''; }}
                />
              </div>
              <div className="p-2.5 space-y-1.5">
                <p className="text-xs font-medium text-foreground truncate">
                  {v.theme ?? v.video_id}
                </p>
                {v.preacher && (
                  <p className="text-[10px] text-muted-foreground truncate">{v.preacher}</p>
                )}
                <StatusBadge status={v.status} size="sm" />
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
