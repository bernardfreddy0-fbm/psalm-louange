// ── Polices disponibles ────────────────────────────────────────────────────────
// Chargées via Google Fonts dans index.html

export interface FontDef {
  key: string;
  label: string;
  css: string;          // valeur CSS font-family
  category: 'sans' | 'serif' | 'display';
}

export const AVAILABLE_FONTS: FontDef[] = [
  // ── Sans-serif géométriques ───────────────────────────────────────────────
  { key: 'josefin',      label: 'Josefin Sans',       css: "'Josefin Sans', sans-serif",       category: 'sans' },
  { key: 'montserrat',   label: 'Montserrat',          css: "'Montserrat', sans-serif",          category: 'sans' },
  { key: 'poppins',      label: 'Poppins',             css: "'Poppins', sans-serif",             category: 'sans' },
  { key: 'raleway',      label: 'Raleway',             css: "'Raleway', sans-serif",             category: 'sans' },
  { key: 'nunito',       label: 'Nunito',              css: "'Nunito', sans-serif",              category: 'sans' },
  // ── Sans-serif classiques ─────────────────────────────────────────────────
  { key: 'inter',        label: 'Inter',               css: "'Inter', sans-serif",               category: 'sans' },
  { key: 'opensans',     label: 'Open Sans',           css: "'Open Sans', sans-serif",           category: 'sans' },
  { key: 'lato',         label: 'Lato',                css: "'Lato', sans-serif",                category: 'sans' },
  { key: 'roboto',       label: 'Roboto',              css: "'Roboto', sans-serif",              category: 'sans' },
  { key: 'sourcesans',   label: 'Source Sans 3',       css: "'Source Sans 3', sans-serif",       category: 'sans' },
  // ── Display / condensé ────────────────────────────────────────────────────
  { key: 'oswald',       label: 'Oswald',              css: "'Oswald', sans-serif",              category: 'display' },
  { key: 'anton',        label: 'Anton',               css: "'Anton', sans-serif",               category: 'display' },
  // ── Serif ─────────────────────────────────────────────────────────────────
  { key: 'playfair',     label: 'Playfair Display',    css: "'Playfair Display', serif",         category: 'serif' },
  { key: 'merriweather', label: 'Merriweather',        css: "'Merriweather', serif",             category: 'serif' },
  { key: 'ebgaramond',   label: 'EB Garamond',         css: "'EB Garamond', serif",              category: 'serif' },
  { key: 'georgia',      label: 'Georgia',             css: 'Georgia, serif',                   category: 'serif' },
];

export const DEFAULT_PROGRAMME_FONT = 'josefin';
export const DEFAULT_FEUILLE_FONT   = 'georgia';

export function getFontCss(key: string): string {
  return AVAILABLE_FONTS.find(f => f.key === key)?.css ?? AVAILABLE_FONTS[0].css;
}
