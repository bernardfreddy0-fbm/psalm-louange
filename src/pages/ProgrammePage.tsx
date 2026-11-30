import { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { toast } from '@/components/ui/toast';
import { ImportProgrammeDialog, type ImportedElement } from '@/components/programme/ImportProgrammeDialog';
import { getSongs, saveProgram, publishProgrammeCulte, loadPrograms, getRunsheet, getSundays, type SundayBasic, type Song } from '@/lib/api';
import { BIBLE_BOOKS, formatReference } from '@/lib/bible';
import SundayCarousel from '@/components/SundayCarousel';
import { getNextSundayId } from '@/lib/dimanches';
import {
  Music, Plus, X, ChevronUp, ChevronDown, Search,
  Save, Printer, FileText, ArrowLeft, ArrowRight,
  Check, BookOpen, Mic, Hand, Share2, Loader2, RefreshCw,
  Download, CalendarDays, Palette, ClipboardPaste,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import FontPicker from '@/components/FontPicker';
import { getFontCss, DEFAULT_PROGRAMME_FONT } from '@/lib/fonts';

// ── Types ─────────────────────────────────────────────────────────────────────

type ElementType = 'chant' | 'lecture' | 'priere' | 'intervention';

interface ProgramElement {
  id: string;
  type: ElementType;
  songId?: string;
  songTitle?: string;
  songKey?: string;
  songAuthor?: string;
  bibleBook?: string;
  bibleChapter?: string;
  bibleVerses?: string;
  label?: string;
  person?: string;
  /** Section du culte (LOUANGE, PRÉDICATION…) — consommée par buildRunOfService (cockpit régie). */
  section?: string;
  /** Durée prévue en secondes — alimente le minutage et le compte à rebours du cockpit. */
  durationSec?: number;
  // ── Style personnalisé ─────────────────
  color?: string;
  fontSize?: 'sm' | 'md' | 'lg' | 'xl';
  fontFamily?: 'sans' | 'serif';
  bold?: boolean;   // undefined = true (gras par défaut)
  italic?: boolean; // undefined = false
}

interface ProgramData {
  date: string;
  heure: string;
  predicateur: string;
  conducteur: string;
  titre: string;
  reference: string;
  notes: string;
  elements: ProgramElement[];
  documentFont?: string;
  titleSize?: 'sm' | 'md' | 'lg' | 'xl'; // taille de la date/titre
  spacing?: 'tight' | 'normal' | 'relaxed'; // espacement entre éléments
}

// ── Constants ─────────────────────────────────────────────────────────────────

const ELEMENT_META: Record<ElementType, { icon: React.ReactNode; label: string; color: string }> = {
  chant:        { icon: <Music className="w-3.5 h-3.5" />,    label: 'Chant',            color: 'bg-muted text-muted-foreground' },
  lecture:      { icon: <BookOpen className="w-3.5 h-3.5" />, label: 'Lecture biblique', color: 'bg-muted text-muted-foreground' },
  priere:       { icon: <Hand className="w-3.5 h-3.5" />,     label: 'Prière',           color: 'bg-muted text-muted-foreground' },
  intervention: { icon: <Mic className="w-3.5 h-3.5" />,      label: 'Intervention',     color: 'bg-muted text-muted-foreground' },
};

const KEYS = ['Tous', 'Do', 'Ré', 'Mi', 'Fa', 'Sol', 'La', 'Si'];

// ── Style presets ──────────────────────────────────────────────────────────────
const COLOR_PRESETS = [
  { color: '#000000', label: 'Noir' },
  { color: '#cc2200', label: 'Rouge' },
  { color: '#1a44cc', label: 'Bleu' },
  { color: '#1a7a44', label: 'Vert' },
  { color: '#7722cc', label: 'Violet' },
  { color: '#c96800', label: 'Orange' },
  { color: '#1a6699', label: 'Bleu marine' },
  { color: '#8B0000', label: 'Bordeaux' },
];

const FONT_SIZES: { key: 'sm' | 'md' | 'lg' | 'xl'; label: string; ptScreen: string; ptPrint: string }[] = [
  { key: 'sm', label: 'S',  ptScreen: '11px', ptPrint: '11pt' },
  { key: 'md', label: 'M',  ptScreen: '13px', ptPrint: '13pt' },
  { key: 'lg', label: 'L',  ptScreen: '17px', ptPrint: '17pt' },
  { key: 'xl', label: 'XL', ptScreen: '22px', ptPrint: '22pt' },
];

const FONT_FAMILIES: { key: 'sans' | 'serif'; label: string; css: string }[] = [
  { key: 'sans',  label: 'Sans', css: "'Josefin Sans', Arial, sans-serif" },
  { key: 'serif', label: 'Serif', css: 'Georgia, "Times New Roman", serif' },
];

const SPACINGS: { key: 'tight' | 'normal' | 'relaxed'; label: string; gap: number }[] = [
  { key: 'tight',   label: 'Serré',  gap: 6  },
  { key: 'normal',  label: 'Normal', gap: 14 },
  { key: 'relaxed', label: 'Aéré',   gap: 24 },
];

const TITLE_SIZES: { key: 'sm' | 'md' | 'lg' | 'xl'; label: string; px: string; pt: string }[] = [
  { key: 'sm', label: 'S',  px: '14px', pt: '14pt' },
  { key: 'md', label: 'M',  px: '18px', pt: '18pt' },
  { key: 'lg', label: 'L',  px: '22px', pt: '22pt' },
  { key: 'xl', label: 'XL', px: '28px', pt: '28pt' },
];

function elStyle(el: ProgramElement, defaultColor?: string): React.CSSProperties {
  const fs = FONT_SIZES.find(f => f.key === el.fontSize);
  const ff = FONT_FAMILIES.find(f => f.key === el.fontFamily);
  return {
    color: el.color ?? defaultColor,
    fontSize: fs ? fs.ptScreen : undefined,
    fontFamily: ff ? ff.css : undefined,
    fontWeight: el.bold === false ? 'normal' : 'bold',
    fontStyle: el.italic ? 'italic' : 'normal',
  };
}

function elPrintStyle(el: ProgramElement, defaultColor?: string): React.CSSProperties {
  const fs = FONT_SIZES.find(f => f.key === el.fontSize);
  const ff = FONT_FAMILIES.find(f => f.key === el.fontFamily);
  return {
    color: el.color ?? defaultColor ?? '#000',
    fontSize: fs ? fs.ptPrint : '14pt',
    fontFamily: ff ? ff.css : "'Josefin Sans', Arial, sans-serif",
    fontWeight: el.bold === false ? 'normal' : 'bold',
    fontStyle: el.italic ? 'italic' : 'normal',
  };
}

// ── Helpers ───────────────────────────────────────────────────────────────────

const uid = () => `${Date.now()}-${Math.random().toString(36).slice(2)}`;

function emptyProgram(date = ''): ProgramData {
  return { date, heure: '10:00', predicateur: '', conducteur: '', titre: '', reference: '', notes: '', elements: [], documentFont: DEFAULT_PROGRAMME_FONT };
}

function draftKey(date: string): string {
  return `aef_programme_draft_${date}`;
}

function loadDraft(date: string): ProgramData | null {
  try {
    const raw = localStorage.getItem(draftKey(date));
    if (raw) return JSON.parse(raw) as ProgramData;
  } catch { /* ignore */ }
  return null;
}

function formatDateLong(d: string): string {
  try { return new Date(d + 'T00:00:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }); }
  catch { return d; }
}

function toWhatsAppText(program: ProgramData): string {
  const lines: string[] = [];
  lines.push(`*${formatDateLong(program.date).toUpperCase()}*`);
  if (program.heure) lines.push(`🕐 ${program.heure}`);
  lines.push('');
  for (const el of program.elements) {
    if (el.type === 'chant') {
      let line = `🎵 *${(el.songTitle || '').toUpperCase()}*`;
      if (el.songKey) line += ` _(${el.songKey})_`;
      lines.push(line);
    } else if (el.type === 'lecture') {
      lines.push(`📖 *LECTURE – ${el.label || ''}*`);
    } else if (el.type === 'priere') {
      let line = `🙏 *${(el.label || '').toUpperCase()}*`;
      if (el.person) line += ` _(${el.person})_`;
      lines.push(line);
    } else {
      let line = `🎤 *${(el.label || '').toUpperCase()}*`;
      if (el.person) line += ` _(${el.person})_`;
      lines.push(line);
    }
  }
  if (program.predicateur) {
    lines.push('');
    lines.push(`✝️ *PRÉDICATION* _(${program.predicateur})_`);
    if (program.titre) lines.push(`_"${program.titre}"_`);
    if (program.reference) lines.push(`📖 ${program.reference}`);
  }
  return lines.join('\n');
}

// ── UI atoms ──────────────────────────────────────────────────────────────────

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="text-[11px] font-semibold text-muted-foreground block mb-1">{label}</label>
      {children}
    </div>
  );
}

function inputCls() {
  return 'w-full px-3 py-2 rounded-lg border border-border bg-background text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40';
}

// ── Step 1 : Informations ─────────────────────────────────────────────────────

function StepInformations({ program, sunday, setProgram }: {
  program: ProgramData;
  sunday: SundayBasic | undefined;
  setProgram: React.Dispatch<React.SetStateAction<ProgramData>>;
}) {
  const upd = (f: keyof ProgramData, v: string) => setProgram(p => ({ ...p, [f]: v }));
  return (
    <div className="bg-card rounded-xl border border-border p-6">
      <h2 className="text-sm font-semibold text-foreground mb-1">Informations du culte</h2>
      <p className="text-xs text-muted-foreground mb-6">Renseignez les détails de base du culte</p>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* Date — lecture seule, dérivée du dimanche sélectionné */}
        <Field label="Date du culte">
          <div className={cn(inputCls(), 'flex items-center gap-2 bg-muted/40 text-muted-foreground cursor-default')}>
            <CalendarDays size={13} className="shrink-0" />
            <span className="capitalize">{sunday ? formatDateLong(sunday.date) : '—'}</span>
          </div>
        </Field>
        <Field label="Heure">
          <input type="time" value={program.heure} onChange={e => upd('heure', e.target.value)} className={inputCls()} />
        </Field>
        <Field label="Prédicateur / Orateur">
          <input type="text" value={program.predicateur} onChange={e => upd('predicateur', e.target.value)} placeholder="Ex: Pasteur Jean Dupont" className={inputCls()} />
        </Field>
        <Field label="Conducteur de louange">
          <input type="text" value={program.conducteur} onChange={e => upd('conducteur', e.target.value)} placeholder="Ex: Marie Martin" className={inputCls()} />
        </Field>
        <Field label="Titre / Thème du message">
          <input type="text" value={program.titre} onChange={e => upd('titre', e.target.value)} placeholder="Ex: La Foi qui déplace les montagnes" className={inputCls()} />
        </Field>
        <Field label="Référence biblique principale">
          <input type="text" value={program.reference} onChange={e => upd('reference', e.target.value)} placeholder="Ex: Marc 11:23" className={inputCls()} />
        </Field>
      </div>
      <div className="mt-5">
        <Field label="Notes internes (non imprimées)">
          <textarea value={program.notes} onChange={e => upd('notes', e.target.value)} placeholder="Instructions pour l'équipe, points d'attention..." rows={3} className={`${inputCls()} resize-y`} />
        </Field>
      </div>
    </div>
  );
}

// ── Song picker ───────────────────────────────────────────────────────────────

function SongPicker({ songs, program, onAdd, onClose }: { songs: Song[]; program: ProgramData; onAdd: (s: Song) => void; onClose: () => void }) {
  const [search, setSearch] = useState('');
  const [keyFilter, setKeyFilter] = useState('Tous');

  const filtered = useMemo(() => songs.filter(s => {
    const matchSearch = !search || `${s.title} ${s.author || ''}`.toLowerCase().includes(search.toLowerCase());
    const matchKey = keyFilter === 'Tous' || (s.key || '').toLowerCase().startsWith(keyFilter.toLowerCase());
    return matchSearch && matchKey;
  }), [songs, search, keyFilter]);

  return (
    <div className="bg-card rounded-xl border border-border p-5">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-sm font-semibold text-foreground">Ajouter un chant</h3>
        <button onClick={onClose} className="p-1 rounded hover:bg-muted"><X className="w-4 h-4 text-muted-foreground" /></button>
      </div>
      <div className="relative mb-3">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
        <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Rechercher un chant..." className={`${inputCls()} pl-9`} autoFocus />
      </div>
      <div className="flex flex-wrap gap-1.5 mb-3">
        {KEYS.map(k => (
          <button key={k} onClick={() => setKeyFilter(k)}
            className={`px-3 py-1 rounded-full text-xs font-medium transition-colors ${keyFilter === k ? 'bg-primary text-primary-foreground' : 'border border-border bg-card text-muted-foreground hover:bg-muted'}`}>
            {k}
          </button>
        ))}
      </div>
      <div className="space-y-0.5 max-h-[320px] overflow-y-auto">
        {filtered.slice(0, 50).map(s => {
          const already = program.elements.some(e => e.type === 'chant' && e.songId === s.id);
          return (
            <button key={s.id} onClick={() => !already && onAdd(s)} disabled={already}
              className={`w-full text-left flex items-center justify-between px-3 py-2.5 rounded-lg transition-colors ${already ? 'opacity-50' : 'hover:bg-muted'}`}>
              <div className="min-w-0">
                <p className="text-sm font-medium text-foreground truncate">{s.title}</p>
                <p className="text-[11px] text-muted-foreground">{s.author || 'Auteur inconnu'}{s.key ? ` · ${s.key}` : ''}</p>
              </div>
              {already ? <Check className="w-4 h-4 text-primary shrink-0" /> : <Plus className="w-4 h-4 text-muted-foreground shrink-0" />}
            </button>
          );
        })}
        {filtered.length === 0 && <p className="text-xs text-muted-foreground text-center py-6">Aucun chant trouvé</p>}
      </div>
    </div>
  );
}

// ── Bible picker ──────────────────────────────────────────────────────────────

function BiblePicker({ onAdd, onClose }: { onAdd: (el: ProgramElement) => void; onClose: () => void }) {
  const [testament, setTestament] = useState<'all' | 'AT' | 'NT'>('all');
  const [search, setSearch] = useState('');
  const [selBook, setSelBook] = useState('');
  const [selChapter, setSelChapter] = useState('');
  const [selVerses, setSelVerses] = useState('');

  const books = useMemo(() => {
    const base = testament === 'all' ? BIBLE_BOOKS : BIBLE_BOOKS.filter(b => b.testament === testament);
    if (!search) return base;
    return base.filter(b => b.name.toLowerCase().includes(search.toLowerCase()));
  }, [testament, search]);

  const bookObj = BIBLE_BOOKS.find(b => b.id === selBook);

  function handleAdd() {
    if (!selBook) return;
    const ref = formatReference(selBook, selChapter, selVerses);
    onAdd({ id: uid(), type: 'lecture', bibleBook: selBook, bibleChapter: selChapter, bibleVerses: selVerses, label: ref });
    setSelBook(''); setSelChapter(''); setSelVerses('');
  }

  return (
    <div className="bg-card rounded-xl border border-border p-5">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-sm font-semibold text-foreground">Ajouter une lecture biblique</h3>
        <button onClick={onClose} className="p-1 rounded hover:bg-muted"><X className="w-4 h-4 text-muted-foreground" /></button>
      </div>
      {!selBook ? (
        <>
          <div className="flex gap-2 mb-3">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Rechercher un livre..." className={`${inputCls()} pl-9`} />
            </div>
            <div className="flex gap-1">
              {([['all', 'Tous'], ['AT', 'A.T.'], ['NT', 'N.T.']] as const).map(([k, l]) => (
                <button key={k} onClick={() => setTestament(k as 'all' | 'AT' | 'NT')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${testament === k ? 'bg-primary text-primary-foreground' : 'border border-border text-muted-foreground hover:bg-muted'}`}>
                  {l}
                </button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-1.5 max-h-[300px] overflow-y-auto">
            {books.map(b => (
              <button key={b.id} onClick={() => setSelBook(b.id)}
                className="text-left px-2.5 py-2 rounded-lg border border-border hover:bg-muted transition-colors">
                <p className="text-xs font-medium text-foreground">{b.name}</p>
                <p className="text-[11px] text-muted-foreground">{b.chapters} ch.</p>
              </button>
            ))}
          </div>
        </>
      ) : (
        <>
          <div className="flex items-center gap-2 mb-4">
            <button onClick={() => setSelBook('')} className="p-1 rounded hover:bg-muted"><ArrowLeft className="w-4 h-4 text-muted-foreground" /></button>
            <span className="text-sm font-semibold text-foreground">{bookObj?.name}</span>
            <span className="text-[11px] text-muted-foreground">({bookObj?.chapters} ch.)</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-4">
            <Field label="Chapitre">
              <select value={selChapter} onChange={e => setSelChapter(e.target.value)} className={inputCls()}>
                <option value="">Tout le livre</option>
                {bookObj && Array.from({ length: bookObj.chapters }, (_, i) => (
                  <option key={i + 1} value={String(i + 1)}>{i + 1}</option>
                ))}
              </select>
            </Field>
            <Field label="Versets (optionnel)">
              <input value={selVerses} onChange={e => setSelVerses(e.target.value)} placeholder="Ex: 19-22" disabled={!selChapter} className={inputCls()} />
            </Field>
            <div className="flex items-end">
              <button onClick={handleAdd}
                className="w-full flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-medium hover:bg-primary/90 transition-colors">
                <Plus className="w-3.5 h-3.5" /> Ajouter
              </button>
            </div>
          </div>
          {selBook && selChapter && (
            <div className="bg-muted/50 rounded-lg px-3 py-2">
              <p className="text-xs text-foreground font-medium">Aperçu : {formatReference(selBook, selChapter, selVerses)}</p>
            </div>
          )}
        </>
      )}
    </div>
  );
}

// ── Intervention picker ───────────────────────────────────────────────────────

function InterventionPicker({ type, onAdd, onClose }: { type: 'priere' | 'intervention'; onAdd: (el: ProgramElement) => void; onClose: () => void }) {
  const [label, setLabel] = useState('');
  const [person, setPerson] = useState('');

  function handleAdd() {
    if (!label.trim()) return;
    onAdd({ id: uid(), type, label, person });
    setLabel(''); setPerson('');
  }

  return (
    <div className="bg-card rounded-xl border border-border p-5">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-sm font-semibold text-foreground">
          {type === 'priere' ? 'Ajouter une prière' : 'Ajouter une intervention'}
        </h3>
        <button onClick={onClose} className="p-1 rounded hover:bg-muted"><X className="w-4 h-4 text-muted-foreground" /></button>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-4">
        <Field label="Libellé">
          <input value={label} onChange={e => setLabel(e.target.value)}
            placeholder={type === 'priere' ? "Ex: Prière d'introduction" : 'Ex: Salutations et annonces'}
            className={inputCls()} autoFocus />
        </Field>
        <Field label="Intervenant (optionnel)">
          <input value={person} onChange={e => setPerson(e.target.value)} placeholder="Ex: Sonia Désir" className={inputCls()} />
        </Field>
      </div>
      <button onClick={handleAdd} disabled={!label.trim()}
        className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-medium hover:bg-primary/90 disabled:opacity-50 transition-colors">
        <Plus className="w-3.5 h-3.5" /> Ajouter
      </button>
    </div>
  );
}

// ── Step 2 : Déroulement ──────────────────────────────────────────────────────

function StepDeroulement({ program, songs, runsheetChants, addElement, removeElement, updateElement, moveElement, onImportRunsheet, onOpenImport }: {
  program: ProgramData;
  songs: Song[];
  runsheetChants: { songId: string; songTitle: string; songKey?: string; songAuthor?: string }[];
  addElement: (el: ProgramElement) => void;
  onOpenImport: () => void;
  removeElement: (id: string) => void;
  updateElement: (id: string, updates: Partial<ProgramElement>) => void;
  moveElement: (idx: number, dir: 'up' | 'down') => void;
  onImportRunsheet: () => void;
}) {
  const [addMode, setAddMode] = useState<ElementType | null>(null);
  const [styleOpenId, setStyleOpenId] = useState<string | null>(null);

  // Chants du runsheet pas encore dans le programme
  const importableCount = runsheetChants.filter(
    rc => !program.elements.some(e => e.type === 'chant' && e.songId === rc.songId)
  ).length;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
      {/* Left : add panel */}
      <div className="lg:col-span-3 space-y-3">

        {/* Bannière import runsheet */}
        {importableCount > 0 && (
          <div className="flex items-center gap-3 px-4 py-3 rounded-xl border border-primary/30 bg-primary/5">
            <Music className="w-4 h-4 text-primary shrink-0" />
            <div className="flex-1 min-w-0">
              <p className="text-xs font-semibold text-foreground">
                Le conducteur a renseigné {runsheetChants.length} chant{runsheetChants.length > 1 ? 's' : ''} pour ce dimanche
              </p>
              <p className="text-[11px] text-muted-foreground">
                {importableCount} non encore ajouté{importableCount > 1 ? 's' : ''} au programme
              </p>
            </div>
            <button
              onClick={onImportRunsheet}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary text-primary-foreground text-xs font-medium hover:bg-primary/90 transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3 h-3" /> Importer
            </button>
          </div>
        )}

        <div className="bg-card rounded-xl border border-border p-5">
          <div className="flex items-start gap-2 mb-4">
            <div className="flex-1">
              <h2 className="text-sm font-semibold text-foreground mb-1">Composer le déroulement</h2>
              <p className="text-xs text-muted-foreground">Ajoutez des éléments dans l'ordre du culte</p>
            </div>
            <button
              onClick={onOpenImport}
              className="shrink-0 flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border border-border bg-card text-foreground hover:bg-muted transition-colors"
              title="Coller un programme (document, message WhatsApp…) et l'importer après relecture"
            >
              <ClipboardPaste className="w-3.5 h-3.5" /> Importer un programme
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            {(Object.keys(ELEMENT_META) as ElementType[]).map(type => (
              <button key={type} onClick={() => setAddMode(addMode === type ? null : type)}
                className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors border ${
                  addMode === type ? 'bg-primary text-primary-foreground border-primary' : 'border-border bg-card text-foreground hover:bg-muted'
                }`}>
                {ELEMENT_META[type].icon}
                <Plus className="w-3 h-3" />
                {ELEMENT_META[type].label}
              </button>
            ))}
          </div>
        </div>

        {addMode === 'chant' && (
          <SongPicker songs={songs} program={program}
            onAdd={s => { addElement({ id: uid(), type: 'chant', songId: s.id, songTitle: s.title, songKey: s.key, songAuthor: s.author }); }}
            onClose={() => setAddMode(null)} />
        )}
        {addMode === 'lecture' && (
          <BiblePicker onAdd={el => { addElement(el); }} onClose={() => setAddMode(null)} />
        )}
        {(addMode === 'priere' || addMode === 'intervention') && (
          <InterventionPicker type={addMode} onAdd={el => { addElement(el); }} onClose={() => setAddMode(null)} />
        )}
      </div>

      {/* Right : order */}
      <div className="lg:col-span-2">
        <div className="bg-card rounded-xl border border-border p-5 sticky top-4">
          <div className="flex items-center gap-2 mb-4">
            <FileText className="w-4 h-4 text-primary" />
            <h3 className="text-sm font-semibold text-foreground">Ordre du culte</h3>
            <span className="text-xs text-muted-foreground ml-auto">({program.elements.length} éléments)</span>
          </div>
          {program.elements.length === 0 ? (
            <p className="text-xs text-muted-foreground italic text-center py-8">Ajoutez des éléments à gauche</p>
          ) : (
            <div className="space-y-1">
              {program.elements.map((el, i) => {
                const meta = ELEMENT_META[el.type];
                const styleOpen = styleOpenId === el.id;
                return (
                  <div key={el.id} className="rounded-lg border border-border bg-background overflow-hidden transition-colors hover:border-primary/30">
                    {/* ── Ligne principale ── */}
                    <div className="flex items-center gap-2 px-3 py-2.5 group">
                      <span className="text-[11px] font-semibold text-muted-foreground/50 w-5 shrink-0">{i + 1}</span>
                      <span className={`px-1.5 py-0.5 rounded text-[11px] font-semibold shrink-0 ${meta.color}`}>
                        {meta.icon}
                      </span>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-medium truncate" style={{ color: el.color ?? undefined }}>
                          {el.type === 'chant' ? el.songTitle : el.label}
                          {el.type === 'chant' && el.songKey && <span className="text-muted-foreground font-normal"> ({el.songKey})</span>}
                        </p>
                        {el.person && <p className="text-[11px] text-muted-foreground truncate">{el.person}</p>}
                      </div>
                      <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                        <button
                          onClick={() => setStyleOpenId(styleOpen ? null : el.id)}
                          className={cn('p-1 rounded transition-colors', styleOpen ? 'bg-primary/10 text-primary' : 'hover:bg-muted text-muted-foreground')}
                          title="Style"
                        >
                          <Palette className="w-3 h-3" />
                        </button>
                        <button onClick={() => moveElement(i, 'up')} disabled={i === 0} className="p-1 rounded hover:bg-muted disabled:opacity-30">
                          <ChevronUp className="w-3 h-3 text-muted-foreground" />
                        </button>
                        <button onClick={() => moveElement(i, 'down')} disabled={i === program.elements.length - 1} className="p-1 rounded hover:bg-muted disabled:opacity-30">
                          <ChevronDown className="w-3 h-3 text-muted-foreground" />
                        </button>
                        <button onClick={() => removeElement(el.id)} className="p-1 rounded hover:bg-destructive/10 text-muted-foreground hover:text-destructive transition-colors">
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    </div>

                    {/* ── Panel de style ── */}
                    {styleOpen && (
                      <div className="px-3 pb-2.5 pt-0 border-t border-border/50 bg-muted/20 space-y-2">
                        {/* Couleurs */}
                        <div className="flex items-center gap-2 flex-wrap pt-2">
                          <span className="text-[11px] font-semibold text-muted-foreground w-10 shrink-0">Couleur</span>
                          <div className="flex gap-1 flex-wrap">
                            {COLOR_PRESETS.map(p => (
                              <button
                                key={p.color}
                                onClick={() => updateElement(el.id, { color: el.color === p.color ? undefined : p.color })}
                                title={p.label}
                                className="w-4 h-4 rounded-full border-2 transition-transform hover:scale-110"
                                style={{
                                  backgroundColor: p.color,
                                  borderColor: el.color === p.color ? '#fff' : p.color,
                                  boxShadow: el.color === p.color ? `0 0 0 2px ${p.color}` : 'none',
                                }}
                              />
                            ))}
                            {el.color && (
                              <button onClick={() => updateElement(el.id, { color: undefined })} aria-label="Retirer la couleur" title="Retirer la couleur" className="ml-1 flex h-5 w-5 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground"><X className="w-3.5 h-3.5" aria-hidden /></button>
                            )}
                          </div>
                        </div>

                        {/* Taille */}
                        <div className="flex items-center gap-2">
                          <span className="text-[11px] font-semibold text-muted-foreground w-10 shrink-0">Taille</span>
                          <div className="flex gap-1">
                            {FONT_SIZES.map(s => (
                              <button
                                key={s.key}
                                onClick={() => updateElement(el.id, { fontSize: el.fontSize === s.key ? undefined : s.key })}
                                className={cn(
                                  'px-2 py-0.5 rounded text-[11px] font-medium border transition-colors',
                                  el.fontSize === s.key ? 'bg-primary text-primary-foreground border-primary' : 'border-border bg-card hover:bg-muted'
                                )}
                              >{s.label}</button>
                            ))}
                          </div>
                        </div>

                        {/* Police */}
                        <div className="flex items-center gap-2">
                          <span className="text-[11px] font-semibold text-muted-foreground w-10 shrink-0">Police</span>
                          <div className="flex gap-1">
                            {FONT_FAMILIES.map(f => (
                              <button
                                key={f.key}
                                onClick={() => updateElement(el.id, { fontFamily: el.fontFamily === f.key ? undefined : f.key })}
                                style={{ fontFamily: f.css }}
                                className={cn(
                                  'px-2 py-0.5 rounded text-[11px] border transition-colors',
                                  el.fontFamily === f.key ? 'bg-primary text-primary-foreground border-primary' : 'border-border bg-card hover:bg-muted'
                                )}
                              >{f.label}</button>
                            ))}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Step 3 : Mise en page & Export (canvas WYSIWYG) ──────────────────────────

function StepMiseEnPage({ program, updateElement, setProgram }: {
  program: ProgramData;
  updateElement: (id: string, updates: Partial<ProgramElement>) => void;
  setProgram: React.Dispatch<React.SetStateAction<ProgramData>>;
}) {
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const defaultColors: Record<ElementType, string> = {
    chant: '#1a44cc', lecture: '#cc2200', priere: '#1a7a44', intervention: '#7722cc',
  };
  const docFont = getFontCss(program.documentFont ?? DEFAULT_PROGRAMME_FONT);
  const spacingGap = SPACINGS.find(s => s.key === (program.spacing ?? 'normal'))?.gap ?? 14;
  const titleSizePx = TITLE_SIZES.find(s => s.key === (program.titleSize ?? 'lg'))?.px ?? '22px';

  const dateStr = program.date
    ? new Date(program.date + 'T00:00:00')
        .toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })
        .toUpperCase()
    : 'DIMANCHE — DATE À DÉFINIR';

  const selectedEl = program.elements.find(e => e.id === selectedId) ?? null;
  const updGlobal = <K extends keyof ProgramData>(f: K, v: ProgramData[K]) =>
    setProgram(p => ({ ...p, [f]: v }));

  function getLabel(el: ProgramElement): string {
    return el.type === 'chant' ? (el.songTitle ?? '') : (el.label ?? '');
  }
  function setLabel(el: ProgramElement, val: string) {
    if (el.type === 'chant') updateElement(el.id, { songTitle: val });
    else updateElement(el.id, { label: val });
  }

  const iclsCls = 'w-full px-3 py-2 rounded-lg border border-border bg-background text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40';

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">

      {/* ── Canvas A4 ── */}
      <div className="lg:col-span-2">
        <div className="bg-muted/30 rounded-xl border border-border p-4">
          {/* Aide */}
          <div className="flex items-center gap-2 mb-3 min-h-[20px]">
            <span className="text-[11px] text-muted-foreground">
              {selectedId
                ? 'Éditez dans le panneau à droite, cliquez ailleurs pour désélectionner'
                : 'Cliquez un élément pour l\'éditer'}
            </span>
            {selectedId && (
              <button onClick={() => setSelectedId(null)} className="text-[11px] text-muted-foreground hover:text-foreground ml-auto underline">
                Désélectionner
              </button>
            )}
          </div>

          {/* Feuille A4 */}
          <div
            className="bg-white shadow-xl rounded mx-auto text-center"
            style={{ fontFamily: docFont, maxWidth: '560px', padding: '48px 56px', minHeight: '680px' }}
          >
            {/* Date / titre */}
            <p
              onClick={() => setSelectedId(s => s === '__title__' ? null : '__title__')}
              className={cn(
                'uppercase cursor-pointer rounded px-2 py-1 transition-colors select-none',
                selectedId === '__title__'
                  ? 'ring-2 ring-primary bg-primary/5'
                  : 'hover:bg-gray-100'
              )}
              style={{
                fontSize: titleSizePx,
                fontWeight: 900,
                letterSpacing: '5px',
                color: '#000',
                marginBottom: `${spacingGap * 2}px`,
              }}
            >
              {dateStr}
            </p>

            {/* Liste des éléments */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: `${spacingGap}px` }}>
              {program.elements.map(el => {
                const s = elStyle(el, defaultColors[el.type]);
                const isSelected = selectedId === el.id;
                return (
                  <div
                    key={el.id}
                    onClick={() => setSelectedId(id => id === el.id ? null : el.id)}
                    className={cn(
                      'cursor-pointer rounded px-2 py-1 transition-colors select-none',
                      isSelected ? 'ring-2 ring-primary bg-primary/5' : 'hover:bg-gray-50'
                    )}
                  >
                    {el.type === 'chant' && (
                      <p style={{ ...s, textTransform: 'uppercase', letterSpacing: '1px', margin: 0 }}>
                        {getLabel(el) || '—'}
                        {el.songKey && (
                          <span style={{ fontSize: '0.75em', fontWeight: 'normal', fontStyle: 'normal', marginLeft: '6px', color: '#888' }}>
                            — {el.songKey}
                          </span>
                        )}
                      </p>
                    )}
                    {el.type === 'lecture' && (
                      <p style={{ ...s, textTransform: 'uppercase', letterSpacing: '1px', margin: 0 }}>
                        Lecture – {getLabel(el) || '—'}
                        {el.person && (
                          <span style={{ fontSize: '0.8em', fontWeight: 'normal', fontStyle: 'normal', marginLeft: '6px', color: '#888' }}>
                            ({el.person})
                          </span>
                        )}
                      </p>
                    )}
                    {(el.type === 'priere' || el.type === 'intervention') && (
                      <p style={{ ...s, textTransform: 'uppercase', letterSpacing: '1px', margin: 0 }}>
                        {getLabel(el) || '—'}
                        {el.person && (
                          <span style={{ fontSize: '0.8em', fontWeight: 'normal', fontStyle: 'normal', marginLeft: '6px', color: '#888' }}>
                            ({el.person})
                          </span>
                        )}
                      </p>
                    )}
                  </div>
                );
              })}

              {program.elements.length === 0 && (
                <p style={{ color: '#bbb', fontSize: '12px', fontStyle: 'italic' }}>
                  Ajoutez des éléments dans l'étape Déroulement
                </p>
              )}
            </div>

            {/* Prédication */}
            {program.predicateur && (
              <div style={{ marginTop: `${spacingGap * 2}px`, borderTop: '1px solid #e5e5e5', paddingTop: `${spacingGap}px` }}>
                <p style={{ fontWeight: 'bold', textTransform: 'uppercase', letterSpacing: '1px', color: '#7722cc', fontSize: '14px', margin: 0 }}>
                  Prédication — {program.predicateur}
                </p>
                {program.titre && <p style={{ fontSize: '11px', color: '#555', fontStyle: 'italic', margin: '4px 0 0' }}>"{program.titre}"</p>}
                {program.reference && <p style={{ fontSize: '10px', color: '#555', margin: '2px 0 0' }}>{program.reference}</p>}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ── Panneau d'édition ── */}
      <div className="lg:col-span-1">
        <div className="bg-card rounded-xl border border-border p-5 sticky top-4 space-y-4">

          {selectedEl ? (
            /* ── Propriétés élément ── */
            <>
              <div className="flex items-center gap-2">
                <span className={`px-1.5 py-0.5 rounded text-[11px] font-semibold shrink-0 ${ELEMENT_META[selectedEl.type].color}`}>
                  {ELEMENT_META[selectedEl.type].label}
                </span>
                <h3 className="text-sm font-semibold text-foreground">Éditer l'élément</h3>
              </div>

              {/* Texte */}
              <div>
                <label className="text-[11px] font-semibold text-muted-foreground block mb-1">
                  {selectedEl.type === 'chant' ? 'Titre du chant' : 'Libellé'}
                </label>
                <input
                  className={iclsCls}
                  value={getLabel(selectedEl)}
                  onChange={e => setLabel(selectedEl, e.target.value)}
                  placeholder="Libellé..."
                />
              </div>

              {/* Tonalité (chants) */}
              {selectedEl.type === 'chant' && (
                <div>
                  <label className="text-[11px] font-semibold text-muted-foreground block mb-1">Tonalité</label>
                  <input
                    className={iclsCls}
                    value={selectedEl.songKey ?? ''}
                    onChange={e => updateElement(selectedEl.id, { songKey: e.target.value })}
                    placeholder="Ex: Ré, Sol, La♭…"
                  />
                </div>
              )}

              {/* Intervenant */}
              {(selectedEl.type === 'priere' || selectedEl.type === 'intervention' || selectedEl.type === 'lecture') && (
                <div>
                  <label className="text-[11px] font-semibold text-muted-foreground block mb-1">Intervenant</label>
                  <input
                    className={iclsCls}
                    value={selectedEl.person ?? ''}
                    onChange={e => updateElement(selectedEl.id, { person: e.target.value })}
                    placeholder="Nom de l'intervenant…"
                  />
                </div>
              )}

              {/* Couleur */}
              <div>
                <label className="text-[11px] font-semibold text-muted-foreground block mb-2">Couleur</label>
                <div className="flex flex-wrap gap-1.5 items-center">
                  {COLOR_PRESETS.map(p => (
                    <button
                      key={p.color}
                      onClick={() => updateElement(selectedEl.id, { color: selectedEl.color === p.color ? undefined : p.color })}
                      title={p.label}
                      className="w-5 h-5 rounded-full border-2 transition-transform hover:scale-110"
                      style={{
                        backgroundColor: p.color,
                        borderColor: selectedEl.color === p.color ? '#fff' : p.color,
                        boxShadow: selectedEl.color === p.color ? `0 0 0 2px ${p.color}` : 'none',
                      }}
                    />
                  ))}
                  {selectedEl.color && (
                    <button
                      onClick={() => updateElement(selectedEl.id, { color: undefined })}
                      className="text-[11px] text-muted-foreground hover:text-foreground ml-1 underline"
                    >Défaut</button>
                  )}
                </div>
              </div>

              {/* Taille */}
              <div>
                <label className="text-[11px] font-semibold text-muted-foreground block mb-2">Taille</label>
                <div className="flex gap-1">
                  {FONT_SIZES.map(s => (
                    <button
                      key={s.key}
                      onClick={() => updateElement(selectedEl.id, { fontSize: selectedEl.fontSize === s.key ? undefined : s.key })}
                      className={cn(
                        'flex-1 py-1.5 rounded text-xs font-medium border transition-colors',
                        selectedEl.fontSize === s.key
                          ? 'bg-primary text-primary-foreground border-primary'
                          : 'border-border bg-card hover:bg-muted'
                      )}
                    >{s.label}</button>
                  ))}
                </div>
              </div>

              {/* Gras / Italique */}
              <div>
                <label className="text-[11px] font-semibold text-muted-foreground block mb-2">Style de texte</label>
                <div className="flex gap-2">
                  <button
                    onClick={() => updateElement(selectedEl.id, { bold: selectedEl.bold === false ? undefined : false })}
                    title={selectedEl.bold !== false ? 'Retirer le gras' : 'Mettre en gras'}
                    className={cn(
                      'flex-1 py-1.5 rounded text-sm font-semibold border transition-colors',
                      selectedEl.bold !== false
                        ? 'bg-primary text-primary-foreground border-primary'
                        : 'border-border bg-card hover:bg-muted text-foreground'
                    )}
                  >B</button>
                  <button
                    onClick={() => updateElement(selectedEl.id, { italic: !selectedEl.italic })}
                    title={selectedEl.italic ? "Retirer l'italique" : "Mettre en italique"}
                    className={cn(
                      'flex-1 py-1.5 rounded text-sm italic border transition-colors',
                      selectedEl.italic
                        ? 'bg-primary text-primary-foreground border-primary'
                        : 'border-border bg-card hover:bg-muted text-foreground'
                    )}
                  >I</button>
                </div>
              </div>

              <button
                onClick={() => setSelectedId(null)}
                className="w-full py-2 text-xs text-muted-foreground border border-border rounded-lg hover:bg-muted transition-colors"
              >
                Terminer l'édition
              </button>
            </>
          ) : (
            /* ── Réglages globaux ── */
            <>
              <h3 className="text-sm font-semibold text-foreground">Mise en page globale</h3>

              {/* Police */}
              <div>
                <label className="text-[11px] font-semibold text-muted-foreground block mb-2">Police du document</label>
                <FontPicker
                  value={program.documentFont ?? DEFAULT_PROGRAMME_FONT}
                  onChange={key => updGlobal('documentFont', key)}
                  previewText="Dimanche 19 Avril"
                  className="w-full"
                />
              </div>

              {/* Taille du titre */}
              <div>
                <label className="text-[11px] font-semibold text-muted-foreground block mb-2">Taille de la date</label>
                <div className="flex gap-1">
                  {TITLE_SIZES.map(s => (
                    <button
                      key={s.key}
                      onClick={() => updGlobal('titleSize', s.key)}
                      className={cn(
                        'flex-1 py-1.5 rounded text-xs font-medium border transition-colors',
                        (program.titleSize ?? 'lg') === s.key
                          ? 'bg-primary text-primary-foreground border-primary'
                          : 'border-border bg-card hover:bg-muted'
                      )}
                    >{s.label}</button>
                  ))}
                </div>
              </div>

              {/* Espacement */}
              <div>
                <label className="text-[11px] font-semibold text-muted-foreground block mb-2">Espacement</label>
                <div className="flex gap-1">
                  {SPACINGS.map(s => (
                    <button
                      key={s.key}
                      onClick={() => updGlobal('spacing', s.key)}
                      className={cn(
                        'flex-1 py-1.5 rounded text-xs font-medium border transition-colors',
                        (program.spacing ?? 'normal') === s.key
                          ? 'bg-primary text-primary-foreground border-primary'
                          : 'border-border bg-card hover:bg-muted'
                      )}
                    >{s.label}</button>
                  ))}
                </div>
              </div>

              <p className="text-[11px] text-muted-foreground pt-1 border-t border-border">
                Cliquez un élément de la feuille pour l'éditer directement
              </p>

              {/* Export */}
              <div className="space-y-2 pt-1">
                <p className="text-[11px] font-semibold text-muted-foreground ">Export</p>
                <button
                  onClick={() => window.print()}
                  className="w-full flex items-center justify-center gap-2 px-3 py-3 rounded-lg bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90 transition-colors shadow-sm"
                >
                  <Printer className="w-4 h-4" /> Imprimer / PDF
                </button>
                <button
                  onClick={() => window.open(`https://wa.me/?text=${encodeURIComponent(toWhatsAppText(program))}`, '_blank')}
                  className="w-full flex items-center gap-2 px-3 py-2.5 rounded-lg bg-green-500 text-white text-xs font-medium hover:bg-green-600 transition-colors"
                >
                  <Share2 className="w-3.5 h-3.5" /> Envoyer sur WhatsApp
                </button>
                <button
                  onClick={() => navigator.clipboard.writeText(toWhatsAppText(program))}
                  className="w-full flex items-center gap-2 px-3 py-2.5 rounded-lg border border-border bg-card text-foreground text-xs font-medium hover:bg-muted transition-colors"
                >
                  <FileText className="w-3.5 h-3.5" /> Copier le texte
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Programme Print Area ──────────────────────────────────────────────────────

function ProgramPrintArea({ program }: { program: ProgramData }) {
  const defaultColors: Record<ElementType, string> = {
    chant: '#1a44cc', lecture: '#cc2200', priere: '#1a7a44', intervention: '#7722cc',
  };
  const docFont = getFontCss(program.documentFont ?? DEFAULT_PROGRAMME_FONT);
  const spacingGap = SPACINGS.find(s => s.key === (program.spacing ?? 'normal'))?.gap ?? 14;
  const titleSizePt = TITLE_SIZES.find(s => s.key === (program.titleSize ?? 'lg'))?.pt ?? '22pt';

  const dateStr = program.date
    ? new Date(program.date + 'T00:00:00')
        .toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })
        .toUpperCase()
    : '';

  return (
    <div className="hidden print:block" style={{ fontFamily: docFont, color: '#000', textAlign: 'center' }}>
      {/* En-tête */}
      <h1 style={{
        fontSize: titleSizePt,
        fontWeight: 900,
        letterSpacing: '8px',
        margin: `0 0 ${spacingGap * 2}px`,
        textTransform: 'uppercase',
      }}>
        {dateStr}
      </h1>

      {/* Éléments */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: `${spacingGap}px` }}>
        {program.elements.map(el => {
          const ps = elPrintStyle(el, defaultColors[el.type]);
          return (
            <div key={el.id} style={{ textAlign: 'center' }}>
              {el.type === 'chant' && (
                <p style={{ ...ps, textTransform: 'uppercase', letterSpacing: '1px', margin: 0 }}>
                  {el.songTitle}
                  {el.songKey && <span style={{ fontSize: '0.75em', fontWeight: 'normal', fontStyle: 'normal', marginLeft: '8px', color: '#333' }}>— {el.songKey}</span>}
                </p>
              )}
              {el.type === 'lecture' && (
                <p style={{ ...ps, textTransform: 'uppercase', letterSpacing: '1px', margin: 0 }}>
                  Lecture – {el.label}
                  {el.person && <span style={{ fontSize: '0.8em', fontWeight: 'normal', fontStyle: 'normal', marginLeft: '8px' }}>({el.person})</span>}
                </p>
              )}
              {(el.type === 'priere' || el.type === 'intervention') && (
                <p style={{ ...ps, textTransform: 'uppercase', letterSpacing: '1px', margin: 0 }}>
                  {el.label}
                  {el.person && <span style={{ fontSize: '0.8em', fontWeight: 'normal', fontStyle: 'normal', marginLeft: '8px' }}>({el.person})</span>}
                </p>
              )}
            </div>
          );
        })}

        {/* Prédication */}
        {program.predicateur && (
          <div style={{ marginTop: `${spacingGap}px`, borderTop: '1px solid #ccc', paddingTop: `${spacingGap}px` }}>
            <p style={{ fontWeight: 'bold', textTransform: 'uppercase', letterSpacing: '1px', color: '#7722cc', fontSize: '14pt', margin: 0 }}>
              Prédication — {program.predicateur}
            </p>
            {program.titre && <p style={{ fontSize: '11pt', color: '#555', fontStyle: 'italic', margin: '4px 0 0' }}>"{program.titre}"</p>}
            {program.reference && <p style={{ fontSize: '10pt', color: '#555', margin: '2px 0 0' }}>{program.reference}</p>}
          </div>
        )}
      </div>
    </div>
  );
}

// ── Page principale ───────────────────────────────────────────────────────────

export default function ProgrammePage() {
  const currentYear = new Date().getFullYear();

  const [selectedSundayId, setSelectedSundayId] = useState<string | null>(null);
  const [program, setProgram] = useState<ProgramData>(emptyProgram());
  const [importOpen, setImportOpen] = useState(false);
  const [step, setStep] = useState(1);
  const [saving, setSaving] = useState(false);
  const [hasDraft, setHasDraft] = useState(false);
  const autosaveReady = useRef(false);

  // ── Queries ────────────────────────────────────────────────────────────────

  const { data: sundays = [] } = useQuery({
    queryKey: ['sundays', currentYear],
    queryFn: () => getSundays(currentYear),
    select: data => [...data].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()),
  });

  const { data: songs = [] } = useQuery({ queryKey: ['songs'], queryFn: getSongs });

  const { data: savedPrograms = [] } = useQuery({
    queryKey: ['programs'],
    queryFn: loadPrograms,
  });

  const { data: runsheet } = useQuery({
    queryKey: ['runsheet', selectedSundayId],
    queryFn: () => getRunsheet(selectedSundayId!),
    enabled: !!selectedSundayId,
  });

  // ── Derived ───────────────────────────────────────────────────────────────

  const selectedSunday = sundays.find(s => s.id === selectedSundayId);

  // Statut des programmes dans le carrousel
  const programStatus = useMemo<Record<string, 'saved' | 'draft'>>(() => {
    const byDate = new Map((Array.isArray(savedPrograms) ? savedPrograms : []).map(p => [p.key_name, true]));
    const result: Record<string, 'saved' | 'draft'> = {};
    sundays.forEach(s => {
      if (byDate.has(s.date)) result[s.id] = 'saved';
      else if (localStorage.getItem(draftKey(s.date))) result[s.id] = 'draft';
    });
    return result;
  }, [savedPrograms, sundays]);

  // Chants du runsheet pour import
  const runsheetChants = useMemo(() => {
    if (!runsheet) return [];
    return runsheet.items
      .filter(i => i.type === 'chant' && i.song_id)
      .sort((a, b) => a.position - b.position)
      .map(i => {
        const song = songs.find(s => s.id === i.song_id);
        return {
          songId:     i.song_id!,
          songTitle:  song?.title || i.title,
          songKey:    song?.key,
          songAuthor: song?.author,
        };
      });
  }, [runsheet, songs]);

  // ── Auto-sélection du prochain dimanche ───────────────────────────────────

  useEffect(() => {
    if (sundays.length && !selectedSundayId) {
      const next = getNextSundayId(sundays);
      if (next) setSelectedSundayId(next);
    }
  }, [sundays, selectedSundayId]);

  // ── Charge le programme quand le dimanche change ───────────────────────────

  useEffect(() => {
    if (!selectedSunday) return;

    autosaveReady.current = false;

    const fromApi = savedPrograms.find(p => p.key_name === selectedSunday.date);
    if (fromApi) {
      try {
        const parsed = JSON.parse(fromApi.value) as ProgramData;
        setProgram({ ...parsed, date: selectedSunday.date });
        setHasDraft(false);
        autosaveReady.current = true;
        return;
      } catch { /* ignore */ }
    }

    const draft = loadDraft(selectedSunday.date);
    if (draft) {
      setProgram({ ...draft, date: selectedSunday.date });
      setHasDraft(true);
    } else {
      setProgram(emptyProgram(selectedSunday.date));
      setHasDraft(false);
    }

    setStep(1);
    autosaveReady.current = true;
  }, [selectedSundayId]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Autosave brouillon localStorage ───────────────────────────────────────

  useEffect(() => {
    if (!selectedSunday || !program.date) return;
    if (!autosaveReady.current) return;
    const timer = setTimeout(() => {
      localStorage.setItem(draftKey(selectedSunday.date), JSON.stringify(program));
      setHasDraft(true);
    }, 500);
    return () => clearTimeout(timer);
  }, [program, selectedSunday]);

  // ── Actions ───────────────────────────────────────────────────────────────

  const addElement    = useCallback((el: ProgramElement) => setProgram(p => ({ ...p, elements: [...p.elements, el] })), []);

  /** Import relu : les éléments arrivent déjà validés par l'aperçu du dialogue. */
  const applyImport = useCallback((imported: ImportedElement[], mode: 'replace' | 'append') => {
    const els: ProgramElement[] = imported.map(e => ({ ...e, id: uid() }));
    setProgram(p => ({ ...p, elements: mode === 'replace' ? els : [...p.elements, ...els] }));
    toast.success(
      mode === 'replace' ? `Déroulé remplacé (${els.length} éléments)` : `${els.length} élément(s) ajouté(s)`,
    );
  }, []);
  const removeElement = useCallback((id: string) => setProgram(p => ({ ...p, elements: p.elements.filter(e => e.id !== id) })), []);
  const updateElement = useCallback((id: string, updates: Partial<ProgramElement>) =>
    setProgram(p => ({ ...p, elements: p.elements.map(e => e.id === id ? { ...e, ...updates } : e) })), []);
  const moveElement   = useCallback((idx: number, dir: 'up' | 'down') => {
    setProgram(p => {
      const els  = [...p.elements];
      const swap = dir === 'up' ? idx - 1 : idx + 1;
      if (swap < 0 || swap >= els.length) return p;
      [els[idx], els[swap]] = [els[swap], els[idx]];
      return { ...p, elements: els };
    });
  }, []);

  const importRunsheet = useCallback(() => {
    setProgram(p => {
      const existing = new Set(p.elements.filter(e => e.type === 'chant').map(e => e.songId));
      const toAdd = runsheetChants
        .filter(rc => !existing.has(rc.songId))
        .map(rc => ({ id: uid(), type: 'chant' as const, ...rc }));
      return { ...p, elements: [...p.elements, ...toAdd] };
    });
  }, [runsheetChants]);

  const clearDraft = useCallback(() => {
    if (!selectedSunday) return;
    localStorage.removeItem(draftKey(selectedSunday.date));
    setHasDraft(false);
    setProgram(emptyProgram(selectedSunday.date));
  }, [selectedSunday]);

  async function handleSave() {
    if (!selectedSunday) return;
    setSaving(true);
    try {
      // 1. Le document complet (heure, prédicateur, mise en page) → config store.
      await saveProgram(selectedSunday.date, program);

      // 2. Le déroulé → `programme_culte`, LA source du cockpit live.
      //    Publication non bloquante : si l'utilisateur n'a pas
      //    `programme_culte_submit`, son programme reste sauvegardé — on l'avertit
      //    seulement qu'il n'alimente pas le tableau de bord.
      try {
        await publishProgrammeCulte(selectedSunday.id, program.elements, program.notes);
        toast.success('Programme enregistré et publié au tableau de bord');
      } catch {
        toast.error(
          'Programme enregistré',
          "mais non publié au tableau de bord du service (droits insuffisants ?)",
        );
      }
    } catch {
      toast.error('Erreur de sauvegarde serveur');
    } finally { setSaving(false); }
  }

  // ── Steps nav ─────────────────────────────────────────────────────────────

  const steps = [
    { num: 1, label: 'Informations' },
    { num: 2, label: 'Déroulement' },
    { num: 3, label: 'Mise en page' },
  ];

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <div className="space-y-5">

      {/* ── CSS print ── */}
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Josefin+Sans:wght@400;600;700&display=swap');
        @media print {
          @page { size: A4 portrait; margin: 2cm 2.5cm; }
          .no-print, header, aside, nav, footer,
          [class*="sidebar"], [data-sidebar], [role="navigation"] { display: none !important; }
          body { background: #fff !important; font-family: 'Josefin Sans', Arial, sans-serif; }
        }
      `}</style>

      {/* ── Zone imprimable (cachée à l'écran, visible à l'impression) ── */}
      <ProgramPrintArea program={program} />

      {/* ── Contenu visible (caché à l'impression) ── */}
      <div className="no-print space-y-5">

      {/* ── Header ── */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-3xl font-semibold leading-tight text-foreground">
            Programme du culte
          </h1>
          {selectedSunday && (
            <p className="mt-1 text-sm text-muted-foreground first-letter:uppercase">
              {formatDateLong(selectedSunday.date)}
            </p>
          )}
          {hasDraft && (program.elements.length > 0 || program.titre) && (
            <div className="flex items-center gap-2 mt-1">
              <span className="text-[11px] text-muted-foreground flex items-center gap-1">
                <RefreshCw className="w-2.5 h-2.5" /> Brouillon sauvegardé automatiquement
              </span>
              <button onClick={clearDraft} className="text-[11px] text-muted-foreground hover:text-destructive transition-colors">
                Effacer
              </button>
            </div>
          )}
        </div>
        <div className="flex items-center gap-2">
          <FontPicker
            value={program.documentFont ?? DEFAULT_PROGRAMME_FONT}
            onChange={key => setProgram(p => ({ ...p, documentFont: key }))}
            previewText="Dimanche 19 Avril"
          />
          <button onClick={handleSave} disabled={saving || !selectedSunday}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border bg-card text-foreground text-xs font-medium hover:bg-muted transition-colors disabled:opacity-50">
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            Sauvegarder
          </button>
          <button onClick={() => setStep(3)} disabled={!selectedSunday}
            className="flex items-center gap-1.5 whitespace-nowrap px-3 py-1.5 rounded-lg bg-primary text-primary-foreground text-xs font-medium hover:bg-primary/90 disabled:opacity-50 transition-colors">
            Mise en page <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* ── Carrousel de dimanches ── */}
      <div className="bg-card border border-border rounded-xl p-4">
        <p className="text-[11px] font-semibold text-muted-foreground mb-3">Sélectionner un dimanche</p>
        <SundayCarousel
          sundays={sundays}
          selectedId={selectedSundayId}
          onChange={id => setSelectedSundayId(id)}
          programStatus={programStatus}
        />
      </div>

      {/* ── Prompt si aucun dimanche ── */}
      {!selectedSundayId && (
        <div className="flex flex-col items-center justify-center py-16 text-center text-muted-foreground">
          <CalendarDays size={40} className="mb-3 opacity-20" />
          <p className="text-sm font-medium">Sélectionnez un dimanche pour commencer</p>
        </div>
      )}

      {/* ── Wizard ── */}
      {selectedSundayId && (
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-5">

          {/* Steps sidebar */}
          <div className="lg:col-span-1">
            <div className="bg-card rounded-xl border border-border p-4">
              <p className="text-[11px] font-semibold text-muted-foreground mb-3">Étapes</p>
              <div className="space-y-1">
                {steps.map(s => (
                  <button key={s.num} onClick={() => setStep(s.num)}
                    className={`w-full text-left px-3 py-2.5 rounded-lg text-xs transition-colors flex items-center gap-2.5 ${
                      step === s.num ? 'bg-primary text-primary-foreground font-semibold' : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                    }`}>
                    <span className={`w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-semibold shrink-0 ${step === s.num ? 'bg-primary-foreground/20' : 'bg-muted'}`}>
                      {s.num}
                    </span>
                    {s.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Step content */}
          <div className="lg:col-span-4">
            {step === 1 && (
              <>
                <StepInformations program={program} sunday={selectedSunday} setProgram={setProgram} />
                <div className="flex justify-end mt-4">
                  <button onClick={() => setStep(2)}
                    className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-medium hover:bg-primary/90 transition-colors">
                    Composer le déroulement <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </>
            )}
            {step === 2 && (
              <>
                <StepDeroulement
                  program={program}
                  songs={songs}
                  runsheetChants={runsheetChants}
                  addElement={addElement}
                  removeElement={removeElement}
                  updateElement={updateElement}
                  moveElement={moveElement}
                  onImportRunsheet={importRunsheet}
                  onOpenImport={() => setImportOpen(true)}
                />
                <div className="flex justify-between mt-4">
                  <button onClick={() => setStep(1)}
                    className="flex items-center gap-1.5 px-4 py-2 rounded-lg border border-border bg-card text-foreground text-xs font-medium hover:bg-muted transition-colors">
                    <ArrowLeft className="w-3.5 h-3.5" /> Informations
                  </button>
                  <button onClick={() => setStep(3)}
                    className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-medium hover:bg-primary/90 transition-colors">
                    Mise en page <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </>
            )}
            {step === 3 && (
              <>
                <StepMiseEnPage
                  program={program}
                  updateElement={updateElement}
                  setProgram={setProgram}
                />
                <div className="flex justify-start mt-4">
                  <button onClick={() => setStep(2)}
                    className="flex items-center gap-1.5 px-4 py-2 rounded-lg border border-border bg-card text-foreground text-xs font-medium hover:bg-muted transition-colors">
                    <ArrowLeft className="w-3.5 h-3.5" /> Modifier le déroulement
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      </div>{/* fin no-print */}

      <ImportProgrammeDialog
        open={importOpen}
        songs={songs.map(s => ({ id: s.id, title: s.title, author: s.author, key: s.key }))}
        hasExisting={program.elements.length > 0}
        onClose={() => setImportOpen(false)}
        onImport={applyImport}
      />
    </div>
  );
}
