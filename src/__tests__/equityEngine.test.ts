/**
 * Tests — equityEngine.ts
 * Couvre : calculateGini (via computeEquityReport), statuts membres,
 * alertes, recommandations, cas limites.
 */
import { describe, it, expect } from 'vitest';
import { computeEquityReport } from '../lib/equityEngine';

// ── Helpers ───────────────────────────────────────────────────────────────────

function makeSunday(
  date: string,
  dirFirst: string,
  dirLast: string,
  assignments: Record<string, { user_id: string; first_name: string; last_name: string; pole: string }[]> = {},
  overrides: Record<string, unknown> = {}
) {
  return { id: date, date, dir_first: dirFirst, dir_last: dirLast, assignments, ...overrides };
}

function makeMember(id: string, first: string, last: string, role = 'choriste') {
  return { id, first_name: first, last_name: last, role, is_active: '1' };
}

// ── calculateGini (indirectement) ────────────────────────────────────────────

describe('Gini via computeEquityReport', () => {
  it('score global = 100 si tous les membres ont exactement la même charge', () => {
    const sundays = [
      makeSunday('2026-01-04', 'Alice', 'Martin'),
      makeSunday('2026-01-11', 'Bob',   'Durand'),
      makeSunday('2026-01-18', 'Alice', 'Martin'),
      makeSunday('2026-01-25', 'Bob',   'Durand'),
    ];
    const members = [makeMember('1', 'Alice', 'Martin'), makeMember('2', 'Bob', 'Durand')];
    const report = computeEquityReport(sundays, members);
    // Chacun dirige 2 fois → répartition parfaite → Gini = 0
    expect(report.globalGini).toBeCloseTo(0, 5);
    expect(report.globalScore).toBe(100);
  });

  it('gini > 0 si la charge est inégale', () => {
    const sundays = [
      makeSunday('2026-01-04', 'Alice', 'Martin'),
      makeSunday('2026-01-11', 'Alice', 'Martin'),
      makeSunday('2026-01-18', 'Alice', 'Martin'),
      makeSunday('2026-01-25', 'Bob',   'Durand'),
    ];
    const members = [makeMember('1', 'Alice', 'Martin'), makeMember('2', 'Bob', 'Durand')];
    const report = computeEquityReport(sundays, members);
    expect(report.globalGini).toBeGreaterThan(0);
    expect(report.globalScore).toBeLessThan(100);
  });

  it('retourne 0 pour une liste vide', () => {
    const report = computeEquityReport([], []);
    expect(report.globalGini).toBe(0);
    expect(report.globalScore).toBe(100);
    expect(report.totalSundays).toBe(0);
  });
});

// ── Périmètre départemental (restrictToMembers) ───────────────────────────────

describe('Scoping par périmètre (restrictToMembers)', () => {
  const sundays = [
    makeSunday('2026-01-04', 'Alice', 'Martin', {
      sono: [{ user_id: '9', first_name: 'Zoe', last_name: 'Tech', pole: 'sono' }],
    }),
  ];
  const members = [makeMember('1', 'Alice', 'Martin')]; // Zoe Tech n'est PAS dans le périmètre

  it('sans restriction : compte les personnes assignées hors liste membres (comportement admin général)', () => {
    const report = computeEquityReport(sundays, members);
    expect(report.members.some(m => m.name === 'Zoe Tech')).toBe(true);
  });

  it('avec restrictToMembers : ignore les personnes hors périmètre', () => {
    const report = computeEquityReport(sundays, members, { restrictToMembers: true });
    expect(report.members.some(m => m.name === 'Zoe Tech')).toBe(false);
    // Alice (dans le périmètre) reste comptée
    expect(report.members.some(m => m.name === 'Alice Martin')).toBe(true);
  });
});

// ── Statuts membres ───────────────────────────────────────────────────────────

