/**
 * Modèle temporel d'une absence, avec demi-journées.
 *
 * Une absence occupe des « créneaux » d'une demi-journée. Chaque jour = 2 créneaux
 * (matin = 0, après-midi = 1). Ramener début et fin à un index de créneau entier rend
 * la durée et le chevauchement calculables par simple arithmétique — au lieu de jongler
 * avec des cas particuliers matin/après-midi disséminés dans l'affichage.
 *
 * Logique PURE, testée. Convention de dates : chaînes ISO « YYYY-MM-DD ».
 */

export type Moment = 'am' | 'pm';

export interface AbsenceSpan {
  date_start: string;
  date_end: string;
  start_moment?: Moment | string | null;
  end_moment?: Moment | string | null;
}

/** Jours écoulés depuis l'époque pour une date « YYYY-MM-DD » (UTC, insensible au fuseau). */
export function dayOrdinal(date: string): number {
  const [y, m, d] = date.split('-').map(Number);
  return Math.floor(Date.UTC(y, m - 1, d) / 86400000);
}

function mom(v: unknown, fallback: Moment): Moment {
  return v === 'am' || v === 'pm' ? v : fallback;
}

/** Index du créneau de DÉBUT (matin d'un jour = 2·jour, après-midi = +1). */
export function startSlot(a: AbsenceSpan): number {
  return dayOrdinal(a.date_start) * 2 + (mom(a.start_moment, 'am') === 'pm' ? 1 : 0);
}

/** Index du créneau de FIN (inclus). */
export function endSlot(a: AbsenceSpan): number {
  return dayOrdinal(a.date_end) * 2 + (mom(a.end_moment, 'pm') === 'pm' ? 1 : 0);
}

/** Nombre de demi-journées couvertes (jamais < 1, même sur donnée incohérente). */
export function halfDayCount(a: AbsenceSpan): number {
  return Math.max(1, endSlot(a) - startSlot(a) + 1);
}

/**
 * Deux absences se chevauchent-elles, créneaux compris ?
 * « Matinée du 3 » et « après-midi du 3 » ne se chevauchent PAS — c'est tout
 * l'intérêt des demi-journées : deux personnes… ou la même sur deux moments distincts.
 */
export function absencesOverlap(a: AbsenceSpan, b: AbsenceSpan): boolean {
  return startSlot(a) <= endSlot(b) && startSlot(b) <= endSlot(a);
}

/** Durée lisible : « ½ journée », « 1 jour », « 3,5 jours ». */
export function formatDuration(a: AbsenceSpan): string {
  const halves = halfDayCount(a);
  if (halves === 1) return '½ journée';
  const days = halves / 2;
  const txt = Number.isInteger(days) ? String(days) : days.toFixed(1).replace('.', ',');
  return `${txt} jour${days >= 2 ? 's' : ''}`;
}

/** Les dates couvertes (une par jour, bornes incluses) — pour l'occupation calendaire. */
export function coveredDates(a: AbsenceSpan): string[] {
  const out: string[] = [];
  const s = dayOrdinal(a.date_start);
  const e = dayOrdinal(a.date_end);
  for (let d = s; d <= e; d++) {
    out.push(new Date(d * 86400000).toISOString().slice(0, 10));
  }
  return out;
}
