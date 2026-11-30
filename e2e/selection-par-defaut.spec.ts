import { expect, test } from '@playwright/test';
import { setupAuthenticatedPage } from './fixtures/mockApi';

/**
 * Sélection par défaut — Chants.
 *
 * L'écran choisissait son service par défaut au moyen d'EFFETS (`useEffect` +
 * `setState`) que le lint signalait (react-hooks/set-state-in-effect). Il
 * dérive désormais la sélection pendant le rendu. Ce test verrouille que le
 * comportement visible n'a pas bougé. (Le test du Conducteur est parti avec la
 * mise en sommeil de la page, le 2026-11-29 ; voir modules-en-sommeil.spec.ts.)
 *
 * Horloge figée au lundi 26 octobre 2026.
 */
test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-10-26T12:00:00+01:00'));
});

const SERVICES = [
  { id: '500', date: '2026-10-18', label: 'Passé', is_jeunesse: false },
  { id: '501', date: '2026-11-01', label: 'Premier', is_jeunesse: false },
  { id: '502', date: '2026-11-08', label: 'Second', is_jeunesse: false },
];

test('Chants : le prochain dimanche est choisi, et vider le choix y ramène', async ({ page }) => {
  await setupAuthenticatedPage(page, { 'GET /planning/2026': SERVICES });
  await page.goto('/chants');

  const choix = page.locator('select').filter({ has: page.locator('option', { hasText: 'Choisir un dimanche' }) });
  await expect(choix).toHaveValue('501');
  await choix.selectOption('502');
  await expect(choix).toHaveValue('502');
  await choix.selectOption('');
  await expect(choix).toHaveValue('501');
});
