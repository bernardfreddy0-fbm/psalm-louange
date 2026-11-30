import { useState, useRef } from 'react';
import { toast } from '@/components/ui/toast';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { lyricsToHtml } from '@/lib/paroles';
import {
  getSongs, getSongFolders, createSong, updateSong, deleteSong,
  uploadPartition, type Song,
} from '@/lib/api';
import {
  Music, Search, ExternalLink, FileText, Volume2, X, Tag, Folder,
  Plus, Pencil, Trash2, Upload, Loader2, Check, CornerDownLeft,
} from 'lucide-react';
import { cn } from '@/lib/utils';
// Base partagée : ce lien pointait sur api-psalm.a-e-f.fr, autre nom d'hôte du
// même serveur, où le cookie de session n'est jamais envoyé.
import { BASE as API_BASE } from '@/lib/apiClient';

const TONALITIES = ['', 'Do', 'Do#', 'Ré', 'Réb', 'Mi', 'Fa', 'Fa#', 'Sol', 'La', 'Sib', 'Si'];

// Plus de couleur par tonalité : onze teintes pour onze tonalités ne disaient
// rien. La tonalité porte la signature de Psalm, l'encart `.tonalite`
// (voir `docs/passation/12-design.md`), le même partout où un chant apparaît.

type SongForm = {
  title: string; author: string; key: string; tags: string;
  link: string; audio_url: string; folder: string; lyrics: string;
};

const emptyForm: SongForm = {
  title: '', author: '', key: '', tags: '', link: '', audio_url: '', folder: '', lyrics: '',
};

// ── Song form modal ────────────────────────────────────────────────────────────

