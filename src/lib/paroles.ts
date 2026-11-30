/**
 * Paroles de chant : texte brut de la base → HTML structuré (sections, blocs).
 *
 * Extrait de `components/chants/DocumentEditor.tsx` sans modification, pour que
 * ce fichier n'exporte plus que des composants (règle react-refresh : un fichier
 * qui mêle composants et fonctions casse le rechargement à chaud).
 */

import DOMPurify from 'dompurify';

/**
 * Détecte un label de section (début de bloc) :
 * "1.", "2. ", "Refrain", "Pont", "Bridge", "Intro", "Outro"…
 */
const SECTION_RE = /^(\d+\.?\s*|couplet\s*\d*|refrain\s*\d*|pont\s*\d*|bridge\s*\d*|intro\s*\d*|outro\s*\d*|verset\s*\d*|verse\s*\d*|chorus\s*\d*|pré-?refrain|pre-?chorus|tag|coda|final|fin|strophe\s*\d*|groupe\s*\d*)$/i;

/**
 * Noms de section qui peuvent apparaître collés au milieu du texte.
 * Ex: "…nom du SeigneurRefrain…" ou "…nom2. Béni…"
 */
const INLINE_SECTIONS = [
  'Refrain', 'Pont', 'Bridge', 'Intro', 'Outro', 'Coda', 'Tag', 'Final',
  'Pré-refrain', 'Pre-chorus', 'Verset', 'Strophe', 'Groupe',
];

/**
 * Normalise le texte brut des paroles pour qu'il soit parsable.
 * Gère le format de la base AEF : \n littéraux, sections collées, numéros de couplet collés.
 */
function normalizeLyrics(raw: string): string {
  // 1. Remplace les \n littéraux (backslash-n) par de vraies sauts de ligne
  let text = raw.replace(/\\n/g, '\n');

  // 2. Insère une ligne vide avant les numéros de couplet collés au texte
  //    ex: "…glorieux nom2. Béni…" → "…glorieux nom\n\n2. Béni…"
  text = text.replace(/([^\n\d])(\d+\.\s)/g, '$1\n\n$2');

  // 3. Insère une ligne vide avant les labels de section collés au texte précédent
  //    ex: "…te loueraiRefrain\n…" → "…te louerai\n\nRefrain\n…"
  for (const label of INLINE_SECTIONS) {
    const re = new RegExp(`([^\\n])(${label})`, 'gi');
    text = text.replace(re, '$1\n\n$2');
  }

  // 4. Normalise les sauts de ligne multiples (> 2 → 2)
  text = text.replace(/\n{3,}/g, '\n\n');

  return text.trim();
}

/**
 * Convertit des paroles (texte brut ou HTML) en HTML structuré.
 * - Si c'est déjà du HTML → passe directement par DOMPurify
 * - Si c'est du texte brut → normalise puis parse les blocs/sections
 */
export function lyricsToHtml(lyrics: string | undefined | null): string {
  if (!lyrics) return '';

  // Déjà du HTML (venant de Tiptap ou autre éditeur)
  if (lyrics.trimStart().startsWith('<')) {
    return DOMPurify.sanitize(lyrics);
  }

  // Normalise le format brut de la BDD
  const normalized = normalizeLyrics(lyrics);

  // Parse en blocs séparés par lignes vides
  const blocks = normalized.split(/\n{2,}/);

  const html = blocks.map((block, idx) => {
    const lines = block.split('\n').map(l => l.trimEnd()).filter(l => l.length > 0);
    if (lines.length === 0) return '';

    const firstLine = lines[0].trim();
    // Premier bloc : pas de marge en haut ; entre sections : 28px pour bien aérer
    const topMargin = idx === 0 ? '0' : '28px';

    // Label de section seul (ex: "Refrain", "1.", "Strophe 1", "Pont")
    if (SECTION_RE.test(firstLine)) {
      const labelStyle = `display:inline-block; font-size:9px; font-weight:700; text-transform:uppercase; letter-spacing:1.5px; color:#ffffff; background:#6366f1; border-radius:3px; padding:1px 6px;`;
      const label = `<p style="margin:${topMargin} 0 6px 0;"><span style="${labelStyle}">${DOMPurify.sanitize(firstLine)}</span></p>`;
      const rest = lines.slice(1);
      if (rest.length === 0) return label;
      const bodyStyle = 'margin:0 0 6px 0; line-height:2; color:#ffffff;';
      const content = `<p style="${bodyStyle}">${rest.map(l => DOMPurify.sanitize(l)).join('<br>')}</p>`;
      return label + content;
    }

    // Bloc ordinaire (paroles sans label)
    const bodyStyle = `margin:${topMargin} 0 6px 0; line-height:2; color:#ffffff;`;
    return `<p style="${bodyStyle}">${lines.map(l => DOMPurify.sanitize(l)).join('<br>')}</p>`;
  }).join('');

  return html;
}
