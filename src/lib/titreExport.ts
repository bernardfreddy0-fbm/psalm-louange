import { depuisCle } from './calendrierDates';

/**
 * Titres et noms de fichier des exports.
 *
 * Module à part, sans dépendance au générateur PDF : celui-ci importe des
 * chemins en `@/`, que la configuration Vitest ne résout pas — un test unitaire
 * ne pouvait donc pas l'atteindre. Ces deux fonctions sont du pur formatage de
 * chaînes, c'est leur place.
 */

/** `Conférence 2026 — du 29 octobre au 1er novembre 2026`, ou la seule date si l'événement tient en un jour. */
export function titreEvenement(titre: string, debut: string, fin?: string | null): string {
  const jour = (cle: string) => {
    const d = depuisCle(cle);
    // « 1er » et non « 1 » : c'est la forme française, et ce document est lu
    // par l'assemblée, pas par un système.
    const quantieme = d.getDate() === 1 ? '1er' : String(d.getDate());
    const suite = d.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
    return `${quantieme} ${suite}`;
  };
  return !fin || fin <= debut
    ? `${titre} — ${jour(debut)}`
    : `${titre} — du ${jour(debut)} au ${jour(fin)}`;
}

/** Nom de fichier lisible et sans surprise : `planning-conference-2026.pdf`. */
export function nomFichierEvenement(titre: string): string {
  const base = titre
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')   // accents
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
  return `planning-${base || 'evenement'}.pdf`;
}

/**
 * Les lignes de la colonne de date, pour un export d'ÉVÉNEMENT.
 *
 * Le planning mensuel n'affiche que le quantième : le mois est dans le titre et
 * tous les services sont des dimanches, donc « 4 », « 11 », « 18 » suffit. Une
 * conférence casse les deux hypothèses — elle traverse les jours de la semaine
 * ET les mois — et la colonne devenait illisible : deux « 1 » l'un sous l'autre
 * pour le dimanche 1er novembre matin et soir.
 *
 * `momentsDuJour` est le nombre de sessions qui tombent ce jour-là. À partir de
 * deux, on ajoute le moment de la journée, sans quoi rien ne les distingue.
 */
export function lignesDateColonne(
  s: { date: string; start_time?: string | null },
  momentsDuJour: number,
): string[] {
  const d = depuisCle(s.date);
  const lignes = [
    d.toLocaleDateString('fr-FR', { weekday: 'long' }).toUpperCase(),
    String(d.getDate()),
    d.toLocaleDateString('fr-FR', { month: 'long' }).toUpperCase(),
  ];
  if (momentsDuJour > 1) lignes.push(momentDuJour(s.start_time));
  return lignes;
}

/**
 * MATIN avant midi, APRÈS-MIDI jusqu'à 17 h, SOIR ensuite.
 *
 * Heure absente ou illisible : MATIN, parce que la colonne `start_time` vaut
 * `'10:00'` par défaut côté API — un service sans heure explicite EST du matin.
 * Inventer « SOIR » afficherait une information fausse plutôt qu'incertaine.
 */
export function momentDuJour(heure?: string | null): string {
  const h = Number((heure ?? '').slice(0, 2));
  if (!Number.isFinite(h) || (heure ?? '') === '') return 'MATIN';
  if (h < 12) return 'MATIN';
  return h < 17 ? 'APRÈS-MIDI' : 'SOIR';
}
