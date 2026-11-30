import { describe, it, expect } from 'vitest';
import {
  ANCIEN_DEFAUT_SIDEBAR, normaliserCouleurSidebar, suitLeTheme,
} from '../lib/preferencesTheme';

/**
 * Ce que ces tests verrouillent : la barre latérale doit suivre le thème de
 * l'église pour tout membre qui n'a pas choisi sa couleur — sans quoi le thème
 * posé par l'administrateur reste invisible sur toute la colonne de gauche,
 * et l'identité d'église est cassée en deux.
 */

describe('normaliserCouleurSidebar', () => {
  it('rend null quand rien n\'est stocké', () => {
    for (const v of [null, undefined, '', '   ', 42, {}]) {
      expect(normaliserCouleurSidebar(v)).toBeNull();
    }
  });

  it('traite l\'ancien défaut comme « jamais choisi »', () => {
    expect(normaliserCouleurSidebar(ANCIEN_DEFAUT_SIDEBAR)).toBeNull();
    expect(normaliserCouleurSidebar('#1E3A6E')).toBeNull();
  });

  it('conserve une couleur réellement choisie', () => {
    expect(normaliserCouleurSidebar('#1a3a1a')).toBe('#1a3a1a');
    expect(normaliserCouleurSidebar('#2A1A1A')).toBe('#2a1a1a');
  });

  it('rejette ce qui n\'est pas une couleur hexadécimale — le navigateur l\'ignorerait en silence', () => {
    for (const v of ['rouge', '#abc', '#12345g', 'javascript:alert(1)', '#1a3a1a; background: red']) {
      expect(normaliserCouleurSidebar(v)).toBeNull();
    }
  });
});

describe('suitLeTheme', () => {
  it('est vrai sans choix personnel, faux avec', () => {
    expect(suitLeTheme(undefined)).toBe(true);
    expect(suitLeTheme(ANCIEN_DEFAUT_SIDEBAR)).toBe(true);
    expect(suitLeTheme('#3a1a3a')).toBe(false);
  });
});
