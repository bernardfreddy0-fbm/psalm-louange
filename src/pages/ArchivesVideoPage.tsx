import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft, Loader2,
  User, Music, ClipboardList,
} from 'lucide-react';
import {
  fetchVideoMeta, saveVideoMeta, generateYoutubeDescription,
  DEFAULT_CHECKLIST, checklistCount, fetchAEFVTeam,
  fetchProgrammeCulte,
  type VideoMeta, type Checklist, type SetlistEntry, type VideoStatus,
} from '@/lib/archivesMeta';
import { fetchVideoSnippet } from '@/lib/youtube';
import { parseYoutubeDescription } from '@/lib/parseYoutubeDescription';
import { buildVideoMeta, type VideoFormFields } from '@/lib/archivesVideoForm';
import { CollapsiblePanel } from '@/components/video/CollapsiblePanel';
import { ImportBanner } from '@/components/video/ImportBanner';
import { VideoInfoCard } from '@/components/video/VideoInfoCard';
import { ProgrammeCultePanel } from '@/components/video/ProgrammeCultePanel';
import { InfosTab } from '@/components/video/InfosTab';
import { SetlistTab } from '@/components/video/SetlistTab';
import { ProductionTab } from '@/components/video/ProductionTab';
import { SaveFooter } from '@/components/video/SaveFooter';

// ── Types ──────────────────────────────────────────────────────────────────────

type Tab = 'infos' | 'setlist' | 'production';

// ── Page principale ───────────────────────────────────────────────────────────

