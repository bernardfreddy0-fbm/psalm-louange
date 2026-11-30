import { describe, it, expect } from 'vitest';
import {
  THEMES_PLATEFORME, THEME_DEFAUT,
  trouverTheme, themeValide, lireValeurTheme,
} from '../lib/themesPlateforme';

/**
 * Ce que ces tests verrouillent : le thème est une donnée qui vient du SERVEUR
 * (table `aef_config`) ou d'un cache local, donc d'une source qu'on ne maîtrise
 * pas complètement. Une clé inconnue — thème retiré du catalogue, valeur saisie
 * à la main en base, cache d'une version précédente — ne doit jamais laisser
 * l'application sans palette : `data-theme` porterait un nom que le CSS ignore,
 * et l'écran retomberait à moitié sur les jetons par défaut.
 */

describe('catalogue', () => {
  it('contient le thème par défaut retenu par l\'église', () => {
    expect(THEMES_PLATEFORME.some(t => t.cle === THEME_DEFAUT)).toBe(true);
    expect(THEME_DEFAUT).toBe('sanctuaire');
  });

  it('n\'a pas de clé en double — `data-theme` en désignerait deux', () => {
    const cles = THEMES_PLATEFORME.map(t => t.cle);
    expect(new Set(cles).size).toBe(cles.length);
  });

  it('donne à chaque thème trois couleurs d\'aperçu et deux polices', () => {
    for (const t of THEMES_PLATEFORME) {
      expect(t.apercu).toHaveLength(3);
      t.apercu.forEach(c => expect(c).toMatch(/^#[0-9A-Fa-f]{6}$/));
      expect(t.polices).toMatch(/^https:\/\/fonts\.googleapis\.com\/css2\?/);
      expect(t.typographie).toContain('·');
    }
  });

  it('n\'offre pas de thème « Nuit » — le mode sombre est un réglage personnel', () => {
    expect(THEMES_PLATEFORME.some(t => /nuit/i.test(t.cle))).toBe(false);
  });
});

describe('trouverTheme / themeValide', () => {
  it('retrouve un thème du catalogue', () => {
    expect(trouverTheme('vitrail').nom).toBe('Vitrail');
    expect(themeValide('epure')).toBe('epure');
  });

  it('retombe sur le défaut pour une clé inconnue, vide ou absente', () => {
    for (const v of ['inexistant', '', null, undefined]) {
      expect(themeValide(v)).toBe(THEME_DEFAUT);
    }
  });

  it('ne rend jamais undefined', () => {
    expect(trouverTheme('n\'importe quoi')).toBeDefined();
  });
});

describe('lireValeurTheme', () => {
  it('accepte la valeur brute du magasin de configuration', () => {
    expect(lireValeurTheme('aurore')).toBe('aurore');
  });

  it('accepte la même valeur encodée en JSON — saveSettingsBulk peut stringifier', () => {
    expect(lireValeurTheme('"aurore"')).toBe('aurore');
  });

  it('tolère les espaces autour de la valeur', () => {
    expect(lireValeurTheme('  vitrail  ')).toBe('vitrail');
  });

  it('retombe sur le défaut pour une valeur vide, absente ou inconnue', () => {
    for (const v of ['', null, undefined, 'nuit', '{"cle":"aurore"}']) {
      expect(lireValeurTheme(v)).toBe(THEME_DEFAUT);
    }
  });
});
