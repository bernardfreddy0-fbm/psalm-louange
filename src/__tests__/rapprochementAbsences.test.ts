import { describe, it, expect } from 'vitest';
import {
  rapprocherAbsences, posteDecouvert,
  type PostePlanning, type MembreRapprochable, type ServiceRapprochable, type AbsenceRapprochable,
} from '../lib/rapprochementAbsences';

/**
 * Ce que ces tests verrouillent : le panneau « Absences à venir » de la gestion du
 * planning doit dire la même chose que le kanban (même règle d'absence), ne
 * montrer que le périmètre de l'utilisateur, et ne jamais exposer le motif.
 */

const POSTES: PostePlanning[] = [
  { key: 'dirigeant', label: 'Dirigeant', roles: ['conducteur_louange', 'pasteur'] },
  { key: 'choriste', label: 'Choristes', roles: ['choriste'] },
  { key: 'sonorisation', label: 'Sonorisation', roles: ['sonorisateur'] },
];

const M = (id: string, first: string, last: string, role: string): MembreRapprochable =>
  ({ id, first_name: first, last_name: last, role });

const MEMBRES = [
  M('1', 'Anne', 'Martin', 'conducteur_louange'),
  M('2', 'Bruno', 'Petit', 'choriste'),
  M('3', 'Chloé', 'Durand', 'choriste, sonorisateur'),
  M('4', 'David', 'Roux', 'sonorisateur'),
  M('5', 'Emma', 'Blanc', ''), // aucun rôle de planning
];

const AUJ = '2026-11-01';

describe('rapprocherAbsences — postes à remplacer', () => {
  it('signale un membre programmé qui a déclaré une absence ce jour-là', () => {
    const services: ServiceRapprochable[] = [
      { id: 's1', date: '2026-11-08', dirigeant_id: '1', assignments: { choriste: [{ user_id: '2' }] } },
    ];
    const absences: AbsenceRapprochable[] = [
      { user_id: '2', date_start: '2026-11-07', date_end: '2026-11-09', type: 'vacances' },
    ];
    const r = rapprocherAbsences({ services, membres: MEMBRES, absences, postes: POSTES, aujourdhui: AUJ });
    expect(r.aRemplacer).toEqual([{
      serviceId: 's1', date: '2026-11-08', label: null, posteKey: 'choriste', posteLabel: 'Choristes',
      userId: '2', nom: 'Bruno Petit', type: 'vacances',
    }]);
  });

  it('couvre le dirigeant, et ne le compte qu\'une fois s\'il figure aussi dans assignments', () => {
    const services: ServiceRapprochable[] = [
      { id: 's1', date: '2026-11-08', dirigeant_id: '1', assignments: { dirigeant: [{ user_id: '1' }] } },
    ];
    const absences = [{ user_id: '1', date_start: '2026-11-08', date_end: '2026-11-08', type: 'maladie' }];
    const r = rapprocherAbsences({ services, membres: MEMBRES, absences, postes: POSTES, aujourdhui: AUJ });
    expect(r.aRemplacer).toHaveLength(1);
    expect(r.aRemplacer[0]).toMatchObject({ posteKey: 'dirigeant', posteLabel: 'Dirigeant', nom: 'Anne Martin' });
  });

  it('témoin : un membre programmé SANS absence ce jour-là n\'est pas signalé', () => {
    const services: ServiceRapprochable[] = [
      { id: 's1', date: '2026-11-08', assignments: { choriste: [{ user_id: '2' }] } },
    ];
    // Absence le dimanche suivant, pas celui-ci.
    const absences = [{ user_id: '2', date_start: '2026-11-15', date_end: '2026-11-15', type: 'vacances' }];
    const r = rapprocherAbsences({ services, membres: MEMBRES, absences, postes: POSTES, aujourdhui: AUJ });
    expect(r.aRemplacer).toEqual([]);
    expect(r.parService.map(s => s.serviceId)).toEqual([]); // s1 n'a aucun absent
  });

  it('les bornes d\'une absence sont incluses', () => {
    const services: ServiceRapprochable[] = [
      { id: 'debut', date: '2026-11-08', assignments: { choriste: [{ user_id: '2' }] } },
      { id: 'fin', date: '2026-11-15', assignments: { choriste: [{ user_id: '2' }] } },
      { id: 'apres', date: '2026-11-22', assignments: { choriste: [{ user_id: '2' }] } },
    ];
    const absences = [{ user_id: '2', date_start: '2026-11-08', date_end: '2026-11-15', type: 'vacances' }];
    const r = rapprocherAbsences({ services, membres: MEMBRES, absences, postes: POSTES, aujourdhui: AUJ });
    expect(r.aRemplacer.map(p => p.serviceId)).toEqual(['debut', 'fin']);
  });

  it('ignore un membre hors périmètre, même programmé et absent', () => {
    const services: ServiceRapprochable[] = [
      { id: 's1', date: '2026-11-08', assignments: { choriste: [{ user_id: '99' }] } },
    ];
    const absences = [{ user_id: '99', date_start: '2026-11-08', date_end: '2026-11-08', type: 'vacances' }];
    const r = rapprocherAbsences({ services, membres: MEMBRES, absences, postes: POSTES, aujourdhui: AUJ });
    expect(r.aRemplacer).toEqual([]);
    expect(r.parService).toEqual([]);
  });

  it('un type manquant retombe sur « autre »', () => {
    const services: ServiceRapprochable[] = [
      { id: 's1', date: '2026-11-08', assignments: { choriste: [{ user_id: '2' }] } },
    ];
    const absences = [{ user_id: '2', date_start: '2026-11-08', date_end: '2026-11-08', type: null }];
    const r = rapprocherAbsences({ services, membres: MEMBRES, absences, postes: POSTES, aujourdhui: AUJ });
    expect(r.aRemplacer[0].type).toBe('autre');
  });
});

