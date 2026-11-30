import { expect, test } from '@playwright/test';
import { installMockApi, respond } from './fixtures/mockApi';

/**
 * Formulaire de connexion (lot 2 du redesign, `docs/passation/12-design.md`).
 *
 * Avant, les libellés n'étaient pas reliés à leurs champs : un lecteur d'écran
 * annonçait deux champs sans nom, et `getByLabel` ne les trouvait pas. L'erreur
 * n'était pas annoncée non plus.
 */
test.beforeEach(async ({ page }) => {
  await installMockApi(page, {
    'GET /auth/me': respond(401, { error: 'Unauthorized' }),
    'POST /auth/refresh': respond(401, { error: 'Unauthorized' }),
    'POST /auth/login': respond(401, { error: 'Identifiants invalides' }),
  });
});

test('les champs ont un nom, le mot de passe peut s\'afficher, l\'échec est annoncé', async ({ page }) => {
  await page.goto('/connexion');
  await page.getByLabel('Adresse email').fill('membre@example.invalid');
  const mdp = page.getByLabel('Mot de passe', { exact: true });
  await mdp.fill('mauvais');
  await expect(mdp).toHaveAttribute('type', 'password');

  await page.getByRole('button', { name: 'Afficher le mot de passe' }).click();
  await expect(mdp).toHaveAttribute('type', 'text');
  await page.getByRole('button', { name: 'Masquer le mot de passe' }).click();
  await expect(mdp).toHaveAttribute('type', 'password');

  await page.getByRole('button', { name: 'Se connecter' }).click();
  await expect(page.getByRole('alert')).toHaveText('Email ou mot de passe incorrect');
  // Témoin : on est toujours sur la connexion, le verset du jour est là.
  await expect(page).toHaveURL(/\/connexion$/);
  await expect(page.getByText('Verset du jour')).toBeVisible();
});

test('réinitialisation sans jeton : le lien est déclaré invalide, sans formulaire', async ({ page }) => {
  await page.goto('/reset-password');
  await expect(page.getByRole('alert')).toContainText('Lien invalide ou expiré');
  await expect(page.getByLabel('Nouveau mot de passe')).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Retour à la connexion' })).toBeVisible();
});

test('réinitialisation : deux mots de passe différents sont refusés avant tout envoi', async ({ page }) => {
  await page.goto('/reset-password?token=jeton-de-test');
  await page.getByLabel('Nouveau mot de passe').fill('abcdefgh');
  await page.getByLabel('Confirmer le mot de passe').fill('abcdefgX');
  await page.getByRole('button', { name: 'Définir le nouveau mot de passe' }).click();
  await expect(page.getByRole('alert')).toHaveText('Les deux mots de passe ne correspondent pas');
});
