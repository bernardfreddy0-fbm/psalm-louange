import { describe, it, expect } from 'vitest';
import { cleDate, grilleDuMois, datesDeLaPeriode } from '../lib/calendrierDates';

/**
 * Le bug que ces tests verrouillent : le calendrier des Événements construisait
 * ses cellules avec `new Date(year, month, i)` — minuit HEURE LOCALE — puis les
 * indexait avec `toISOString()`, qui sérialise en UTC.
 *
 * À l'est de Greenwich, minuit local est la veille en UTC. Chaque cellule
 * portait donc la clé du jour précédent : la case « lundi 2 » portait la date du
 * dimanche 1er, et le culte du dimanche s'affichait le lundi.
 *
 * Ces tests tournent sous le fuseau de la machine. Ils ne prouvent quelque chose
 * qu'à l'est de Greenwich (l'église est à Paris) ; à l'ouest, le décalage jouait
 * dans l'autre sens et le bug se serait vu un jour trop tôt. Dans les deux cas,
 * `cleDate` lit les composants locaux et ne convertit jamais — donc la cellule
 * affichée et sa clé coïncident, quel que soit le fuseau.
 */

describe('cleDate', () => {
  it('rend la date que la cellule affiche, sans conversion de fuseau', () => {
    expect(cleDate(new Date(2026, 10, 1))).toBe('2026-11-01');   // dimanche 1er novembre
    expect(cleDate(new Date(2026, 9, 29))).toBe('2026-10-29');   // jeudi 29 octobre
    expect(cleDate(new Date(2026, 6, 5))).toBe('2026-07-05');    // en heure d'été aussi
  });

  it('complète le mois et le jour sur deux chiffres', () => {
    expect(cleDate(new Date(2026, 0, 3))).toBe('2026-01-03');
  });

  it('ne dérive pas au passage à l\'heure d\'hiver', () => {
    // Le changement d'heure 2026 en Europe tombe le dimanche 25 octobre.
    expect(cleDate(new Date(2026, 9, 24))).toBe('2026-10-24');
    expect(cleDate(new Date(2026, 9, 25))).toBe('2026-10-25');
    expect(cleDate(new Date(2026, 9, 26))).toBe('2026-10-26');
  });
});

describe('grilleDuMois', () => {
  const grille = grilleDuMois(2026, 9); // octobre 2026

  it('produit les 42 cellules de la grille', () => {
    expect(grille).toHaveLength(42);
  });

  /*
   * La grille commence le lundi (`DAYS_SHORT` va de « Lun » à « Dim »). Le
   * 1er octobre 2026 est un jeudi : il doit donc tomber en quatrième position,
   * précédé de trois jours de septembre.
   */
  it('aligne le premier jour du mois sous le bon libellé de colonne', () => {
    expect(grille[3]).toMatchObject({ date: '2026-10-01', day: 1, isCurrentMonth: true });
    expect(grille.slice(0, 3).every(c => !c.isCurrentMonth)).toBe(true);
  });

  it('place chaque date sous la colonne qui correspond à son vrai jour', () => {
    // Le dimanche est la 7e colonne : tout index ≡ 6 (mod 7) doit être un dimanche.
    for (let i = 6; i < 42; i += 7) {
      const jour = new Date(`${grille[i].date}T12:00:00`).getDay();
      expect(jour).toBe(0);
    }
  });

  it('couvre le mois sans trou ni doublon', () => {
    const duMois = grille.filter(c => c.isCurrentMonth).map(c => c.date);
    expect(duMois).toHaveLength(31);
    expect(duMois[0]).toBe('2026-10-01');
    expect(duMois[30]).toBe('2026-10-31');
    expect(new Set(grille.map(c => c.date)).size).toBe(42);
  });

  it('enchaîne les mois sans rupture autour de la conférence', () => {
    const novembre = grilleDuMois(2026, 10);
    const premier = novembre.find(c => c.isCurrentMonth)!;
    // Le 1er novembre 2026 est un dimanche : dernière colonne de la ligne.
    expect(premier.date).toBe('2026-11-01');
    expect(novembre.indexOf(premier) % 7).toBe(6);
  });
});

describe('datesDeLaPeriode', () => {
  it('étale un événement de son premier à son dernier jour, bornes incluses', () => {
    expect(datesDeLaPeriode('2026-10-29', '2026-11-01'))
      .toEqual(['2026-10-29', '2026-10-30', '2026-10-31', '2026-11-01']);
  });

  it('rend le seul jour de début quand la fin manque ou le précède', () => {
    expect(datesDeLaPeriode('2026-10-29')).toEqual(['2026-10-29']);
    expect(datesDeLaPeriode('2026-10-29', '2026-10-28')).toEqual(['2026-10-29']);
    expect(datesDeLaPeriode('2026-10-29', '2026-10-29')).toEqual(['2026-10-29']);
  });

  /*
   * Le changement d'heure européen 2026 tombe le dimanche 25 octobre : une
   * journée de 25 heures. Une boucle qui mélange référentiels y saute ou y
   * répète un jour.
   */
  it('traverse le changement d\'heure sans sauter ni répéter un jour', () => {
    expect(datesDeLaPeriode('2026-10-23', '2026-10-27'))
      .toEqual(['2026-10-23', '2026-10-24', '2026-10-25', '2026-10-26', '2026-10-27']);
  });

  it('franchit un changement d\'année', () => {
    expect(datesDeLaPeriode('2026-12-30', '2027-01-02'))
      .toEqual(['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02']);
  });
});
