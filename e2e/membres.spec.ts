import { expect, test } from '@playwright/test';
import { setupAuthenticatedPage } from './fixtures/mockApi';
import { PERMISSIONS, TEST_USER } from './fixtures/data';

/**
 * Annuaire des membres (lot 3 du redesign, `docs/passation/12-design.md`).
 *
 * Avant : les fiches étaient des `div` cliquables, hors d'atteinte au clavier ;
 * les boutons Modifier et Supprimer de la vue liste n'apparaissaient qu'au
 * survol de la souris, donc jamais sur un téléphone ; la fiche ne se fermait pas
 * avec Échap et n'était pas annoncée comme un dialogue ; les libellés du
 * formulaire n'étaient reliés à aucun champ.
 */
const U = { ...TEST_USER, effective_permissions: [...TEST_USER.effective_permissions, 'members_manage'] };
const ROUTES = {
  'GET /auth/me': U,
  'GET /members/me': U,
  'GET /permissions': [...PERMISSIONS, { permission_key: 'members_manage', roles: 'dev' }],
  'GET /members': [
    { id: '11', first_name: 'Chloé', last_name: 'Durand', role: 'choriste', email: 'chloe@example.invalid', is_active: 1 },
    { id: '12', first_name: 'Paul', last_name: 'Zola', role: 'pasteur', is_active: 1 },
    { id: '13', first_name: 'Bruno', last_name: 'Nkosi', role: 'pianiste', is_active: 1 },
  ],
};

test('une fiche s\'ouvre au clavier, se présente comme un dialogue et se ferme avec Échap', async ({ page }) => {
  await setupAuthenticatedPage(page, ROUTES);
  await page.goto('/membres');
  const carte = page.getByRole('button', { name: /Chloé\s*Durand/ });
  await carte.focus();
  await page.keyboard.press('Enter');
  const fiche = page.getByRole('dialog', { name: 'Chloé Durand' });
  await expect(fiche).toBeVisible();
  await expect(fiche.getByRole('link', { name: 'chloe@example.invalid' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(fiche).toHaveCount(0);
});

test('vue liste : Modifier et Supprimer sont visibles sans survol', async ({ page }) => {
  await setupAuthenticatedPage(page, ROUTES);
  await page.goto('/membres');
  await page.getByRole('button', { name: 'Vue liste' }).click();
  await expect(page.getByRole('button', { name: 'Modifier Bruno Nkosi' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Supprimer Bruno Nkosi' })).toBeVisible();
});

test('le compteur « Voix » annonce ce que le filtre affiche, pasteur compris', async ({ page }) => {
  await setupAuthenticatedPage(page, ROUTES);
  await page.goto('/membres');
  const voix = page.getByRole('button', { name: /^Voix/ });
  await expect(voix).toHaveText(/Voix\s*2/);
  await voix.click();
  await expect(page.getByText('2 membres sur 3')).toBeVisible();
});

test('le formulaire de création : chaque champ est trouvé par son libellé', async ({ page }) => {
  await setupAuthenticatedPage(page, ROUTES);
  await page.goto('/membres');
  await page.getByRole('button', { name: 'Nouveau membre' }).click();
  const form = page.getByRole('dialog', { name: 'Nouveau membre' });
  await form.getByLabel('Prénom').fill('Betty');
  await form.getByLabel(/^Nom\b/).fill('Sylvestre');
  await form.getByLabel('Email').fill('betty@example.invalid');
  await form.getByLabel('Téléphone').fill('06 12 34 56 78');
  await expect(form.getByLabel('Rôle principal')).toHaveValue('choriste');
});
