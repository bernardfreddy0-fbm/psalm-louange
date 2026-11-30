import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import {
  Play, Loader2, RefreshCw, ExternalLink, Calendar,
  PlaySquare, Eye, ThumbsUp, Search, Check, Users,
  Phone, MessageCircle,
} from 'lucide-react';
import {
  fetchYoutubeVideos, groupVideosByMonth, fetchVideoStats, formatCount,
  type YoutubeVideo,
} from '@/lib/youtube';
import {
  fetchAllMeta, fetchAEFVTeam,
  STATUS_LABELS, STATUS_COLORS,
  type VideoMetaSummary, type VideoStatus, type AEFVMember,
} from '@/lib/archivesMeta';

// ── Logo YouTube ──────────────────────────────────────────────────────────────

function YtLogo({ size = 16, className = '' }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" className={className}>
      <path d="M21.8 8.001a2.752 2.752 0 0 0-1.937-1.948C18.2 5.6 12 5.6 12 5.6s-6.2 0-7.863.453A2.752 2.752 0 0 0 2.2 8.001 28.8 28.8 0 0 0 1.75 12a28.8 28.8 0 0 0 .45 3.999 2.752 2.752 0 0 0 1.937 1.948C5.8 18.4 12 18.4 12 18.4s6.2 0 7.863-.453a2.752 2.752 0 0 0 1.937-1.948A28.8 28.8 0 0 0 22.25 12a28.8 28.8 0 0 0-.45-3.999ZM9.75 15v-6l6 3-6 3Z" />
    </svg>
  );
}

const MOIS_FR = [
  'Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin',
  'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre',
];

// ── Badge statut ──────────────────────────────────────────────────────────────

function StatusBadge({ summary }: { summary?: VideoMetaSummary | null }) {
  if (!summary) return null;
  const status = summary.status ?? 'brut';
  const label  = STATUS_LABELS[status as VideoStatus] ?? status;
  const color  = STATUS_COLORS[status as VideoStatus] ?? 'bg-zinc-500/15 text-zinc-400';

  if (status === 'publie') {
    return (
      <span className="absolute bottom-2 left-2 flex items-center gap-1 bg-emerald-500 text-white text-[9px] font-bold px-1.5 py-0.5 rounded-full shadow">
        <Check size={8} strokeWidth={3} /> Publié
      </span>
    );
  }
  return (
    <span className={`absolute bottom-2 left-2 text-[9px] font-bold px-1.5 py-0.5 rounded-full shadow ${color}`}>
      {label}
    </span>
  );
}

// ── Carte vidéo ───────────────────────────────────────────────────────────────

function VideoCard({
  video, stats, summary, onClick,
}: {
  video:   YoutubeVideo;
  stats?:  { viewCount: number; likeCount: number } | null;
  summary?: VideoMetaSummary | null;
  onClick: () => void;
}) {
  const dateRef = video.titleDate ?? video.published;
  const dateStr = dateRef.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });

  return (
    <button
      onClick={onClick}
      className="group block w-full text-left bg-card border border-border rounded-xl overflow-hidden hover:shadow-md hover:border-primary/40 transition-all duration-200"
    >
      <div className="relative aspect-video bg-muted overflow-hidden">
        <img
          src={video.thumbnail}
          alt={video.title}
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
          loading="lazy"
        />
        <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-200 bg-black/30">
          <div className="w-12 h-12 rounded-full bg-red-600 flex items-center justify-center shadow-lg">
            <Play size={20} className="text-white ml-0.5" fill="white" />
          </div>
        </div>
        <div className="absolute top-2 right-2 bg-red-600 text-white rounded px-1.5 py-0.5 flex items-center gap-1">
          <YtLogo size={10} />
          <span className="text-[9px] font-bold uppercase tracking-wider">YouTube</span>
        </div>
        <StatusBadge summary={summary} />
      </div>

      <div className="p-3">
        <p className="text-[13px] font-semibold text-foreground line-clamp-2 leading-snug mb-1 group-hover:text-primary transition-colors">
          {video.title}
        </p>
        {summary?.preacher && (
          <p className="text-[11px] text-muted-foreground mb-1 truncate">🎤 {summary.preacher}</p>
        )}
        {summary?.theme && (
          <p className="text-[11px] text-muted-foreground mb-1 truncate italic">"{summary.theme}"</p>
        )}
        <div className="flex items-center justify-between gap-2 mt-1.5">
          <div className="flex items-center gap-1 text-[11px] text-muted-foreground">
            <Calendar size={11} />
            <span>{dateStr}</span>
          </div>
          {stats && (
            <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
              <span className="flex items-center gap-0.5"><Eye size={10} />{formatCount(stats.viewCount)}</span>
              <span className="flex items-center gap-0.5"><ThumbsUp size={10} />{formatCount(stats.likeCount)}</span>
            </div>
          )}
        </div>
      </div>
    </button>
  );
}

