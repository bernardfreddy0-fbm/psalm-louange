import { describe, it, expect } from 'vitest';
import { normalizeTitle, matchPresentationToElement, matchPresentationToSongId } from '../lib/projectionMatch';

const seq = [
  { id: 'e1', type: 'chant', songId: 's1', songTitle: 'Tu es fidèle' },
  { id: 'e2', type: 'lecture', label: 'Psaume 100' },
  { id: 'e3', type: 'chant', songId: 's2', songTitle: 'À l’Agneau de Dieu' },
  { id: 'e4', type: 'chant', songId: 's3', songTitle: 'Que ma bouche chante ta louange' },
];

describe('normalizeTitle', () => {
  it('minuscule, sans accents ni ponctuation, espaces réduits', () => {
    expect(normalizeTitle('  À l’Agneau  de  DIEU !  ')).toBe('a l agneau de dieu');
    expect(normalizeTitle('Tu es fidèle')).toBe('tu es fidele');
  });
  it('tolère null/undefined/non-chaîne', () => {
    expect(normalizeTitle(null)).toBe('');
    expect(normalizeTitle(undefined)).toBe('');
    expect(normalizeTitle(42 as unknown as string)).toBe('');
  });
});

describe('matchPresentationToElement', () => {
  it('correspondance exacte', () => {
    expect(matchPresentationToElement('Tu es fidèle', seq)).toBe('e1');
  });

  it('insensible à la casse et aux accents (ProPresenter écrit souvent en majuscules)', () => {
    expect(matchPresentationToElement('TU ES FIDELE', seq)).toBe('e1');
    expect(matchPresentationToElement("A L'AGNEAU DE DIEU", seq)).toBe('e3');
  });

  it('ignore un suffixe ajouté par ProPresenter (tonalité, numéro)', () => {
    expect(matchPresentationToElement('Tu es fidèle (Sol)', seq)).toBe('e1');
    expect(matchPresentationToElement('03 - Tu es fidèle', seq)).toBe('e1');
  });

  it('retrouve un titre long depuis un fragment significatif', () => {
    expect(matchPresentationToElement('Que ma bouche chante', seq)).toBe('e4');
  });

  it('ne matche que les éléments de type chant', () => {
    // « Psaume 100 » est une lecture : aucun chant ne doit être retourné
    expect(matchPresentationToElement('Psaume 100', seq)).toBeNull();
  });

  it('retourne null si aucune correspondance crédible', () => {
    expect(matchPresentationToElement('Annonces de la semaine', seq)).toBeNull();
    expect(matchPresentationToElement('', seq)).toBeNull();
    expect(matchPresentationToElement('Tu es fidèle', [])).toBeNull();
  });

  it('choisit le meilleur score quand deux chants se ressemblent', () => {
    const ambigu = [
      { id: 'a', type: 'chant', songId: 'x', songTitle: 'Gloire à Dieu' },
      { id: 'b', type: 'chant', songId: 'y', songTitle: 'Gloire à Dieu au plus haut des cieux' },
    ];
    expect(matchPresentationToElement('Gloire à Dieu au plus haut des cieux', ambigu)).toBe('b');
    expect(matchPresentationToElement('Gloire à Dieu', ambigu)).toBe('a');
  });

  it('tolère des séquences invalides', () => {
    expect(matchPresentationToElement('Tu es fidèle', null)).toBeNull();
    expect(matchPresentationToElement('Tu es fidèle', [null, { type: 'chant' }])).toBeNull();
  });
});

