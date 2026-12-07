import { describe, it, expect } from 'vitest';
import { generateSecurePassword } from '../lib/security';

/**
 * Verrouille le générateur de mots de passe : longueur demandée, et jamais de
 * caractère ambigu (0 O 1 l I) qui se recopie mal à la main.
 */
describe('generateSecurePassword', () => {
  it('produit 14 caractères par défaut et la longueur demandée sinon', () => {
    expect(generateSecurePassword()).toHaveLength(14);
    expect(generateSecurePassword(24)).toHaveLength(24);
    expect(generateSecurePassword(0)).toBe('');
  });

  it('n’emploie jamais de caractère ambigu', () => {
    const lot = Array.from({ length: 200 }, () => generateSecurePassword(32)).join('');
    expect(lot).not.toMatch(/[0O1lI]/);
  });

  it('ne renvoie pas deux fois le même mot de passe', () => {
    expect(generateSecurePassword(20)).not.toBe(generateSecurePassword(20));
  });
});
