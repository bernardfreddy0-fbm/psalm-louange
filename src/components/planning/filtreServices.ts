// Import RELATIF et non `@/` : `vitest.config.ts` ne déclare pas l'alias, donc
// un module chargé par un test unitaire ne peut pas l'employer.
import { type Sunday } from '../../lib/api';

/**
 * Les filtres de la Gestion du planning, en fonctions pures.
 *
 * Pourquoi les sortir du composant : la revue finale a trouvé que le filtre par
 * événement n'alimentait QUE le rendu. `handleGenerate`, `handleExport` et
 * `handleShare` lisaient une autre liste, non filtrée — filtrer sur
 * « Conférence 2026 » puis régénérer écrasait les affectations de tout le mois,
 * y compris des services invisibles à l'écran, et `skipExisting` est décoché par
 * défaut. Perte de données silencieuse.
 *
 * La règle qui en sort, et que ces fonctions rendent testable sans navigateur :
 * **une action ne porte jamais au-delà de ce que l'écran montre**. Le composant
 * ne compose donc plus qu'UNE liste de services du mois — celle que le rendu
 * affiche est celle que la génération, l'export et le partage traitent.
 */

/** Services du mois affiché, filtre de recherche appliqué — AVANT le filtre par événement. */
export function servicesDuMois(
  services: Sunday[],
  mois: number,
  recherche: string,
): Sunday[] {
  const q = recherche.trim().toLowerCase();
  return services.filter(s => {
    if (new Date(s.date).getMonth() !== mois) return false;
    if (!q) return true;
    const dirigeant = `${s.dir_first ?? ''} ${s.dir_last ?? ''}`.toLowerCase();
    return dirigeant.includes(q) || (s.label ?? '').toLowerCase().includes(q);
  });
}

export interface OptionEvenement {
  id: string;
  title: string;
  type?: string | null;
}

/**
 * Les événements représentés parmi ces services — alimente les pastilles de filtre.
 *
 * À calculer sur la liste AVANT le filtre par événement : sinon, sélectionner un
 * événement effacerait les autres pastilles et l'utilisateur n'aurait plus de
 * chemin de retour vers ses voisins.
 */
export function evenementsDuMois(services: Sunday[]): OptionEvenement[] {
  const map = new Map<string, OptionEvenement>();
  for (const s of services) {
    if (s.event_id == null) continue;
    const id = String(s.event_id);
    if (!map.has(id)) map.set(id, { id, title: s.event_title || `Événement #${id}`, type: s.event_type });
  }
  return [...map.values()];
}

/** Valeur de filtre désignant les services ORDINAIRES — ceux qui ne sont rattachés à rien. */
export const FILTRE_CULTES = 'cultes';

/**
 * Restreint la liste au filtre choisi.
 *
 * `'all'` ne filtre rien, `FILTRE_CULTES` ne garde que les services sans
 * rattachement, et toute autre valeur est l'identifiant d'un événement.
 *
 * Le filtre « cultes » existe parce qu'un mois mélange désormais les deux : sans
 * lui, on pouvait isoler une conférence mais pas le planning ordinaire — et
 * l'export du mois embarquait les soirées de conférence au milieu des cultes.
 */
export function filtrerParEvenement(services: Sunday[], evenement: string): Sunday[] {
  if (evenement === 'all') return services;
  if (evenement === FILTRE_CULTES) return services.filter(s => s.event_id == null);
  return services.filter(s => String(s.event_id) === evenement);
}
