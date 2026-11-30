/**
 * Présence — une seule façon de dire « je ne serai pas là ».
 *
 * Avant ce module (`docs/passation/11-presence.md`), la question « seras-tu là ? »
 * se posait à quatre endroits qui ne se parlaient pas : la page Absences (réservée
 * au responsable), la page Disponibilités (service par service, jamais lue par le
 * planning), les boutons Présent / Absent de « Mon planning », et le lien public
 * `/dispo/:token`. Un membre qui cliquait « Absent » ou « Non disponible » pouvait
 * être reprogrammé le jour même : la génération et le kanban ne lisaient que les
 * absences.
 *
 * Ce module ramène tout à l'ABSENCE, la seule notion que le planning lit :
 *
 *   - `absencesEffectives` ajoute aux absences déclarées une absence d'un jour pour
 *     chaque affectation refusée (`confirmed === '0'`, « Je ne peux plus »). Le
 *     planning n'a rien d'autre à apprendre : génération, kanban et panneau
 *     « Absences à venir » la voient comme n'importe quelle absence ;
 *   - `servicesCouverts` dit au membre, AVANT qu'il enregistre une période, sur
 *     quels services où il est programmé elle tombe.
 *
 * Dates : chaînes `YYYY-MM-DD`, comparées lexicographiquement.
 */

import type { AbsenceWithMember } from './api';

/** Type d'absence attribué à un refus d'affectation (voir `absenceTypes.ts`). */
export const TYPE_REFUS = 'indisponible';

/** Ce dont `absencesEffectives` a besoin d'un service. */
export interface ServiceAvecConfirmations {
  id: string;
  date: string;
  assignments?: Record<string, { user_id: string; first_name?: string; last_name?: string; confirmed?: string | null }[]>;
}

/**
 * Absences déclarées + une absence d'un jour par affectation refusée.
 *
 * Une absence déclarée qui couvre déjà la date rend le refus redondant : il n'est
 * pas dupliqué. Le motif d'une absence synthétique est vide — un refus n'en a pas.
 */
export function absencesEffectives(
  absences: AbsenceWithMember[],
  services: ServiceAvecConfirmations[],
): AbsenceWithMember[] {
  const couvert = (userId: string, date: string) =>
    absences.some(a => String(a.user_id) === userId && a.date_start <= date && a.date_end >= date);

  const vus = new Set<string>();
  const refus: AbsenceWithMember[] = [];
  for (const s of services) {
    for (const personnes of Object.values(s.assignments ?? {})) {
      for (const p of personnes) {
        if (p.confirmed !== '0') continue;
        const userId = String(p.user_id);
        const cle = `${userId}:${s.date}`;
        if (vus.has(cle) || couvert(userId, s.date)) continue;
        vus.add(cle);
        refus.push({
          id: `refus-${s.id}-${userId}`,
          user_id: userId,
          first_name: p.first_name ?? '',
          last_name: p.last_name ?? '',
          date_start: s.date,
          date_end: s.date,
          start_moment: 'am',
          end_moment: 'pm',
          type: TYPE_REFUS,
          reason: null,
          group_id: null,
          created_at: '',
        });
      }
    }
  }
  return refus.length ? [...absences, ...refus] : absences;
}

/** Une affectation du membre, telle que `GET /planning/my` la renvoie. */
export interface MonService {
  sunday_id: string;
  date: string;
  role: string;
}

/** Les services du membre que la période `[debut, fin]` recouvre, bornes incluses, triés. */
export function servicesCouverts<T extends MonService>(mesServices: T[], debut: string, fin: string): T[] {
  if (!debut || !fin || fin < debut) return [];
  return mesServices
    .filter(s => s.date >= debut && s.date <= fin)
    .sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * Message d'erreur d'une période saisie, ou `null` si elle est acceptable.
 * Une absence se déclare pour l'avenir : aujourd'hui compte encore.
 */
export function erreurPeriode(debut: string, fin: string, aujourdhui: string): string | null {
  if (!debut) return 'Indiquez la date de début.';
  if (!fin) return 'Indiquez la date de fin.';
  if (fin < debut) return 'La date de fin ne peut pas précéder la date de début.';
  if (fin < aujourdhui) return 'Cette période est déjà passée.';
  return null;
}
