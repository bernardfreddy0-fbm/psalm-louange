import { useState, useEffect, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import DOMPurify from 'dompurify';
import {
  getSundays, getRunsheet, getSongs, updateSong,
  type Song, type SundayBasic,
} from '@/lib/api';
import SundayCarousel from '@/components/SundayCarousel';
import { getNextSundayId } from '@/lib/dimanches';
import {
  Printer, Edit3, ChevronUp, ChevronDown,
  Music, Plus, X, Save, Bold, Italic, Underline as UnderlineIcon,
  Search, FileText, Loader2, Check, AlertCircle,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import FontPicker from '@/components/FontPicker';
import { getFontCss, DEFAULT_FEUILLE_FONT } from '@/lib/fonts';

// ── Helpers ───────────────────────────────────────────────────────────────────

function formatDate(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString('fr-FR', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
  });
}

function lyricsToHtml(lyrics: string | undefined | null): string {
  if (!lyrics) return '';
  const clean = DOMPurify.sanitize(
    lyrics.trimStart().startsWith('<')
      ? lyrics
      : lyrics
          .split(/\n{2,}/)
          .map(block => `<p>${block.replace(/\n/g, '<br>')}</p>`)
          .join('')
  );
  return clean;
}

// ── Tiptap Toolbar ────────────────────────────────────────────────────────────

function EditorToolbar({ editor }: { editor: ReturnType<typeof useEditor> }) {
  if (!editor) return null;

  const SECTIONS = ['Couplet 1', 'Couplet 2', 'Couplet 3', 'Refrain', 'Pont', 'Bridge', 'Outro'];

  const insertSection = (label: string) => {
    editor.chain().focus()
      .insertContent(`<p><strong>${label}</strong></p><p></p>`)
      .run();
  };

  return (
    <div className="flex flex-wrap items-center gap-1 px-3 py-2 border-b border-border bg-muted/30">
      <button
        type="button"
        onMouseDown={e => { e.preventDefault(); editor.chain().focus().toggleBold().run(); }}
        className={cn('p-1.5 rounded transition-colors', editor.isActive('bold') ? 'bg-primary text-primary-foreground' : 'hover:bg-muted')}
        title="Gras (Ctrl+B)"
      ><Bold size={13} /></button>

      <button
        type="button"
        onMouseDown={e => { e.preventDefault(); editor.chain().focus().toggleItalic().run(); }}
        className={cn('p-1.5 rounded transition-colors', editor.isActive('italic') ? 'bg-primary text-primary-foreground' : 'hover:bg-muted')}
        title="Italique (Ctrl+I)"
      ><Italic size={13} /></button>

      <button
        type="button"
        onMouseDown={e => { e.preventDefault(); editor.chain().focus().toggleUnderline().run(); }}
        className={cn('p-1.5 rounded transition-colors', editor.isActive('underline') ? 'bg-primary text-primary-foreground' : 'hover:bg-muted')}
        title="Souligné (Ctrl+U)"
      ><UnderlineIcon size={13} /></button>

      <div className="w-px h-4 bg-border mx-1 shrink-0" />

      <span className="text-[10px] text-muted-foreground font-medium">Insérer :</span>
      {SECTIONS.map(s => (
        <button
          key={s}
          type="button"
          onMouseDown={e => { e.preventDefault(); insertSection(s); }}
          className="px-2 py-0.5 rounded text-[11px] border border-border hover:bg-muted transition-colors whitespace-nowrap"
        >{s}</button>
      ))}
    </div>
  );
}

// ── Song Lyrics Editor ────────────────────────────────────────────────────────

function SongLyricsEditor({
  song, onSave, onCancel, isSaving, saveSuccess,
}: {
  song: Song;
  onSave: (html: string) => void;
  onCancel: () => void;
  isSaving: boolean;
  saveSuccess: boolean;
}) {
  const editor = useEditor({
    extensions: [StarterKit],
    content: lyricsToHtml(song.lyrics),
    editorProps: {
      attributes: { class: 'outline-none min-h-[180px] px-4 py-3 text-sm leading-relaxed prose prose-sm max-w-none' },
    },
  });

  const handleSave = () => {
    if (!editor) return;
    const html = DOMPurify.sanitize(editor.getHTML());
    onSave(html);
  };

  return (
    <div className="border border-primary/40 rounded-lg overflow-hidden bg-background shadow-sm">
      <EditorToolbar editor={editor} />
      <EditorContent editor={editor} />
      <div className="flex items-center gap-2 px-3 py-2 border-t border-border bg-muted/20">
        <button
          type="button"
          onClick={handleSave}
          disabled={isSaving}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-primary text-primary-foreground text-xs font-medium hover:bg-primary/90 disabled:opacity-50 transition-colors"
        >
          {isSaving ? <Loader2 size={12} className="animate-spin" /> : saveSuccess ? <Check size={12} /> : <Save size={12} />}
          {isSaving ? 'Sauvegarde…' : saveSuccess ? 'Sauvegardé !' : 'Sauvegarder les paroles'}
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="px-3 py-1.5 rounded-md border border-border text-xs hover:bg-muted transition-colors"
        >Fermer</button>
        <p className="text-[10px] text-muted-foreground ml-auto hidden sm:block">
          Sauvegardé dans la bibliothèque de chants
        </p>
      </div>
    </div>
  );
}

// ── Song Card ─────────────────────────────────────────────────────────────────

const KEY_COLORS: Record<string, string> = {
  'Do':  'bg-red-100 text-red-700 dark:bg-red-950/50 dark:text-red-300',
  'Do#': 'bg-red-100 text-red-700 dark:bg-red-950/50 dark:text-red-300',
  'Ré':  'bg-orange-100 text-orange-700 dark:bg-orange-950/50 dark:text-orange-300',
  'Réb': 'bg-orange-100 text-orange-700 dark:bg-orange-950/50 dark:text-orange-300',
  'Mi':  'bg-yellow-100 text-yellow-700 dark:bg-yellow-950/50 dark:text-yellow-300',
  'Fa':  'bg-green-100 text-green-700 dark:bg-green-950/50 dark:text-green-300',
  'Fa#': 'bg-green-100 text-green-700 dark:bg-green-950/50 dark:text-green-300',
  'Sol': 'bg-teal-100 text-teal-700 dark:bg-teal-950/50 dark:text-teal-300',
  'La':  'bg-blue-100 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300',
  'Sib': 'bg-blue-100 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300',
  'Si':  'bg-purple-100 text-purple-700 dark:bg-purple-950/50 dark:text-purple-300',
};

interface FeuilleChantItem { id: string; song: Song }

function SongCard({
  item, index, total, isEditing, isSaving, saveSuccess,
  onEdit, onStopEdit, onSave, onMoveUp, onMoveDown, onRemove,
}: {
  item: FeuilleChantItem; index: number; total: number;
  isEditing: boolean; isSaving: boolean; saveSuccess: boolean;
  onEdit: () => void; onStopEdit: () => void; onSave: (html: string) => void;
  onMoveUp: () => void; onMoveDown: () => void; onRemove: () => void;
}) {
  const keyColor = item.song.key ? (KEY_COLORS[item.song.key] || 'bg-muted text-muted-foreground') : '';

  return (
    <div className={cn(
      'border border-border rounded-xl overflow-hidden bg-card transition-all duration-200',
      isEditing && 'ring-2 ring-primary/30 shadow-lg'
    )}>
      {/* Header */}
      <div className="flex items-center gap-3 px-4 py-3 bg-muted/20 border-b border-border/50">
        <span className="text-sm font-bold text-muted-foreground w-5 shrink-0 text-center">{index + 1}</span>
        <Music size={13} className="text-muted-foreground shrink-0" />
        <div className="flex-1 min-w-0">
          <p className="font-semibold text-sm truncate">{item.song.title}</p>
          {item.song.author && <p className="text-[11px] text-muted-foreground truncate">{item.song.author}</p>}
        </div>
        {item.song.key && (
          <span className={cn('px-2 py-0.5 rounded-full text-xs font-bold shrink-0', keyColor)}>
            {item.song.key}
          </span>
        )}
        {/* Actions — hidden on print */}
        <div className="flex items-center gap-0.5 no-print">
          <button onClick={onMoveUp} disabled={index === 0} className="p-1.5 rounded hover:bg-muted disabled:opacity-25 transition-colors" title="Monter"><ChevronUp size={13} /></button>
          <button onClick={onMoveDown} disabled={index === total - 1} className="p-1.5 rounded hover:bg-muted disabled:opacity-25 transition-colors" title="Descendre"><ChevronDown size={13} /></button>
          <button
            onClick={isEditing ? onStopEdit : onEdit}
            className={cn('p-1.5 rounded transition-colors', isEditing ? 'text-primary bg-primary/10 hover:bg-primary/20' : 'hover:bg-muted')}
            title={isEditing ? "Fermer l'éditeur" : 'Éditer les paroles'}
          >{isEditing ? <Check size={13} /> : <Edit3 size={13} />}</button>
          <button onClick={onRemove} className="p-1.5 rounded hover:bg-destructive/10 hover:text-destructive transition-colors" title="Retirer de la feuille"><X size={13} /></button>
        </div>
      </div>

      {/* Lyrics */}
      <div className="px-4 py-3">
        {isEditing ? (
          <SongLyricsEditor song={item.song} onSave={onSave} onCancel={onStopEdit} isSaving={isSaving} saveSuccess={saveSuccess} />
        ) : item.song.lyrics ? (
          <div
            className="prose prose-sm max-w-none text-sm leading-relaxed [&_strong]:font-bold [&_strong]:text-muted-foreground [&_strong]:text-xs [&_strong]:uppercase [&_strong]:tracking-wide"
            dangerouslySetInnerHTML={{ __html: lyricsToHtml(item.song.lyrics) }}
          />
        ) : (
          <p className="text-xs text-muted-foreground italic py-2 flex items-center gap-1">
            Aucune parole — cliquez sur <Edit3 size={11} /> pour en ajouter
          </p>
        )}
      </div>
    </div>
  );
}

// ── Add Song Modal ─────────────────────────────────────────────────────────────

function AddSongModal({ allSongs, existingIds, onAdd, onClose }: {
  allSongs: Song[]; existingIds: Set<string>;
  onAdd: (song: Song) => void; onClose: () => void;
}) {
  const [search, setSearch] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => { setTimeout(() => inputRef.current?.focus(), 50); }, []);

  const filtered = allSongs.filter(s =>
    !existingIds.has(s.id) &&
    (s.title.toLowerCase().includes(search.toLowerCase()) ||
      (s.author || '').toLowerCase().includes(search.toLowerCase()))
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/40 backdrop-blur-sm" onClick={onClose}>
      <div className="bg-card rounded-2xl shadow-2xl w-full max-w-md mx-4 overflow-hidden border border-border" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between px-4 py-3 border-b border-border">
          <h3 className="font-semibold text-sm">Ajouter depuis la bibliothèque</h3>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground"><X size={16} /></button>
        </div>
        <div className="p-3 border-b border-border">
          <div className="relative">
            <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input
              ref={inputRef}
              type="text"
              placeholder="Rechercher un chant ou un auteur…"
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="w-full pl-8 pr-3 py-2 text-sm border border-border rounded-lg bg-background focus:outline-none focus:ring-1 focus:ring-primary"
            />
          </div>
        </div>
        <div className="overflow-y-auto max-h-72">
          {filtered.length === 0
            ? <p className="text-center text-sm text-muted-foreground py-8">Aucun chant trouvé</p>
            : filtered.map(song => (
              <button
                key={song.id}
                onClick={() => { onAdd(song); onClose(); }}
                className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-muted text-left transition-colors"
              >
                <Music size={13} className="text-muted-foreground shrink-0" />
                <span className="flex-1 text-sm font-medium truncate">{song.title}</span>
                {song.key && <span className={cn('px-1.5 py-0.5 rounded text-[10px] font-semibold shrink-0', KEY_COLORS[song.key] || 'bg-muted text-muted-foreground')}>{song.key}</span>}
              </button>
            ))
          }
        </div>
      </div>
    </div>
  );
}

