import { describe, it, expect } from 'vitest';
import { absencesEffectives, servicesCouverts, erreurPeriode, TYPE_REFUS } from '../lib/presence';
import { getAbsentMemberIds, type AbsenceWithMember } from '../lib/api';

/**
 * Ce que ces tests verrouillent : un « Je ne peux plus » sur une affectation doit
 * être vu par le planning comme une absence ce jour-là — c'est le défaut que
 * corrige la fusion des modules de présence (docs/passation/11-presence.md).
 */

const abs = (user_id: string, date_start: string, date_end: string): AbsenceWithMember => ({
  id: `a-${user_id}-${date_start}`, user_id, first_name: '', last_name: '',
  date_start, date_end, type: 'vacances', start_moment: 'am', end_moment: 'pm',
  reason: 'privé', group_id: null, created_at: '',
});

describe('absencesEffectives', () => {
  const services = [
    { id: '301', date: '2026-11-08', assignments: {
      piano: [{ user_id: '12', first_name: 'Bruno', last_name: 'Nkosi', confirmed: '0' }],
      choriste: [
        { user_id: '13', first_name: 'Chloé', last_name: 'Durand', confirmed: '1' },
        { user_id: '14', first_name: 'David', last_name: 'Roux', confirmed: null },
      ],
    } },
  ];

  it('un refus devient une absence d\'un jour, que getAbsentMemberIds voit', () => {
    const r = absencesEffectives([], services);
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({
      user_id: '12', first_name: 'Bruno', date_start: '2026-11-08', date_end: '2026-11-08', type: TYPE_REFUS, reason: null,
    });
    // C'est la règle que la génération et le kanban appliquent.
    expect([...getAbsentMemberIds(r, '2026-11-08')]).toEqual(['12']);
  });

  it('témoin : confirmé et sans réponse ne deviennent pas des absences', () => {
    const ids = getAbsentMemberIds(absencesEffectives([], services), '2026-11-08');
    expect(ids.has('13')).toBe(false);
    expect(ids.has('14')).toBe(false);
  });

  it('conserve les absences déclarées, et ne double pas un refus déjà couvert', () => {
    const declarees = [abs('12', '2026-11-07', '2026-11-09'), abs('99', '2026-12-01', '2026-12-02')];
    const r = absencesEffectives(declarees, services);
    expect(r).toEqual(declarees);
  });

  it('un même membre refusant deux services le même jour ne compte qu\'une fois', () => {
    const r = absencesEffectives([], [
      ...services,
      { id: '302', date: '2026-11-08', assignments: { piano: [{ user_id: '12', confirmed: '0' }] } },
    ]);
    expect(r.filter(a => a.user_id === '12')).toHaveLength(1);
  });

  it('renvoie la liste d\'origine quand il n\'y a aucun refus', () => {
    const declarees = [abs('1', '2026-11-01', '2026-11-01')];
    expect(absencesEffectives(declarees, [{ id: 'x', date: '2026-11-08' }])).toBe(declarees);
  });
});

describe('servicesCouverts', () => {
  const mes = [
    { sunday_id: 'b', date: '2026-11-15', role: 'Piano' },
    { sunday_id: 'a', date: '2026-11-08', role: 'Piano' },
    { sunday_id: 'c', date: '2026-11-22', role: 'Piano' },
  ];

  it('retient les services de la période, bornes incluses, triés', () => {
    expect(servicesCouverts(mes, '2026-11-08', '2026-11-15').map(s => s.sunday_id)).toEqual(['a', 'b']);
  });

  it('témoin : une période sans service ne renvoie rien', () => {
    expect(servicesCouverts(mes, '2026-11-09', '2026-11-14')).toEqual([]);
  });

  it('ignore une période incomplète ou inversée', () => {
    expect(servicesCouverts(mes, '', '2026-11-15')).toEqual([]);
    expect(servicesCouverts(mes, '2026-11-15', '2026-11-08')).toEqual([]);
  });
});

describe('erreurPeriode', () => {
  const AUJ = '2026-11-01';
  it('accepte une période à venir, ou qui inclut aujourd\'hui', () => {
    expect(erreurPeriode('2026-11-07', '2026-11-09', AUJ)).toBeNull();
    expect(erreurPeriode('2026-10-30', '2026-11-01', AUJ)).toBeNull();
  });
  it('refuse une fin avant le début, une période passée, une date manquante', () => {
    expect(erreurPeriode('2026-11-09', '2026-11-07', AUJ)).toMatch(/précéder/);
    expect(erreurPeriode('2026-10-20', '2026-10-25', AUJ)).toMatch(/passée/);
    expect(erreurPeriode('', '2026-11-07', AUJ)).toMatch(/début/);
    expect(erreurPeriode('2026-11-07', '', AUJ)).toMatch(/fin/);
  });
});
