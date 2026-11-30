import { expect, test } from '@playwright/test';
import { setupAuthenticatedPage, respond } from './fixtures/mockApi';
import { PERMISSIONS, TEST_USER } from './fixtures/data';

/**
 * Ce que couvre cette suite : le sélecteur de départements des deux formulaires
 * de création, et le corps réellement envoyé à POST /members.
 *
 * L'enjeu est le `department_ids` : sans lui, un admin de département créait un
 * membre hors de son propre périmètre, donc invisible dans son annuaire.
 */

const DEPARTEMENTS = [
  { id: 1, code: 'LOU', name: 'Louange',   parent_id: null, admin_capabilities: [] },
  { id: 2, code: 'TEC', name: 'Technique', parent_id: null, admin_capabilities: [] },
  { id: 3, code: 'SON', name: 'Son',       parent_id: 2,    admin_capabilities: [] },
];

/** Admin général : voit tous les départements, aucun pré-coché. */
/** `members_manage` conditionne le bouton « Nouveau membre » : sans elle, le
 *  formulaire n'est jamais rendu. La fixture partagée ne la porte pas. */
const UTILISATEUR = {
  ...TEST_USER,
  effective_permissions: [...TEST_USER.effective_permissions, 'members_manage'],
};

const routesAdminGeneral = {
  'GET /auth/me': UTILISATEUR,
  'GET /members/me': UTILISATEUR,
  'GET /permissions': [
    ...PERMISSIONS,
    { permission_key: 'members_manage', roles: 'dev,responsable_louange' },
  ],
  'GET /departments': DEPARTEMENTS,
  'GET /members': [],
  'POST /members': respond(201, { id: 'nouveau-1', password: 'Provisoire12345', department_ids: [] }),
};

test.describe('Création d\'un membre — sélecteur de départements', () => {
  test('l\'annuaire propose l\'arbre des départements, enfant indenté sous son parent', async ({ page }) => {
    await setupAuthenticatedPage(page, routesAdminGeneral);
    await page.goto('/membres');

    await page.getByRole('button', { name: /nouveau membre/i }).click();
    const selecteur = page.getByTestId('selecteur-departements');
    await expect(selecteur).toBeVisible();

    for (const nom of ['Louange', 'Technique', 'Son']) {
      await expect(selecteur.getByText(nom, { exact: true })).toBeVisible();
    }
    // « Son » est enfant de « Technique » : il doit être indenté davantage.
    const retrait = async (nom: string) => {
      const ligne = selecteur.locator('label', { hasText: nom }).first();
      return Number((await ligne.evaluate(el => getComputedStyle(el).paddingLeft)).replace('px', ''));
    };
    expect(await retrait('Son')).toBeGreaterThan(await retrait('Technique'));
  });

  test('envoie les départements cochés dans le corps de POST /members', async ({ page }) => {
    const api = await setupAuthenticatedPage(page, routesAdminGeneral);
    await page.goto('/membres');

    await page.getByRole('button', { name: /nouveau membre/i }).click();
    const selecteur = page.getByTestId('selecteur-departements');
    await page.getByPlaceholder('Prénom').fill('Betty');
    await page.getByPlaceholder('Nom', { exact: true }).fill('Sylvestre');
    await page.getByPlaceholder('email@exemple.com').fill('betty@test.fr');
    await selecteur.locator('label', { hasText: 'Louange' }).first().locator('input[type=checkbox]').check();

    await page.getByRole('button', { name: /^(créer|enregistrer)/i }).click();

    await expect.poll(() => api.calls.filter(c => c.method === 'POST' && c.path === '/members').length).toBe(1);
    const envoi = api.calls.find(c => c.method === 'POST' && c.path === '/members')!;
    expect(envoi.body).toMatchObject({
      first_name: 'Betty',
      last_name: 'Sylvestre',
      email: 'betty@test.fr',
      department_ids: [1],
    });
  });

  test('un email vide est refusé côté formulaire, sans aller jusqu\'à l\'API', async ({ page }) => {
    const api = await setupAuthenticatedPage(page, routesAdminGeneral);
    await page.goto('/membres');

    await page.getByRole('button', { name: /nouveau membre/i }).click();
    await page.getByPlaceholder('Prénom').fill('Sans');
    await page.getByPlaceholder('Nom', { exact: true }).fill('Email');
    await page.getByRole('button', { name: /^(créer|enregistrer)/i }).click();

    await expect(page.getByText(/email requis/i)).toBeVisible();
    expect(api.calls.filter(c => c.method === 'POST' && c.path === '/members')).toHaveLength(0);
  });

  test('un admin de département ne voit que son périmètre, déjà coché', async ({ page }) => {
    await setupAuthenticatedPage(page, {
      ...routesAdminGeneral,
      // Admin du seul département 2 (Technique) — plus admin général.
      'GET /auth/me':    { ...UTILISATEUR, is_admin_general: false, admin_department_ids: [2] },
      'GET /members/me': { ...UTILISATEUR, is_admin_general: false, admin_department_ids: [2] },
    });
    await page.goto('/membres');

    await page.getByRole('button', { name: /nouveau membre/i }).click();
    const selecteur = page.getByTestId('selecteur-departements');

    await expect(selecteur.getByText('Technique', { exact: true })).toBeVisible();
    await expect(selecteur.getByText('Louange', { exact: true })).toHaveCount(0);
    await expect(
      selecteur.locator('label', { hasText: 'Technique' }).first().locator('input[type=checkbox]'),
    ).toBeChecked();
  });
});
