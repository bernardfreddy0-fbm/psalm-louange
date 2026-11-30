import { describe, it, expect } from 'vitest';
import { parseYoutubeDescription } from '../lib/parseYoutubeDescription';
import { parseSetlist } from '../lib/youtube';

describe('parseYoutubeDescription', () => {
  it('extrait prédicateur + thème + setlist depuis une description complète', () => {
    const desc = [
      '📖 La grâce qui transforme',
      '🎤 Prédication : Pasteur Jean',
      '',
      '🎵 SETLIST',
      '00:00 - Accueil',
      '05:30 - Saint Esprit',
    ].join('\n');

    const result = parseYoutubeDescription(desc);
    expect(result.preacher).toBe('Pasteur Jean');
    expect(result.theme).toBe('La grâce qui transforme');
    expect(result.setlist).toHaveLength(2);
    expect(result.hasData).toBe(true);
  });

  it('retourne hasData=false pour une description vide', () => {
    const result = parseYoutubeDescription('');
    expect(result).toEqual({
      preacher: null,
      theme: null,
      setlist: [],
      hasData: false,
    });
  });

  it('retourne hasData=false quand aucun champ reconnu', () => {
    const result = parseYoutubeDescription('Juste du texte libre\nsans rien de structuré');
    expect(result.preacher).toBeNull();
    expect(result.theme).toBeNull();
    expect(result.setlist).toEqual([]);
    expect(result.hasData).toBe(false);
  });

  it('tolère le prédicateur sans le label "Prédication :"', () => {
    const result = parseYoutubeDescription('🎤 Pasteur Marie');
    expect(result.preacher).toBe('Pasteur Marie');
    expect(result.hasData).toBe(true);
  });

  it('tolère le séparateur "/" dans le label de prédication', () => {
    const result = parseYoutubeDescription('🎤 Prédication / Pasteur Paul');
    expect(result.preacher).toBe('Pasteur Paul');
  });

  it('setlist seule (timecodes sans emoji) suffit à hasData=true', () => {
    const desc = '00:00 - Ouverture\n03:12 - Adoration';
    const result = parseYoutubeDescription(desc);
    expect(result.preacher).toBeNull();
    expect(result.theme).toBeNull();
    expect(result.setlist).toHaveLength(2);
    expect(result.hasData).toBe(true);
  });

  it('comportement réel : sans emoji 📖/🎤, thème et prédicateur ne sont PAS détectés', () => {
    // Le code exige l'emoji en début de ligne ; ces variantes restent donc null.
    const desc = 'Thème : La foi\nPrédication : Pasteur Luc';
    const result = parseYoutubeDescription(desc);
    expect(result.theme).toBeNull();
    expect(result.preacher).toBeNull();
    expect(result.hasData).toBe(false);
  });

  it('garde le premier 📖 / 🎤 rencontré (les suivants sont ignorés)', () => {
    const desc = ['📖 Premier thème', '📖 Second thème', '🎤 Premier prédi', '🎤 Second prédi'].join('\n');
    const result = parseYoutubeDescription(desc);
    expect(result.theme).toBe('Premier thème');
    expect(result.preacher).toBe('Premier prédi');
  });

  it('la setlist est cohérente avec parseSetlist sur la même description', () => {
    const desc = '📖 Thème\n00:00 - Chant A\n02:30 - Chant B';
    const result = parseYoutubeDescription(desc);
    expect(result.setlist).toEqual(parseSetlist(desc));
  });
});
