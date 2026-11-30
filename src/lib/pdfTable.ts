/**
 * Reconstruction d'un TABLEAU à partir des fragments positionnés d'un PDF.
 *
 * Pourquoi ce module : un déroulé mis en tableau est une structure à DEUX
 * dimensions. L'aplatir en lignes de texte détruit l'association entre une
 * cellule et sa colonne — le titre d'un chant se retrouvait séparé de sa
 * tonalité, et les cellules voisines se mélangeaient. Il faut donc retrouver
 * les colonnes avant de lire quoi que ce soit.
 *
 * Trois obstacles, résolus ici à partir de mesures sur un déroulé réel :
 *
 *  1. Les colonnes ne se déduisent PAS d'un simple regroupement des x : une
 *     colonne étroite au contenu CENTRÉ (la tonalité : « Sol », « Do# ») voit
 *     ses valeurs démarrer à des x tous différents. On s'appuie donc sur la
 *     LIGNE D'EN-TÊTE, dont les libellés donnent les colonnes exactes.
 *  2. Les en-têtes eux-mêmes peuvent être centrés : les frontières sont prises
 *     à mi-chemin entre les CENTRES des en-têtes, pas à leur bord gauche.
 *  3. Une cellule déborde souvent sur plusieurs lignes visuelles. On fusionne
 *     les lignes proches en lignes LOGIQUES, le seuil étant déduit de l'écart
 *     médian du document (mesuré : 2–10 pt dans une ligne, 27–33 pt entre deux).
 *
 * Logique PURE et testée : aucune dépendance à pdf.js, seulement des positions.
 */

import type { TextItem } from './pdfText';

export interface DetectedTable {
  /** Libellés des colonnes, de gauche à droite. */
  headers: string[];
  /** Une entrée par ligne logique ; une cellule par colonne (chaîne vide si absente). */
  rows: string[][];
}

/** Deux fragments dont les `y` diffèrent de moins de ça sont sur la même ligne visuelle. */
const Y_TOLERANCE = 2;
/** Tolérance horizontale pour considérer deux `x` comme alignés. */
const X_TOLERANCE = 5;
/** Nombre minimal de cellules dans la ligne d'en-tête pour parler de tableau. */
const MIN_COLONNES = 3;
/**
 * Nombre minimal de colonnes DENSES que la ligne d'en-tête doit recouper.
 *
 * 2 suffit, et c'est volontaire : une colonne étroite (la tonalité) ou peu remplie
 * n'atteint jamais le seuil de densité, si bien qu'exiger 3 ancrages refusait des
 * tableaux parfaitement valides dès qu'ils étaient courts. Deux colonnes denses
 * suffisent à établir qu'on est en présence d'une mise en page tabulaire — un
 * document en simple liste n'en a qu'une, celle de la marge de gauche.
 */
const MIN_ANCRAGES = 2;
const MIN_LIGNES = 2;

interface VisualLine { y: number; parts: TextItem[]; }

function lignesVisuelles(items: TextItem[]): VisualLine[] {
  const lignes: VisualLine[] = [];
  for (const it of [...items].sort((a, b) => b.y - a.y)) {
    const l = lignes.find(l => Math.abs(l.y - it.y) <= Y_TOLERANCE);
    if (l) l.parts.push(it);
    else lignes.push({ y: it.y, parts: [it] });
  }
  return lignes;
}

/** Positions x où de NOMBREUX fragments commencent : les colonnes principales. */
function colonnesDominantes(items: TextItem[]): number[] {
  const groupes: { x: number; n: number }[] = [];
  for (const it of [...items].sort((a, b) => a.x - b.x)) {
    const g = groupes.find(g => Math.abs(g.x - it.x) <= X_TOLERANCE);
    if (g) g.n += 1;
    else groupes.push({ x: it.x, n: 1 });
  }
  const seuil = Math.max(3, items.length * 0.08);
  return groupes.filter(g => g.n >= seuil).map(g => g.x);
}