describe('seuil — cas RÉELS mesurés en régie le 2026-07-19', () => {
  // Confrontation des 16 chants de la playlist ProPresenter « Temps de louange »
  // aux 171 titres de la bibliothèque Psalm. Ces cas sont gravés ici pour qu'une
  // future baisse du seuil ne réintroduise pas les faux appariements observés.
  const psalm = (titre: string) => [{ id: 'e1', type: 'chant', songId: 's1', songTitle: titre }];

  it('APPARIE les vrais couples (0.77 → 1.00)', () => {
    expect(matchPresentationToElement('Comment ne pas Te louer', psalm('COMMENT NE PAS TE LOUER'))).toBe('e1');
    expect(matchPresentationToElement('Je veux me réjouir dans le Dieu', psalm('JE VEUX ME REJOUIR'))).toBe('e1');
    expect(matchPresentationToElement('Béni soit ton nom là où tu donnes', psalm('BÉNI SOIT TON NOM'))).toBe('e1');
    // Créole, orthographe et accents différents — doit tout de même apparier.
    expect(matchPresentationToElement('Si ou wè ma-p viv frè mwen', psalm('SI OU WE MAP VIV'))).toBe('e1');
  });

  it('REJETTE les faux appariements que le seuil 0.6 laissait passer', () => {
    // 0.73 — chants distincts, ne partagent que « cœur »
    expect(matchPresentationToElement('Je chanterai de tout cœur', psalm('JE REVIENS AU CŒUR'))).toBeNull();
    // 0.64 — chants distincts
    expect(matchPresentationToElement('Je le loue avec ma voix, je le loue avec ma voix', psalm('JE TE LOUE'))).toBeNull();
  });

  it('REJETTE les lectures bibliques projetées (ce ne sont pas des chants)', () => {
    expect(matchPresentationToElement('Luc 17_1-37 (LSG)', psalm('JE LOUERAI L’ÉTERNEL'))).toBeNull();
    expect(matchPresentationToElement('1 Thessaloniciens 5_18-19 (LSG)', psalm('TU ES FIDELE'))).toBeNull();
  });
});

describe('matchPresentationToSongId', () => {
  it('renvoie le songId du chant apparié (ce qu attend PATCH /projection)', () => {
    expect(matchPresentationToSongId('TU ES FIDELE', seq)).toBe('s1');
    expect(matchPresentationToSongId('Que ma bouche chante', seq)).toBe('s3');
  });

  it('null si aucune correspondance, ou si le chant apparié n a pas de songId', () => {
    expect(matchPresentationToSongId('Annonces de la semaine', seq)).toBeNull();
    expect(matchPresentationToSongId('Sans Id', [{ id: 'z', type: 'chant', songTitle: 'Sans Id' }])).toBeNull();
  });
});

describe('un seul mot commun ne suffit pas — faux liens du déroulé du 5 juillet', () => {
  // Ces 3 chants sont ABSENTS de la bibliothèque Psalm. Un titre court entièrement
  // contenu dans un titre long obtenait 100 % de couverture et passait le seuil.
  const lib = (titre: string) => [{ id: 'e1', type: 'chant', songId: 's1', songTitle: titre }];

  it('rejette « QUEL AMI FIDÈLE ET TENDRE » → « TU ES FIDELE »', () => {
    expect(matchPresentationToElement('QUEL AMI FIDÈLE ET TENDRE', lib('TU ES FIDELE'))).toBeNull();
  });

  it('rejette « LE NOM DE JÉSUS EST SI DOUX » → « TON NOM »', () => {
    expect(matchPresentationToElement('LE NOM DE JÉSUS EST SI DOUX', lib('TON NOM'))).toBeNull();
  });

  it('rejette « LA PUISSANCE DE LA CROIX » → « À LA CROIX »', () => {
    expect(matchPresentationToElement('LA PUISSANCE DE LA CROIX', lib('À LA CROIX'))).toBeNull();
  });

  it('mais garde les vrais appariements à mots multiples', () => {
    // Non-régression : ceux-ci partagent PLUSIEURS mots significatifs.
    expect(matchPresentationToElement('Béni soit ton nom là où tu donnes', lib('BÉNI SOIT TON NOM'))).toBe('e1');
    expect(matchPresentationToElement('Comment ne pas Te louer', lib('COMMENT NE PAS TE LOUER'))).toBe('e1');
    expect(matchPresentationToElement('Je veux me réjouir dans le Dieu', lib('JE VEUX ME REJOUIR'))).toBe('e1');
    expect(matchPresentationToElement('Si ou wè ma-p viv frè mwen', lib('SI OU WE MAP VIV'))).toBe('e1');
  });

  it('un titre d’UN SEUL mot reste appariable à l’identique', () => {
    expect(matchPresentationToElement('HOSANNA', lib('HOSANNA'))).toBe('e1');
  });
});
