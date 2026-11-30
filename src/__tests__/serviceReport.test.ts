import { describe, it, expect } from 'vitest';
import {
  buildServiceReport, reportTotals, pausedIntervals, scheduleDrift, formatSec, formatDelta,
  type ServiceEvent, type ReportTimelineElement,
} from '../lib/serviceReport';

const S = 1000; // une seconde en ms
const T0 = 1_800_000_000_000;

/** Déroulé de référence : trois éléments, deux avec durée prévue. */
const timeline: ReportTimelineElement[] = [
  { id: 'e1', durationSec: 300 },  // 5 min prévues
  { id: 'e2', durationSec: 240 },  // 4 min prévues
  { id: 'e3' },                    // sans durée prévue
];

const el = (id: string, label: string, at: number): ServiceEvent =>
  ({ type: 'element', at, payload: { elementId: id, label } });

describe('buildServiceReport — prévu vs réel', () => {
  it('calcule le temps réel de chaque élément et l’écart', () => {
    const events = [
      { type: 'start', at: T0 },
      el('e1', 'Louange', T0),
      el('e2', 'Lecture', T0 + 200 * S),   // e1 a duré 200 s (prévu 300 → −100)
      el('e3', 'Prédication', T0 + 500 * S), // e2 a duré 300 s (prévu 240 → +60)
    ];
    const rows = buildServiceReport(events, timeline, T0 + 800 * S);

    expect(rows.map(r => r.elementId)).toEqual(['e1', 'e2', 'e3']);
    expect(rows[0]).toMatchObject({ plannedSec: 300, actualSec: 200, deltaSec: -100, label: 'Louange' });
    expect(rows[1]).toMatchObject({ plannedSec: 240, actualSec: 300, deltaSec: 60 });
    // e3 : atteint mais sans durée prévue → pas d'écart calculable
    expect(rows[2]).toMatchObject({ plannedSec: null, actualSec: 300, deltaSec: null });
  });

  it('un élément JAMAIS atteint garde son prévu, sans réel', () => {
    const events = [{ type: 'start', at: T0 }, el('e1', 'Louange', T0)];
    const rows = buildServiceReport(events, timeline, T0 + 100 * S);
    expect(rows[1]).toMatchObject({ elementId: 'e2', plannedSec: 240, actualSec: null, deltaSec: null, visits: 0 });
  });

  it('conserve le libellé du MOMENT du passage', () => {
    // Le programme peut être modifié après le culte : le bilan ne doit pas
    // réécrire l'histoire avec les libellés d'aujourd'hui.
    const events = [el('e1', 'Ancien libellé', T0)];
    const rows = buildServiceReport(events, timeline, T0 + 60 * S);
    expect(rows[0].label).toBe('Ancien libellé');
  });
});

describe('buildServiceReport — les PAUSES ne gonflent pas les durées', () => {
  it('retranche l’intervalle de pause de l’élément en cours', () => {
    const events = [
      { type: 'start', at: T0 },
      el('e1', 'Louange', T0),
      { type: 'pause', at: T0 + 100 * S },
      { type: 'resume', at: T0 + 400 * S },   // 300 s de pause
      el('e2', 'Lecture', T0 + 500 * S),
    ];
    const rows = buildServiceReport(events, timeline, T0 + 600 * S);
    // e1 : 500 s écoulées, dont 300 s de pause → 200 s réelles
    expect(rows[0].actualSec).toBe(200);
    expect(rows[0].deltaSec).toBe(-100);
  });

  it('une pause jamais reprise court jusqu’à la fin', () => {
    const events = [el('e1', 'Louange', T0), { type: 'pause', at: T0 + 60 * S }];
    const rows = buildServiceReport(events, timeline, T0 + 600 * S);
    expect(rows[0].actualSec).toBe(60);
  });

  it('pausedIntervals apparie correctement pause et reprise', () => {
    const evts = [
      { type: 'pause', at: 10 }, { type: 'resume', at: 20 },
      { type: 'pause', at: 30 }, { type: 'resume', at: 45 },
    ];
    expect(pausedIntervals(evts, 100)).toEqual([[10, 20], [30, 45]]);
  });
});

