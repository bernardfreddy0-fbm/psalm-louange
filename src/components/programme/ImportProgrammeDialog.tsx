import { useMemo, useState } from 'react';
import { X, ClipboardPaste, Check, FileUp, AlertTriangle, Link2 } from 'lucide-react';
import { parseProgrammeText, type ElementType, type ParsedProgramme } from '@/lib/programmeImport';
import { enrichProgramme, type LibrarySong, type EnrichableElement } from '@/lib/programmeEnrich';

/**
 * Import d'un programme du culte depuis du texte collé.
 *
 * ⚠️ Principe de conception : on n'importe JAMAIS à l'aveugle.
 * L'analyseur est faillible par nature sur du texte libre (Word/PDF) — l'aperçu
 * corrigeable est donc ce qui rend l'import utilisable plutôt qu'énervant :
 * chaque ligne peut être décochée, et son type rectifié avant validation.
 */

export interface ImportedElement {
  type: ElementType;
  songTitle?: string;
  songKey?: string;
  /** Renseigné quand le chant a été relié à la bibliothèque — INDISPENSABLE à l'auto-track. */
  songId?: string;
  songAuthor?: string;
  label?: string;
  person?: string;
  section?: string;
  bibleBook?: string;
  bibleChapter?: string;
  bibleVerses?: string;
}

const TYPE_LABEL: Record<ElementType, string> = {
  chant: 'Chant',
  lecture: 'Lecture',
  priere: 'Prière',
  intervention: 'Intervention',
};

const EXEMPLE = `DÉBUT DU CULTE
🎵 *COMMENT NE PAS TE LOUER* _(La)_
📖 *LECTURE – Psaume 100*
PREDICATION
🎤 *Prédication* _(Pasteur)_`;

// Row porte les champs ENRICHIS (songId, bibleBook…), pas seulement ceux de l'analyse.
interface Row extends EnrichableElement {
  keep: boolean;
}