// ── Print area ─────────────────────────────────────────────────────────────────

function formatPrintDate(dateStr: string): string {
  const d = new Date(dateStr + 'T00:00:00');
  return d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }).toUpperCase();
}

function PrintArea({ items, sunday, serviceType, printFont }: {
  items: FeuilleChantItem[];
  sunday?: SundayBasic;
  serviceType: string;
  printFont: string;
}) {
  const fontCss = getFontCss(printFont);

  return (
    <div className="hidden print:block print-page">
      {/* ── En-tête centré ── */}
      {sunday && (
        <div style={{ textAlign: 'center', marginBottom: '28px' }}>
          <h1 style={{
            fontFamily: fontCss,
            fontSize: '16pt',
            fontWeight: 'bold',
            letterSpacing: '1.5px',
            margin: 0,
            textTransform: 'uppercase',
          }}>
            {formatPrintDate(sunday.date)}
          </h1>
          <p style={{
            fontFamily: fontCss,
            fontSize: '11pt',
            fontStyle: 'italic',
            margin: '4px 0 0',
            color: '#222',
          }}>
            {serviceType}
          </p>
        </div>
      )}

      {/* ── 2 colonnes de chants ── */}
      <div style={{ columns: '2', columnGap: '1.4cm', columnFill: 'auto' }}>
        {items.map(item => (
          <div key={item.id} style={{ marginBottom: '1.1cm' }}>
            <p style={{
              fontFamily: fontCss,
              fontSize: '11.5pt',
              fontWeight: 'bold',
              textTransform: 'uppercase',
              letterSpacing: '0.5px',
              margin: '0 0 5px 0',
              padding: 0,
              breakAfter: 'avoid',
              pageBreakAfter: 'avoid',
            }}>
              {item.song.title}
            </p>
            {item.song.lyrics ? (
              <div
                className="print-lyrics"
                style={{ fontFamily: fontCss }}
                dangerouslySetInnerHTML={{ __html: lyricsToHtml(item.song.lyrics) }}
              />
            ) : (
              <p style={{ fontSize: '9pt', color: '#888', fontStyle: 'italic', margin: 0 }}>Aucune parole</p>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

// ── Page principale ────────────────────────────────────────────────────────────

export default function FeuilleChangtsPage() {
  const currentYear = new Date().getFullYear();
  const [selectedSundayId, setSelectedSundayId] = useState<string | null>(null);
  const [items, setItems] = useState<FeuilleChantItem[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [savedId, setSavedId] = useState<string | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [serviceType, setServiceType] = useState("Culte d'adoration");
  const [printFont, setPrintFont] = useState(DEFAULT_FEUILLE_FONT);
  const lastInitRef = useRef<string | null>(null);

  const { data: sundays = [] } = useQuery({
    queryKey: ['sundays', currentYear],
    queryFn: () => getSundays(currentYear),
    select: data => [...data].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()),
  });

  const { data: allSongs = [] } = useQuery({ queryKey: ['songs'], queryFn: getSongs });

  const { data: runsheet, isLoading: loadingRunsheet } = useQuery({
    queryKey: ['runsheet', selectedSundayId],
    queryFn: () => getRunsheet(selectedSundayId!),
    enabled: !!selectedSundayId,
  });

  // Reset when sunday changes
  useEffect(() => {
    lastInitRef.current = null;
    setItems([]);
    setEditingId(null);
  }, [selectedSundayId]);

  // Populate from runsheet
  useEffect(() => {
    if (!runsheet || !selectedSundayId || allSongs.length === 0) return;
    if (lastInitRef.current === selectedSundayId) return;
    lastInitRef.current = selectedSundayId;

    const chantItems = [...runsheet.items]
      .filter(ri => ri.type === 'chant' && ri.song_id)
      .sort((a, b) => a.position - b.position)
      .map(ri => {
        const song = allSongs.find(s => s.id === ri.song_id);
        return song ? { id: song.id, song: { ...song } } : null;
      })
      .filter(Boolean) as FeuilleChantItem[];

    setItems(chantItems);
  }, [runsheet, allSongs, selectedSundayId]);

  const handleSaveLyrics = async (itemId: string, html: string) => {
    setSavingId(itemId);
    setSaveError(null);
    try {
      await updateSong(itemId, { lyrics: html });
      setItems(prev => prev.map(i => i.id === itemId ? { ...i, song: { ...i.song, lyrics: html } } : i));
      setSavedId(itemId);
      setTimeout(() => setSavedId(null), 2500);
    } catch (e: unknown) {
      setSaveError((e as Error).message || 'Erreur lors de la sauvegarde');
    } finally {
      setSavingId(null);
    }
  };

  const moveItem = (index: number, dir: -1 | 1) => {
    setItems(prev => {
      const arr = [...prev];
      const t = index + dir;
      if (t < 0 || t >= arr.length) return arr;
      [arr[index], arr[t]] = [arr[t], arr[index]];
      return arr;
    });
  };

  // Auto-sélection du prochain dimanche
  useEffect(() => {
    if (sundays.length && !selectedSundayId) {
      const next = getNextSundayId(sundays);
      if (next) setSelectedSundayId(next);
    }
  }, [sundays, selectedSundayId]);

  const selectedSunday = sundays.find(s => s.id === selectedSundayId);
  const existingIds = new Set(items.map(i => i.id));

  return (
    <>
      <style>{`
        @media print {
          @page {
            size: A4 portrait;
            margin: 1.6cm 1.8cm;
          }

          /* Cacher toute l'UI */
          .no-print,
          header, aside, nav, footer,
          [class*="sidebar"], [class*="bottom"],
          [data-sidebar], [role="navigation"] {
            display: none !important;
          }

          /* Corps de page */
          body {
            background: #fff !important;
            color: #000 !important;
          }

          /* Paroles Tiptap — police serif, espacement propre */
          .print-lyrics {
            font-family: Georgia, "Times New Roman", serif;
            font-size: 10.5pt;
            line-height: 1.55;
            color: #000;
          }
          .print-lyrics p {
            margin: 0;
            padding: 0;
            min-height: 0.9em;
          }
          .print-lyrics strong { font-weight: bold; }
          .print-lyrics em     { font-style: italic; }
          .print-lyrics u      { text-decoration: underline; }

          /* Éviter de couper une colonne en plein texte */
          .print-page {
            width: 100%;
          }
        }
      `}</style>

      <PrintArea items={items} sunday={selectedSunday} serviceType={serviceType} printFont={printFont} />

      <div className="space-y-4 no-print">

        {/* ── Carrousel ── */}
        <div className="bg-card border border-border rounded-xl p-4">
          <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest mb-3">Sélectionner un dimanche</p>
          <SundayCarousel
            sundays={sundays}
            selectedId={selectedSundayId}
            onChange={id => setSelectedSundayId(id)}
          />
        </div>

        {/* ── Actions ── */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Champ type de culte — apparaît dans l'en-tête imprimé */}
          <div className="flex items-center gap-1.5 flex-1 min-w-[200px]">
            <FileText size={13} className="text-muted-foreground shrink-0" />
            <input
              type="text"
              value={serviceType}
              onChange={e => setServiceType(e.target.value)}
              placeholder="Type de culte (ex: Culte d'adoration)"
              className="flex-1 text-xs px-2.5 py-1.5 rounded-lg border border-border bg-card text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary/40"
            />
          </div>

          <FontPicker
            value={printFont}
            onChange={setPrintFont}
            previewText="Dimanche 19 Avril"
          />

          <button
            onClick={() => setShowAddModal(true)}
            disabled={!selectedSundayId}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-border text-sm hover:bg-muted disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            <Plus size={14} /> Ajouter un chant
          </button>

          <button
            onClick={() => window.print()}
            disabled={items.length === 0}
            className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 disabled:opacity-40 disabled:cursor-not-allowed transition-colors shadow-sm"
          >
            <Printer size={14} /> Imprimer / PDF
          </button>
        </div>

        {/* Error */}
        {saveError && (
          <div className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-destructive/10 border border-destructive/20 text-destructive text-sm">
            <AlertCircle size={14} /> {saveError}
          </div>
        )}

        {/* Empty states */}
        {!selectedSundayId && (
          <div className="flex flex-col items-center justify-center py-20 text-center text-muted-foreground">
            <FileText size={48} className="mb-4 opacity-20" />
            <p className="text-sm font-medium">Sélectionnez un culte pour commencer</p>
            <p className="text-xs mt-1 opacity-70">Les chants seront chargés depuis le conducteur</p>
          </div>
        )}

        {selectedSundayId && loadingRunsheet && (
          <div className="flex items-center justify-center py-16">
            <Loader2 size={24} className="animate-spin text-muted-foreground" />
          </div>
        )}

        {selectedSundayId && !loadingRunsheet && items.length === 0 && (
          <div className="flex flex-col items-center justify-center py-14 text-center text-muted-foreground">
            <Music size={40} className="mb-3 opacity-20" />
            <p className="text-sm font-medium">Aucun chant dans le conducteur pour ce culte</p>
            <p className="text-xs mt-1 opacity-70">Ajoutez des chants manuellement ci-dessus</p>
          </div>
        )}

        {/* Song list */}
        {items.length > 0 && (
          <div className="space-y-3">
            <p className="text-xs text-muted-foreground font-medium">
              {items.length} chant{items.length > 1 ? 's' : ''}
              {selectedSunday && <> · <span className="capitalize">{formatDate(selectedSunday.date)}</span></>}
            </p>
            {items.map((item, index) => (
              <SongCard
                key={item.id}
                item={item}
                index={index}
                total={items.length}
                isEditing={editingId === item.id}
                isSaving={savingId === item.id}
                saveSuccess={savedId === item.id}
                onEdit={() => setEditingId(item.id)}
                onStopEdit={() => setEditingId(null)}
                onSave={html => handleSaveLyrics(item.id, html)}
                onMoveUp={() => moveItem(index, -1)}
                onMoveDown={() => moveItem(index, 1)}
                onRemove={() => setItems(prev => prev.filter(i => i.id !== item.id))}
              />
            ))}
          </div>
        )}
      </div>

      {showAddModal && (
        <AddSongModal
          allSongs={allSongs}
          existingIds={existingIds}
          onAdd={song => setItems(prev => [...prev, { id: song.id, song }])}
          onClose={() => setShowAddModal(false)}
        />
      )}
    </>
  );
}
