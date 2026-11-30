import { describe, it, expect } from 'vitest';
import { groupItemsIntoLines } from '../lib/pdfText';

describe('groupItemsIntoLines — colonnes de tableau', () => {
  // Cas RÉEL : « Culte_Louange_Musiciens.pdf » est mis en TABLEAU. Sans détection
  // d'écart, les cellules voisines se soudaient — l'import produisait
  // « Chant 1Lead : Myriamposer le regard », inexploitable.

  it('insère un espace entre deux cellules éloignées', () => {
    const items = [
      { str: 'Chant 1', x: 20, y: 500, width: 30 },
      { str: 'Lead : Myriam', x: 120, y: 500, width: 55 },
      { str: 'poser le regard', x: 220, y: 500, width: 60 },
    ];
    expect(groupItemsIntoLines(items)).toEqual(['Chant 1 Lead : Myriam poser le regard']);
  });

  it('ne coupe PAS un mot découpé en fragments contigus', () => {
    // pdf.js scinde souvent un mot ; ces fragments se touchent (écart ≈ 0).
    const items = [
      { str: 'SAIN', x: 20, y: 500, width: 20 },
      { str: 'TETÉ', x: 40, y: 500, width: 20 },
    ];
    expect(groupItemsIntoLines(items)).toEqual(['SAINTETÉ']);
  });

  it('tolère une largeur absente (retombe sur l’ancien comportement)', () => {
    const items = [
      { str: 'COMMENT NE PAS TE ', x: 20, y: 700 },
      { str: 'LOUER', x: 120, y: 700 },
    ];
    expect(groupItemsIntoLines(items)).toEqual(['COMMENT NE PAS TE LOUER']);
  });

  it('un écart juste sous le seuil ne crée pas d’espace', () => {
    const items = [
      { str: 'ab', x: 10, y: 500, width: 10 },
      { str: 'cd', x: 21, y: 500, width: 10 }, // écart = 1 pt < 2
    ];
    expect(groupItemsIntoLines(items)).toEqual(['abcd']);
  });
});

describe('groupItemsIntoLines', () => {
  it('regroupe les fragments d’une même ligne, ordonnés de gauche à droite', () => {
    // pdf.js renvoie des fragments désordonnés : on les recolle par position.
    const items = [
      { str: 'LOUER', x: 120, y: 700 },
      { str: 'COMMENT NE PAS TE ', x: 20, y: 700 },
    ];
    expect(groupItemsIntoLines(items)).toEqual(['COMMENT NE PAS TE LOUER']);
  });

  it('sépare les lignes par leur position verticale, de haut en bas', () => {
    const items = [
      { str: 'PREDICATION', x: 20, y: 600 },
      { str: 'DÉBUT DU CULTE', x: 20, y: 700 },
      { str: 'Notre Père', x: 20, y: 650 },
    ];
    // y décroissant = de haut en bas dans un PDF
    expect(groupItemsIntoLines(items)).toEqual(['DÉBUT DU CULTE', 'Notre Père', 'PREDICATION']);
  });

  it('tolère de légers écarts de y sur une même ligne (tolérance)', () => {
    // Exposants, polices mixtes : les y varient de quelques dixièmes.
    const items = [
      { str: 'Psaume ', x: 20, y: 500 },
      { str: '100', x: 70, y: 500.4 },
    ];
    expect(groupItemsIntoLines(items)).toEqual(['Psaume 100']);
  });

  it('ignore les fragments vides et normalise les espaces', () => {
    const items = [
      { str: '   ', x: 10, y: 400 },
      { str: 'Doxologie', x: 20, y: 400 },
      { str: '', x: 90, y: 400 },
    ];
    expect(groupItemsIntoLines(items)).toEqual(['Doxologie']);
  });

  it('retourne un tableau vide sur entrée vide ou invalide', () => {
    expect(groupItemsIntoLines([])).toEqual([]);
    expect(groupItemsIntoLines(null as unknown as [])).toEqual([]);
  });

  it('n’insère pas de double espace en recollant des fragments déjà espacés', () => {
    const items = [
      { str: 'Prédication ', x: 20, y: 300 },
      { str: '(Pasteur)', x: 80, y: 300 },
    ];
    expect(groupItemsIntoLines(items)).toEqual(['Prédication (Pasteur)']);
  });
});