describe('rapprocherAbsences — absences par service', () => {
  const services: ServiceRapprochable[] = [
    { id: 's1', date: '2026-11-08', label: 'Culte' },
  ];

  it('regroupe les absents par poste, avec l\'effectif du poste', () => {
    const absences = [
      { user_id: '3', date_start: '2026-11-01', date_end: '2026-11-30', type: 'deplacement' },
      { user_id: '4', date_start: '2026-11-08', date_end: '2026-11-08', type: 'formation' },
    ];
    const r = rapprocherAbsences({ services, membres: MEMBRES, absences, postes: POSTES, aujourdhui: AUJ });
    expect(r.parService).toHaveLength(1);
    const s = r.parService[0];
    expect(s).toMatchObject({ serviceId: 's1', label: 'Culte', nbAbsents: 2 });
    // Chloé est choriste ET sonorisatrice : elle apparaît sous les deux postes,
    // mais ne compte qu'une fois dans nbAbsents.
    expect(s.postes.map(p => [p.posteKey, p.effectif, p.absents.map(a => a.nom)])).toEqual([
      ['choriste', 2, ['Chloé Durand']],
      ['sonorisation', 2, ['Chloé Durand', 'David Roux']],
    ]);
    expect(posteDecouvert(s.postes[0])).toBe(false);
    expect(posteDecouvert(s.postes[1])).toBe(true); // 2 absents sur 2 sonorisateurs
  });

  it('n\'affiche pas un absent qui ne tient aucun poste du planning', () => {
    const absences = [{ user_id: '5', date_start: '2026-11-08', date_end: '2026-11-08', type: 'vacances' }];
    const r = rapprocherAbsences({ services, membres: MEMBRES, absences, postes: POSTES, aujourdhui: AUJ });
    expect(r.parService).toEqual([]);
  });

  it('n\'expose jamais le motif de l\'absence', () => {
    const absences = [{ user_id: '2', date_start: '2026-11-08', date_end: '2026-11-08', type: 'maladie', reason: 'secret médical' }];
    const r = rapprocherAbsences({ services, membres: MEMBRES, absences, postes: POSTES, aujourdhui: AUJ });
    expect(JSON.stringify(r)).not.toContain('secret');
    expect(r.parService[0].postes[0].absents[0].type).toBe('maladie'); // témoin : l'absence est bien vue
  });
});

describe('rapprocherAbsences — horizon', () => {
  const absences = [{ user_id: '2', date_start: '2026-01-01', date_end: '2027-12-31', type: 'autre' }];
  const svc = (id: string, date: string): ServiceRapprochable => ({ id, date, assignments: { choriste: [{ user_id: '2' }] } });

  it('va d\'aujourd\'hui inclus à huit semaines incluses, et trie par date', () => {
    const services = [
      svc('hier', '2026-10-31'),
      svc('dans8sem', '2026-12-27'),
      svc('aujourdhui', '2026-11-01'),
      svc('trop-loin', '2027-01-03'),
    ];
    const r = rapprocherAbsences({ services, membres: MEMBRES, absences, postes: POSTES, aujourdhui: AUJ });
    expect(r.aRemplacer.map(p => p.serviceId)).toEqual(['aujourdhui', 'dans8sem']);
    expect(r.parService.map(p => p.serviceId)).toEqual(['aujourdhui', 'dans8sem']);
  });

  it('franchit le changement d\'année', () => {
    const services = [svc('janvier', '2027-01-03')];
    const r = rapprocherAbsences({ services, membres: MEMBRES, absences, postes: POSTES, aujourdhui: '2026-12-20' });
    expect(r.aRemplacer.map(p => p.serviceId)).toEqual(['janvier']);
  });

  it('accepte un horizon explicite', () => {
    const services = [svc('dans8sem', '2026-12-27')];
    const r = rapprocherAbsences({ services, membres: MEMBRES, absences, postes: POSTES, aujourdhui: AUJ, horizonJours: 14 });
    expect(r.aRemplacer).toEqual([]);
  });
});
