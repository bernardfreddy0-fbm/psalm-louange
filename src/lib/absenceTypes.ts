/**
 * Catalogue canonique des types d'absence.
 *
 * Un seul endroit définit slug, libellé et couleurs : la barre du calendrier, le
 * filtre, la légende et le sélecteur du formulaire lisent tous d'ici. La couleur est
 * portée par le TYPE (et non plus par le membre) — c'est le sens de « types colorés ».
 *
 * Logique PURE, sans dépendance, pour être importable partout (y compris les tests).
 */

export interface AbsenceType {
  slug: string;
  label: string;
  /** Fond de barre (clair) + accent (foncé) + couleur de texte lisible sur le fond. */
  bar: string;
  accent: string;
  text: string;
  /** Nom d'icône lucide-react, résolu à l'affichage. */
  icon: string;
}

export const ABSENCE_TYPES: AbsenceType[] = [
  { slug: 'vacances',          label: 'Vacances',           bar: '#a7f3d0', accent: '#059669', text: '#064e3b', icon: 'Palmtree' },
  { slug: 'maladie',           label: 'Maladie',            bar: '#fecaca', accent: '#dc2626', text: '#7f1d1d', icon: 'Thermometer' },
  { slug: 'deplacement',       label: 'Déplacement',        bar: '#bfdbfe', accent: '#2563eb', text: '#1e3a8a', icon: 'Plane' },
  { slug: 'formation',         label: 'Formation',          bar: '#ddd6fe', accent: '#7c3aed', text: '#3b0764', icon: 'GraduationCap' },
  { slug: 'service_exterieur', label: 'Service extérieur',  bar: '#fed7aa', accent: '#ea580c', text: '#7c2d12', icon: 'HeartHandshake' },
  { slug: 'indisponible',      label: 'Indisponible',       bar: '#e2e8f0', accent: '#475569', text: '#1e293b', icon: 'CircleSlash' },
  { slug: 'autre',             label: 'Autre',              bar: '#fde68a', accent: '#d97706', text: '#78350f', icon: 'CalendarOff' },
];

const BY_SLUG = new Map(ABSENCE_TYPES.map(t => [t.slug, t]));

/** Type par slug ; retombe toujours sur « autre » plutôt que de renvoyer undefined. */
export function absenceType(slug: string | null | undefined): AbsenceType {
  return (slug && BY_SLUG.get(slug)) || BY_SLUG.get('autre')!;
}
