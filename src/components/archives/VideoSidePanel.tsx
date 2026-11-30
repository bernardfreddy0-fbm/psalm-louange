import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  X, ExternalLink, Copy, Check, Loader2, Tag, User, FileText,
  ClipboardList, Music, ChevronDown, ChevronUp,
} from 'lucide-react';
import {
  fetchVideoMeta, saveVideoMeta, generateYoutubeDescription,
  DEFAULT_CHECKLIST, checklistCount,
  type VideoMeta, type Checklist, type SetlistEntry,
} from '@/lib/archivesMeta';
import { SetlistEditor } from './SetlistEditor';
import type { YoutubeVideo } from '@/lib/youtube';

interface VideoSidePanelProps {
  video: YoutubeVideo;
  onClose: () => void;
}

type Tab = 'infos' | 'setlist' | 'production';

const CHECKLIST_LABELS: { key: keyof Checklist; label: string }[] = [
  { key: 'montage',        label: 'Montage terminé' },
  { key: 'subtitles',      label: 'Sous-titres ajoutés' },
  { key: 'thumbnail',      label: 'Miniature validée' },
  { key: 'description_yt', label: 'Description YouTube mise à jour' },
  { key: 'published',      label: 'Vidéo publiée' },
];

function TagInput({ tags, onChange }: { tags: string[]; onChange: (t: string[]) => void }) {
  const [input, setInput] = useState('');

  function addTag() {
    const v = input.trim();
    if (v && !tags.includes(v)) onChange([...tags, v]);
    setInput('');
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-1.5">
        {tags.map(tag => (
          <span key={tag} className="flex items-center gap-1 bg-primary/10 text-primary text-[11px] font-medium px-2 py-0.5 rounded-full">
            {tag}
            <button type="button" onClick={() => onChange(tags.filter(t => t !== tag))} className="hover:text-destructive transition-colors">
              <X size={10} />
            </button>
          </span>
        ))}
      </div>
      <div className="flex gap-2">
        <input
          type="text"
          value={input}
          onChange={e => setInput(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addTag(); } }}
          placeholder="Ajouter un tag…"
          className="flex-1 text-xs bg-muted border border-border rounded-lg px-2.5 py-1.5 text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
        />
        <button
          type="button"
          onClick={addTag}
          disabled={!input.trim()}
          className="text-xs px-2.5 py-1.5 rounded-lg bg-primary/10 text-primary font-medium hover:bg-primary/20 disabled:opacity-40 transition-colors"
        >
          Ajouter
        </button>
      </div>
    </div>
  );
}

