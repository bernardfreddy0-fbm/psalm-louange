import { expect, test } from '@playwright/test';
import { setupAuthenticatedPage } from './fixtures/mockApi';
import { PERMISSIONS, TEST_USER } from './fixtures/data';

/**
 * Modules mis en sommeil le 2026-11-01 : Live, AEFV et Prédications ;
 * le 2026-11-29 : Conducteur (à la demande du porteur).
 *
 * Aucun usage mesuré (`docs/passation/09`, §4 : `live_services` à 0 ligne,
 * archives vidéo à 0). Leur code reste sur disque pour être retravaillé, mais
 * l'application ne doit plus y mener : ni lien dans la navigation, ni page
 * atteignable par une ancienne adresse (favori, raccourci, lien partagé).
 *
 * L'utilisateur de test a le rôle `dev`, `config_view` et `archives_view` : le profil qui
 * voyait les TROIS entrées — Live pour tous, AEFV pour les vidéastes et `dev`,
 * Prédications pour `config_view`.
 */
const U = { ...TEST_USER, effective_permissions: [...TEST_USER.effective_permissions, 'config_view', 'archives_view'] };
const ROUTES = {
  'GET /auth/me': U,
  'GET /members/me': U,
  'GET /permissions': [...PERMISSIONS, { permission_key: 'config_view', roles: 'dev' }],
};

const ANCIENNES_ADRESSES = [
  '/live', '/live/4242',
  '/video', '/video/planning', '/video/archives', '/video/archives/abc123', '/video/equipe',
  '/archives',
  '/predications',
  '/conducteur',
];

for (const chemin of ANCIENNES_ADRESSES) {
  test(`${chemin} renvoie au tableau de bord`, async ({ page }) => {
    await setupAuthenticatedPage(page, ROUTES);
    await page.goto(chemin);
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByText(/introuvable/i)).toHaveCount(0);
  });
}

test('la navigation ne propose plus Live, AEFV, Prédications ni Conducteur', async ({ page }) => {
  await setupAuthenticatedPage(page, ROUTES);
  await page.goto('/');
  const nav = page.getByRole('navigation').first();

  // Témoin : la navigation est bien rendue, avec le voisin de section de Live.
  await expect(nav.getByRole('link', { name: 'Programme' })).toBeVisible();

  for (const nom of ['Live', 'AEFV', 'Prédications', 'Conducteur']) {
    await expect(page.getByRole('link', { name: nom, exact: true })).toHaveCount(0);
  }
});
