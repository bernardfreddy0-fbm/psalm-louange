import { expect, test, type Page } from '@playwright/test';
import { setupAuthenticatedPage, respond } from './fixtures/mockApi';
import { PERMISSIONS, TEST_USER } from './fixtures/data';

/**
 * Fenêtres de la Gestion du planning — accessibilité au clavier (WCAG 2.1 AA).
 *
 * L'audit du 2026-11-29 a trouvé ces fenêtres construites à la main : le focus
 * restait sur le bouton d'ouverture, Tab sortait de la fenêtre (0 tabulation
 * sur 8 n'y restait), Échap ne fermait rien, et la plupart n'avaient ni
 * `role="dialog"` ni titre lié. Elles passent désormais par `ui/Fenetre`.
 *
 * Pour chaque fenêtre on vérifie, au clavier seul :
 *  - rôle `dialog` et nom accessible (son titre) ;
 *  - à l'ouverture, le focus est DANS la fenêtre ;
 *  - Tab et Maj+Tab y restent ;
 *  - Échap la ferme ;
 *  - le focus revient au bouton qui l'avait ouverte.
 *
 * Horloge figée au lundi 19 octobre 2026 (mêmes données que services-evenement).
 */
test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-10-19T12:00:00+02:00'));
});

const U = { ...TEST_USER, effective_permissions: [...TEST_USER.effective_permissions, 'planning_edit'] };
const MEMBRES = [
  { id: '11', first_name: 'Alice', last_name: 'Martin', role: 'dirigeant,choriste', is_active: 1, department_ids: [1] },
  { id: '12', first_name: 'Bruno', last_name: 'Nkosi', role: 'pianiste', is_active: 1, department_ids: [1] },
];
const OCTOBRE_2026 = [
  { id: '201', date: '2026-10-04', label: '', start_time: '10:00', event_id: null },
  { id: '202', date: '2026-10-11', label: '', start_time: '10:00', event_id: null },
];
const ROUTES = {
  'GET /auth/me': U,
  'GET /members/me': U,
  'GET /permissions': [...PERMISSIONS, { permission_key: 'planning_edit', roles: 'dev' }],
  'GET /planning': OCTOBRE_2026,
  'GET /members': MEMBRES,
  'GET /events': [],
  'POST /planning/sunday': respond(201, { id: '900' }),
};

const focusDansFenetre = (page: Page) =>
  page.evaluate(() => !!document.activeElement?.closest('[role="dialog"]'));

async function verifierClavier(page: Page, ouvrir: () => Promise<void>, bouton: string, titre: RegExp) {
  const declencheur = page.getByRole('button', { name: bouton, exact: true });
  await ouvrir();

  const fenetre = page.getByRole('dialog', { name: titre });
  await expect(fenetre).toBeVisible();
  await expect(fenetre).toHaveAttribute('aria-modal', 'true');
  expect(await focusDansFenetre(page), 'focus dans la fenêtre à l’ouverture').toBe(true);

  for (let i = 0; i < 12; i++) {
    await page.keyboard.press('Tab');
    expect(await focusDansFenetre(page), `Tab n°${i + 1} reste dans la fenêtre`).toBe(true);
  }
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press('Shift+Tab');
    expect(await focusDansFenetre(page), `Maj+Tab n°${i + 1} reste dans la fenêtre`).toBe(true);
  }

  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(declencheur).toBeFocused();
}

test('« Ajouter un service » : fenêtre utilisable au clavier', async ({ page }) => {
  await setupAuthenticatedPage(page, ROUTES);
  await page.goto('/planning-gestion');
  await verifierClavier(page,
    () => page.getByRole('button', { name: 'Ajouter un service', exact: true }).click(),
    'Ajouter un service', /^Nouveau service$/);
});

test('« Préparer l’année » : fenêtre utilisable au clavier', async ({ page }) => {
  await setupAuthenticatedPage(page, ROUTES);
  await page.goto('/planning-gestion');
  await verifierClavier(page,
    () => page.getByRole('button', { name: 'Préparer l’année 2026', exact: true }).click(),
    'Préparer l’année 2026', /^Préparer l’année 2026$/);
});

test('aperçu de « Régénérer » : fenêtre utilisable au clavier', async ({ page }) => {
  await setupAuthenticatedPage(page, ROUTES);
  await page.goto('/planning-gestion');
  await page.getByRole('button', { name: /^Octobre/ }).click();
  await verifierClavier(page,
    () => page.getByRole('button', { name: 'Régénérer', exact: true }).click(),
    'Régénérer', /^Prévisualisation — 2 services$/);
});

test('le premier champ du formulaire reçoit le focus, pas la croix', async ({ page }) => {
  await setupAuthenticatedPage(page, ROUTES);
  await page.goto('/planning-gestion');
  await page.getByRole('button', { name: 'Ajouter un service', exact: true }).click();
  await expect(page.getByLabel('Date *', { exact: true })).toBeFocused();
});
