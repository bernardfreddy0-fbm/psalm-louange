import { useEffect, useCallback, useRef, useState } from 'react';
import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import TextAlign from '@tiptap/extension-text-align';
import {
  TextStyle, Color, FontFamily, FontSize, LineHeight,
} from '@tiptap/extension-text-style';
import { Highlight } from '@tiptap/extension-highlight';
import { Superscript } from '@tiptap/extension-superscript';
import { Subscript } from '@tiptap/extension-subscript';
import { loadDocument, saveDocument } from '@/lib/documentStorage';
import { Cloud, CloudOff, Printer, FileDown, Circle, Loader2 } from 'lucide-react';
import { WordToolbar } from './WordToolbar';
import { type Song } from '@/lib/api';
import DOMPurify from 'dompurify';
import { lyricsToHtml } from '@/lib/paroles';

// Paroles → HTML : voir `lib/paroles.ts`.

/**
 * Construit le bloc HTML complet d'un chant inséré dans l'éditeur.
 * Le paragraphe de titre porte un attribut data-song-id pour permettre
 * la détection des chants présents dans le document.
 */
function buildSongBlock(song: Song): string {
  const keyPart = song.key ? ` — ${song.key}` : '';
  const safeTitle = DOMPurify.sanitize(`${song.title.toUpperCase()}${keyPart}`);
  const lyricsHtml = lyricsToHtml(song.lyrics);

  return [
    // Titre du chant — data-song-id permet la détection ultérieure
    `<p data-song-id="${song.id}" style="font-weight:800; font-size:13px; color:#4f46e5; letter-spacing:1.5px; margin:0 0 4px 0; text-transform:uppercase;">${safeTitle}</p>`,
    // Séparateur
    `<hr style="border:none; border-top:2px solid #e0e7ff; margin:0 0 10px 0;">`,
    // Paroles
    lyricsHtml || `<p style="color:#9ca3af; font-style:italic; margin:0;">Aucune parole enregistrée</p>`,
    // Espace après le chant
    `<p style="margin:0; padding-bottom:8px;">&nbsp;</p>`,
    `<hr style="border:none; border-top:1px dashed #e0e7ff; margin:0 0 12px 0;">`,
  ].join('');
}

/**
 * Parse le HTML de l'éditeur et retourne une Map<songId, position> (1-based).
 * Utilise les attributs data-song-id posés par buildSongBlock.
 */
function extractUsedSongs(html: string): Map<string, number> {
  const map = new Map<string, number>();
  const parser = new DOMParser();
  const doc = parser.parseFromString(html, 'text/html');
  const nodes = doc.querySelectorAll('[data-song-id]');
  let position = 1;
  nodes.forEach(node => {
    const id = node.getAttribute('data-song-id');
    if (id && !map.has(id)) {
      map.set(id, position++);
    }
  });
  return map;
}

// ── Types ─────────────────────────────────────────────────────────────────────

type SaveStatus = 'saved' | 'unsaved' | 'saving' | 'synced' | 'offline';

export interface DocumentEditorProps {
  sundayId: string | null;
  selectedSong: Song | null;
  onUsedSongsChange: (ids: Map<string, number>) => void;
}

// ── DocumentEditor ────────────────────────────────────────────────────────────