// ── Section mois ──────────────────────────────────────────────────────────────

function MonthSection({
  year, month, videos, statsMap, metaMap, onSelectVideo,
}: {
  year:    number;
  month:   number;
  videos:  YoutubeVideo[];
  statsMap: Map<string, { viewCount: number; likeCount: number }>;
  metaMap:  Map<string, VideoMetaSummary>;
  onSelectVideo: (v: YoutubeVideo) => void;
}) {
  return (
    <section>
      <h2 className="text-sm font-semibold text-foreground mb-3 flex items-center gap-2">
        <span className="w-1 h-4 rounded-full bg-primary inline-block" />
        {MOIS_FR[month]} {year}
        <span className="text-xs text-muted-foreground font-normal">
          — {videos.length} vidéo{videos.length > 1 ? 's' : ''}
        </span>
      </h2>
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
        {videos.map(v => (
          <VideoCard
            key={v.videoId}
            video={v}
            stats={statsMap.get(v.videoId) ?? null}
            summary={metaMap.get(v.videoId) ?? null}
            onClick={() => onSelectVideo(v)}
          />
        ))}
      </div>
    </section>
  );
}

// ── Annuaire équipe AEFV ─────────────────────────────────────────────────────

const ROLE_LABELS: Record<string, string> = {
  responsable_video:        'Responsable Vidéo',
  referent_planning_video:  'Réf. Planning',
  referent_technique_video: 'Réf. Technique',
  videaste:                 'Vidéaste',
};

function roleLabel(role: string | null): string {
  if (!role) return 'AEFV';
  const parts = role.split(',').map(r => r.trim());
  for (const r of parts) {
    if (ROLE_LABELS[r]) return ROLE_LABELS[r];
  }
  return 'AEFV';
}

function waLink(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  // Normaliser numéro français si besoin
  const normalized = digits.startsWith('0') ? '33' + digits.slice(1) : digits;
  return `https://wa.me/${normalized}`;
}

