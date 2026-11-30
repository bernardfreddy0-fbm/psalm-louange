import { describe, it, expect } from 'vitest';
import { suggererRemplacants, remplacer, personnesDuService, type ServiceCandidat } from '../lib/remplacants';

/**
 * Ce que ces tests verrouillent : un remplaçant suggéré tient le poste, n'est ni
 * absent ni déjà occupé ce jour-là, et l'ordre est « jamais programmé, puis le
 * dernier service le plus ancien ». Remplacer ne touche qu'à la place de l'absent.
 */

const POSTES = [
  { key: 'dirigeant', label: 'Dirigeant', roles: ['conducteur_louange'] },
  { key: 'piano', label: 'Piano', roles: ['pianiste'] },
];
const M = (id: string, first: string, role: string) => ({ id, first_name: first, last_name: 'X', role });
const MEMBRES = [
  M('1', 'Absent', 'pianiste'),       // à remplacer
  M('2', 'Recent', 'pianiste'),       // a servi le 1er nov.
  M('3', 'Ancien', 'pianiste'),       // a servi le 4 oct.
  M('4', 'Jamais', 'pianiste'),       // n'a jamais servi
  M('5', 'Malade', 'pianiste'),       // absent le 8
  M('6', 'Occupe', 'pianiste, choriste'), // déjà choriste le 8
  M('7', 'Chanteur', 'choriste'),     // ne tient pas le piano
  M('8', 'Ailleurs', 'pianiste'),     // sert un autre service le 8
];
const SERVICES: ServiceCandidat[] = [
  { id: 'oct', date: '2026-10-04', assignments: { piano: [{ user_id: '3' }] } },
  { id: 'nov1', date: '2026-11-01', assignments: { piano: [{ user_id: '2' }] } },
  { id: 'cible', date: '2026-11-08', assignments: { piano: [{ user_id: '1' }], choriste: [{ user_id: '6' }] } },
  { id: 'soir', date: '2026-11-08', assignments: { piano: [{ user_id: '8' }] } },
  // Après la cible : ne compte pas comme « dernier service ».
  { id: 'dec', date: '2026-12-06', assignments: { piano: [{ user_id: '4' }] } },
];
const ABSENCES = [
  { user_id: '1', date_start: '2026-11-08', date_end: '2026-11-08' },
  { user_id: '5', date_start: '2026-11-01', date_end: '2026-11-30' },
];

describe('suggererRemplacants', () => {
  const r = () => suggererRemplacants({
    serviceId: 'cible', posteKey: 'piano', services: SERVICES, membres: MEMBRES, absences: ABSENCES, postes: POSTES,
  });

  it('écarte l\'absent, les absents du jour, les occupés et ceux qui ne tiennent pas le poste', () => {
    const ids = r().map(c => c.userId);
    for (const exclu of ['1', '5', '6', '7', '8']) expect(ids).not.toContain(exclu);
  });

  it('ordre : jamais programmé (avant la date), puis le dernier service le plus ancien', () => {
    expect(r()).toEqual([
      { userId: '4', nom: 'Jamais X', dernierService: null },
      { userId: '3', nom: 'Ancien X', dernierService: '2026-10-04' },
      { userId: '2', nom: 'Recent X', dernierService: '2026-11-01' },
    ]);
  });

  it('respecte le maximum demandé', () => {
    expect(suggererRemplacants({
      serviceId: 'cible', posteKey: 'piano', services: SERVICES, membres: MEMBRES, absences: ABSENCES, postes: POSTES, max: 1,
    })).toHaveLength(1);
  });

  it('témoin : sans absences ni conflits, tous les pianistes libres sont candidats', () => {
    const tous = suggererRemplacants({
      serviceId: 'oct', posteKey: 'piano', services: SERVICES, membres: MEMBRES, absences: [], postes: POSTES, max: 10,
    });
    // Le 4 oct., seul « Ancien » (3) sert : tous les autres pianistes sont libres.
    expect(tous.map(c => c.userId).sort()).toEqual(['1', '2', '4', '5', '6', '8']);
  });

  it('renvoie une liste vide pour un service ou un poste inconnu', () => {
    expect(suggererRemplacants({ serviceId: '?', posteKey: 'piano', services: SERVICES, membres: MEMBRES, absences: [], postes: POSTES })).toEqual([]);
    expect(suggererRemplacants({ serviceId: 'cible', posteKey: '?', services: SERVICES, membres: MEMBRES, absences: [], postes: POSTES })).toEqual([]);
  });
});

describe('remplacer', () => {
  const base = { dirigeant_id: '9', note: 'n', poles: { piano: ['1', '2'], choriste: ['6'] } };

  it('prend la place de l\'absent, sans toucher au reste', () => {
    expect(remplacer(base, 'piano', '1', '4')).toEqual({
      dirigeant_id: '9', note: 'n', poles: { piano: ['4', '2'], choriste: ['6'] },
    });
    expect(base.poles.piano).toEqual(['1', '2']); // pas de mutation
  });

  it('remplace le dirigeant seulement s\'il s\'agit bien de l\'absent', () => {
    expect(remplacer(base, 'dirigeant', '9', '3').dirigeant_id).toBe('3');
    expect(remplacer(base, 'dirigeant', '1', '3').dirigeant_id).toBe('9');
  });
});

describe('personnesDuService', () => {
  it('inclut le dirigeant et tous les pôles', () => {
    expect([...personnesDuService({ id: 's', date: 'd', dirigeant_id: '9', assignments: { a: [{ user_id: '1' }], b: [{ user_id: '2' }] } })].sort())
      .toEqual(['1', '2', '9']);
  });
});
