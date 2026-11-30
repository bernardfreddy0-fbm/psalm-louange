/**
 * Enrichissement d'un programme importé : on exploite TOUT ce que le déroulé contient
 * au lieu de n'en garder que le titre.
 *
 * Pourquoi c'est critique : `buildSongElementMap` (résolveur du cockpit) indexe les
 * chants **par `songId`**. Un programme importé sans `songId` ne peut donc JAMAIS être
 * suivi par ProPresenter — tout le pont resterait inopérant. Relier les chants à la
 * bibliothèque n'est pas un confort, c'est ce qui rend l'auto-track possible.
 *
 * Logique PURE, testée. Réutilise le score de similarité déjà calibré sur données
 * réelles (seuil 0.75, mesuré en régie le 19/07).
 */

import { similarity, MATCH_THRESHOLD } from './projectionMatch';

export interface BibleReference {
  book: string;
  chapter: string;
  verses: string | null;
}

/** Livre éventuellement numéroté, chapitre, versets séparés par `.` `:` ou espace. */
const RE_REF = /^\s*((?:[1-3]\s*)?[A-Za-zÀ-ÿ’'À-ſ]+(?:\s+[A-Za-zÀ-ÿ’']+)?)\s+(\d{1,3})(?:\s*[.:]\s*|\s+)?(\d{1,3}(?:\s*-\s*\d{1,3})?)?/;

/**
 * Découpe une référence biblique en livre / chapitre / versets.
 * Ne retient que la PREMIÈRE référence : les déroulés réels en enchaînent parfois
 * plusieurs (« PSAUME 18.2-7 / APOCALYPSE 1.17-18 »).
 */
export function parseBibleReference(raw: unknown): BibleReference | null {
  if (typeof raw !== 'string') return null;
  const premiere = raw.split(/[/;]/)[0]?.trim() ?? '';
  if (premiere.length === 0) return null;

  const m = premiere.match(RE_REF);
  if (!m) return null;

  const book = m[1].replace(/\s+/g, ' ').trim();
  // Un « livre » sans chiffre de chapitre n'en est pas un.
  if (!m[2]) return null;
  // Écarte les faux positifs du type « SALUTATIONS ET INTRODUCTION » (aucun nombre).
  if (!/\d/.test(premiere)) return null;

  return { book, chapter: m[2], verses: m[3] ? m[3].replace(/\s+/g, '') : null };
}

export interface LibrarySong {
  id: string;
  title: string;
  author?: string;
  key?: string;
}

export interface EnrichableElement {
  id: string;
  type: 'chant' | 'lecture' | 'priere' | 'intervention';
  songTitle?: string;
  songKey?: string;
  songId?: string;
  songAuthor?: string;
  label?: string;
  person?: string;
  section?: string;
  bibleBook?: string;
  bibleChapter?: string;
  bibleVerses?: string;
}

/**
 * Relie chaque chant du déroulé à la bibliothèque Psalm (→ `songId`, `songAuthor`).
 *
 * ⚠️ La tonalité DU DÉROULÉ est conservée : un chant est souvent transposé pour un
 * dimanche donné, et c'est le document qui fait foi ce jour-là — pas la fiche.
 * En dessous du seuil, on laisse `songId` absent plutôt que de relier à tort.
 */
export function linkSongsToLibrary(
  elements: EnrichableElement[],
  songs: LibrarySong[],
): EnrichableElement[] {
  if (!Array.isArray(elements)) return [];
  const lib = Array.isArray(songs) ? songs : [];

  return elements.map(el => {
    if (el.type !== 'chant' || !el.songTitle) return el;

    let best: LibrarySong | null = null;
    let bestScore = 0;
    for (const s of lib) {
      if (!s || typeof s.title !== 'string') continue;
      const score = similarity(el.songTitle, s.title);
      if (score > bestScore) { bestScore = score; best = s; }
    }
    if (!best || bestScore < MATCH_THRESHOLD) return el;

    return {
      ...el,
      songId: best.id,
      songAuthor: el.songAuthor ?? best.author,
      // La tonalité du document prime ; à défaut, celle de la fiche.
      songKey: el.songKey ?? best.key,
    };
  });
}

/**
 * Renseigne les champs bibliques structurés des lectures, à partir de leur libellé.
 * Le libellé d'origine est conservé (il peut contenir plusieurs références).
 */
export function enrichBibleReferences(elements: EnrichableElement[]): EnrichableElement[] {
  if (!Array.isArray(elements)) return [];
  return elements.map(el => {
    if (el.type !== 'lecture' || !el.label) return el;
    const ref = parseBibleReference(el.label);
    if (!ref) return el;
    return {
      ...el,
      bibleBook: ref.book,
      bibleChapter: ref.chapter,
      ...(ref.verses ? { bibleVerses: ref.verses } : {}),
    };
  });
}

/** Applique tous les enrichissements disponibles. */
export function enrichProgramme(elements: EnrichableElement[], songs: LibrarySong[]): EnrichableElement[] {
  return enrichBibleReferences(linkSongsToLibrary(elements, songs));
}
