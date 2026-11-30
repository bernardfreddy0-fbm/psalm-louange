import { describe, it, expect } from 'vitest';
import {
  servicesDuMois,
  evenementsDuMois,
  filtrerParEvenement,
  FILTRE_CULTES,
} from '../components/planning/filtreServices';
import type { Sunday } from '../lib/api';

/**
 * Le bug que ces tests verrouillent (revue finale) : le filtre par événement
 * n'alimentait que le rendu ; la génération, l'export et le partage lisaient la
 * liste NON filtrée. Filtrer sur « Conférence 2026 » puis régénérer écrasait
 * tout le mois, services invisibles compris.
 *
 * La garantie testée ici est donc simple : `filtrerParEvenement` produit la
 * liste que l'écran montre, et c'est cette liste unique que le composant donne
 * à ses actions (l'e2e `services-evenement.spec.ts` le vérifie de bout en bout).
 */

function service(p: Partial<Sunday> & { id: string; date: string }): Sunday {
  return { label: '', ...p } as Sunday;
}

const OCTOBRE = 9; // getMonth() est 0-indexé

const SERVICES: Sunday[] = [
  service({ id: '1', date: '2026-10-04', dir_first: 'Marie', dir_last: 'Durand' }),
  service({ id: '2', date: '2026-10-11', dir_first: 'Jean', dir_last: 'Dupont' }),
  service({ id: '3', date: '2026-10-29', label: 'Soirée d\'ouverture', event_id: 4, event_title: 'Conférence 2026', event_type: 'conference' }),
  service({ id: '4', date: '2026-10-30', label: 'Veillée', event_id: 4, event_title: 'Conférence 2026', event_type: 'conference' }),
  service({ id: '5', date: '2026-10-17', label: 'Camp', event_id: 7, event_title: 'Camp jeunesse', event_type: 'camp' }),
  service({ id: '6', date: '2026-11-01', event_id: 4, event_title: 'Conférence 2026', event_type: 'conference' }),
];

describe('servicesDuMois', () => {
  it('ne garde que le mois affiché', () => {
    expect(servicesDuMois(SERVICES, OCTOBRE, '').map(s => s.id)).toEqual(['1', '2', '3', '4', '5']);
  });

  it('filtre sur le dirigeant, sans tenir compte de la casse', () => {
    expect(servicesDuMois(SERVICES, OCTOBRE, 'dupont').map(s => s.id)).toEqual(['2']);
  });

  it('filtre aussi sur le nom de la session', () => {
    expect(servicesDuMois(SERVICES, OCTOBRE, 'veillée').map(s => s.id)).toEqual(['4']);
  });

  it('une recherche vide ou blanche ne filtre rien', () => {
    expect(servicesDuMois(SERVICES, OCTOBRE, '   ')).toHaveLength(5);
  });
});

describe('evenementsDuMois', () => {
  it('dédoublonne les événements représentés, une entrée par événement', () => {
    const mois = servicesDuMois(SERVICES, OCTOBRE, '');
    expect(evenementsDuMois(mois)).toEqual([
      { id: '4', title: 'Conférence 2026', type: 'conference' },
      { id: '7', title: 'Camp jeunesse', type: 'camp' },
    ]);
  });

  it('ignore les services sans événement', () => {
    expect(evenementsDuMois([SERVICES[0], SERVICES[1]])).toEqual([]);
  });

  it('se calcule AVANT le filtre : sélectionner un événement laisse les autres pastilles atteignables', () => {
    const mois = servicesDuMois(SERVICES, OCTOBRE, '');
    const affiches = filtrerParEvenement(mois, '4');
    // Si les options se calculaient sur la liste filtrée, « Camp jeunesse »
    // disparaîtrait de la barre et l'utilisateur n'aurait plus de retour.
    expect(evenementsDuMois(affiches).map(e => e.id)).toEqual(['4']);
    expect(evenementsDuMois(mois).map(e => e.id)).toEqual(['4', '7']);
  });
});

describe('filtrerParEvenement', () => {
  const mois = servicesDuMois(SERVICES, OCTOBRE, '');

  it('« all » ne retire rien', () => {
    expect(filtrerParEvenement(mois, 'all')).toBe(mois);
  });

  it('ne garde que les services de l\'événement choisi', () => {
    expect(filtrerParEvenement(mois, '4').map(s => s.id)).toEqual(['3', '4']);
  });

  it('écarte les services SANS événement — ce sont eux que la génération écrasait', () => {
    const restreint = filtrerParEvenement(mois, '4');
    expect(restreint.some(s => s.event_id == null)).toBe(false);
    expect(restreint.map(s => s.id)).not.toContain('1');
    expect(restreint.map(s => s.id)).not.toContain('2');
  });

  it('se combine avec la recherche sans la perdre', () => {
    const cherche = servicesDuMois(SERVICES, OCTOBRE, 'veillée');
    expect(filtrerParEvenement(cherche, '4').map(s => s.id)).toEqual(['4']);
    expect(filtrerParEvenement(cherche, '7')).toEqual([]);
  });
});

describe('filtrerParEvenement — filtre « cultes »', () => {
  const mois = servicesDuMois(SERVICES, OCTOBRE, '');

  it('ne garde que les services sans rattachement', () => {
    expect(filtrerParEvenement(mois, FILTRE_CULTES).map(s => s.id)).toEqual(['1', '2']);
  });

  /*
   * L'inverse du filtre par événement : ensemble, les deux partitionnent le
   * mois sans recouvrement ni perte. C'est ce qui permet d'exporter « le
   * planning des cultes » sans y mêler les soirées de conférence.
   */
  it('partitionne le mois avec les filtres d\'événement, sans trou ni doublon', () => {
    const cultes = filtrerParEvenement(mois, FILTRE_CULTES).map(s => s.id);
    const conference = filtrerParEvenement(mois, '4').map(s => s.id);
    const camp = filtrerParEvenement(mois, '7').map(s => s.id);
    expect([...cultes, ...conference, ...camp].sort()).toEqual(mois.map(s => s.id).sort());
  });

  it('n\'écarte pas un service dont l\'événement vaut explicitement null', () => {
    const avecNull = [{ ...SERVICES[0], event_id: null }] as typeof SERVICES;
    expect(filtrerParEvenement(avecNull, FILTRE_CULTES)).toHaveLength(1);
  });
});