function largeur(it: TextItem): number {
  return Number.isFinite(it.width) ? (it.width as number) : 0;
}

function texteCellule(parts: TextItem[]): string {
  return parts
    .sort((a, b) => a.x - b.x)
    .map(p => p.str)
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Tente de reconstruire un tableau. Retourne `null` si le document n'en contient
 * pas de crédible — l'appelant retombe alors sur la lecture ligne à ligne, ce qui
 * préserve le fonctionnement des déroulés présentés en simple liste.
 */
export function detectTable(items: unknown): DetectedTable | null {
  if (!Array.isArray(items)) return null;
  const valides = (items as TextItem[]).filter(
    it => it && typeof it.str === 'string' && it.str.trim().length > 0
      && Number.isFinite(it.x) && Number.isFinite(it.y),
  );
  if (valides.length < 10) return null;

  const dominantes = colonnesDominantes(valides);
  if (dominantes.length < MIN_ANCRAGES) return null;

  // La ligne d'en-tête est celle qui recoupe le plus de colonnes dominantes.
  const lignes = lignesVisuelles(valides);
  let enTete: VisualLine | null = null;
  let meilleur = 0;
  for (const l of lignes) {
    const score = dominantes.filter(
      dx => l.parts.some(p => Math.abs(p.x - dx) <= X_TOLERANCE),
    ).length;
    // À égalité, on garde la PLUS HAUTE : l'en-tête précède le corps du tableau.
    if (score > meilleur || (score === meilleur && enTete && l.y > enTete.y)) {
      meilleur = score;
      enTete = l;
    }
  }
  if (!enTete || meilleur < MIN_ANCRAGES) return null;

  const colonnes = [...enTete.parts].sort((a, b) => a.x - b.x);
  if (colonnes.length < MIN_COLONNES) return null;

  // Frontières à mi-chemin entre les CENTRES : gère les colonnes centrées.
  const centres = colonnes.map(c => c.x + largeur(c) / 2);
  const bornes: number[] = [];
  for (let i = 0; i < centres.length - 1; i += 1) {
    bornes.push((centres[i] + centres[i + 1]) / 2);
  }
  const indexColonne = (x: number): number => {
    let i = 0;
    for (const b of bornes) if (x >= b) i += 1;
    return i;
  };

  // Corps du tableau : tout ce qui est SOUS l'en-tête.
  const corps = lignes
    .filter(l => l.y < enTete!.y - Y_TOLERANCE)
    .sort((a, b) => b.y - a.y);
  if (corps.length < MIN_LIGNES) return null;

  // Seuil de rupture déduit du document : l'écart entre deux lignes logiques est
  // très supérieur à l'interligne d'une cellule qui déborde.
  const ecarts: number[] = [];
  for (let i = 1; i < corps.length; i += 1) ecarts.push(corps[i - 1].y - corps[i].y);
  const tries = [...ecarts].sort((a, b) => a - b);
  const mediane = tries.length > 0 ? tries[Math.floor(tries.length / 2)] : 0;
  const rupture = Math.max(mediane * 3, mediane + 6);

  const rows: string[][] = [];
  let courante: TextItem[][] | null = null;
  for (let i = 0; i < corps.length; i += 1) {
    const nouvelle = i === 0 || corps[i - 1].y - corps[i].y > rupture;
    if (nouvelle) {
      courante = colonnes.map(() => []);
      rows.push([]); // place réservée, remplie ci-dessous
    }
    for (const p of corps[i].parts) {
      const c = Math.min(indexColonne(p.x), colonnes.length - 1);
      courante![c].push(p);
    }
    rows[rows.length - 1] = courante!.map(texteCellule);
  }

  const nonVides = rows.filter(r => r.some(c => c.length > 0));
  if (nonVides.length < MIN_LIGNES) return null;

  return { headers: colonnes.map(c => c.str.replace(/\s+/g, ' ').trim()), rows: nonVides };
}
