import { describe, it, expect } from 'vitest';
import {
  buildServicesIcs, servicesPourAgenda, titreService, minutesDepuisMinuit, type IcsService,
} from '../lib/servicesIcs';

/**
 * Ce que ces tests verrouillent : le fichier d'agenda d'un membre ne contient que
 * ses services à venir et non déclinés, avec un UID stable (réimporter met à jour
 * au lieu de dupliquer), et des dates conformes à la RFC 5545.
 */

const STAMP = '20261102T090000Z';
const S = (o: Partial<IcsService> & { sunday_id: string; date: string }): IcsService =>
  ({ role: 'Piano', confirmed: null, ...o });

const evenements = (ics: string) => ics.split('BEGIN:VEVENT').slice(1);

describe('servicesPourAgenda', () => {
  it('garde l\'avenir (aujourd\'hui compris), écarte le passé et les déclinés, trie', () => {
    const r = servicesPourAgenda([
      S({ sunday_id: 'c', date: '2026-11-22' }),
      S({ sunday_id: 'passe', date: '2026-11-01' }),
      S({ sunday_id: 'a', date: '2026-11-02' }),
      S({ sunday_id: 'decline', date: '2026-11-15', confirmed: '0' }),
      S({ sunday_id: 'b', date: '2026-11-08', confirmed: '1' }),
    ], '2026-11-02');
    expect(r.map(s => s.sunday_id)).toEqual(['a', 'b', 'c']);
  });
});

describe('buildServicesIcs', () => {
  it('journée entière sans heure : DTEND exclusif, rappel la veille à 18 h', () => {
    const ics = buildServicesIcs([S({ sunday_id: '301', date: '2026-11-08' })], STAMP);
    const [ev] = evenements(ics);
    expect(ev).toContain('DTSTART;VALUE=DATE:20261108');
    expect(ev).toContain('DTEND;VALUE=DATE:20261109');
    expect(ev).toContain('TRIGGER:-PT6H');
    expect(ics).not.toContain('VTIMEZONE'); // inutile sans événement horaire
  });

  it('avec une heure : horaire de Paris, deux heures, VTIMEZONE fourni', () => {
    const ics = buildServicesIcs([S({ sunday_id: '301', date: '2026-11-08', start_time: '10:00' })], STAMP);
    const [ev] = evenements(ics);
    expect(ev).toContain('DTSTART;TZID=Europe/Paris:20261108T100000');
    expect(ev).toContain('DTEND;TZID=Europe/Paris:20261108T120000');
    expect(ev).toContain('TRIGGER:-P1D');
    expect(ics).toContain('BEGIN:VTIMEZONE');
    expect(ics).toContain('TZID:Europe/Paris');
  });

  it('un service tardif qui finit après minuit change bien de jour', () => {
    const ics = buildServicesIcs([S({ sunday_id: '9', date: '2026-12-31', start_time: '23:00' })], STAMP);
    expect(ics).toContain('DTEND;TZID=Europe/Paris:20270101T010000');
  });

  it('UID stable par service et par poste, sans accent ni espace', () => {
    const a = buildServicesIcs([S({ sunday_id: '301', date: '2026-11-08', role: 'Guitare élec.' })], STAMP);
    const b = buildServicesIcs([S({ sunday_id: '301', date: '2026-11-08', role: 'Guitare élec.' })], '20270101T000000Z');
    const uid = (ics: string) => /UID:(.+)/.exec(ics)![1].trim();
    expect(uid(a)).toBe('service-301-guitare-elec@psalm.a-e-f.fr');
    expect(uid(b)).toBe(uid(a));
  });

  it('échappe le texte et pointe vers Mon planning', () => {
    const ics = buildServicesIcs([S({ sunday_id: '1', date: '2026-11-08', label: 'Culte, louange; prière' })], STAMP);
    expect(ics).toContain('SUMMARY:Culte\\, louange\\; prière — Piano');
    expect(ics).toContain('URL:https://psalm.a-e-f.fr/mon-planning');
  });

  it('lignes CRLF, enveloppe VCALENDAR, une VEVENT par service', () => {
    const ics = buildServicesIcs([
      S({ sunday_id: '1', date: '2026-11-08' }), S({ sunday_id: '2', date: '2026-11-15' }),
    ], STAMP);
    expect(ics.startsWith('BEGIN:VCALENDAR\r\n')).toBe(true);
    expect(ics.endsWith('END:VCALENDAR')).toBe(true);
    expect(evenements(ics)).toHaveLength(2);
    expect(ics).not.toMatch(/[^\r]\n/);
  });
});

describe('titreService / minutesDepuisMinuit', () => {
  it('titre : nom du service s\'il existe, instrument entre parenthèses', () => {
    expect(titreService(S({ sunday_id: '1', date: '2026-11-08' }))).toBe('Louange AEF — Piano');
    expect(titreService(S({ sunday_id: '1', date: '2026-11-08', role: 'Musicien', instrument: 'Basse', label: 'Veillée' })))
      .toBe('Veillée — Musicien (Basse)');
  });
  it('heure : lit HH:MM, refuse l\'absurde', () => {
    expect(minutesDepuisMinuit('10:00')).toBe(600);
    expect(minutesDepuisMinuit('9:30:00')).toBe(570);
    expect(minutesDepuisMinuit('25:00')).toBeNull();
    expect(minutesDepuisMinuit(null)).toBeNull();
  });
});
