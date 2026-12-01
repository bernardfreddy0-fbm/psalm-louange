import { expect, test, type Route } from '@playwright/test';
import { setupAuthenticatedPage, respond } from './fixtures/mockApi';
import { PERMISSIONS, TEST_USER } from './fixtures/data';

/**
 * Le clignotement au rechargement (constaté le 2026-12-01 sur psalm.a-e-f.fr,
 * enregistrement d'écran à l'appui) : à chaque F5, écran entièrement vide le
 * temps que `/auth/me` puis `/permissions` répondent, puis squelette gris,
 * puis la page.
 *
 * Désormais la session de l'onglet est réaffichée immédiatement et l'API la
 * confirme en arrière-plan. Ces tests retiennent volontairement la réponse de
 * `/auth/me` au rechargement : la page doit déjà être là pendant ce temps, et
 * une session refusée doit toujours renvoyer à la connexion.
 */

const U = { ...TEST_USER, role: 'responsable_louange' };
const P = [...PERMISSIONS, { permission_key: 'members_manage', roles: 'responsable_louange' }];
const ROUTES = {
  'GET /auth/me': U,
  'GET /members/me': U,
  'GET /permissions': P,
  'GET /members': [{ id: '11', first_name: 'Chloé', last_name: 'Durand', role: 'choriste', is_active: 1 }],
};

/** Retient `/auth/me` jusqu'à ce que le test le libère. */
async function retenirAuthMe(page: import('@playwright/test').Page) {
  let liberer: () => void = () => {};
  const libere = new Promise<void>(r => { liberer = r; });
  await page.route('**/__mock-api/auth/me', async (route: Route) => {
    await libere;
    await route.fallback();
  });
  return liberer;
}

test('au rechargement, la page réapparaît sans attendre la vérification de session', async ({ page }) => {
  await setupAuthenticatedPage(page, ROUTES);
  await page.goto('/membres');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

  const liberer = await retenirAuthMe(page);
  await page.reload();

  // `/auth/me` n'a pas encore répondu : le menu et la page sont pourtant là.
  await expect(page.getByRole('navigation', { name: 'Menu latéral' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page).toHaveURL(/\/membres$/);

  liberer();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
});

test('une session refusée au rechargement renvoie toujours à la connexion', async ({ page }) => {
  let refuser = false;
  await setupAuthenticatedPage(page, {
    ...ROUTES,
    'GET /auth/me': () => (refuser ? respond(401, { error: 'Session expirée' }) : U),
    'POST /auth/refresh': () => respond(401, { error: 'Session expirée' }),
  });
  await page.goto('/membres');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

  refuser = true;
  await page.reload();
  await expect(page).toHaveURL(/\/connexion$/);

  // La session oubliée ne revient pas au rechargement suivant.
  await page.reload();
  await expect(page).toHaveURL(/\/connexion$/);
});
