/**
 * « Ajouter à mon agenda » — les services d'un membre au format iCalendar (.ics).
 *
 * Le constat (docs/passation/09, §4) : ce qui vit sur la plateforme, c'est ce que
 * le membre fait de lui-même ; ce qui meurt, c'est ce qui exige qu'il revienne au
 * bon moment. Un membre vit dans son agenda, pas dans Psalm. Lui donner ses
 * services là où il regarde déjà coûte un fichier.
 *
 * Choix :
 *   - UID STABLE par affectation (`service-<id>-<rôle>@psalm.a-e-f.fr`) : réimporter
 *     le fichier met à jour les événements au lieu de les dupliquer — dans les
 *     agendas qui honorent l'UID (Apple, Outlook ; Google à l'import l'ignore
 *     parfois, d'où la note dans l'écran) ;
 *   - JOURNÉE ENTIÈRE quand l'heure n'est pas connue — `GET /planning/my` ne la
 *     renvoie pas toujours —, horaire en heure de Paris quand elle l'est ;
 *   - un RAPPEL la veille à 18 h (journée entière) ou 24 h avant (horaire) ;
 *   - ni services passés, ni services déclinés (« Je ne peux plus ») : le fichier
 *     dit où le membre est attendu, pas où il l'a été.
 *
 * Logique PURE : renvoie une chaîne. Le téléchargement est fait par l'appelant.
 */

import { dayOrdinal } from './absenceModel';
import { esc, fold, icsDate } from './absenceIcs';

export interface IcsService {
  sunday_id: string;
  date: string;
  role: string;
  instrument?: string | null;
  confirmed?: string | null;
  /** Champs que l'API peut renvoyer ; absents, on retombe sur la journée entière. */
  start_time?: string | null;
  label?: string | null;
}

/** Durée supposée d'un service horaire, faute de mieux côté API. */
export const DUREE_SERVICE_MIN = 120;

const URL_PLANNING = 'https://psalm.a-e-f.fr/mon-planning';

/** Bloc VTIMEZONE minimal d'Europe/Paris (heure d'été : dernier dimanche de mars → d'octobre). */
const VTIMEZONE_PARIS = [
  'BEGIN:VTIMEZONE',
  'TZID:Europe/Paris',
  'BEGIN:DAYLIGHT',
  'TZOFFSETFROM:+0100',
  'TZOFFSETTO:+0200',
  'TZNAME:CEST',
  'DTSTART:19700329T020000',
  'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU',
  'END:DAYLIGHT',
  'BEGIN:STANDARD',
  'TZOFFSETFROM:+0200',
  'TZOFFSETTO:+0100',
  'TZNAME:CET',
  'DTSTART:19701025T030000',
  'RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU',
  'END:STANDARD',
  'END:VTIMEZONE',
];

const HEURE = /^(\d{1,2}):(\d{2})/;

/** « 10:00 » → minutes depuis minuit, ou `null` si l'heure est absente ou illisible. */
export function minutesDepuisMinuit(heure: string | null | undefined): number | null {
  const m = heure ? HEURE.exec(heure) : null;
  if (!m) return null;
  const h = Number(m[1]), mn = Number(m[2]);
  return h < 24 && mn < 60 ? h * 60 + mn : null;
}

/** Date + minutes (éventuellement au-delà de minuit) → `YYYYMMDDTHHMMSS` local. */
function horodatage(date: string, minutes: number): string {
  const jour = dayOrdinal(date) + Math.floor(minutes / 1440);
  const m = minutes % 1440;
  const cle = new Date(jour * 86400000).toISOString().slice(0, 10);
  const hh = String(Math.floor(m / 60)).padStart(2, '0');
  const mm = String(m % 60).padStart(2, '0');
  return `${icsDate(cle)}T${hh}${mm}00`;
}

/** « Guitare élec. » → « guitare-elec » : un UID n'a besoin que d'être stable et sûr. */
function slug(texte: string): string {
  return texte.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'service';
}

/** Ce que l'agenda affiche comme titre. */
export function titreService(s: IcsService): string {
  const poste = s.instrument ? `${s.role} (${s.instrument})` : s.role;
  const nom = s.label?.trim();
  return nom ? `${nom} — ${poste}` : `Louange AEF — ${poste}`;
}

/** Les services à mettre dans le fichier : à venir, non déclinés, triés. */
export function servicesPourAgenda<T extends IcsService>(services: T[], aujourdhui: string): T[] {
  return services
    .filter(s => s.date >= aujourdhui && s.confirmed !== '0')
    .sort((a, b) => a.date.localeCompare(b.date));
}

export function buildServicesIcs(services: IcsService[], stamp: string): string {
  const evenements: string[] = [];
  let horaire = false;

  for (const s of services) {
    const debut = minutesDepuisMinuit(s.start_time);
    evenements.push('BEGIN:VEVENT');
    evenements.push(`UID:service-${s.sunday_id}-${slug(s.role)}@psalm.a-e-f.fr`);
    evenements.push(`DTSTAMP:${stamp}`);
    if (debut === null) {
      const lendemain = new Date((dayOrdinal(s.date) + 1) * 86400000).toISOString().slice(0, 10);
      evenements.push(`DTSTART;VALUE=DATE:${icsDate(s.date)}`);
      evenements.push(`DTEND;VALUE=DATE:${icsDate(lendemain)}`);
    } else {
      horaire = true;
      evenements.push(`DTSTART;TZID=Europe/Paris:${horodatage(s.date, debut)}`);
      evenements.push(`DTEND;TZID=Europe/Paris:${horodatage(s.date, debut + DUREE_SERVICE_MIN)}`);
    }
    evenements.push(fold(`SUMMARY:${esc(titreService(s))}`));
    evenements.push(fold(`DESCRIPTION:${esc(`Programmé dans Psalm. Confirmer ou se désister : ${URL_PLANNING}`)}`));
    evenements.push(`URL:${URL_PLANNING}`);
    evenements.push('BEGIN:VALARM');
    evenements.push('ACTION:DISPLAY');
    evenements.push(fold(`DESCRIPTION:${esc(titreService(s))}`));
    // Journée entière : le début est minuit, donc -6 h = la veille à 18 h.
    evenements.push(debut === null ? 'TRIGGER:-PT6H' : 'TRIGGER:-P1D');
    evenements.push('END:VALARM');
    evenements.push('END:VEVENT');
  }

  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//AEF Psalm//Mes services//FR',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:Mes services — Louange AEF',
    ...(horaire ? VTIMEZONE_PARIS : []),
    ...evenements,
    'END:VCALENDAR',
  ].join('\r\n');
}
