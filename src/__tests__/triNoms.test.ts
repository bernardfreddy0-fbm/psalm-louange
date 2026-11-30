import { describe, it, expect } from 'vitest';
import { comparerNomsFr, trierParNom, cleAnnuaire } from '../lib/triNoms';

/**
 * L'équipe compte beaucoup de prénoms accentués — Agélia, Éilyne, Kétia,
 * Sméralda. Un `.sort()` nu les rejette en fin de liste, et l'ordre paraît
 * aléatoire à l'écran. Ces tests fixent le comportement attendu.
 */
describe('tri des noms en français', () => {
  it('range les accents à leur place alphabétique, pas à la fin', () => {
    const noms = ['Zacharie', 'Éilyne', 'Agélia', 'Bernard'];
    expect([...noms].sort(comparerNomsFr)).toEqual(['Agélia', 'Bernard', 'Éilyne', 'Zacharie']);
  });

  it('un tri nu, lui, se trompe — c’est bien le défaut qu’on corrige', () => {
    // Témoin : sans localeCompare, « Éilyne » passe après « Zacharie ».
    expect([...['Zacharie', 'Éilyne']].sort()).toEqual(['Zacharie', 'Éilyne']);
    expect([...['Zacharie', 'Éilyne']].sort(comparerNomsFr)).toEqual(['Éilyne', 'Zacharie']);
  });

  it('ignore la casse', () => {
    expect(['bernard', 'Alice', 'CARL'].sort(comparerNomsFr)).toEqual(['Alice', 'bernard', 'CARL']);
  });

  it('trie une liste d’objets sans modifier l’original', () => {
    const original = [{ n: 'Wootler' }, { n: 'Agélia' }];
    const trie = trierParNom(original, o => o.n);
    expect(trie.map(o => o.n)).toEqual(['Agélia', 'Wootler']);
    expect(original.map(o => o.n)).toEqual(['Wootler', 'Agélia']);
  });

  it('gère les listes vides et à un seul élément', () => {
    expect(trierParNom([], String)).toEqual([]);
    expect(trierParNom(['seul'], String)).toEqual(['seul']);
  });
});

/**
 * L'ordre demandé porte sur le NOM DE FAMILLE, même si l'affichage reste
 * « Prénom Nom ». Trier la chaîne affichée donnerait un ordre sur le prénom :
 * correct au sens strict, mais pas ce qu'on lit comme « de A à Z ».
 */
describe('ordre annuaire — par nom de famille', () => {
  const equipe = [
    { first_name: 'Gemima',  last_name: 'Absolu' },
    { first_name: 'Guertha', last_name: 'Massillon' },
    { first_name: 'Ismaël',  last_name: 'Panier' },
    { first_name: 'Katiana', last_name: 'Nicolas' },
    { first_name: 'Sephora', last_name: 'Bernard' },
  ];

  it('range sur le nom, pas sur le prénom', () => {
    expect(trierParNom(equipe, cleAnnuaire).map(p => `${p.first_name} ${p.last_name}`))
      .toEqual([
        'Gemima Absolu',
        'Sephora Bernard',
        'Guertha Massillon',
        'Katiana Nicolas',
        'Ismaël Panier',
      ]);
  });

  it('un tri sur la chaîne affichée donnerait un AUTRE ordre — le défaut corrigé', () => {
    const parPrenom = trierParNom(equipe, p => `${p.first_name} ${p.last_name}`)
      .map(p => p.last_name);
    expect(parPrenom).toEqual(['Absolu', 'Massillon', 'Panier', 'Nicolas', 'Bernard']);
    expect(parPrenom).not.toEqual(['Absolu', 'Bernard', 'Massillon', 'Nicolas', 'Panier']);
  });

  it('départage les homonymes par le prénom — trois Bernard dans l’équipe', () => {
    const bernards = [
      { first_name: 'Sheeden',    last_name: 'Bernard' },
      { first_name: 'Freddy',     last_name: 'Bernard' },
      { first_name: 'Paul-David', last_name: 'Bernard' },
    ];
    expect(trierParNom(bernards, cleAnnuaire).map(p => p.first_name))
      .toEqual(['Freddy', 'Paul-David', 'Sheeden']);
  });

  it('range les noms accentués à leur place', () => {
    const gens = [
      { first_name: 'Daniel',   last_name: 'Zacharie' },
      { first_name: 'Sméralda', last_name: 'Élie' },
      { first_name: 'Anne',     last_name: 'Boyer' },
    ];
    expect(trierParNom(gens, cleAnnuaire).map(p => p.last_name))
      .toEqual(['Boyer', 'Élie', 'Zacharie']);
  });
});
