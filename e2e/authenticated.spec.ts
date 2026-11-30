import { expect, test } from '@playwright/test';
import { setupAuthenticatedPage } from './fixtures/mockApi';
import { collectErrors } from './fixtures/console';
import { SUNDAY_ID, liveResponse } from './fixtures/data';

/**
 * Ce que couvre cette suite : tout ce qui se trouve DERRIÈRE le mur de
 * connexion. Le smoke non authentifié (`smoke.spec.ts`) s'arrêtait à la page de
 * login, donc l'essentiel de l'application n'était jamais exécuté en CI.
 */

/** Les pages atteignables avec le rôle `dev` et un texte qui prouve le rendu. */
const PAGES: Array<{ path: string; nom: string; attendu: RegExp }> = [
  { path: '/', nom: 'Tableau de bord', attendu: /./ },
  { path: '/mon-planning', nom: 'Mon planning', attendu: /planning/i },
  { path: '/absences', nom: 'Absences', attendu: /absence/i },
  { path: '/chants', nom: 'Chants & projection', attendu: /chant/i },
  { path: '/programme', nom: 'Programme du culte', attendu: /programme/i },
  { path: '/membres', nom: 'Membres', attendu: /membre/i },
  { path: '/planning-gestion', nom: 'Gestion du planning', attendu: /planning/i },
  { path: '/profil', nom: 'Profil', attendu: /profil/i },
];

test.describe('Pages authentifiées', () => {
  for (const { path, nom, attendu } of PAGES) {
    test(`${nom} (${path}) se rend sans erreur`, async ({ page }) => {
      const errors = collectErrors(page);
      await setupAuthenticatedPage(page, {
        [`GET /live/${SUNDAY_ID}`]: liveResponse(),
      });

      await page.goto(path);
      await page.waitForLoadState('networkidle');

      // 1. On n'a pas été renvoyé sur la page de connexion : la session tient.
      await expect(page).not.toHaveURL(/\/connexion/);

      // 2. La page a réellement rendu du contenu (pas d'écran blanc).
      const body = page.locator('body');
      await expect(body).not.toBeEmpty();
      const texte = await body.innerText();
      expect(texte.length, `Page ${path} quasi vide`).toBeGreaterThan(20);
      expect(texte).toMatch(attendu);

      // 3. Aucune exception JS ni erreur console fatale.
      expect(errors.fatal(), `Erreurs sur ${path} : ${errors.report()}`).toHaveLength(0);
    });
  }

  test('la navigation principale est rendue une fois connecté', async ({ page }) => {
    await setupAuthenticatedPage(page);
    await page.goto('/');
    await page.waitForLoadState('networkidle');

    // AppLayout n'est monté que derrière RequireAuth : sa présence prouve que
    // le mur d'auth a bien été franchi, pas seulement qu'une page s'affiche.
    await expect(page.getByRole('navigation').first()).toBeVisible();
  });

  test('le harnais est hermétique : aucune sortie vers un service réel', async ({ page }) => {
    // Régression trouvée en écrivant ce harnais : l'app appelait l'API push de
    // PRODUCTION (429 en rafale) et l'API YouTube avec la vraie clé compilée
    // dans le bundle. Un test E2E ne doit toucher aucun service réel — sans
    // quoi il consomme du quota, dépend d'une disponibilité externe, et fait
    // fuiter son existence hors du poste de dev.
    const api = await setupAuthenticatedPage(page, {
      [`GET /live/${SUNDAY_ID}`]: liveResponse(),
    });

    for (const chemin of ['/', '/programme', '/chants', '/membres']) {
      await page.goto(chemin);
      await page.waitForLoadState('networkidle');
    }

    expect(
      api.blockedExternal,
      `Requêtes sortantes vers l'extérieur :\n  - ${api.blockedExternal.join('\n  - ')}`,
    ).toEqual([]);
  });

  test('la session passe par le COOKIE, jamais par un jeton lisible en JS', async ({ page }) => {
    // Garde-fou du point 1 du plan de sécurisation : les jetons ne doivent plus
    // vivre dans `localStorage`, où le moindre XSS les lirait. Le front garde un
    // chemin de transition qui envoie `Authorization` si un jeton hérité traîne
    // encore ; ce test échouera le jour où quelqu'un le remettra à écrire.
    const entetesAuth: string[] = [];
    page.on('request', (req) => {
      const v = req.headers()['authorization'];
      if (v) entetesAuth.push(`${req.method()} ${new URL(req.url()).pathname} → ${v}`);
    });

    await setupAuthenticatedPage(page, { [`GET /live/${SUNDAY_ID}`]: liveResponse() });
    await page.goto('/');
    await page.waitForLoadState('networkidle');

    // La session tient : c'est donc bien le cookie qui a authentifié.
    await expect(page).not.toHaveURL(/\/connexion/);
    expect(
      entetesAuth,
      `En-têtes Authorization envoyés :\n  - ${entetesAuth.join('\n  - ')}`,
    ).toEqual([]);

    const stockage = await page.evaluate(() => ({
      acces: localStorage.getItem('aef_token'),
      refresh: localStorage.getItem('aef_refresh_token'),
      herite: localStorage.getItem('aef_user_token'),
    }));
    expect(stockage).toEqual({ acces: null, refresh: null, herite: null });
  });

  test('une session invalide (401) renvoie vers la connexion', async ({ page }) => {
    // Reproduit une session expirée : le jeton est présent mais l'API le rejette.
    const { respond } = await import('./fixtures/mockApi');
    await setupAuthenticatedPage(page, {
      'GET /auth/me': respond(401, { error: 'Unauthorized' }),
      'POST /auth/refresh': respond(401, { error: 'Unauthorized' }),
    });

    await page.goto('/');
    await expect(page).toHaveURL(/\/connexion/);
    await expect(page.getByRole('heading', { name: 'Église AEF' })).toBeVisible();
  });
});
