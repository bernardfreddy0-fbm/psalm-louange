import { describe, it, expect } from 'vitest';
import { estActif } from '../lib/api';

/**
 * Régression : le module Accès & rôles testait `String(is_active) !== '0'`,
 * hérité de l'API PHP qui renvoyait '0'/'1'. L'API Hono renvoie des booléens
 * JSON — `String(false)` vaut 'false', jamais '0' — si bien que TOUS les
 * comptes ressortaient « Actif » alors que l'annuaire, qui testait la valeur
 * truthy, les masquait. Une même personne pouvait donc être « Actif » d'un côté
 * et absente de l'autre.
 */
describe('estActif — source unique de vérité pour l\'annuaire et la console', () => {
  it('lit les booléens renvoyés par l\'API', () => {
    expect(estActif({ is_active: true })).toBe(true);
    expect(estActif({ is_active: false })).toBe(false);
  });

  it('traite la colonne nullable comme active (default true en base)', () => {
    expect(estActif({ is_active: null })).toBe(true);
    expect(estActif({ is_active: undefined })).toBe(true);
    expect(estActif({})).toBe(true);
  });

  it('tolère encore les formes héritées de l\'API PHP', () => {
    expect(estActif({ is_active: '1' })).toBe(true);
    expect(estActif({ is_active: 1 })).toBe(true);
    expect(estActif({ is_active: '0' })).toBe(false);
    expect(estActif({ is_active: 0 })).toBe(false);
    expect(estActif({ is_active: 'false' })).toBe(false);
  });
});