export default function ArchivesVideoPage() {
  const { videoId } = useParams<{ videoId: string }>();
  const navigate    = useNavigate();
  const qc          = useQueryClient();

  const [tab,             setTab]             = useState<Tab>('infos');
  const [saved,           setSaved]           = useState(false);
  const [importBanner,    setImportBanner]    = useState(false);

  // État du formulaire
  const [preacher,    setPreacher]    = useState('');
  const [theme,       setTheme]       = useState('');
  const [tags,        setTags]        = useState<string[]>([]);
  const [setlist,     setSetlist]     = useState<SetlistEntry[]>([]);
  const [notes,       setNotes]       = useState('');
  const [checklist,   setChecklist]   = useState<Checklist>({ ...DEFAULT_CHECKLIST });
  const [status,      setStatus]      = useState<VideoStatus>('brut');
  const [assignedTo,  setAssignedTo]  = useState<string | null>(null);
  const [filmedBy,    setFilmedBy]    = useState<string | null>(null);

  // Suivi de l'initialisation pour ne pas écraser après chargement
  const [initialized, setInitialized] = useState(false);

  // ── Données ─────────────────────────────────────────────────────────────────

  const { data: meta, isLoading: metaLoading } = useQuery({
    queryKey: ['video-meta', videoId],
    queryFn:  () => fetchVideoMeta(videoId!),
    staleTime: 5 * 60 * 1000,
    enabled:  !!videoId,
  });

  const { data: snippet, isLoading: snippetLoading } = useQuery({
    queryKey: ['yt-snippet', videoId],
    queryFn:  () => fetchVideoSnippet(videoId!),
    staleTime: 60 * 60 * 1000,
    enabled:  !!videoId,
  });

  const { data: team = [] } = useQuery({
    queryKey: ['aefv-team'],
    queryFn:  fetchAEFVTeam,
    staleTime: 10 * 60 * 1000,
  });

  const sundayId = meta?.sunday_id ?? null;

  const { data: programme } = useQuery({
    queryKey: ['programme-culte', sundayId],
    queryFn:  () => fetchProgrammeCulte(sundayId!),
    enabled:  sundayId !== null,
  });

  // ── Initialisation du formulaire ─────────────────────────────────────────────

  useEffect(() => {
    if (initialized || metaLoading || snippetLoading) return;

    if (meta) {
      // Fiche existante → la charger
      setPreacher(meta.preacher   ?? '');
      setTheme(meta.theme         ?? '');
      setTags(meta.tags           ?? []);
      setSetlist(meta.setlist     ?? []);
      setNotes(meta.notes         ?? '');
      setChecklist(meta.checklist ?? { ...DEFAULT_CHECKLIST });
      setStatus(meta.status       ?? 'brut');
      setAssignedTo(meta.assigned_to ?? null);
      setFilmedBy(meta.filmed_by     ?? null);
      setInitialized(true);
    } else if (meta === null) {
      // Pas de fiche → tenter l'auto-import depuis la description YouTube
      if (snippet) {
        const parsed = parseYoutubeDescription(snippet.description);
        if (parsed.hasData) {
          if (parsed.preacher)       setPreacher(parsed.preacher);
          if (parsed.theme)          setTheme(parsed.theme);
          if (parsed.setlist.length) setSetlist(parsed.setlist);
          setImportBanner(true);
        }
      }
      setInitialized(true);
    }
  }, [meta, snippet, metaLoading, snippetLoading, initialized]);

  // ── Mutation ────────────────────────────────────────────────────────────────

  const mutation = useMutation({
    mutationFn: (data: Partial<VideoMeta>) => saveVideoMeta(videoId!, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['video-meta', videoId] });
      qc.invalidateQueries({ queryKey: ['archives-meta'] });
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
    },
  });

  const formFields: VideoFormFields = {
    preacher, theme, tags, setlist, notes, status,
    assignedTo, filmedBy, checklist,
  };

  function buildPayload(overrides?: Partial<VideoMeta>): Partial<VideoMeta> {
    return { ...buildVideoMeta(formFields), ...overrides };
  }

  function save() {
    mutation.mutate(buildPayload());
  }

  function toggleChecklist(key: keyof Checklist) {
    const next = { ...checklist, [key]: !checklist[key] };
    setChecklist(next);
    mutation.mutate(buildPayload({ checklist: next }));
  }

  function handleStatusChange(newStatus: VideoStatus) {
    setStatus(newStatus);
    mutation.mutate(buildPayload({ status: newStatus }));
  }

  // ── Dérivés ─────────────────────────────────────────────────────────────────

  const currentMeta: VideoMeta = {
    video_id:     videoId ?? '',
    sunday_id:    null,
    published_at: null,
    updated_at:   null,
    ...buildVideoMeta(formFields),
  };
  const ytDesc   = generateYoutubeDescription(currentMeta);
  const doneCount = checklistCount(checklist);
  const title    = snippet?.title ?? '';

  const isLoading = metaLoading || snippetLoading;

  // ── Rendu ────────────────────────────────────────────────────────────────────

  if (!videoId) {
    navigate('/archives', { replace: true });
    return null;
  }

  return (
    <div className="space-y-5">

      {/* Breadcrumb / retour */}
      <div className="flex items-center gap-3">
        <button
          onClick={() => navigate('/archives')}
          className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors"
        >
          <ArrowLeft size={14} />
          AEFV
        </button>
        {title && (
          <>
            <span className="text-muted-foreground/40">/</span>
            <span className="text-xs text-foreground font-medium truncate max-w-[300px]">{title}</span>
          </>
        )}
      </div>

      {/* Bannière auto-import */}
      {importBanner && <ImportBanner onClose={() => setImportBanner(false)} />}

      {/* Chargement initial */}
      {isLoading && (
        <div className="flex items-center justify-center py-20">
          <Loader2 size={28} className="animate-spin text-primary" />
        </div>
      )}

      {/* Contenu principal */}
      {!isLoading && (
        <div className="grid lg:grid-cols-[1fr_440px] gap-6 items-start">

          {/* ── Colonne gauche : embed + titre ── */}
          <div className="space-y-4">
            {/* Player YouTube */}
            <div className="relative aspect-video bg-muted rounded-xl overflow-hidden shadow-sm">
              <iframe
                className="absolute inset-0 w-full h-full"
                src={`https://www.youtube.com/embed/${videoId}`}
                title={title}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              />
            </div>

            {/* Infos rapides sous le player */}
            <VideoInfoCard
              title={title}
              videoId={videoId}
              doneCount={doneCount}
              updatedAt={meta?.updated_at}
            />

            {/* Séquences du culte */}
            {programme && programme.sequences.length > 0 && (
              <ProgrammeCultePanel programme={programme} />
            )}

            {/* Description YouTube originale (repli) */}
            {snippet?.description && (
              <CollapsiblePanel title="Description YouTube originale">
                <pre className="text-xs text-foreground/70 whitespace-pre-wrap font-sans leading-relaxed max-h-60 overflow-y-auto">
                  {snippet.description}
                </pre>
              </CollapsiblePanel>
            )}
          </div>

          {/* ── Colonne droite : onglets édition ── */}
          <div className="bg-card border border-border rounded-xl overflow-hidden flex flex-col">

            {/* Onglets */}
            <div className="flex border-b border-border">
              {([
                { id: 'infos',      icon: User,          label: 'Infos' },
                { id: 'setlist',    icon: Music,         label: 'Setlist' },
                { id: 'production', icon: ClipboardList, label: 'Production' },
              ] as const).map(t => (
                <button
                  key={t.id}
                  onClick={() => setTab(t.id)}
                  className={`flex-1 flex items-center justify-center gap-1.5 py-3 text-xs font-medium transition-colors border-b-2 ${
                    tab === t.id
                      ? 'border-primary text-primary'
                      : 'border-transparent text-muted-foreground hover:text-foreground'
                  }`}
                >
                  <t.icon size={12} />
                  {t.label}
                </button>
              ))}
            </div>

            {/* Contenu onglet */}
            <div className="flex-1">
              {tab === 'infos' && (
                <InfosTab
                  preacher={preacher} onPreacherChange={setPreacher}
                  theme={theme} onThemeChange={setTheme}
                  tags={tags} onTagsChange={setTags}
                  ytDesc={ytDesc}
                />
              )}

              {tab === 'setlist' && (
                <SetlistTab setlist={setlist} onSetlistChange={setSetlist} />
              )}

              {tab === 'production' && (
                <ProductionTab
                  status={status} onStatusChange={handleStatusChange}
                  team={team}
                  filmedBy={filmedBy} onFilmedByChange={setFilmedBy}
                  assignedTo={assignedTo} onAssignedToChange={setAssignedTo}
                  checklist={checklist} onToggleChecklist={toggleChecklist} doneCount={doneCount}
                  notes={notes} onNotesChange={setNotes}
                />
              )}
            </div>

            {/* Footer sauvegarde (sauf checklist qui auto-save) */}
            {tab !== 'production' && (
              <SaveFooter
                error={mutation.error}
                saved={saved}
                isPending={mutation.isPending}
                onSave={save}
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
}
