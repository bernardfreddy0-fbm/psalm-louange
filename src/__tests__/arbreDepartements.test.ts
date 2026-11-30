import { describe, it, expect } from 'vitest';
import { aplatirArbre } from '../lib/arbreDepartements';
import type { Department } from '../lib/departments';

const d = (id: number, name: string, parent_id: number | null = null): Department =>
  ({ id, code: name.toUpperCase(), name, parent_id, admin_capabilities: [] });

describe('aplatirArbre — ordre d\'affichage du sélecteur', () => {
  it('place chaque enfant sous son parent, indenté', () => {
    const arbre = aplatirArbre([d(3, 'Son', 1), d(1, 'Technique'), d(2, 'Louange'), d(4, 'Vidéo', 1)]);
    expect(arbre.map(l => [l.dept.name, l.niveau])).toEqual([
      ['Louange', 0],
      ['Technique', 0],
      ['Son', 1],
      ['Vidéo', 1],
    ]);
  });

  /*
   * Un admin de département ne reçoit que SES départements : le parent est
   * souvent absent de la liste. Sans ce rattrapage, l'enfant n'aurait aucune
   * racine et deviendrait impossible à cocher.
   */
  it('traite comme racine un département dont le parent est hors de la liste', () => {
    const arbre = aplatirArbre([d(4, 'Vidéo', 1)]);
    expect(arbre.map(l => [l.dept.name, l.niveau])).toEqual([['Vidéo', 0]]);
  });

  it('ne boucle pas sur un cycle et n\'y perd aucun département', () => {
    const arbre = aplatirArbre([d(1, 'A', 2), d(2, 'B', 1), d(3, 'C')]);
    expect(arbre.map(l => l.dept.name).sort()).toEqual(['A', 'B', 'C']);
  });

  it('n\'invente rien sur une liste vide', () => {
    expect(aplatirArbre([])).toEqual([]);
  });
});
