/**
 * Tri des noms pour l'AFFICHAGE — planning, export PDF, message WhatsApp.
 *
 * Un `.sort()` nu compare des points de code UTF-16 : « Éilyne » passerait
 * APRÈS « Zacharie », et « agélia » après « Zoé ». Sur une équipe dont les
 * prénoms sont largement accentués, l'ordre paraîtrait aléatoire — c'est-à-dire
 * exactement le problème qu'on cherche à corriger.
 *
 * `localeCompare` en français avec `sensitivity: 'base'` range « Éilyne » avec
 * les E, et ignore la casse.
 */
export function comparerNomsFr(a: string, b: string): number {
  return a.localeCompare(b, 'fr', { sensitivity: 'base', numeric: true });
}

/** Trie une liste d'éléments selon le nom affiché, sans modifier l'original. */
export function trierParNom<T>(items: readonly T[], nom: (item: T) => string): T[] {
  return [...items].sort((a, b) => comparerNomsFr(nom(a), nom(b)));
}

/**
 * Clé de tri « annuaire » : NOM DE FAMILLE d'abord, prénom pour départager.
 *
 * C'est l'ordre demandé : une colonne se lit A, B, M, N, P sur le nom, même si
 * le prénom reste affiché en premier. Trier sur la chaîne affichée
 * (« Prénom Nom ») donnerait un ordre alphabétique sur le PRÉNOM — correct au
 * sens strict, mais pas ce qu'on entend par « de A à Z » pour une liste de
 * personnes.
 *
 * Le prénom départage les homonymes : l'équipe compte trois Bernard et deux
 * Nicolas. Sans lui, leur ordre relatif dépendrait du hasard.
 */
export function cleAnnuaire(p: { first_name: string; last_name: string }): string {
  return `${p.last_name} ${p.first_name}`;
}
