/**
 * Règles de la page « Événements » — la partie qui se raisonne sans React.
 *
 * Ces fonctions vivaient en ligne dans `EvenementsPage.tsx`, sous forme de
 * filtres d'une ligne. Trois d'entre elles étaient fausses de la même manière :
 * elles confondaient la DATE DE DÉBUT d'un événement avec sa FIN.
 *
 *   • le bloc des sessions ne listait que `end_date > date`, donc jamais un
 *     événement d'un seul jour : ni gestion de sessions, ni lien de
 *     disponibilité pour une soirée unique ;
 *   • « Prochain événement » cherchait `e.date >= aujourd'hui`, donc oubliait
 *     l'événement EN COURS — le premier jour d'une conférence de trois jours,
 *     la carte annonçait déjà le suivant.
 *
 * D'où la notion unique qui suit : la fin d'un événement est `end_date` quand
 * elle existe, sa date sinon, et c'est elle — jamais le début — qui dit si
 * l'événement est terminé. Les dates sont comparées comme des chaînes
 * `YYYY-MM-DD`, ordre lexicographique = ordre chronologique, sans `Date` ni
 * fuseau horaire (cf. `calendrierDates.ts`).
 */

import { depuisCle } from './calendrierDates';

/** Bornes d'un événement : tout ce dont ces règles ont besoin. */
export interface PeriodeEvenement {
  date: string;
  end_date?: string;
}

/** Fin réelle d'un événement : `end_date` si elle existe, sa date sinon. */
export function finEvenement(e: PeriodeEvenement): string {
  return e.end_date || e.date;
}

/** Un événement est terminé quand sa FIN est passée — pas quand il a commencé. */
export function estTermine(e: PeriodeEvenement, aujourdhui: string): boolean {
  return finEvenement(e) < aujourdhui;
}

/**
 * Les événements du bloc « Événements et sessions de louange », triés par date.
 *
 * Par défaut les terminés sont écartés : le bloc sert à préparer des sessions,
 * et on n'en prépare pas pour une conférence d'il y a six mois. L'option les
 * rétablit pour qui veut revoir ou corriger le passé (A4).
 */
export function evenementsAvecSessions<T extends PeriodeEvenement>(
  evenements: T[],
  aujourdhui: string,
  afficherPasses = false,
): T[] {
  return evenements
    .filter(e => afficherPasses || !estTermine(e, aujourdhui))
    .sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * Le prochain événement : celui en cours s'il y en a un, le suivant sinon.
 *
 * « En cours » compte : tant que la fin n'est pas passée, c'est lui que la carte
 * doit nommer. Trier avant de prendre le premier — la liste de l'API n'est pas
 * garantie ordonnée, et l'ancien `find` dépendait de cet ordre.
 */
export function prochainEvenement<T extends PeriodeEvenement>(
  evenements: T[],
  aujourdhui: string,
): T | undefined {
  return evenements
    .filter(e => !estTermine(e, aujourdhui))
    .sort((a, b) => a.date.localeCompare(b.date))[0];
}

/** Nombre de jours civils couverts par un événement, bornes incluses. */
export function dureeEnJours(e: PeriodeEvenement): number {
  const fin = finEvenement(e);
  if (fin <= e.date) return 1;
  const ms = depuisCle(fin).getTime() - depuisCle(e.date).getTime();
  return Math.round(ms / 86400000) + 1;
}

/** « 1 jour » au singulier — le bloc n'affichait que des multi-jours avant. */
export function libelleDuree(e: PeriodeEvenement): string {
  const n = dureeEnJours(e);
  return `${n} jour${n > 1 ? 's' : ''}`;
}

// ── Validation des formulaires ────────────────────────────────────────────────

/**
 * Date de fin d'un événement : jamais avant son début (A2).
 *
 * Une fin antérieure passait sans bruit jusqu'à l'API, qui l'acceptait : la
 * période devenait vide, l'événement disparaissait du calendrier et ses sessions
 * n'étaient plus rattachables. Vide est valide — l'événement dure un jour.
 *
 * @returns le message à afficher, ou `null` si la saisie est acceptable.
 */
export function erreurPlageEvenement(debut: string, fin: string): string | null {
  if (!fin || !debut) return null;
  return fin < debut ? 'La date de fin ne peut pas précéder la date de début.' : null;
}

/**
 * Date d'une session : dans la fenêtre de son événement (A2).
 *
 * Hors plage, la session existe mais reste invisible du panneau — qui ne liste
 * que les dates de l'événement —, donc indétachable et insupprimable depuis là.
 *
 * @returns le message à afficher, ou `null` si la saisie est acceptable.
 */
export function erreurDateSession(
  date: string,
  evenement?: PeriodeEvenement | null,
): string | null {
  if (!date || !evenement) return null;
  const fin = finEvenement(evenement);
  if (date < evenement.date || date > fin) {
    return fin === evenement.date
      ? `La session doit avoir lieu le ${formatCourt(evenement.date)}, date de l'événement.`
      : `La session doit avoir lieu entre le ${formatCourt(evenement.date)} et le ${formatCourt(fin)}.`;
  }
  return null;
}

function formatCourt(cle: string): string {
  return depuisCle(cle).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
}

/**
 * Heure par défaut d'une session : 10:00 le dimanche, 19:00 sinon (A5).
 *
 * Le formulaire proposait 10:00 partout. Dans une conférence, les sessions en
 * semaine sont des soirées : l'heure du culte dominical était à corriger à
 * chaque saisie, et passait telle quelle quand on l'oubliait.
 */
export function heureParDefaut(date: string): string {
  return date && depuisCle(date).getDay() === 0 ? '10:00' : '19:00';
}