describe('Statuts membres', () => {
  it('membre sans aucune assignation → inactive', () => {
    const sundays = [makeSunday('2026-01-04', 'Alice', 'Martin')];
    const members = [
      makeMember('1', 'Alice', 'Martin'),
      makeMember('2', 'Bob',   'Durand'),   // jamais assigné
    ];
    const report = computeEquityReport(sundays, members);
    const bob = report.members.find(m => m.name === 'Bob Durand');
    expect(bob?.status).toBe('inactive');
    expect(bob?.count).toBe(0);
  });

  it('membre surcharge (count > moyenne × 1.5) → overworked', () => {
    // Alice : 7 services, Bob : 2 → avg = 4.5, 7 > 6.75 → overworked
    const members = [
      makeMember('1', 'Alice', 'Martin'),
      makeMember('2', 'Bob',   'Durand'),
    ];
    const report = computeEquityReport(
      [
        ...Array.from({ length: 7 }, (_, i) => makeSunday(`2026-01-0${i + 1}`, 'Alice', 'Martin')),
        makeSunday('2026-01-08', 'Bob', 'Durand'),
        makeSunday('2026-01-09', 'Bob', 'Durand'),
      ],
      members
    );
    const alice = report.members.find(m => m.name === 'Alice Martin');
    // avg = (7+2)/2 = 4.5, 7 > 4.5*1.5 = 6.75 → overworked
    expect(alice?.status).toBe('overworked');
  });

  it('membre sous-utilisé (count < moyenne × 0.5) → underused', () => {
    const sundays = [
      ...Array.from({ length: 8 }, (_, i) => makeSunday(`2026-0${Math.floor(i/4)+1}-0${(i%4)+1}`, 'Alice', 'Martin')),
      makeSunday('2026-03-01', 'Bob', 'Durand'),
    ];
    const members = [makeMember('1', 'Alice', 'Martin'), makeMember('2', 'Bob', 'Durand')];
    const report = computeEquityReport(sundays, members);
    const bob = report.members.find(m => m.name === 'Bob Durand');
    // avg = (8+1)/2 = 4.5, 1 < 4.5*0.5 = 2.25 → underused
    expect(bob?.status).toBe('underused');
  });
});

// ── Rôles et pôles ────────────────────────────────────────────────────────────

describe('Rôles et assignations pôles', () => {
  it('compte les assignations par pôle via assignments', () => {
    const sunday = makeSunday('2026-01-04', 'Alice', 'Martin', {
      choriste: [
        { user_id: '2', first_name: 'Bob', last_name: 'Durand', pole: 'choriste' },
        { user_id: '3', first_name: 'Carol', last_name: 'Blanc', pole: 'choriste' },
      ],
    });
    const members = [
      makeMember('1', 'Alice', 'Martin'),
      makeMember('2', 'Bob',   'Durand', 'choriste'),
      makeMember('3', 'Carol', 'Blanc',  'choriste'),
    ];
    const report = computeEquityReport([sunday], members);
    const bob   = report.members.find(m => m.name === 'Bob Durand');
    const carol = report.members.find(m => m.name === 'Carol Blanc');
    expect(bob?.count).toBe(1);
    expect(carol?.count).toBe(1);
    expect(bob?.roles['Choriste']).toBe(1);
  });

  it('roleEquity trie par gini décroissant', () => {
    const sundays = [
      makeSunday('2026-01-04', 'Alice', 'Martin', {
        piano: [{ user_id: '2', first_name: 'Bob', last_name: 'D', pole: 'piano' }],
      }),
      makeSunday('2026-01-11', 'Alice', 'Martin', {
        piano: [{ user_id: '2', first_name: 'Bob', last_name: 'D', pole: 'piano' }],
      }),
      makeSunday('2026-01-18', 'Alice', 'Martin', {
        piano: [{ user_id: '3', first_name: 'Carol', last_name: 'B', pole: 'piano' }],
      }),
    ];
    const members = [
      makeMember('1', 'Alice',  'Martin'),
      makeMember('2', 'Bob',    'D'),
      makeMember('3', 'Carol',  'B'),
    ];
    const report = computeEquityReport(sundays, members);
    const piano = report.roleEquity.find(r => r.role === 'Piano');
    expect(piano).toBeDefined();
    // Bob : 2 fois, Carol : 1 fois → spread = 1
    expect(piano?.max).toBe(2);
    expect(piano?.min).toBe(1);
    // Rôles triés gini décroissant → premier rôle a le gini le plus élevé
    if (report.roleEquity.length > 1) {
      expect(report.roleEquity[0].gini).toBeGreaterThanOrEqual(report.roleEquity[1].gini);
    }
  });
});

// ── Alertes ───────────────────────────────────────────────────────────────────

