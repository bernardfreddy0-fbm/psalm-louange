import { describe, it, expect } from 'vitest';
import { VERSETS, rangDuJour, versetDuJour } from '../lib/versetDuJour';

describe('versetDuJour', () => {
  it('le même verset toute la journée, du matin au soir', () => {
    expect(versetDuJour(new Date(2026, 9, 26, 0, 5))).toEqual(versetDuJour(new Date(2026, 9, 26, 23, 55)));
  });

  it('change d\'un jour à l\'autre', () => {
    expect(versetDuJour(new Date(2026, 9, 27, 9))).not.toEqual(versetDuJour(new Date(2026, 9, 26, 9)));
  });

  it('rang du jour : 1 le 1er janvier, 365 le 31 décembre d\'une année ordinaire', () => {
    expect(rangDuJour(new Date(2026, 0, 1, 12))).toBe(1);
    expect(rangDuJour(new Date(2026, 11, 31, 12))).toBe(365);
  });

  it('chaque verset a un texte et une référence', () => {
    expect(VERSETS.length).toBeGreaterThan(30);
    for (const v of VERSETS) {
      expect(v.texte.trim()).not.toBe('');
      expect(v.ref).toMatch(/\d/);
    }
  });
});
