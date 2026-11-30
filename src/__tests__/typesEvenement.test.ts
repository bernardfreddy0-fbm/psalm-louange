import { describe, it, expect } from 'vitest';
import { couleurTypeEvenement } from '../lib/typesEvenement';

describe('couleurTypeEvenement', () => {
  it('donne au type conférence sa couleur rose, celle de la page Événements', () => {
    expect(couleurTypeEvenement('conference').dot).toContain('pink');
  });

  it('retombe sur la couleur neutre pour un type inconnu ou absent', () => {
    for (const v of ['inexistant', null, undefined]) {
      expect(couleurTypeEvenement(v).dot).toContain('slate');
    }
  });
});