function CopyButton({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);

  function copy() {
    navigator.clipboard.writeText(text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }

  return (
    <button
      type="button"
      onClick={copy}
      className={`flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg font-medium transition-colors ${
        copied
          ? 'bg-success/20 text-success'
          : 'bg-primary/10 text-primary hover:bg-primary/20'
      }`}
    >
      {copied ? <Check size={12} /> : <Copy size={12} />}
      {copied ? 'Copié !' : label}
    </button>
  );
}

export function VideoSidePanel({ video, onClose }: VideoSidePanelProps) {
  const qc = useQueryClient();
  const [tab, setTab] = useState<Tab>('infos');
  const [saved, setSaved] = useState(false);

  // Formulaire local
  const [preacher,  setPreacher]  = useState('');
  const [theme,     setTheme]     = useState('');
  const [tags,      setTags]      = useState<string[]>([]);
  const [setlist,   setSetlist]   = useState<SetlistEntry[]>([]);
  const [notes,     setNotes]     = useState('');
  const [checklist, setChecklist] = useState<Checklist>({ ...DEFAULT_CHECKLIST });
  const [descExpanded, setDescExpanded] = useState(false);

  // Chargement fiche existante
  const { data: meta, isLoading } = useQuery({
    queryKey: ['video-meta', video.videoId],
    queryFn: () => fetchVideoMeta(video.videoId),
    staleTime: 5 * 60 * 1000,
  });

  useEffect(() => {
    if (meta) {
      setPreacher(meta.preacher ?? '');
      setTheme(meta.theme ?? '');
      setTags(meta.tags ?? []);
      setSetlist(meta.setlist ?? []);
      setNotes(meta.notes ?? '');
      setChecklist(meta.checklist ?? { ...DEFAULT_CHECKLIST });
    }
  }, [meta]);

  const mutation = useMutation({
    mutationFn: (data: Partial<VideoMeta>) => saveVideoMeta(video.videoId, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['video-meta', video.videoId] });
      qc.invalidateQueries({ queryKey: ['archives-meta'] });
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
    },
  });

  function save() {
    mutation.mutate({ preacher: preacher || null, theme: theme || null, tags, setlist, notes: notes || null, checklist });
  }

  function toggleChecklist(key: keyof Checklist) {
    const next = { ...checklist, [key]: !checklist[key] };
    setChecklist(next);
    mutation.mutate({ preacher: preacher || null, theme: theme || null, tags, setlist, notes: notes || null, checklist: next });
  }

  const currentMeta: VideoMeta = {
    video_id: video.videoId, sunday_id: null, preacher: preacher || null, theme: theme || null,
    tags, setlist, notes: notes || null, checklist,
    status: 'brut', assigned_to: null, filmed_by: null, published_at: null, updated_at: null,
  };
  const ytDesc = generateYoutubeDescription(currentMeta);
  const doneCount = checklistCount(checklist);

  return (
    <>
      {/* Overlay mobile */}
      <div className="fixed inset-0 bg-foreground/40 z-40 lg:hidden" onClick={onClose} />

      {/* Panneau */}
      <div className="fixed inset-y-0 right-0 z-50 w-full max-w-[480px] bg-card border-l border-border flex flex-col shadow-2xl">

        {/* Header */}
        <div className="flex items-start gap-3 px-4 py-3 border-b border-border shrink-0">
          <div className="flex-1 min-w-0">
            <h2 className="text-sm font-semibold text-foreground line-clamp-2 leading-snug">
              {video.title}
            </h2>
            <div className="flex items-center gap-2 mt-1">
              {/* Badge statut production */}
              {doneCount === 5 ? (
                <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-success/15 text-success">
                  Terminé
                </span>
              ) : doneCount > 0 ? (
                <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-warning/15 text-warning">
                  En cours {doneCount}/5
                </span>
              ) : (
                <span className="text-[10px] font-medium px-1.5 py-0.5 rounded-full bg-muted text-muted-foreground">
                  Non commencé
                </span>
              )}
              <a
                href={`https://www.youtube.com/watch?v=${video.videoId}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-1 text-[10px] text-muted-foreground hover:text-foreground transition-colors"
              >
                <ExternalLink size={10} />
                YouTube
              </a>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-muted flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors shrink-0"
          >
            <X size={15} />
          </button>
        </div>

        {/* Player */}
        <div className="relative w-full shrink-0" style={{ paddingTop: '56.25%' }}>
          <iframe
            className="absolute inset-0 w-full h-full"
            src={`https://www.youtube.com/embed/${video.videoId}`}
            title={video.title}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
          />
        </div>

        {/* Onglets */}
        <div className="flex border-b border-border shrink-0">
          {([
            { id: 'infos',      icon: User,          label: 'Infos' },
            { id: 'setlist',    icon: Music,         label: 'Setlist' },
            { id: 'production', icon: ClipboardList, label: 'Production' },
          ] as const).map(t => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`flex-1 flex items-center justify-center gap-1.5 py-2.5 text-xs font-medium transition-colors border-b-2 ${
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

        {/* Contenu scrollable */}
        <div className="flex-1 overflow-y-auto">
          {isLoading ? (
            <div className="flex items-center justify-center py-10">
              <Loader2 size={20} className="animate-spin text-muted-foreground" />
            </div>
          ) : (
            <>
              {/* ── Tab Infos ── */}
              {tab === 'infos' && (
                <div className="p-4 space-y-4">
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wide flex items-center gap-1.5">
                      <User size={11} /> Prédicateur
                    </label>
                    <input
                      type="text"
                      value={preacher}
                      onChange={e => setPreacher(e.target.value)}
                      placeholder="Nom du prédicateur…"
                      className="w-full text-sm bg-muted border border-border rounded-lg px-3 py-2 text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wide flex items-center gap-1.5">
                      <FileText size={11} /> Thème / Titre de la prédication
                    </label>
                    <input
                      type="text"
                      value={theme}
                      onChange={e => setTheme(e.target.value)}
                      placeholder="Ex. : La grâce de Dieu…"
                      className="w-full text-sm bg-muted border border-border rounded-lg px-3 py-2 text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wide flex items-center gap-1.5">
                      <Tag size={11} /> Tags YouTube
                    </label>
                    <TagInput tags={tags} onChange={setTags} />
                  </div>

                  {/* Aperçu description générée */}
                  <div className="border border-border rounded-xl overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setDescExpanded(v => !v)}
                      className="w-full flex items-center justify-between px-3 py-2.5 text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors"
                    >
                      <span>Aperçu description YouTube</span>
                      {descExpanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                    </button>
                    {descExpanded && (
                      <div className="border-t border-border p-3 space-y-2">
                        <pre className="text-xs text-foreground/80 whitespace-pre-wrap font-sans leading-relaxed max-h-48 overflow-y-auto">
                          {ytDesc}
                        </pre>
                        <CopyButton text={ytDesc} label="Copier pour YouTube" />
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* ── Tab Setlist ── */}
              {tab === 'setlist' && (
                <div className="p-4 space-y-4">
                  <p className="text-[11px] text-muted-foreground">
                    Renseignez les timestamps pour créer la setlist. Format : <span className="font-mono bg-muted px-1 rounded">00:00</span>
                  </p>
                  <SetlistEditor entries={setlist} onChange={setSetlist} />

                  {setlist.length > 0 && (
                    <div className="border-t border-border pt-3">
                      <CopyButton
                        text={setlist.map(e => `${e.time} — ${e.title}`).join('\n')}
                        label="Copier la setlist"
                      />
                    </div>
                  )}
                </div>
              )}

              {/* ── Tab Production ── */}
              {tab === 'production' && (
                <div className="p-4 space-y-5">
                  {/* Progression */}
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wide">
                        Checklist de production
                      </p>
                      <span className={`text-[11px] font-bold ${doneCount === 5 ? 'text-success' : doneCount > 0 ? 'text-warning' : 'text-muted-foreground'}`}>
                        {doneCount}/5
                      </span>
                    </div>

                    {/* Barre de progression */}
                    <div className="h-1.5 bg-muted rounded-full overflow-hidden mb-3">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${doneCount === 5 ? 'bg-success' : 'bg-primary'}`}
                        style={{ width: `${(doneCount / 5) * 100}%` }}
                      />
                    </div>

                    <div className="space-y-2.5">
                      {CHECKLIST_LABELS.map(({ key, label }) => (
                        <label key={key} className="flex items-center gap-3 cursor-pointer group">
                          <div
                            onClick={() => toggleChecklist(key)}
                            className={`w-5 h-5 rounded-md border-2 flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                              checklist[key]
                                ? 'bg-success border-success'
                                : 'border-border group-hover:border-primary'
                            }`}
                          >
                            {checklist[key] && <Check size={11} className="text-white" strokeWidth={2.5} />}
                          </div>
                          <span className={`text-sm transition-colors ${checklist[key] ? 'line-through text-muted-foreground' : 'text-foreground'}`}>
                            {label}
                          </span>
                        </label>
                      ))}
                    </div>
                  </div>

                  {/* Notes internes */}
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wide">
                      Notes internes (équipe)
                    </label>
                    <textarea
                      value={notes}
                      onChange={e => setNotes(e.target.value)}
                      rows={5}
                      placeholder="Remarques, retours techniques, points à corriger…"
                      className="w-full text-sm bg-muted border border-border rounded-lg px-3 py-2 text-foreground resize-y focus:outline-none focus:ring-1 focus:ring-primary leading-relaxed"
                    />
                    <p className="text-[10px] text-muted-foreground">
                      Ces notes ne sont pas publiées sur YouTube. Visibles uniquement sur cette plateforme.
                    </p>
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer — sauvegarde (sauf checklist qui auto-save) */}
        {tab !== 'production' && (
          <div className="px-4 py-3 border-t border-border shrink-0 flex items-center justify-between">
            {mutation.error && (
              <p className="text-xs text-destructive">{String(mutation.error)}</p>
            )}
            {saved && !mutation.isPending && (
              <p className="text-xs text-success flex items-center gap-1">
                <Check size={12} /> Sauvegardé
              </p>
            )}
            {!saved && !mutation.error && <span />}
            <button
              onClick={save}
              disabled={mutation.isPending}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 disabled:opacity-50 transition-colors"
            >
              {mutation.isPending ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
              Sauvegarder
            </button>
          </div>
        )}
      </div>
    </>
  );
}