export function ImportProgrammeDialog({ open, hasExisting, songs, onClose, onImport }: {
  open: boolean;
  /** Bibliothèque Psalm, pour relier les chants (songId) et récupérer leur auteur. */
  songs: LibrarySong[];
  /** Le déroulé contient déjà des éléments → on propose « remplacer » ou « ajouter ». */
  hasExisting: boolean;
  onClose: () => void;
  onImport: (elements: ImportedElement[], mode: 'replace' | 'append') => void;
}) {
  const [text, setText] = useState('');
  const [rows, setRows] = useState<Row[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);

  /**
   * Analyse issue d'un TABLEAU, quand le PDF en contenait un.
   * Elle prime sur l'analyse du texte à plat : dans un tableau, les colonnes
   * portent déjà le sens (titre, tonalité), qu'aplatir ferait perdre.
   */
  const [tableParsed, setTableParsed] = useState<ParsedProgramme | null>(null);

  const parsedTexte = useMemo(() => parseProgrammeText(text), [text]);
  const parsed = tableParsed ?? parsedTexte;

  /** PDF ou .txt → on remplit la zone de texte, puis c'est le même chemin qu'un copier-coller. */
  async function handleFile(file: File | undefined) {
    if (!file) return;
    setFileError(null);
    setLoading(true);
    setTableParsed(null);
    try {
      if (file.name.toLowerCase().endsWith('.pdf')) {
        // pdf.js n'est chargé QU'ICI : aucun coût pour qui n'importe jamais de PDF.
        const { extractPdfContent } = await import('@/lib/pdfText');
        const { text: extrait, table } = await extractPdfContent(file);
        if (extrait.trim().length === 0) {
          setFileError("Aucun texte trouvé — ce PDF est probablement une image scannée.");
        }
        setText(extrait);
        if (table) {
          const { parseProgrammeTable } = await import('@/lib/programmeFromTable');
          setTableParsed(parseProgrammeTable(table));
        }
      } else {
        setText(await file.text());
      }
      setRows(null);
    } catch (err) {
      // La cause EXACTE doit rester visible : un « Lecture impossible » muet a déjà
      // coûté un long diagnostic (le worker pdf.js servi en application/octet-stream).
      console.error('[import programme] échec de lecture du fichier', err);
      const detail = err instanceof Error && err.message ? ` (${err.message})` : '';
      setFileError(`Lecture impossible${detail}. Tu peux coller le texte à la main ci-dessous.`);
    } finally {
      setLoading(false);
    }
  }

  if (!open) return null;

  // On enrichit DÈS l'analyse : l'aperçu doit montrer ce qui a été relié, pas le découvrir après.
  const analyse = () =>
    setRows(enrichProgramme(parsed.elements, songs).map(e => ({ ...e, keep: true })));

  const current = rows ?? [];
  const kept = current.filter(r => r.keep);

  const setType = (id: string, type: ElementType) =>
    setRows(rs => (rs ?? []).map(r => {
      if (r.id !== id) return r;
      // Le libellé vit dans songTitle pour un chant, dans label sinon : on transvase.
      const texte = r.songTitle ?? r.label ?? '';
      return type === 'chant'
        ? { ...r, type, songTitle: texte, label: undefined }
        : { ...r, type, label: texte, songTitle: undefined, songKey: undefined };
    }));

  const valider = (mode: 'replace' | 'append') => {
    onImport(kept.map(({ id: _id, keep: _keep, ...el }) => el), mode);
    setText(''); setRows(null); onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="flex max-h-[85vh] w-full max-w-2xl flex-col rounded-2xl bg-card shadow-xl">
        <div className="flex items-center gap-2 border-b border-border px-4 py-3">
          <ClipboardPaste size={16} />
          <h2 className="flex-1 text-sm font-semibold">Importer un programme</h2>
          <button onClick={onClose} className="rounded-lg p-1 hover:bg-muted" aria-label="Fermer">
            <X size={16} />
          </button>
        </div>

        <div className="flex-1 overflow-auto p-4">
          {rows === null ? (
            <>
              <div className="mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-dashed border-border p-3">
                <FileUp size={16} className="text-muted-foreground" />
                <label className="cursor-pointer rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground">
                  Choisir un PDF
                  <input
                    type="file" accept=".pdf,.txt,text/plain,application/pdf" className="hidden"
                    onChange={e => { void handleFile(e.target.files?.[0]); e.target.value = ''; }}
                  />
                </label>
                <span className="text-xs text-muted-foreground">
                  {loading ? 'Lecture du document…' : 'ou colle le texte ci-dessous'}
                </span>
              </div>
              {fileError && (
                <p role="alert" className="mb-2 flex items-center gap-2 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-700/60 dark:bg-amber-950/40 dark:text-amber-200"><AlertTriangle size={14} strokeWidth={1.75} className="shrink-0" aria-hidden />{fileError}</p>
              )}
              <p className="mb-2 text-xs text-muted-foreground">
                Chaque ligne sera analysée, et <b>tu pourras corriger le résultat avant de l’importer</b>.
              </p>
              <textarea
                value={text}
                onChange={e => { setText(e.target.value); setTableParsed(null); }}
                placeholder={EXEMPLE}
                rows={12}
                className="w-full resize-y rounded-xl border border-border bg-transparent p-3 font-mono text-xs"
              />
              {text.trim().length > 0 && (
                <p className="mt-2 text-xs text-muted-foreground">
                  {parsed.elements.length === 0
                    ? 'Aucun élément détecté pour l’instant'
                    : `${parsed.elements.length} élément(s) détecté(s)${tableParsed ? ' · lu par colonnes (tableau)' : ''}${parsed.heure ? ` · heure ${parsed.heure}` : ''}`}
                </p>
              )}
            </>
          ) : current.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              Aucun élément n’a pu être détecté. Reviens en arrière et vérifie le texte collé.
            </p>
          ) : (
            <>
              <p className="mb-3 text-xs text-muted-foreground">
                Décoche ce que tu ne veux pas, corrige les types mal devinés, puis importe.
              </p>
              <ul className="space-y-1">
                {current.map(r => (
                  <li key={r.id} className={'flex items-center gap-2 rounded-lg px-2 py-1.5 ' + (r.keep ? '' : 'opacity-40')}>
                    <input
                      type="checkbox" checked={r.keep}
                      onChange={() => setRows(rs => (rs ?? []).map(x => x.id === r.id ? { ...x, keep: !x.keep } : x))}
                      aria-label="Inclure cet élément"
                    />
                    {r.section && (
                      <span className="shrink-0 rounded border border-border px-1.5 py-0.5 text-[11px] font-semibold text-muted-foreground">
                        {r.section}
                      </span>
                    )}
                    <select
                      value={r.type}
                      onChange={e => setType(r.id, e.target.value as ElementType)}
                      className="shrink-0 rounded-lg border border-border bg-transparent px-1.5 py-1 text-xs"
                    >
                      {(Object.keys(TYPE_LABEL) as ElementType[]).map(t => (
                        <option key={t} value={t}>{TYPE_LABEL[t]}</option>
                      ))}
                    </select>
                    <span className="flex-1 truncate text-sm">
                      {r.songTitle ?? r.label}
                      {r.songKey && <span className="ml-1 text-xs text-muted-foreground">({r.songKey})</span>}
                      {r.person && <span className="ml-1 text-xs text-muted-foreground">— {r.person}</span>}
                      {/* Le lien à la bibliothèque conditionne l'auto-track : il doit être VISIBLE. */}
                      {r.type === 'chant' && (
                        r.songId
                          ? <span className="ml-1.5 inline-flex align-middle text-emerald-700 dark:text-emerald-400" title="Relié à la bibliothèque : suivi automatique possible"><Link2 size={14} strokeWidth={1.75} aria-label="relié à la bibliothèque" /></span>
                          : <span className="ml-1.5 inline-flex align-middle text-amber-700 dark:text-amber-400" title="Absent de la bibliothèque : pas de suivi automatique ni de paroles"><AlertTriangle size={14} strokeWidth={1.75} aria-label="absent de la bibliothèque" /></span>
                      )}
                      {r.bibleBook && (
                        <span className="ml-1.5 text-[11px] text-muted-foreground" title="Référence biblique reconnue">
                          {r.bibleBook} {r.bibleChapter}{r.bibleVerses ? `.${r.bibleVerses}` : ''}
                        </span>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t border-border px-4 py-3">
          {rows === null ? (
            <button
              onClick={analyse}
              disabled={parsed.elements.length === 0}
              className="ml-auto rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground disabled:opacity-40"
            >
              Analyser ({parsed.elements.length})
            </button>
          ) : (
            <>
              <button onClick={() => setRows(null)} className="rounded-lg border border-border px-3 py-2 text-xs font-semibold">
                ← Modifier le texte
              </button>
              <span className="text-xs text-muted-foreground">{kept.length} retenu(s)</span>
              <div className="ml-auto flex gap-2">
                {hasExisting && (
                  <button
                    onClick={() => valider('append')} disabled={kept.length === 0}
                    className="rounded-lg border border-border px-3 py-2 text-xs font-semibold disabled:opacity-40"
                  >
                    Ajouter à la suite
                  </button>
                )}
                <button
                  onClick={() => valider('replace')} disabled={kept.length === 0}
                  className="flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground disabled:opacity-40"
                >
                  <Check size={14} />
                  {hasExisting ? 'Remplacer le déroulé' : 'Importer'}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
