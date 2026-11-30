import { useState } from 'react';
import { type Editor } from '@tiptap/react';
import {
  Bold, Italic, Underline, Strikethrough,
  AlignLeft, AlignCenter, AlignRight, AlignJustify,
  List, ListOrdered, Minus, Undo, Redo,
  Superscript, Subscript, Highlighter, Palette,
  Indent, Outdent, CornerDownLeft, Type,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { type Song } from '@/lib/api';

// ── Constantes ────────────────────────────────────────────────────────────────

const FONT_FAMILIES = [
  { label: 'Par défaut', value: '' },
  { label: 'Inter', value: 'Inter, sans-serif' },
  { label: 'Georgia', value: 'Georgia, serif' },
  { label: 'Arial', value: 'Arial, sans-serif' },
  { label: 'Times New Roman', value: '"Times New Roman", serif' },
  { label: 'Courier New', value: '"Courier New", monospace' },
];

const FONT_SIZES = ['10', '11', '12', '13', '14', '16', '18', '20', '22', '24', '28', '32', '36', '48'];

const LINE_HEIGHTS = [
  { label: '1.0', value: '1.0' },
  { label: '1.2', value: '1.2' },
  { label: '1.5', value: '1.5' },
  { label: '2.0', value: '2.0' },
];

const HEADING_STYLES = [
  { label: 'Normal', value: null },
  { label: 'Titre 1', value: 1 },
  { label: 'Titre 2', value: 2 },
  { label: 'Titre 3', value: 3 },
];

const TEXT_COLORS = [
  '#000000', '#374151', '#1e40af', '#166534', '#9a3412',
  '#7c3aed', '#be185d', '#92400e', '#ef4444', '#f97316',
  '#eab308', '#22c55e', '#3b82f6', '#8b5cf6', '#ffffff',
];

const HIGHLIGHT_COLORS = [
  '#fef08a', '#bbf7d0', '#bfdbfe', '#e9d5ff', '#fecaca',
  '#fed7aa', '#ccfbf1', '#fce7f3',
];

// ── Helper bouton toolbar ─────────────────────────────────────────────────────

function ToolBtn({
  onClick, active, disabled, title, children,
}: {
  onClick: () => void;
  active?: boolean;
  disabled?: boolean;
  title?: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onMouseDown={e => { e.preventDefault(); onClick(); }}
      disabled={disabled}
      title={title}
      className={cn(
        'w-7 h-7 rounded flex items-center justify-center transition-colors text-foreground shrink-0',
        active ? 'bg-primary text-primary-foreground' : 'hover:bg-muted',
        disabled && 'opacity-30 cursor-not-allowed'
      )}
    >
      {children}
    </button>
  );
}

function Divider() {
  return <div className="w-px h-5 bg-border mx-0.5 shrink-0" />;
}

// ── Color Palette Popup ───────────────────────────────────────────────────────

function ColorPalette({ colors, onSelect, onClear }: {
  colors: string[];
  onSelect: (c: string) => void;
  onClear: () => void;
}) {
  return (
    <div className="absolute top-full left-0 mt-1 z-50 bg-card border border-border rounded-lg shadow-lg p-2">
      <div className="grid grid-cols-5 gap-1 mb-1.5">
        {colors.map(c => (
          <button
            key={c}
            type="button"
            onMouseDown={e => { e.preventDefault(); onSelect(c); }}
            style={{ backgroundColor: c }}
            className="w-6 h-6 rounded border border-border hover:scale-110 transition-transform"
            title={c}
          />
        ))}
      </div>
      <button
        type="button"
        onMouseDown={e => { e.preventDefault(); onClear(); }}
        className="w-full text-[11px] text-muted-foreground hover:text-foreground py-0.5 transition-colors"
      >Effacer</button>
    </div>
  );
}

// ── WordToolbar ───────────────────────────────────────────────────────────────

interface WordToolbarProps {
  editor: Editor | null;
  selectedSong: Song | null;
  onInsertSong: () => void;
}

export function WordToolbar({ editor, selectedSong, onInsertSong }: WordToolbarProps) {
  // Les hooks doivent être appelés inconditionnellement : le guard vient après.
  const [showTextColor, setShowTextColor] = useState(false);
  const [showHighlight, setShowHighlight] = useState(false);

  if (!editor) return null;

  const currentHeading = HEADING_STYLES.find(h =>
    h.value !== null ? editor.isActive('heading', { level: h.value }) : !editor.isActive('heading')
  );

  const currentFontSize = editor.getAttributes('textStyle').fontSize as string | undefined;
  const currentFontFamily = editor.getAttributes('textStyle').fontFamily as string | undefined;

  return (
    <div className="border-b border-border bg-card/95 shrink-0">
      {/* Rangée 1 — Texte */}
      <div className="flex items-center gap-0.5 px-2 py-1.5 flex-wrap">
        {/* Historique */}
        <ToolBtn onClick={() => editor.chain().focus().undo().run()} disabled={!editor.can().undo()} title="Annuler (Ctrl+Z)">
          <Undo size={13} />
        </ToolBtn>
        <ToolBtn onClick={() => editor.chain().focus().redo().run()} disabled={!editor.can().redo()} title="Rétablir (Ctrl+Y)">
          <Redo size={13} />
        </ToolBtn>

        <Divider />

        {/* Police */}
        <select
          value={currentFontFamily || ''}
          onChange={e => {
            const val = e.target.value;
            if (val) editor.chain().focus().setFontFamily(val).run();
            else editor.chain().focus().unsetFontFamily().run();
          }}
          className="h-7 px-1.5 rounded border border-border text-xs bg-background focus:outline-none focus:ring-1 focus:ring-primary min-w-[100px]"
          title="Famille de police"
        >
          {FONT_FAMILIES.map(f => <option key={f.value} value={f.value}>{f.label}</option>)}
        </select>

        {/* Taille */}
        <select
          value={currentFontSize?.replace('px', '') || ''}
          onChange={e => {
            const val = e.target.value;
            if (val) editor.chain().focus().setFontSize(val + 'px').run();
            else editor.chain().focus().unsetFontSize().run();
          }}
          className="h-7 px-1 rounded border border-border text-xs bg-background focus:outline-none focus:ring-1 focus:ring-primary w-14"
          title="Taille de police"
        >
          <option value="">Auto</option>
          {FONT_SIZES.map(s => <option key={s} value={s}>{s}</option>)}
        </select>

        <Divider />

        {/* Format */}
        <ToolBtn onClick={() => editor.chain().focus().toggleBold().run()} active={editor.isActive('bold')} title="Gras (Ctrl+B)">
          <Bold size={13} />
        </ToolBtn>
        <ToolBtn onClick={() => editor.chain().focus().toggleItalic().run()} active={editor.isActive('italic')} title="Italique (Ctrl+I)">
          <Italic size={13} />
        </ToolBtn>
        <ToolBtn onClick={() => editor.chain().focus().toggleUnderline().run()} active={editor.isActive('underline')} title="Souligné (Ctrl+U)">
          <Underline size={13} />
        </ToolBtn>
        <ToolBtn onClick={() => editor.chain().focus().toggleStrike().run()} active={editor.isActive('strike')} title="Barré">
          <Strikethrough size={13} />
        </ToolBtn>

        <Divider />

        {/* Couleur texte */}
        <div className="relative">
          <button
            type="button"
            onMouseDown={e => { e.preventDefault(); setShowTextColor(v => !v); setShowHighlight(false); }}
            title="Couleur du texte"
            className={cn('w-7 h-7 rounded flex flex-col items-center justify-center hover:bg-muted transition-colors gap-0.5')}
          >
            <Palette size={12} />
            <span
              className="w-5 h-1 rounded-full"
              style={{ backgroundColor: (editor.getAttributes('textStyle').color as string) || '#000' }}
            />
          </button>
          {showTextColor && (
            <ColorPalette
              colors={TEXT_COLORS}
              onSelect={c => { editor.chain().focus().setColor(c).run(); setShowTextColor(false); }}
              onClear={() => { editor.chain().focus().unsetColor().run(); setShowTextColor(false); }}
            />
          )}
        </div>

        {/* Surlignage */}
        <div className="relative">
          <button
            type="button"
            onMouseDown={e => { e.preventDefault(); setShowHighlight(v => !v); setShowTextColor(false); }}
            title="Surlignage"
            className={cn('w-7 h-7 rounded flex flex-col items-center justify-center hover:bg-muted transition-colors gap-0.5',
              editor.isActive('highlight') && 'bg-yellow-100 dark:bg-yellow-900/30')}
          >
            <Highlighter size={12} />
            <span className="w-5 h-1 rounded-full bg-yellow-400" />
          </button>
          {showHighlight && (
            <ColorPalette
              colors={HIGHLIGHT_COLORS}
              onSelect={c => { editor.chain().focus().toggleHighlight({ color: c }).run(); setShowHighlight(false); }}
              onClear={() => { editor.chain().focus().unsetHighlight().run(); setShowHighlight(false); }}
            />
          )}
        </div>

        <Divider />

        {/* Exposant / Indice */}
        <ToolBtn onClick={() => editor.chain().focus().toggleSuperscript().run()} active={editor.isActive('superscript')} title="Exposant">
          <Superscript size={13} />
        </ToolBtn>
        <ToolBtn onClick={() => editor.chain().focus().toggleSubscript().run()} active={editor.isActive('subscript')} title="Indice">
          <Subscript size={13} />
        </ToolBtn>
      </div>

      {/* Rangée 2 — Paragraphe */}
      <div className="flex items-center gap-0.5 px-2 py-1.5 border-t border-border/50 flex-wrap">
        {/* Style de paragraphe */}
        <select
          value={currentHeading?.value?.toString() ?? ''}
          onChange={e => {
            const val = e.target.value;
            if (val === '') editor.chain().focus().setParagraph().run();
            else editor.chain().focus().toggleHeading({ level: parseInt(val) as 1 | 2 | 3 }).run();
          }}
          className="h-7 px-1.5 rounded border border-border text-xs bg-background focus:outline-none focus:ring-1 focus:ring-primary w-24"
          title="Style"
        >
          {HEADING_STYLES.map(h => (
            <option key={String(h.value)} value={h.value?.toString() ?? ''}>
              {h.label}
            </option>
          ))}
        </select>

        <Divider />

        {/* Alignement */}
        <ToolBtn onClick={() => editor.chain().focus().setTextAlign('left').run()} active={editor.isActive({ textAlign: 'left' })} title="Aligner à gauche">
          <AlignLeft size={13} />
        </ToolBtn>
        <ToolBtn onClick={() => editor.chain().focus().setTextAlign('center').run()} active={editor.isActive({ textAlign: 'center' })} title="Centrer">
          <AlignCenter size={13} />
        </ToolBtn>
        <ToolBtn onClick={() => editor.chain().focus().setTextAlign('right').run()} active={editor.isActive({ textAlign: 'right' })} title="Aligner à droite">
          <AlignRight size={13} />
        </ToolBtn>
        <ToolBtn onClick={() => editor.chain().focus().setTextAlign('justify').run()} active={editor.isActive({ textAlign: 'justify' })} title="Justifier">
          <AlignJustify size={13} />
        </ToolBtn>

        <Divider />

        {/* Listes */}
        <ToolBtn onClick={() => editor.chain().focus().toggleBulletList().run()} active={editor.isActive('bulletList')} title="Liste à puces">
          <List size={13} />
        </ToolBtn>
        <ToolBtn onClick={() => editor.chain().focus().toggleOrderedList().run()} active={editor.isActive('orderedList')} title="Liste numérotée">
          <ListOrdered size={13} />
        </ToolBtn>

        <Divider />

        {/* Retrait */}
        <ToolBtn onClick={() => editor.chain().focus().liftListItem('listItem').run()} title="Diminuer retrait">
          <Outdent size={13} />
        </ToolBtn>
        <ToolBtn onClick={() => editor.chain().focus().sinkListItem('listItem').run()} title="Augmenter retrait">
          <Indent size={13} />
        </ToolBtn>

        <Divider />

        {/* Interligne */}
        <div className="flex items-center gap-0.5">
          <Type size={11} className="text-muted-foreground" />
          <select
            onChange={e => {
              const val = e.target.value;
              if (val) editor.chain().focus().setLineHeight(val).run();
              else editor.chain().focus().unsetLineHeight().run();
            }}
            className="h-7 px-1 rounded border border-border text-xs bg-background focus:outline-none focus:ring-1 focus:ring-primary w-14"
            title="Interligne"
          >
            <option value="">Auto</option>
            {LINE_HEIGHTS.map(lh => <option key={lh.value} value={lh.value}>{lh.label}</option>)}
          </select>
        </div>

        <Divider />

        {/* Séparateur */}
        <ToolBtn onClick={() => editor.chain().focus().setHorizontalRule().run()} title="Séparateur horizontal">
          <Minus size={13} />
        </ToolBtn>

        {/* Bouton Insérer chant */}
        <div className="ml-auto">
          <button
            type="button"
            onMouseDown={e => { e.preventDefault(); onInsertSong(); }}
            disabled={!selectedSong}
            title={selectedSong ? `Insérer "${selectedSong.title}"` : 'Sélectionnez un chant dans la bibliothèque'}
            className={cn(
              'flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors',
              selectedSong
                ? 'bg-primary text-primary-foreground hover:bg-primary/90'
                : 'bg-muted text-muted-foreground cursor-not-allowed opacity-50'
            )}
          >
            <CornerDownLeft size={12} />
            {selectedSong ? `Insérer "${selectedSong.title.slice(0, 20)}${selectedSong.title.length > 20 ? '…' : ''}"` : 'Insérer chant'}
          </button>
        </div>
      </div>
    </div>
  );
}

