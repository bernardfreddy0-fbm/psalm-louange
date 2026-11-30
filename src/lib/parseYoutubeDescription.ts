import type { SetlistEntry } from './archivesMeta';
import { parseSetlist } from './youtube';

export interface ParsedDescription {
  preacher: string | null;
  theme:    string | null;
  setlist:  SetlistEntry[];
  /** Indique si au moins un champ a été extrait */
  hasData:  boolean;
}

/**
 * Parse une description YouTube pour extraire le prédicateur, le thème et la setlist.
 *
 * Formats reconnus (générés par generateYoutubeDescription) :
 *   📖 Thème / titre de la prédication
 *   🎤 Prédication : Nom du prédicateur
 *   🎵 SETLIST
 *   00:00 — Titre chant
 *
 * Tolère aussi des variations (pas d'emoji, tirets différents, etc.)
 */
export function parseYoutubeDescription(description: string): ParsedDescription {
  const lines = description.split('\n');
  let preacher: string | null = null;
  let theme:    string | null = null;

  for (const raw of lines) {
    const line = raw.trim();

    // Thème — ligne commençant par 📖
    if (!theme && line.startsWith('📖')) {
      const val = line.replace(/^📖\s*/, '').trim();
      if (val) theme = val;
      continue;
    }

    // Prédicateur — ligne commençant par 🎤 (avec ou sans "Prédication :")
    if (!preacher && line.startsWith('🎤')) {
      const val = line
        .replace(/^🎤\s*/, '')
        .replace(/^[Pp]r[ée]dication\s*[:/]\s*/i, '')
        .trim();
      if (val) preacher = val;
      continue;
    }
  }

  // Setlist — on réutilise le parser existant de youtube.ts
  const setlist: SetlistEntry[] = parseSetlist(description).map(e => ({
    time:  e.time,
    title: e.title,
  }));

  const hasData = !!(preacher || theme || setlist.length > 0);

  return { preacher, theme, setlist, hasData };
}