describe('buildServiceReport — robustesse', () => {
  it('additionne les passages multiples sur un même élément', () => {
    // Retour en arrière : l'élément est atteint deux fois.
    const events = [
      el('e1', 'Louange', T0),
      el('e2', 'Lecture', T0 + 100 * S),
      el('e1', 'Louange', T0 + 200 * S),
    ];
    const rows = buildServiceReport(events, timeline, T0 + 260 * S);
    expect(rows[0]).toMatchObject({ actualSec: 160, visits: 2 }); // 100 + 60
    expect(rows[1]).toMatchObject({ actualSec: 100, visits: 1 });
  });

  it('ignore les répétitions immédiates du même élément', () => {
    const events = [el('e1', 'L', T0), el('e1', 'L', T0 + 50 * S), el('e2', 'X', T0 + 100 * S)];
    const rows = buildServiceReport(events, timeline, T0 + 200 * S);
    expect(rows[0]).toMatchObject({ actualSec: 100, visits: 1 });
  });

  it('garde un élément absent du déroulé actuel', () => {
    const events = [el('inconnu', 'Élément retiré depuis', T0)];
    const rows = buildServiceReport(events, timeline, T0 + 90 * S);
    const orphelin = rows.find(r => r.elementId === 'inconnu');
    expect(orphelin).toMatchObject({ actualSec: 90, plannedSec: null, label: 'Élément retiré depuis' });
  });

  it('tolère les entrées invalides', () => {
    expect(buildServiceReport(null, timeline, T0)).toHaveLength(3);
    expect(buildServiceReport([], [], T0)).toEqual([]);
    expect(buildServiceReport([{ type: 'element', at: T0, payload: null }], [], T0)).toEqual([]);
  });

  it('ne produit pas de durée négative si les horodatages sont incohérents', () => {
    const events = [el('e1', 'L', T0 + 500 * S)];
    const rows = buildServiceReport(events, timeline, T0); // fin AVANT le début
    expect(rows[0].actualSec).toBeNull();
  });
});

describe('reportTotals', () => {
  it('additionne prévu et réel, et compte les éléments atteints', () => {
    const events = [el('e1', 'L', T0), el('e2', 'X', T0 + 200 * S)];
    const rows = buildServiceReport(events, timeline, T0 + 500 * S);
    const t = reportTotals(rows);
    expect(t.plannedSec).toBe(540);        // 300 + 240
    expect(t.actualSec).toBe(500);         // 200 + 300
    expect(t.deltaSec).toBe(-40);
    expect(t).toMatchObject({ reached: 2, total: 3 });
  });
});

describe('scheduleDrift — avance / retard EN DIRECT', () => {
  it('signale le retard quand on atteint un élément plus tard que prévu', () => {
    // e2 devait démarrer à 300 s ; on y est à 420 s → 2 min de retard.
    expect(scheduleDrift(timeline, 'e2', 420)).toBe(120);
  });

  it('signale l’avance quand on y est plus tôt', () => {
    expect(scheduleDrift(timeline, 'e2', 240)).toBe(-60);
  });

  it('vaut 0 pile à l’heure sur le premier élément', () => {
    expect(scheduleDrift(timeline, 'e1', 0)).toBe(0);
  });

  it('cumule les durées des éléments précédents', () => {
    // e3 devait démarrer à 300 + 240 = 540 s.
    expect(scheduleDrift(timeline, 'e3', 600)).toBe(60);
  });

  it('un élément sans durée prévue n’avance pas l’horaire théorique', () => {
    // e3 n'a pas de durée : un élément suivant garde l'horaire de e3.
    const tl = [...timeline, { id: 'e4', durationSec: 60 }];
    expect(scheduleDrift(tl, 'e4', 540)).toBe(0);
  });

  it('retourne null hors déroulé ou sans élément courant', () => {
    expect(scheduleDrift(timeline, 'inconnu', 100)).toBeNull();
    expect(scheduleDrift(timeline, null, 100)).toBeNull();
    expect(scheduleDrift([], 'e1', 100)).toBeNull();
  });
});

describe('formatage', () => {
  it('formate les durées', () => {
    expect(formatSec(null)).toBe('—');
    expect(formatSec(36)).toBe('36 s');
    expect(formatSec(296)).toBe('4 min 56 s');
  });
  it('formate les écarts avec leur signe', () => {
    expect(formatDelta(0)).toBe('±0 s');
    expect(formatDelta(1037)).toBe('+17 min 17 s');
    expect(formatDelta(-260)).toBe('−4 min 20 s');
    expect(formatDelta(null)).toBe('—');
  });
});