describe('Alertes', () => {
  it('génère une alerte overworked quand un membre est surchargé', () => {
    const sundays = [
      ...Array.from({ length: 8 }, (_, i) => makeSunday(`2026-01-${String(i+1).padStart(2,'0')}`, 'Alice', 'Martin')),
      makeSunday('2026-01-09', 'Bob', 'Durand'),
    ];
    const members = [makeMember('1', 'Alice', 'Martin'), makeMember('2', 'Bob', 'Durand')];
    const report = computeEquityReport(sundays, members);
    const overworkedAlerts = report.alerts.filter(a => a.type === 'overworked');
    expect(overworkedAlerts.length).toBeGreaterThan(0);
    expect(overworkedAlerts[0].member).toBe('Alice Martin');
  });

  it('génère une alerte monopoly quand gini > 0.3 sur un rôle', () => {
    // Bob joue piano 5 fois, Carol 0 → monopole clair
    const sundays = Array.from({ length: 5 }, (_, i) =>
      makeSunday(`2026-01-${String(i+1).padStart(2,'0')}`, 'Alice', 'Martin', {
        piano: [{ user_id: '2', first_name: 'Bob', last_name: 'D', pole: 'piano' }],
      })
    );
    // Ajouter Carol au piano une seule fois
    sundays.push(makeSunday('2026-01-06', 'Alice', 'Martin', {
      piano: [{ user_id: '3', first_name: 'Carol', last_name: 'B', pole: 'piano' }],
    }));
    const members = [
      makeMember('1', 'Alice', 'Martin'),
      makeMember('2', 'Bob', 'D'),
      makeMember('3', 'Carol', 'B'),
    ];
    const report = computeEquityReport(sundays, members);
    const monopolyAlerts = report.alerts.filter(a => a.type === 'monopoly');
    expect(monopolyAlerts.length).toBeGreaterThan(0);
  });

  it('alerte critical si count > moyenne × 2 (≥ 3 membres)', () => {
    // Alice : 9 services, Bob : 1, Carol : 1 → avg = 11/3 ≈ 3.67
    // 9 > 3.67 × 2 = 7.33 → critical
    const sundays = [
      ...Array.from({ length: 9 }, (_, i) => makeSunday(`2026-01-${String(i+1).padStart(2,'0')}`, 'Alice', 'Martin')),
      makeSunday('2026-02-01', 'Bob',   'Durand'),
      makeSunday('2026-02-08', 'Carol', 'Blanc'),
    ];
    const members = [
      makeMember('1', 'Alice', 'Martin'),
      makeMember('2', 'Bob',   'Durand'),
      makeMember('3', 'Carol', 'Blanc'),
    ];
    const report = computeEquityReport(sundays, members);
    const critical = report.alerts.find(a => a.type === 'overworked' && a.severity === 'critical');
    expect(critical).toBeDefined();
    expect(critical?.member).toBe('Alice Martin');
  });
});

// ── Recommandations ───────────────────────────────────────────────────────────

describe('Recommandations', () => {
  it('recommande un rééquilibrage si gini global > 0.3', () => {
    const sundays = [
      ...Array.from({ length: 8 }, (_, i) => makeSunday(`2026-01-${String(i+1).padStart(2,'0')}`, 'Alice', 'Martin')),
      makeSunday('2026-01-09', 'Bob', 'Durand'),
    ];
    const members = [makeMember('1', 'Alice', 'Martin'), makeMember('2', 'Bob', 'Durand')];
    const report = computeEquityReport(sundays, members);
    const rec = report.recommendations.find(r => r.action.includes('équilibr'));
    expect(rec).toBeDefined();
    expect(['high', 'medium']).toContain(rec?.priority);
  });

  it('recommande d\'intégrer les inactifs si > 5 membres inactifs', () => {
    // 6 membres inactifs + 1 actif
    const sundays = [makeSunday('2026-01-04', 'Alice', 'Martin')];
    const members = [
      makeMember('1', 'Alice', 'Martin'),
      ...Array.from({ length: 6 }, (_, i) => makeMember(String(i + 2), `Inactif${i}`, 'Test')),
    ];
    const report = computeEquityReport(sundays, members);
    const rec = report.recommendations.find(r => r.action.includes('inactif'));
    expect(rec).toBeDefined();
  });

  it('trie les recommandations par priorité décroissante', () => {
    const sundays = [
      ...Array.from({ length: 9 }, (_, i) => makeSunday(`2026-01-${String(i+1).padStart(2,'0')}`, 'Alice', 'Martin')),
      makeSunday('2026-01-10', 'Bob', 'Durand'),
      ...Array.from({ length: 6 }, (_, i) => makeMember(String(i + 3), `Inactif${i}`, 'Test')),
    ].filter(x => 'date' in x);
    const members = [
      makeMember('1', 'Alice', 'Martin'),
      makeMember('2', 'Bob', 'Durand'),
      ...Array.from({ length: 6 }, (_, i) => makeMember(String(i + 3), `Inactif${i}`, 'Test')),
    ];
    const report = computeEquityReport(sundays as any, members);
    const priorities = report.recommendations.map(r => ({ high: 0, medium: 1, low: 2 }[r.priority]));
    for (let i = 1; i < priorities.length; i++) {
      expect(priorities[i]).toBeGreaterThanOrEqual(priorities[i - 1]);
    }
  });
});

// ── daysSinceLast ─────────────────────────────────────────────────────────────