function TeamPanel({ members }: { members: AEFVMember[] }) {
  if (members.length === 0) return null;
  return (
    <div className="bg-card border border-border rounded-xl overflow-hidden">
      <div className="px-4 py-3 border-b border-border flex items-center gap-2">
        <Users size={14} className="text-primary" />
        <span className="text-sm font-semibold text-foreground">Équipe AEFV</span>
        <span className="ml-auto text-xs text-muted-foreground">{members.length} membres</span>
      </div>
      <div className="divide-y divide-border">
        {members.map(m => (
          <div key={m.id} className="flex items-center gap-3 px-4 py-3">
            <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
              <span className="text-[11px] font-bold text-primary">
                {m.first_name[0]}{m.last_name[0]}
              </span>
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-foreground truncate">
                {m.first_name} {m.last_name}
              </p>
              <p className="text-[11px] text-muted-foreground truncate">{roleLabel(m.role)}</p>
            </div>
            {m.phone && (
              <div className="flex items-center gap-1.5 shrink-0">
                <a
                  href={`tel:${m.phone}`}
                  className="p-1.5 rounded-lg bg-muted hover:bg-muted/80 text-muted-foreground hover:text-foreground transition-colors"
                  title={`Appeler ${m.first_name}`}
                >
                  <Phone size={13} />
                </a>
                <a
                  href={waLink(m.phone)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-1.5 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-500 transition-colors"
                  title={`WhatsApp ${m.first_name}`}
                >
                  <MessageCircle size={13} />
                </a>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

// ── Page principale ───────────────────────────────────────────────────────────

type ViewTab = 'videos' | 'team';
type StatusFilter = 'all' | VideoStatus;

const STATUS_FILTER_OPTIONS: { value: StatusFilter; label: string }[] = [
  { value: 'all',        label: 'Tout' },
  { value: 'brut',       label: 'Brut' },
  { value: 'montage',    label: 'Montage' },
  { value: 'validation', label: 'Validation' },
  { value: 'publie',     label: 'Publié' },
];

export default function ArchivesPage() {
  const navigate = useNavigate();
  const [search,        setSearch]        = useState('');
  const [statusFilter,  setStatusFilter]  = useState<StatusFilter>('all');
  const [viewTab,       setViewTab]       = useState<ViewTab>('videos');

  const { data: videos = [], isLoading, isError, refetch, isFetching } = useQuery({
    queryKey:  ['youtube-videos'],
    queryFn:   fetchYoutubeVideos,
    staleTime: 30 * 60 * 1000,
    retry: 2,
  });

  const apiKey = import.meta.env.VITE_YOUTUBE_API_KEY as string | undefined;

  const { data: statsMapRaw } = useQuery({
    queryKey: ['yt-stats-batch', videos.map(v => v.videoId)],
    queryFn:  () => fetchVideoStats(videos.map(v => v.videoId)),
    enabled:  !!apiKey && videos.length > 0,
    staleTime: 10 * 60 * 1000,
  });

  const { data: allMeta = [] } = useQuery({
    queryKey: ['archives-meta'],
    queryFn:  fetchAllMeta,
    staleTime: 5 * 60 * 1000,
  });

  const { data: team = [] } = useQuery({
    queryKey: ['aefv-team'],
    queryFn:  fetchAEFVTeam,
    staleTime: 10 * 60 * 1000,
  });

  const statsMap: Map<string, { viewCount: number; likeCount: number }> = statsMapRaw ?? new Map();
  const metaMap  = new Map<string, VideoMetaSummary>(allMeta.map(m => [m.video_id, m]));

  // KPIs par statut
  const kpis = {
    brut:       allMeta.filter(m => (m.status ?? 'brut') === 'brut').length,
    montage:    allMeta.filter(m => m.status === 'montage').length,
    validation: allMeta.filter(m => m.status === 'validation').length,
    publie:     allMeta.filter(m => m.status === 'publie').length,
  };

  const filtered = videos.filter(v => {
    const meta = metaMap.get(v.videoId);
    // Filtre statut
    if (statusFilter !== 'all') {
      const s = meta?.status ?? 'brut';
      if (s !== statusFilter) return false;
    }
    // Filtre texte
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        v.title.toLowerCase().includes(q) ||
        meta?.preacher?.toLowerCase().includes(q) ||
        meta?.theme?.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const grouped = groupVideosByMonth(filtered);

  return (
    <div>
      {/* Header */}
      <div className="flex flex-col gap-3 mb-5 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-base font-bold text-foreground flex items-center gap-2">
            <YtLogo size={18} className="text-red-500" />
            AEFV
          </h1>
          <p className="text-xs text-muted-foreground">
            Gestion des vidéos YouTube — équipe vidéo AEF
          </p>
        </div>
        <div className="flex items-center gap-2">
          <a
            href="https://www.youtube.com/channel/UCfh36TMCg1vhiNn575nD2kw"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-border bg-card text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
          >
            <ExternalLink size={13} />
            Chaîne
          </a>
          <button
            onClick={() => refetch()}
            disabled={isFetching}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-border bg-card text-xs font-medium active:bg-muted transition-colors disabled:opacity-40"
          >
            <RefreshCw size={13} className={isFetching ? 'animate-spin' : ''} />
            Actualiser
          </button>
        </div>
      </div>

      {/* KPI chips */}
      {allMeta.length > 0 && (
        <div className="flex flex-wrap gap-2 mb-4">
          {(['brut', 'montage', 'validation', 'publie'] as VideoStatus[]).map(s => (
            <button
              key={s}
              onClick={() => setStatusFilter(prev => prev === s ? 'all' : s)}
              className={`flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1 rounded-full border transition-colors ${
                statusFilter === s
                  ? 'border-primary bg-primary/10 text-primary'
                  : `border-transparent ${STATUS_COLORS[s]}`
              }`}
            >
              {STATUS_LABELS[s]}
              <span className="font-bold">{kpis[s]}</span>
            </button>
          ))}
        </div>
      )}

      {/* Onglets vidéos / équipe */}
      <div className="flex gap-1 bg-muted/40 rounded-lg p-1 mb-4 w-fit">
        {([
          { id: 'videos', label: 'Vidéos', icon: PlaySquare },
          { id: 'team',   label: 'Équipe', icon: Users },
        ] as const).map(t => (
          <button
            key={t.id}
            onClick={() => setViewTab(t.id)}
            className={`flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded transition-colors ${
              viewTab === t.id ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <t.icon size={13} />
            {t.label}
          </button>
        ))}
      </div>

      {/* Annuaire équipe */}
      {viewTab === 'team' && (
        <TeamPanel members={team} />
      )}

      {/* Vue vidéos */}
      {viewTab === 'videos' && (
        <>
          {/* Barre de recherche + filtre statut */}
          {!isLoading && !isError && videos.length > 0 && (
            <div className="flex gap-2 mb-5">
              <div className="relative flex-1">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
                <input
                  type="text"
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                  placeholder="Rechercher par titre, prédicateur, thème…"
                  className="w-full pl-9 pr-3 py-2 text-sm bg-card border border-border rounded-xl text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                />
              </div>
              <div className="flex gap-1 bg-muted/40 rounded-lg p-1">
                {STATUS_FILTER_OPTIONS.map(f => (
                  <button
                    key={f.value}
                    onClick={() => setStatusFilter(f.value)}
                    className={`text-[11px] font-medium px-2.5 py-1 rounded transition-colors ${
                      statusFilter === f.value ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Chargement */}
          {isLoading && (
            <div className="flex items-center justify-center py-24">
              <Loader2 size={28} className="animate-spin text-primary" />
            </div>
          )}

          {/* Erreur */}
          {isError && !isLoading && (
            <div className="bg-card border border-destructive/30 rounded-xl p-8 text-center">
              <PlaySquare size={36} className="mx-auto mb-3 text-muted-foreground/30" />
              <p className="text-sm font-medium text-foreground mb-1">Impossible de charger les vidéos</p>
              <p className="text-xs text-muted-foreground mb-4">Vérifiez votre connexion et réessayez.</p>
              <button
                onClick={() => refetch()}
                className="px-4 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-medium hover:bg-primary/90 transition-colors"
              >
                Réessayer
              </button>
            </div>
          )}

          {/* Aucun résultat */}
          {!isLoading && !isError && filtered.length === 0 && videos.length > 0 && (
            <div className="bg-card border border-border rounded-xl p-10 text-center">
              <Search size={28} className="mx-auto mb-3 text-muted-foreground/30" />
              <p className="text-sm text-muted-foreground">Aucune vidéo ne correspond à ces filtres.</p>
              <button onClick={() => { setSearch(''); setStatusFilter('all'); }} className="mt-3 text-xs text-primary hover:underline">
                Réinitialiser
              </button>
            </div>
          )}

          {/* Grille par mois */}
          {!isLoading && !isError && grouped.length > 0 && (
            <div className="space-y-8">
              {grouped.map(g => (
                <MonthSection
                  key={`${g.year}-${g.month}`}
                  year={g.year}
                  month={g.month}
                  videos={g.videos}
                  statsMap={statsMap}
                  metaMap={metaMap}
                  onSelectVideo={v => navigate(`/archives/${v.videoId}`)}
                />
              ))}
              <div className="text-center pt-4">
                <p className="text-xs text-muted-foreground mb-3">
                  {videos.length} vidéos — {filtered.length} affichées
                </p>
                <a
                  href="https://www.youtube.com/channel/UCfh36TMCg1vhiNn575nD2kw/videos"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-red-600 text-white text-xs font-semibold hover:bg-red-700 transition-colors"
                >
                  <YtLogo size={14} />
                  Voir toutes les vidéos sur YouTube
                </a>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
