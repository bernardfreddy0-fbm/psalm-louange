import { describe, it, expect } from 'vitest';
import {
  finEvenement, estTermine, evenementsAvecSessions, prochainEvenement,
  dureeEnJours, libelleDuree, erreurPlageEvenement, erreurDateSession, heureParDefaut,
} from '../lib/evenementsListe';

/**
 * Ce que ces tests verrouillent : la page Événements jugeait un événement sur sa
 * DATE DE DÉBUT là où seule sa FIN fait foi. Un événement d'un seul jour n'était
 * donc jamais « à sessions », et un événement commencé hier passait pour terminé.
 */

const AUJOURDHUI = '2026-09-19'; // un samedi

const UN_JOUR = { id: '1', date: '2026-09-25' };
const EN_COURS = { id: '2', date: '2026-09-17', end_date: '2026-09-21' };
const TERMINE = { id: '3', date: '2026-08-01', end_date: '2026-08-03' };
const FINI_HIER = { id: '4', date: '2026-09-18', end_date: '2026-09-18' };
const FINIT_AUJOURDHUI = { id: '5', date: '2026-09-15', end_date: AUJOURDHUI };

describe('finEvenement', () => {
  it('prend end_date quand elle existe, la date de début sinon', () => {
    expect(finEvenement(EN_COURS)).toBe('2026-09-21');
    expect(finEvenement(UN_JOUR)).toBe('2026-09-25');
  });
});

describe('estTermine', () => {
  it('juge sur la fin, pas sur le début : un événement commencé hier court toujours', () => {
    expect(estTermine(EN_COURS, AUJOURDHUI)).toBe(false);
  });

  it('un événement qui se termine aujourd\'hui n\'est pas terminé', () => {
    expect(estTermine(FINIT_AUJOURDHUI, AUJOURDHUI)).toBe(false);
  });

  it('un événement dont la fin est passée est terminé', () => {
    expect(estTermine(TERMINE, AUJOURDHUI)).toBe(true);
    expect(estTermine(FINI_HIER, AUJOURDHUI)).toBe(true);
  });
});

describe('evenementsAvecSessions', () => {
  const TOUS = [TERMINE, UN_JOUR, EN_COURS, FINI_HIER];

  it('retient les événements d\'un SEUL jour — ils ont aussi des sessions', () => {
    const retenus = evenementsAvecSessions(TOUS, AUJOURDHUI);
    expect(retenus.map(e => e.id)).toContain('1');
  });

  it('écarte les événements terminés par défaut', () => {
    const retenus = evenementsAvecSessions(TOUS, AUJOURDHUI);
    expect(retenus.map(e => e.id)).toEqual(['2', '1']);
  });

  it('rétablit les terminés à la demande, toujours triés par date', () => {
    const retenus = evenementsAvecSessions(TOUS, AUJOURDHUI, true);
    expect(retenus.map(e => e.id)).toEqual(['3', '2', '4', '1']);
  });
});

describe('prochainEvenement', () => {
  it('désigne l\'événement EN COURS plutôt que le suivant', () => {
    expect(prochainEvenement([UN_JOUR, EN_COURS], AUJOURDHUI)?.id).toBe('2');
  });

  it('ignore les terminés et ne dépend pas de l\'ordre reçu de l\'API', () => {
    expect(prochainEvenement([UN_JOUR, TERMINE], AUJOURDHUI)?.id).toBe('1');
  });

  it('rend undefined quand tout est passé', () => {
    expect(prochainEvenement([TERMINE], AUJOURDHUI)).toBeUndefined();
  });
});

describe('dureeEnJours / libelleDuree', () => {
  it('compte les bornes incluses', () => {
    expect(dureeEnJours(EN_COURS)).toBe(5);
    expect(libelleDuree(EN_COURS)).toBe('5 jours');
  });

  it('dit « 1 jour » au singulier, end_date absente ou égale au début', () => {
    expect(libelleDuree(UN_JOUR)).toBe('1 jour');
    expect(libelleDuree({ date: '2026-09-25', end_date: '2026-09-25' })).toBe('1 jour');
  });

  it('ne compte pas à rebours quand end_date précède le début', () => {
    expect(dureeEnJours({ date: '2026-09-25', end_date: '2026-09-20' })).toBe(1);
  });

  it('traverse un changement d\'heure sans perdre ni gagner de jour', () => {
    // Paris passe à l'heure d'hiver dans la nuit du 24 au 25 octobre 2026.
    expect(dureeEnJours({ date: '2026-10-23', end_date: '2026-10-26' })).toBe(4);
  });
});

describe('erreurPlageEvenement', () => {
  it('refuse une fin antérieure au début', () => {
    expect(erreurPlageEvenement('2026-09-20', '2026-09-19')).toMatch(/fin/i);
  });

  it('accepte une fin égale au début, et une fin vide', () => {
    expect(erreurPlageEvenement('2026-09-20', '2026-09-20')).toBeNull();
    expect(erreurPlageEvenement('2026-09-20', '')).toBeNull();
  });
});

describe('erreurDateSession', () => {
  it('refuse une date hors de la fenêtre de l\'événement', () => {
    expect(erreurDateSession('2026-09-22', EN_COURS)).toMatch(/entre le/i);
    expect(erreurDateSession('2026-09-16', EN_COURS)).toMatch(/entre le/i);
  });

  it('accepte les bornes de la fenêtre', () => {
    expect(erreurDateSession('2026-09-17', EN_COURS)).toBeNull();
    expect(erreurDateSession('2026-09-21', EN_COURS)).toBeNull();
  });

  it('nomme la date unique pour un événement d\'un seul jour', () => {
    expect(erreurDateSession('2026-09-26', UN_JOUR)).toMatch(/date de l'événement/i);
    expect(erreurDateSession('2026-09-25', UN_JOUR)).toBeNull();
  });

  it('ne dit rien hors contexte d\'événement — un service ordinaire est libre', () => {
    expect(erreurDateSession('2026-09-26', null)).toBeNull();
    expect(erreurDateSession('', EN_COURS)).toBeNull();
  });
});

describe('heureParDefaut', () => {
  it('propose 10:00 le dimanche', () => {
    expect(heureParDefaut('2026-09-20')).toBe('10:00');
  });

  it('propose 19:00 les autres jours — les soirées de conférence', () => {
    expect(heureParDefaut('2026-09-21')).toBe('19:00');
    expect(heureParDefaut('2026-09-19')).toBe('19:00');
  });
});