describe('daysSinceLast', () => {
  it('daysSinceLast = -1 si jamais assigné', () => {
    const sundays = [makeSunday('2026-01-04', 'Alice', 'Martin')];
    const members = [makeMember('1', 'Alice', 'Martin'), makeMember('2', 'Bob', 'Durand')];
    const report = computeEquityReport(sundays, members);
    const bob = report.members.find(m => m.name === 'Bob Durand');
    expect(bob?.daysSinceLast).toBe(-1);
  });

  it('lastDate correspond au dernier dimanche assigné', () => {
    const sundays = [
      makeSunday('2026-01-04', 'Alice', 'Martin'),
      makeSunday('2026-02-01', 'Alice', 'Martin'),
    ];
    const members = [makeMember('1', 'Alice', 'Martin')];
    const report = computeEquityReport(sundays, members);
    const alice = report.members.find(m => m.name === 'Alice Martin');
    expect(alice?.lastDate).toBe('2026-02-01');
    expect(alice?.count).toBe(2);
  });
});

// ── Participations événementielles ───────────────────────────────────────────

describe('Participations événementielles', () => {
  /*
   * Servir quatre soirs pendant une conférence ne veut pas dire être surchargé
   * sur l'année. Si ces services entraient dans le score, toute l'équipe de
   * conférence basculerait en « surchargée » et le Gini global deviendrait
   * illisible — l'indicateur mesure la rotation ORDINAIRE.
   */
  const betty = { user_id: '10', first_name: 'Betty', last_name: 'Piano', pole: 'piano' };
  const marc = { user_id: '11', first_name: 'Marc', last_name: 'Piano', pole: 'piano' };

  it("exclut les services d'événement du décompte qui nourrit le score", () => {
    const members = [makeMember('10', 'Betty', 'Piano', 'piano')];
    const sundays = [
      makeSunday('2026-10-04', 'Alice', 'Martin', { piano: [betty] }),
      makeSunday('2026-10-29', 'Alice', 'Martin', { piano: [betty] }, { event_id: 4 }),
      makeSunday('2026-10-30', 'Alice', 'Martin', { piano: [betty] }, { event_id: 4 }),
    ];
    const report = computeEquityReport(sundays, members);
    const b = report.members.find(m => m.name === 'Betty Piano')!;
    expect(b.count).toBe(1);
    expect(b.countEvenement).toBe(2);
  });

  it('ne fait pas basculer en « surchargé » à cause d\'une conférence', () => {
    const members = [
      makeMember('10', 'Betty', 'Piano', 'piano'),
      makeMember('11', 'Marc', 'Piano', 'piano'),
    ];
    const sundays = [
      makeSunday('2026-10-04', 'Alice', 'Martin', { piano: [betty] }),
      ...['2026-10-29', '2026-10-30', '2026-10-31', '2026-11-01'].map(d =>
        makeSunday(d, 'Alice', 'Martin', { piano: [betty] }, { event_id: 4 })
      ),
      makeSunday('2026-10-11', 'Alice', 'Martin', { piano: [marc] }),
    ];
    const report = computeEquityReport(sundays, members);
    expect(report.members.find(m => m.name === 'Betty Piano')!.status).not.toBe('overworked');
  });

  it("n'entre pas dans le Gini global ni dans le gini/monopole du poste", () => {
    const members = [
      makeMember('10', 'Betty', 'Piano', 'piano'),
      makeMember('11', 'Marc', 'Piano', 'piano'),
    ];
    const sundays = [
      makeSunday('2026-10-04', 'Alice', 'Martin', { piano: [betty] }),
      makeSunday('2026-10-11', 'Alice', 'Martin', { piano: [marc] }),
      ...['2026-10-29', '2026-10-30', '2026-10-31', '2026-11-01'].map(d =>
        makeSunday(d, 'Alice', 'Martin', { piano: [betty] }, { event_id: 4 })
      ),
    ];
    // On restreint au périmètre Betty/Marc pour isoler la mesure du dirigeant
    // (Alice), qui n'est pas l'objet de ce test.
    const report = computeEquityReport(sundays, members, { restrictToMembers: true });
    // Betty et Marc ont chacun 1 service ordinaire → répartition parfaite malgré la conférence.
    expect(report.globalGini).toBeCloseTo(0, 5);
    const piano = report.roleEquity.find(r => r.role === 'Piano');
    expect(piano?.gini).toBeCloseTo(0, 5);
    const monopolyAlerts = report.alerts.filter(a => a.type === 'monopoly');
    expect(monopolyAlerts.length).toBe(0);
  });

  it("daysSinceLast et lastDate suivent uniquement les services ordinaires", () => {
    const members = [makeMember('10', 'Betty', 'Piano', 'piano')];
    const sundays = [
      makeSunday('2026-10-04', 'Alice', 'Martin', { piano: [betty] }),
      makeSunday('2026-11-01', 'Alice', 'Martin', { piano: [betty] }, { event_id: 4 }),
    ];
    const report = computeEquityReport(sundays, members);
    const b = report.members.find(m => m.name === 'Betty Piano')!;
    expect(b.lastDate).toBe('2026-10-04');
    expect(b.countEvenement).toBe(1);
  });
});