export function DocumentEditor({ sundayId, selectedSong, onUsedSongsChange }: DocumentEditorProps) {
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('saved');
  const [isLoadingServer, setIsLoadingServer] = useState(false);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const currentSundayId = useRef<string | null>(null);

  const editor = useEditor({
    extensions: [
      StarterKit,
      TextAlign.configure({ types: ['heading', 'paragraph'] }),
      TextStyle,
      Color,
      FontFamily,
      FontSize,
      LineHeight,
      Highlight.configure({ multicolor: true }),
      Superscript,
      Subscript,
    ],
    content: '',
    editorProps: {
      attributes: {
        class: 'outline-none min-h-[400px] px-8 py-6 text-sm leading-relaxed prose prose-invert prose-sm max-w-none focus:outline-none',
      },
    },
    onUpdate: ({ editor }) => {
      setSaveStatus('unsaved');
      if (saveTimer.current) clearTimeout(saveTimer.current);
      saveTimer.current = setTimeout(() => {
        if (!currentSundayId.current) return;
        setSaveStatus('saving');
        const html = DOMPurify.sanitize(editor.getHTML());
        const dimanche = currentSundayId.current;
        // localStorage est écrit immédiatement : la frappe est acquise dès ici.
        setSaveStatus('saved');
        // Le serveur répond ensuite. Tant que ce booléen était ignoré,
        // l'éditeur affichait « Sauvegardé » même sur un refus 403 — c'est
        // ainsi que des mois de feuilles de chants ne sont jamais arrivées.
        saveDocument(dimanche, html).then(surLeServeur => {
          if (currentSundayId.current !== dimanche) return;
          setSaveStatus(surLeServeur ? 'synced' : 'saved');
        });
        onUsedSongsChange(extractUsedSongs(html));
      }, 800);
    },
  });

  useEffect(() => {
    // Un éditeur détruit (remontage en mode strict) lève une exception dès
    // qu'on lit `editor.commands` : on ne le touche plus.
    const editeurVivant = editor && !editor.isDestroyed ? editor : null;
    if (!editeurVivant || !sundayId) {
      editeurVivant?.commands.clearContent();
      setSaveStatus('saved');
      setIsLoadingServer(false);
      onUsedSongsChange(new Map());
      return;
    }
    currentSundayId.current = sundayId;

    // Chargement async : serveur > localStorage
    setIsLoadingServer(true);
    setSaveStatus('saving');
    loadDocument(sundayId).then(html => {
      // Vérifier que l'utilisateur n'a pas changé de dimanche pendant le chargement
      if (currentSundayId.current !== sundayId || editeurVivant.isDestroyed) return;
      if (html) {
        const clean = DOMPurify.sanitize(html);
        editeurVivant.commands.setContent(clean);
        onUsedSongsChange(extractUsedSongs(clean));
      } else {
        editeurVivant.commands.clearContent();
        onUsedSongsChange(new Map());
      }
      setSaveStatus('saved');
      setIsLoadingServer(false);
    });
  }, [sundayId, editor, onUsedSongsChange]);

  const insertSong = useCallback((song: Song) => {
    if (!editor) return;
    const html = buildSongBlock(song);
    editor.chain().focus().insertContent(html).run();
    // Mise à jour immédiate des badges (sans attendre le debounce de 800ms)
    setTimeout(() => {
      const currentHtml = DOMPurify.sanitize(editor.getHTML());
      onUsedSongsChange(extractUsedSongs(currentHtml));
    }, 50);
  }, [editor, onUsedSongsChange]);

  const handleExportPDF = useCallback(async () => {
    const editorEl = document.querySelector('.ProseMirror') as HTMLElement | null;
    if (!editorEl) return;

    // Rendre le bouton non-réactif pendant la génération
    const [html2canvas, { jsPDF }] = await Promise.all([
      import('html2canvas').then(m => m.default),
      import('jspdf'),
    ]);

    const canvas = await html2canvas(editorEl, {
      scale: 2,
      useCORS: true,
      backgroundColor: '#ffffff',
      logging: false,
    });

    const imgData = canvas.toDataURL('image/png');
    const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    const pageWidth = pdf.internal.pageSize.getWidth();
    const pageHeight = pdf.internal.pageSize.getHeight();
    const imgWidth = pageWidth - 20; // marges 10mm de chaque côté
    const imgHeight = (canvas.height * imgWidth) / canvas.width;
    const marginLeft = 10;
    const marginTop = 10;

    let heightLeft = imgHeight;
    let position = marginTop;

    pdf.addImage(imgData, 'PNG', marginLeft, position, imgWidth, imgHeight);
    heightLeft -= (pageHeight - marginTop);

    while (heightLeft > 0) {
      pdf.addPage();
      position = -(imgHeight - heightLeft) - marginTop;
      pdf.addImage(imgData, 'PNG', marginLeft, position, imgWidth, imgHeight);
      heightLeft -= (pageHeight - marginTop);
    }

    pdf.save('feuille-chants.pdf');
  }, []);

  const handleInsertSong = useCallback(() => {
    if (selectedSong) insertSong(selectedSong);
  }, [selectedSong, insertSong]);

  const statusColor = {
    saved:   'text-yellow-500',
    synced:  'text-green-500',
    unsaved: 'text-orange-400',
    saving:  'text-muted-foreground',
    offline: 'text-yellow-500',
  }[saveStatus];

  const statusLabel = {
    saved:   'Enregistré sur cet appareil',
    synced:  'Synchronisé',
    unsaved: 'Modifications non sauvegardées',
    saving:  isLoadingServer ? 'Chargement…' : 'Sauvegarde…',
    offline: 'Hors ligne — sauvegardé localement',
  }[saveStatus];

  return (
    <div className="flex flex-col h-full overflow-hidden">
      <WordToolbar editor={editor} selectedSong={selectedSong} onInsertSong={handleInsertSong} />

      <div className="flex-1 overflow-y-auto" style={{ background: '#1a1a2e' }}>
        {!sundayId ? (
          <div className="flex flex-col items-center justify-center h-full text-center text-muted-foreground py-20">
            <FileDown size={40} className="mb-4 opacity-20" />
            <p className="text-sm font-medium">Sélectionnez un dimanche</p>
            <p className="text-xs mt-1 opacity-70">Le document sera chargé automatiquement</p>
          </div>
        ) : (
          <EditorContent editor={editor} className="h-full" />
        )}
      </div>

      <div className="flex items-center justify-between px-4 py-2 border-t border-border bg-muted/20 shrink-0">
        <div className="flex items-center gap-1.5">
          {saveStatus === 'saving' || isLoadingServer
            ? <Loader2 size={11} className="animate-spin text-muted-foreground" />
            : saveStatus === 'offline'
              ? <CloudOff size={11} className={statusColor} />
              : saveStatus === 'saved' || saveStatus === 'synced'
                ? <Cloud size={11} className={statusColor} />
                : <Circle size={8} className={statusColor} fill="currentColor" />
          }
          <span className={`text-[11px] ${statusColor}`}>{statusLabel}</span>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={handleExportPDF} disabled={!sundayId}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-border text-xs hover:bg-muted disabled:opacity-40 transition-colors">
            <FileDown size={12} /> PDF
          </button>
          <button type="button" onClick={() => window.print()} disabled={!sundayId}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-primary text-primary-foreground text-xs font-medium hover:bg-primary/90 disabled:opacity-40 transition-colors">
            <Printer size={12} /> Imprimer
          </button>
        </div>
      </div>
    </div>
  );
}
