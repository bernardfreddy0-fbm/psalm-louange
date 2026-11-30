import { describe, it, expect } from 'vitest';
import { parseBibleReference, linkSongsToLibrary } from '../lib/programmeEnrich';

describe('parseBibleReference', () => {
  it('découpe livre / chapitre / versets (format réel « ÉPHÉSIENS 2.1-9 »)', () => {
    expect(parseBibleReference('ÉPHÉSIENS 2.1-9')).toEqual({
      book: 'ÉPHÉSIENS', chapter: '2', verses: '1-9',
    });
  });

  it('accepte les deux-points et les espaces', () => {
    expect(parseBibleReference('Psaume 18:2-7')).toEqual({ book: 'Psaume', chapter: '18', verses: '2-7' });
    expect(parseBibleReference('Jean 3 16')).toEqual({ book: 'Jean', chapter: '3', verses: '16' });
  });

  it('gère un livre numéroté', () => {
    expect(parseBibleReference('1 Corinthiens 13.4-7')).toEqual({
      book: '1 Corinthiens', chapter: '13', verses: '4-7',
    });
  });

  it('chapitre seul, sans versets', () => {
    expect(parseBibleReference('Psaume 100')).toEqual({ book: 'Psaume', chapter: '100', verses: null });
  });

  it('ne retient que la PREMIÈRE référence quand il y en a plusieurs', () => {
    // Cas réel : « PSAUME 18.2-7 / APOCALYPSE 1.17-18 »
    expect(parseBibleReference('PSAUME 18.2-7 / APOCALYPSE 1.17-18')?.book).toBe('PSAUME');
  });

  it('retourne null si ce n’est pas une référence', () => {
    expect(parseBibleReference('SALUTATIONS ET INTRODUCTION')).toBeNull();
    expect(parseBibleReference('')).toBeNull();
    expect(parseBibleReference(null)).toBeNull();
  });
});

describe('linkSongsToLibrary', () => {
  const bibliotheque = [
    { id: '1', title: 'VASE D’ARGILE', author: 'Anonyme', key: 'Ré' },
    { id: '2', title: 'LA PUISSANCE DE LA CROIX', author: 'Getty' },
    { id: '3', title: 'COMMENT NE PAS TE LOUER' },
  ];

  it('relie un chant à la bibliothèque et récupère son auteur', () => {
    const [el] = linkSongsToLibrary(
      [{ id: 'a', type: 'chant', songTitle: 'VASE D’ARGILE', songKey: 'DO#' }],
      bibliotheque,
    );
    expect(el.songId).toBe('1');
    expect(el.songAuthor).toBe('Anonyme');
  });

  it('conserve la tonalité DU DÉROULÉ, pas celle de la bibliothèque', () => {
    // Le chant est transposé pour ce dimanche : le document fait foi.
    const [el] = linkSongsToLibrary(
      [{ id: 'a', type: 'chant', songTitle: 'VASE D’ARGILE', songKey: 'DO#' }],
      bibliotheque,
    );
    expect(el.songKey).toBe('DO#');
  });

  it('tolère casse, accents et mots supplémentaires', () => {
    const [el] = linkSongsToLibrary(
      [{ id: 'a', type: 'chant', songTitle: 'la puissance de la croix' }],
      bibliotheque,
    );
    expect(el.songId).toBe('2');
  });

  it('laisse songId absent si le chant n’est pas dans la bibliothèque', () => {
    const [el] = linkSongsToLibrary(
      [{ id: 'a', type: 'chant', songTitle: 'UN CHANT INCONNU AU BATAILLON' }],
      bibliotheque,
    );
    expect(el.songId).toBeUndefined();
  });

  it('ne touche pas aux éléments qui ne sont pas des chants', () => {
    const [el] = linkSongsToLibrary(
      [{ id: 'a', type: 'lecture', label: 'VASE D’ARGILE' }],
      bibliotheque,
    );
    expect(el.songId).toBeUndefined();
  });

  it('tolère une bibliothèque vide ou invalide', () => {
    const els = [{ id: 'a', type: 'chant' as const, songTitle: 'X' }];
    expect(linkSongsToLibrary(els, [])[0].songId).toBeUndefined();
    expect(linkSongsToLibrary(els, null as never)[0].songId).toBeUndefined();
  });
});
