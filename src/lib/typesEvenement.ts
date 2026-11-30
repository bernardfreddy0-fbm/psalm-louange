// ── Types d'événement — couleurs partagées ─────────────────────────────────────
//
// Vivait auparavant au milieu d'`EvenementsPage.tsx`. Le planning a besoin des
// mêmes couleurs pour afficher le badge d'un service rattaché à un événement
// (conférence, camp…) : extraire la table ici évite que planning et fiche
// « Événements » divergent sur la couleur d'un même type.

export const EVENT_TYPES = [
  { key: 'special',    label: 'Événement spécial', dotColor: 'bg-purple-500', text: 'text-purple-700 dark:text-purple-300', bg: 'bg-purple-50 dark:bg-purple-950/40', border: 'border-purple-200 dark:border-purple-800/50' },
  { key: 'conference', label: 'Conférence',         dotColor: 'bg-pink-500',   text: 'text-pink-700 dark:text-pink-300',     bg: 'bg-pink-50 dark:bg-pink-950/40',     border: 'border-pink-200 dark:border-pink-800/50' },
  { key: 'camp',       label: 'Camp / Retraite',    dotColor: 'bg-orange-500', text: 'text-orange-700 dark:text-orange-300', bg: 'bg-orange-50 dark:bg-orange-950/40', border: 'border-orange-200 dark:border-orange-800/50' },
  { key: 'formation',  label: 'Formation',          dotColor: 'bg-teal-500',   text: 'text-teal-700 dark:text-teal-300',     bg: 'bg-teal-50 dark:bg-teal-950/40',     border: 'border-teal-200 dark:border-teal-800/50' },
  { key: 'autre',      label: 'Autre',              dotColor: 'bg-slate-400',  text: 'text-slate-700 dark:text-slate-300',   bg: 'bg-slate-50 dark:bg-slate-950/40',   border: 'border-slate-200 dark:border-slate-800/50' },
] as const;

export type EventTypeKey = typeof EVENT_TYPES[number]['key'];

/** Couleurs d'un type d'événement. Type inconnu ou absent → la neutre (`autre`). */
export function couleurTypeEvenement(type?: string | null) {
  const t = EVENT_TYPES.find(e => e.key === type) ?? EVENT_TYPES[EVENT_TYPES.length - 1];
  return { dot: t.dotColor, texte: t.text, fond: t.bg, bordure: t.border };
}
