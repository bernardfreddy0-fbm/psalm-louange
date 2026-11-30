/**
 * « Préparer l'année » de la Gestion du planning : quels dimanches créer.
 *
 * Logique pure, sur des dates civiles `AAAA-MM-JJ` — jamais converties par le
 * fuseau de l'appareil (midi UTC reste le même jour à Paris, changement d'heure
 * compris).
 *
 * Règles :
 *  - on propose les dimanches de l'année choisie qui n'ont AUCUN service ce
 *    jour-là (culte, culte jeunesse ou session d'événement) : jamais de doublon,
 *    et un service existant n'est jamais touché ;
 *  - les dimanches déjà passés ne sont pas proposés ;
 *  - l'API peut déjà générer elle-même les dimanches d'une année : il n'y a alors
 *    simplement rien à créer, et l'écran le dit.
 */

export const HEURE_CULTE = '10:00';

/** Les dimanches d'une année civile, au format `AAAA-MM-JJ`, dans l'ordre. */
export function dimanchesDeLAnnee(annee: number): string[] {
  if (!Number.isInteger(annee) || annee < 1000 || annee > 9999) return [];
  const out: string[] = [];
  const d = new Date(Date.UTC(annee, 0, 1, 12));
  d.setUTCDate(d.getUTCDate() + ((7 - d.getUTCDay()) % 7)); // premier dimanche
  while (d.getUTCFullYear() === annee) {
    out.push(d.toISOString().slice(0, 10));
    d.setUTCDate(d.getUTCDate() + 7);
  }
  return out;
}

/**
 * Dimanches de `annee` à créer : sans aucun service ce jour-là, et pas avant
 * `aujourdhui` (date civile `AAAA-MM-JJ`).
 */
export function dimanchesAPreparer(
  annee: number,
  services: ReadonlyArray<{ date: string }>,
  aujourdhui: string,
): string[] {
  const occupes = new Set(services.map(s => String(s.date).slice(0, 10)));
  return dimanchesDeLAnnee(annee).filter(d => d >= aujourdhui && !occupes.has(d));
}

/** Années proposées dans le sélecteur : l'année passée, l'année en cours et les trois suivantes. */
export function anneesProposees(anneeCourante: number): number[] {
  return [anneeCourante - 1, anneeCourante, anneeCourante + 1, anneeCourante + 2, anneeCourante + 3];
}
