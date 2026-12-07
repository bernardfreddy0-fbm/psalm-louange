import { describe, it, expect } from 'vitest';
import { cn, formatDate, formatDateShort, getRoleLabel, hasRole, isResponsable } from '../lib/utils';

/**
 * Verrouille les utilitaires de `lib/utils.ts` : fusion de classes Tailwind,
 * formats de date français et lecture des rôles (liste séparée par des virgules).
 */
describe('cn', () => {
  it('fusionne les classes et laisse la dernière classe Tailwind en conflit gagner', () => {
    expect(cn('p-2', 'p-4')).toBe('p-4');
  });

  it('ignore les valeurs fausses', () => {
    expect(cn('a', false, null, undefined, 'b')).toBe('a b');
  });
});

describe('formats de date', () => {
  it('formatDate écrit le jour de la semaine en toutes lettres', () => {
    expect(formatDate('2026-11-29T12:00:00')).toBe('dimanche 29 novembre 2026');
  });

  it('formatDateShort abrège le mois', () => {
    expect(formatDateShort('2026-01-04T12:00:00')).toBe('4 janv. 2026');
  });
});

describe('rôles', () => {
  it('getRoleLabel traduit un rôle connu', () => {
    expect(getRoleLabel('batteur')).toBe('Batteur');
  });

  it('getRoleLabel garde le premier rôle d’une liste et rogne les espaces', () => {
    expect(getRoleLabel(' pianiste , choriste')).toBe('Pianiste');
  });

  it('getRoleLabel renvoie un rôle inconnu tel quel', () => {
    expect(getRoleLabel('rôle_inventé')).toBe('rôle_inventé');
  });

  it('hasRole trouve un rôle dans une liste séparée par des virgules', () => {
    expect(hasRole('choriste, pasteur', ['pasteur'])).toBe(true);
    expect(hasRole('choriste', ['pasteur', 'dev'])).toBe(false);
  });

  it('hasRole ne confond pas un rôle avec un fragment de rôle', () => {
    expect(hasRole('guitariste_electrique', ['guitariste'])).toBe(false);
  });

  it('isResponsable reconnaît les rôles de responsabilité, pas les autres', () => {
    expect(isResponsable('choriste,responsable_louange')).toBe(true);
    expect(isResponsable('choriste')).toBe(false);
    expect(isResponsable('')).toBe(false);
  });
});