function SongFormModal({ initial, folders, onSave, onClose }: {
  initial?: Song;
  folders: string[];
  onSave: (data: SongForm) => Promise<void>;
  onClose: () => void;
}) {
  const [form, setForm] = useState<SongForm>(initial ? {
    title: initial.title || '', author: initial.author || '', key: initial.key || '',
    tags: initial.tags || '', link: initial.link || '', audio_url: initial.audio_url || '',
    folder: initial.folder || '', lyrics: initial.lyrics || '',
  } : emptyForm);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const set = (field: keyof SongForm) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
      setForm(f => ({ ...f, [field]: e.target.value }));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) { setError('Le titre est requis'); return; }
    setSaving(true); setError('');
    try { await onSave(form); onClose(); }
    catch (err) { setError((err as Error).message); }
    finally { setSaving(false); }
  };

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-start justify-center p-4 overflow-y-auto" onClick={onClose}>
      <form
        className="bg-card rounded-2xl border border-border w-full max-w-lg my-8 shadow-2xl"
        onClick={e => e.stopPropagation()}
        onSubmit={handleSubmit}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-border">
          <h2 className="font-semibold text-foreground">{initial ? 'Modifier le chant' : 'Nouveau chant'}</h2>
          <button type="button" onClick={onClose} className="p-1 rounded-lg hover:bg-muted">
            <X size={18} className="text-muted-foreground" />
          </button>
        </div>
        <div className="px-6 py-5 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2">
              <label className="block text-[11px] font-semibold text-primary mb-1">Titre *</label>
              <input value={form.title} onChange={set('title')} className="w-full bg-background border border-input rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring" required />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-primary mb-1">Auteur</label>
              <input value={form.author} onChange={set('author')} className="w-full bg-background border border-input rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring" />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-primary mb-1">Tonalité</label>
              <select value={form.key} onChange={set('key')} className="w-full bg-background border border-input rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring">
                <option value="">— Aucune —</option>
                {TONALITIES.filter(Boolean).map(t => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-primary mb-1">Dossier</label>
              <input value={form.folder} onChange={set('folder')} list="folders-list" placeholder="Louange, Adoration…" className="w-full bg-background border border-input rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring" />
              <datalist id="folders-list">{folders.map(f => <option key={f} value={f} />)}</datalist>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-primary mb-1">Tags</label>
              <input value={form.tags} onChange={set('tags')} placeholder="joie, adoration…" className="w-full bg-background border border-input rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring" />
            </div>
            <div className="col-span-2">
              <label className="block text-[11px] font-semibold text-primary mb-1">Lien YouTube</label>
              <input value={form.link} onChange={set('link')} type="url" placeholder="https://…" className="w-full bg-background border border-input rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring" />
            </div>
            <div className="col-span-2">
              <label className="block text-[11px] font-semibold text-primary mb-1">Lien Audio</label>
              <input value={form.audio_url} onChange={set('audio_url')} type="url" placeholder="https://…" className="w-full bg-background border border-input rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring" />
            </div>
            <div className="col-span-2">
              <label className="block text-[11px] font-semibold text-primary mb-1">Paroles</label>
              <textarea value={form.lyrics} onChange={set('lyrics')} rows={5} placeholder="Couplets, refrains…" className="w-full bg-background border border-input rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring resize-none" />
            </div>
          </div>
          {error && <p className="text-sm text-destructive">{error}</p>}
        </div>
        <div className="px-6 py-4 border-t border-border flex justify-end gap-2">
          <button type="button" onClick={onClose} className="px-4 py-2 text-sm text-muted-foreground hover:text-foreground hover:bg-muted rounded-lg transition-colors">Annuler</button>
          <button type="submit" disabled={saving} className="flex items-center gap-2 px-4 py-2 text-sm font-medium bg-primary text-primary-foreground rounded-lg hover:opacity-90 disabled:opacity-60 transition-opacity">
            {saving ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
            {initial ? 'Enregistrer' : 'Créer'}
          </button>
        </div>
      </form>
    </div>
  );
}

// ── Song detail modal ──────────────────────────────────────────────────────────

function SongDetailModal({ song, onClose, onEdit, onDelete, onUpload }: {
  song: Song;
  onClose: () => void;
  onEdit: (s: Song) => void;
  onDelete: (id: string) => void;
  onUpload: (song: Song, file: File) => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const tags = song.tags ? song.tags.split(',').map(t => t.trim()).filter(Boolean) : [];

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-card rounded-2xl border border-border w-full max-w-lg shadow-2xl overflow-hidden max-h-[85vh] flex flex-col" onClick={e => e.stopPropagation()}>
        {/* Header */}
        <div className="flex items-start justify-between p-5 border-b border-border shrink-0">
          <div className="flex-1 min-w-0 pr-3">
            <h2 className="text-lg font-semibold">{song.title}</h2>
            {song.author && <p className="text-sm text-muted-foreground mt-0.5">{song.author}</p>}
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button onClick={() => { onEdit(song); onClose(); }} className="w-8 h-8 rounded-lg flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted transition-colors" title="Modifier">
              <Pencil size={14} />
            </button>
            <button onClick={() => { if (confirm('Supprimer ce chant ?')) onDelete(song.id); onClose(); }} className="w-8 h-8 rounded-lg flex items-center justify-center text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors">
              <Trash2 size={14} />
            </button>
            <button onClick={onClose} className="w-8 h-8 rounded-lg flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted transition-colors">
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Badges */}
        <div className="flex flex-wrap gap-2 px-5 py-3 border-b border-border shrink-0">
          {song.key && <span className="tonalite" title="Tonalité">{song.key}</span>}
          {song.folder && <span className="text-xs px-2.5 py-1 rounded-md bg-muted text-muted-foreground flex items-center gap-1"><Folder size={12} strokeWidth={1.75} aria-hidden />{song.folder}</span>}
          {tags.map(t => (
            <span key={t} className="text-xs px-2.5 py-1 rounded-full bg-muted text-muted-foreground flex items-center gap-1">
              <Tag size={10} />{t}
            </span>
          ))}
        </div>

        {/* Resources */}
        <div className="flex flex-wrap gap-2 px-5 py-3 border-b border-border shrink-0">
          {song.link && (
            <a href={song.link} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 px-3 py-2 rounded-lg bg-primary/10 text-primary hover:bg-primary/20 transition-colors text-xs font-medium">
              <ExternalLink size={13} /> YouTube
            </a>
          )}
          {song.partition_url && (
            <a href={song.partition_url.startsWith('http') ? song.partition_url : `${API_BASE}/${song.partition_url}`} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 px-3 py-2 rounded-lg bg-green-500/10 text-green-700 dark:text-green-400 hover:bg-green-500/20 transition-colors text-xs font-medium">
              <FileText size={13} /> Partition
            </a>
          )}
          {song.audio_url && (
            <a href={song.audio_url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 px-3 py-2 rounded-lg bg-blue-500/10 text-blue-700 dark:text-blue-400 hover:bg-blue-500/20 transition-colors text-xs font-medium">
              <Volume2 size={13} /> Audio
            </a>
          )}
          <button onClick={() => fileRef.current?.click()} className="flex items-center gap-2 px-3 py-2 rounded-lg bg-muted text-muted-foreground hover:text-foreground hover:bg-muted/80 transition-colors text-xs font-medium">
            <Upload size={13} /> {song.partition_url ? 'Remplacer partition' : 'Upload partition'}
          </button>
          <input ref={fileRef} type="file" accept=".pdf" className="hidden"
            onChange={e => { const f = e.target.files?.[0]; if (f) onUpload(song, f); e.target.value = ''; }} />
        </div>

        {/* Lyrics */}
        <div className="flex-1 overflow-y-auto p-5">
          {song.lyrics ? (
            <>
              <p className="text-xs font-semibold text-muted-foreground mb-3">Paroles</p>
              <div className="text-sm text-foreground leading-relaxed lyrics-display" ref={el => { if (el) el.innerHTML = lyricsToHtml(song.lyrics); }} />
            </>
          ) : (
            <div className="flex flex-col items-center justify-center h-full py-10 text-center">
              <Music size={32} className="text-muted-foreground/30 mb-3" />
              <p className="text-sm text-muted-foreground">Aucune parole enregistrée</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Main SongLibraryPanel ──────────────────────────────────────────────────────

interface SongLibraryPanelProps {
  /** IDs des chants déjà dans le document, avec leur position (1-based) */
  usedSongIds: Map<string, number>;
  onInsert: (song: Song) => void;
}

export function SongLibraryPanel({ usedSongIds, onInsert }: SongLibraryPanelProps) {
  const qc = useQueryClient();

  const [search, setSearch] = useState('');
  const [keyFilter, setKeyFilter] = useState('');
  const [folderFilter, setFolderFilter] = useState('');
  const [detailSong, setDetailSong] = useState<Song | null>(null);
  const [editingSong, setEditingSong] = useState<Song | null>(null);
  const [showNew, setShowNew] = useState(false);
  const [uploadingId, setUploadingId] = useState<string | null>(null);

  const { data: songs = [], isLoading } = useQuery<Song[]>({
    queryKey: ['songs'],
    queryFn: getSongs,
  });

  const { data: folders = [] } = useQuery({
    queryKey: ['song-folders'],
    queryFn: getSongFolders,
  });

  const allFolders = Array.from(new Set([
    ...folders,
    ...songs.map((s: Song) => s.folder).filter((f): f is string => !!f),
  ])).sort();

  const filtered = songs.filter((s: Song) => {
    const q = search.toLowerCase();
    const matchS = !q || s.title.toLowerCase().includes(q) || (s.author?.toLowerCase().includes(q)) || (s.tags?.toLowerCase().includes(q));
    const matchK = !keyFilter || s.key === keyFilter;
    const matchF = !folderFilter || s.folder === folderFilter;
    return matchS && matchK && matchF;
  });

  const sorted = [...filtered].sort((a: Song, b: Song) => a.title.localeCompare(b.title, 'fr'));

  const invalidate = () => qc.invalidateQueries({ queryKey: ['songs'] });

  const handleCreate = async (data: SongForm) => {
    await createSong(data); invalidate();
  };

  const handleUpdate = async (data: SongForm) => {
    if (!editingSong) return;
    await updateSong(editingSong.id, data); invalidate();
  };

  const handleDelete = async (id: string) => {
    await deleteSong(id); invalidate();
  };

  const handleUpload = async (song: Song, file: File) => {
    setUploadingId(song.id);
    try { await uploadPartition(song.id, file); invalidate(); }
    catch (err) { toast.error('Erreur upload', (err as Error).message); }
    finally { setUploadingId(null); }
  };

  return (
    <div className="flex flex-col h-full overflow-hidden">
      {/* Barre de recherche */}
      <div className="p-3 space-y-2 border-b border-border shrink-0">
        <div className="relative">
          <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <input
            type="search"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Rechercher titre, auteur…"
            className="w-full pl-7 pr-3 py-1.5 text-xs border border-border rounded-lg bg-background focus:outline-none focus:ring-1 focus:ring-primary"
          />
        </div>

        {/* Filtres dossier */}
        {allFolders.length > 0 && (
          <div className="flex gap-1 flex-wrap">
            <button
              onClick={() => setFolderFilter('')}
              className={cn('px-2 py-0.5 rounded-full text-[11px] font-medium transition-colors',
                !folderFilter ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground hover:bg-muted/80')}
            >Tous</button>
            {allFolders.map(f => (
              <button
                key={f}
                onClick={() => setFolderFilter(f === folderFilter ? '' : f)}
                className={cn('px-2 py-0.5 rounded-full text-[11px] font-medium transition-colors',
                  folderFilter === f ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground hover:bg-muted/80')}
              >{f}</button>
            ))}
          </div>
        )}

        {/* Filtres tonalité */}
        <div className="flex gap-1 flex-wrap">
          {TONALITIES.filter(Boolean).map(t => (
            <button
              key={t}
              onClick={() => setKeyFilter(keyFilter === t ? '' : t)}
              aria-pressed={keyFilter === t}
              className={cn('h-7 min-w-9 px-2 rounded-md text-xs font-medium tabular-nums transition-colors border',
                keyFilter === t
                  ? 'border-accent/40 bg-accent/10 text-accent'
                  : 'bg-muted text-muted-foreground border-transparent hover:text-foreground')}
            >{t}</button>
          ))}
        </div>
      </div>

      {/* Bouton nouveau chant */}
      <div className="px-3 py-2 border-b border-border shrink-0">
        <button
          onClick={() => setShowNew(true)}
          className="w-full flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-dashed border-border text-[11px] text-muted-foreground hover:text-foreground hover:border-primary/50 transition-colors"
        >
          <Plus size={12} /> Nouveau chant
        </button>
      </div>

      {/* Liste */}
      <div className="flex-1 overflow-y-auto">
        {isLoading ? (
          <div className="flex items-center justify-center py-10">
            <Loader2 size={20} className="animate-spin text-muted-foreground" />
          </div>
        ) : sorted.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-10 text-center text-muted-foreground">
            <Music size={28} className="mb-2 opacity-30" />
            <p className="text-xs">Aucun chant trouvé</p>
          </div>
        ) : (
          <div className="divide-y divide-border">
            {sorted.map((song: Song) => {
              const position = usedSongIds.get(song.id);
              const isInDoc = position !== undefined;

              return (
                <div
                  key={song.id}
                  className={cn(
                    'flex items-center gap-2 px-3 py-2.5 group transition-colors',
                    isInDoc ? 'bg-green-50 dark:bg-green-950/20' : 'hover:bg-muted/40'
                  )}
                >
                  {/* Badge position dans le doc */}
                  {isInDoc ? (
                    <span className="w-5 h-5 rounded-full bg-green-500 text-white text-[11px] font-semibold flex items-center justify-center shrink-0">
                      {position}
                    </span>
                  ) : (
                    <Music size={12} className="text-muted-foreground shrink-0" />
                  )}

                  {/* Infos chant */}
                  <div className="flex-1 min-w-0">
                    <p className={cn('text-xs font-medium truncate', isInDoc && 'text-green-700 dark:text-green-400')}>
                      {song.title}
                    </p>
                    {(song.author || song.key) && (
                      <p className="text-[11px] text-muted-foreground truncate">
                        {song.author}{song.author && song.key ? ' · ' : ''}{song.key && <span className="tonalite tonalite--petit ml-0.5">{song.key}</span>}
                      </p>
                    )}
                  </div>

                  {uploadingId === song.id && <Loader2 size={11} className="animate-spin text-primary shrink-0" />}

                  {/* Actions */}
                  <div className="flex items-center gap-0.5 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">
                    <button
                      onClick={() => setDetailSong(song)}
                      className="p-1 rounded hover:bg-muted transition-colors"
                      title="Voir détails"
                    >
                      <Pencil size={11} className="text-muted-foreground" />
                    </button>
                    <button
                      onClick={() => onInsert(song)}
                      className="p-1 rounded bg-primary/10 hover:bg-primary/20 transition-colors"
                      title="Insérer dans le document"
                    >
                      <CornerDownLeft size={11} className="text-primary" />
                    </button>
                  </div>

                  {/* Bouton insérer toujours visible si pas dans le doc */}
                  {!isInDoc && (
                    <button
                      onClick={() => onInsert(song)}
                      className="shrink-0 flex items-center gap-1 px-2 py-0.5 rounded bg-primary/10 text-primary text-[11px] font-medium hover:bg-primary/20 transition-colors opacity-0 group-hover:opacity-100"
                      title="Insérer"
                    >
                      <CornerDownLeft size={10} /> Insérer
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Compteur */}
      <div className="px-3 py-1.5 border-t border-border bg-muted/30 shrink-0">
        <p className="text-[11px] text-muted-foreground text-right">
          {sorted.length} chant{sorted.length !== 1 ? 's' : ''} · {usedSongIds.size} dans le doc
        </p>
      </div>

      {/* Modals */}
      {detailSong && (
        <SongDetailModal
          song={detailSong}
          onClose={() => setDetailSong(null)}
          onEdit={s => { setEditingSong(s); setDetailSong(null); }}
          onDelete={handleDelete}
          onUpload={handleUpload}
        />
      )}
      {showNew && (
        <SongFormModal folders={allFolders} onSave={handleCreate} onClose={() => setShowNew(false)} />
      )}
      {editingSong && (
        <SongFormModal initial={editingSong} folders={allFolders} onSave={handleUpdate} onClose={() => setEditingSong(null)} />
      )}
    </div>
  );
}
