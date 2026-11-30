/**
 * Extraction du texte d'un PDF, en préservant les LIGNES.
 *
 * Le vrai piège : `getTextContent()` de pdf.js ne renvoie pas des lignes mais des
 * fragments positionnés, souvent désordonnés et découpés au milieu des mots. Or
 * `parseProgrammeText` raisonne ligne par ligne — recoller correctement est donc
 * la partie qui compte, et c'est pour ça qu'elle est PURE et testée.
 *
 * pdf.js (~1 Mo avec son worker) est chargé DYNAMIQUEMENT : aucun coût pour les
 * utilisateurs qui n'importent jamais de PDF.
 */

import { detectTable, type DetectedTable } from './pdfTable';

export interface TextItem {
  str: string;
  /** Position horizontale (croissante vers la droite). */
  x: number;
  /** Position verticale PDF (croissante vers le HAUT). */
  y: number;
  /** Largeur du fragment, en points. Sert à détecter les séparations de colonnes. */
  width?: number;
}

/** Deux fragments dont les `y` diffèrent de moins de ça sont sur la même ligne. */
const Y_TOLERANCE = 2;

/**
 * Écart horizontal (en points) au-delà duquel deux fragments voisins sont
 * considérés comme SÉPARÉS, et non comme la suite l'un de l'autre.
 *
 * Sans ce seuil, les cellules d'un tableau se soudent : un déroulé mis en tableau
 * produisait « Chant 1Lead : Myriamposer le regard ». Un mot coupé en deux
 * fragments est contigu (écart ≈ 0) ; deux colonnes sont distantes de plusieurs
 * points — 2 pt sépare nettement les deux cas.
 */
const X_GAP = 2;

/**
 * Recolle les fragments en lignes de texte, de haut en bas et de gauche à droite.
 * Fonction pure — c'est elle qui décide de la qualité de l'import PDF.
 */
export function groupItemsIntoLines(items: TextItem[]): string[] {
  if (!Array.isArray(items) || items.length === 0) return [];

  const valid = items.filter(
    it => it && typeof it.str === 'string' && Number.isFinite(it.y) && Number.isFinite(it.x),
  );
  if (valid.length === 0) return [];

  // Regroupe par bande verticale, en tolérant les petits écarts (exposants, polices mixtes).
  const lines: { y: number; parts: TextItem[] }[] = [];
  for (const it of [...valid].sort((a, b) => b.y - a.y)) {
    const line = lines.find(l => Math.abs(l.y - it.y) <= Y_TOLERANCE);
    if (line) line.parts.push(it);
    else lines.push({ y: it.y, parts: [it] });
  }

  return lines
    .map(l => {
      const parts = [...l.parts].sort((a, b) => a.x - b.x);
      let texte = '';
      let finPrecedente: number | null = null;
      for (const p of parts) {
        // Insère un espace quand un vrai blanc sépare les fragments (colonnes),
        // mais pas quand un mot a simplement été découpé.
        if (finPrecedente !== null && p.x - finPrecedente > X_GAP) texte += ' ';
        texte += p.str;
        finPrecedente = p.x + (Number.isFinite(p.width) ? (p.width as number) : 0);
      }
      return texte.replace(/\s+/g, ' ').trim();
    })
    .filter(t => t.length > 0);
}

/** URL de blob du worker, construite une seule fois par session. */
let workerBlobUrl: string | null = null;

/**
 * Prépare le worker pdf.js d'une façon qui ne dépend PAS de la configuration du
 * serveur.
 *
 * ⚠️ Pourquoi ce détour : pdf.js 4 livre son worker en `.mjs`. En production, le
 * serveur sert cette extension en `application/octet-stream` (mesuré : un `.js`
 * reçoit bien `application/javascript`, un `.mjs` non). Or un navigateur REFUSE
 * d'exécuter un worker dont le type MIME n'est pas du JavaScript — l'import PDF
 * échouait donc systématiquement en production, alors qu'il marchait en
 * développement où Vite sert les modules lui-même.
 *
 * On récupère donc la source du worker et on la réinjecte via un Blob au bon
 * type. Le worker de pdf.js est autonome (aucun `import`/`export`), il se charge
 * donc sans problème en worker classique.
 */
async function prepareWorker(pdfjs: typeof import('pdfjs-dist')): Promise<void> {
  if (workerBlobUrl) {
    pdfjs.GlobalWorkerOptions.workerSrc = workerBlobUrl;
    return;
  }
  const workerUrl = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
  try {
    const res = await fetch(workerUrl);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const source = await res.text();
    workerBlobUrl = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));
    pdfjs.GlobalWorkerOptions.workerSrc = workerBlobUrl;
  } catch {
    // Si le blob est impossible (CSP restrictive…), on retombe sur l'URL directe :
    // elle fonctionne partout où le serveur type correctement les .mjs.
    pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
  }
}

/**
 * Extrait le texte d'un fichier PDF, ligne par ligne.
 * Charge pdf.js à la demande (import dynamique) pour ne pas alourdir le bundle.
 */
export async function extractPdfText(file: File): Promise<string> {
  return (await extractPdfContent(file)).text;
}

export interface PdfContent {
  /** Le document mis à plat, ligne par ligne. */
  text: string;
  /**
   * Le tableau de la première page, s'il en contient un de crédible.
   * Un déroulé en tableau se lit par colonnes ; à plat, titres et tonalités
   * seraient dissociés.
   */
  table: DetectedTable | null;
}

/** Extrait à la fois le texte à plat et, si le document en est un, sa structure de tableau. */
export async function extractPdfContent(file: File): Promise<PdfContent> {
  const pdfjs = await import('pdfjs-dist');
  await prepareWorker(pdfjs);

  const buffer = await file.arrayBuffer();
  const doc = await pdfjs.getDocument({ data: buffer }).promise;

  const pages: string[] = [];
  let table: DetectedTable | null = null;

  for (let n = 1; n <= doc.numPages; n += 1) {
    const page = await doc.getPage(n);
    const content = await page.getTextContent();
    const items: TextItem[] = content.items
      .filter((i): i is typeof i & { str: string; transform: number[]; width?: number } => 'str' in i)
      .map(i => ({ str: i.str, x: i.transform[4], y: i.transform[5], width: i.width }));
    pages.push(groupItemsIntoLines(items).join('\n'));
    if (!table) table = detectTable(items);
  }

  return { text: pages.join('\n'), table };
}
