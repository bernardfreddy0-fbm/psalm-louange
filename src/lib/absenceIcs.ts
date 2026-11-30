/**
 * Export iCalendar (.ics) des absences.
 *
 * Objectif : qu'un membre ou un responsable puisse importer les absences dans Google
 * Agenda ou Apple Calendrier. On émet des événements « journée entière » (VALUE=DATE),
 * dont la borne DTEND est EXCLUSIVE selon la norme iCal — d'où le +1 jour. Les
 * demi-journées ne sont pas exprimables en journée-entière : on l'indique dans le
 * résumé plutôt que de mentir sur les horaires.
 *
 * Logique PURE : renvoie une chaîne. Le téléchargement est fait par l'appelant.
 */

import { dayOrdinal, halfDayCount, type AbsenceSpan } from './absenceModel';
import { absenceType } from './absenceTypes';

export interface IcsAbsence extends AbsenceSpan {
  id: string;
  type?: string | null;
  reason?: string | null;
  first_name?: string;
  last_name?: string;
}

export function icsDate(date: string): string {
  return date.replace(/-/g, '');
}

/** Échappe les caractères spéciaux iCal (virgule, point-virgule, antislash, saut de ligne). */
export function esc(s: string): string {
  return s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
}

export function fold(line: string): string {
  // RFC 5545 : lignes ≤ 75 octets, repli avec espace en tête de continuation.
  if (line.length <= 75) return line;
  const parts: string[] = [];
  let rest = line;
  parts.push(rest.slice(0, 75));
  rest = rest.slice(75);
  while (rest.length > 0) { parts.push(' ' + rest.slice(0, 74)); rest = rest.slice(74); }
  return parts.join('\r\n');
}

export function buildIcs(absences: IcsAbsence[], stamp = '20260101T000000Z'): string {
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//AEF Psalm//Absences//FR',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
  ];

  for (const a of absences) {
    const t = absenceType(a.type);
    const who = `${a.first_name ?? ''} ${a.last_name ?? ''}`.trim();
    const demi = halfDayCount(a) % 2 === 1 ? ' (½ j.)' : '';
    const summary = `${t.label}${demi}${who ? ' — ' + who : ''}`;
    // DTEND exclusif : lendemain du dernier jour couvert.
    const endExclusive = new Date((dayOrdinal(a.date_end) + 1) * 86400000).toISOString().slice(0, 10);

    lines.push('BEGIN:VEVENT');
    lines.push(`UID:absence-${a.id}@psalm.a-e-f.fr`);
    lines.push(`DTSTAMP:${stamp}`);
    lines.push(`DTSTART;VALUE=DATE:${icsDate(a.date_start)}`);
    lines.push(`DTEND;VALUE=DATE:${icsDate(endExclusive)}`);
    lines.push(fold(`SUMMARY:${esc(summary)}`));
    if (a.reason) lines.push(fold(`DESCRIPTION:${esc(a.reason)}`));
    lines.push('END:VEVENT');
  }

  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}
