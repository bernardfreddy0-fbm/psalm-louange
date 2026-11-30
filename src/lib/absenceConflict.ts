/**
 * Conflits d'une absence avec les cultes.
 *
 * Séparation nette : la RÉCUPÉRATION des dimanches et des affectations vit dans l'API ;
 * ICI, on ne fait que RAISONNER sur des données déjà chargées. Cela rend la règle —
 * « un conflit grave = un dimanche où le membre est programmé pour servir » — testable
 * sans réseau, et réutilisable pour plusieurs périodes d'un coup.
 */

import { coveredDates, type AbsenceSpan } from './absenceModel';

/** Un dimanche de culte, tel que renvoyé par GET /absences/conflicts. */
export interface CulteSunday {
  sunday_id: number;
  date: string;
  label?: string | null;
  /** Le membre est-il programmé (a-t-il une affectation) ce dimanche ? */
  assigned: boolean;
  poles?: string[];
}

export interface Conflict {
  sunday_id: number;
  date: string;
  label?: string | null;
  /** true = programmé pour servir (grave) ; false = simple dimanche de culte couvert. */
  serving: boolean;
  poles: string[];
}

/**
 * Croise les jours couverts par une (ou plusieurs) période(s) avec les dimanches de
 * culte. Retourne un conflit par dimanche couvert, en distinguant « programmé pour
 * servir » du simple recouvrement — l'appelant décide de la gravité de l'alerte.
 */
export function findConflicts(spans: AbsenceSpan[], sundays: CulteSunday[]): Conflict[] {
  const jours = new Set<string>();
  for (const s of spans) for (const d of coveredDates(s)) jours.add(d);

  return sundays
    .filter(s => jours.has(s.date))
    .map(s => ({
      sunday_id: s.sunday_id,
      date: s.date,
      label: s.label,
      serving: !!s.assigned,
      poles: s.poles ?? [],
    }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

/** Y a-t-il au moins un dimanche où le membre est programmé pour servir ? */
export function hasServingConflict(conflicts: Conflict[]): boolean {
  return conflicts.some(c => c.serving);
}
