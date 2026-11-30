import { describe, it, expect } from 'vitest';
import { libelleService, estDimanche } from '../lib/libelleService';

/**
 * Le bug verrouillé ici : le repli « Culte du dimanche » s'appliquait à tout
 * service sans nom, quel que soit le jour. Une soirée de conférence créée un
 * jeudi s'annonçait donc « Culte du dimanche » — dans le calendrier comme dans
 * le panneau du jour.
 */

describe('estDimanche', () => {
  it('reconnaît un dimanche et rejette les autres jours', () => {
    expect(estDimanche('2026-11-01')).toBe(true);   // dimanche
    expect(estDimanche('2026-10-04')).toBe(true);   // dimanche
    expect(estDimanche('2026-10-29')).toBe(false);  // jeudi
    expect(estDimanche('2026-10-31')).toBe(false);  // samedi
  });
});

describe('libelleService', () => {
  it('ne dit « Culte du dimanche » que si c\'en est un', () => {
    expect(libelleService({ date: '2026-10-04' })).toBe('Culte du dimanche');
    expect(libelleService({ date: '2026-10-29' })).toBe('Service');
    expect(libelleService({ date: '2026-10-31' })).toBe('Service');
  });

  it('préfère toujours le nom donné par le responsable', () => {
    expect(libelleService({ date: '2026-10-29', label: 'Soirée d\'ouverture' })).toBe('Soirée d\'ouverture');
    // Y compris un dimanche : le nom est plus précis que le repli.
    expect(libelleService({ date: '2026-11-01', label: 'Clôture' })).toBe('Clôture');
  });

  it('retombe sur le titre de l\'événement pour une session sans nom', () => {
    expect(libelleService({
      date: '2026-10-30', event_id: 4, event_title: 'Conférence 2026',
    })).toBe('Conférence 2026');
  });

  it('nomme une session rattachée sans titre d\'événement', () => {
    expect(libelleService({ date: '2026-10-30', event_id: 4 })).toBe('Session de louange');
  });

  it('conserve le marqueur Culte Jeunesse', () => {
    expect(libelleService({ date: '2026-10-04', is_jeunesse: true })).toBe('Culte Jeunesse');
  });

  it('ignore un nom vide ou fait d\'espaces', () => {
    expect(libelleService({ date: '2026-10-04', label: '   ' })).toBe('Culte du dimanche');
    expect(libelleService({ date: '2026-10-29', label: '' })).toBe('Service');
  });
});
