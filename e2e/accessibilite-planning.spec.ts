import { expect, test } from '@playwright/test';
import { setupAuthenticatedPage } from './fixtures/mockApi';
import { PERMISSIONS, TEST_USER } from './fixtures/data';

/**
 * Gestion du planning — corrections de l'audit d'accessibilité du 2026-11-29
 * (WCAG 2.1 AA, axe-core 4.10 : 32 boutons sans nom, contraste 1,79:1, un
 * `aria-controls` orphelin ; puis 0 violation après correction).
 *
 * Ce test ne dépend pas d'axe-core (aucune dépendance ajoutée) : il vérifie
 * directement ce qu'un lecteur d'écran et un œil malvoyant rencontrent.
 * Horloge figée au lundi 19 octobre 2026.
 */
test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-10-19T12:00:00+02:00'));
});

const U = { ...TEST_USER, effective_permissions: [...TEST_USER.effective_permissions, 'planning_edit'] };
const ROUTES = {
  'GET /auth/me': U,
  'GET /members/me': U,
  'GET /permissions': [...PERMISSIONS, { permission_key: 'planning_edit', roles: 'dev' }],
  'GET /planning': [
    { id: '201', date: '2026-10-04', label: '', start_time: '10:00', event_id: null, dirigeant_id: '11',
      assignments: [{ pole: 'choriste', user_id: '12', profiles: { first_name: 'Bruno', last_name: 'Nkosi' } }] },
    { id: '202', date: '2026-10-11', label: '', start_time: '10:00', event_id: null, is_locked: true },
  ],
  'GET /members': [
    { id: '11', first_name: 'Alice', last_name: 'Martin', role: 'dirigeant,choriste', is_active: 1, department_ids: [1] },
    { id: '12', first_name: 'Bruno', last_name: 'Nkosi', role: 'choriste', is_active: 1, department_ids: [1] },
  ],
  'GET /events': [],
};

/** Rapport de contraste WCAG entre deux couleurs CSS `rgb(…)`. */
function contraste(a: string, b: string): number {
  const lum = (c: string) => {
    const [r, g, bl] = (c.match(/\d+(\.\d+)?/g) ?? []).slice(0, 3).map(Number).map(v => {
      const x = v / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [l1, l2] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
}

test.beforeEach(async ({ page }) => {
  await setupAuthenticatedPage(page, ROUTES);
  await page.goto('/planning-gestion');
  await page.getByRole('button', { name: /^Octobre/ }).click();
});

test('les boutons à icône ont un nom : cadenas et ajout de membre', async ({ page }) => {
  await expect(page.getByRole('button', { name: 'Verrouiller le service du 4 octobre' }).first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Déverrouiller le service du 11 octobre' }).first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Ajouter : Choristes, service du 4 octobre' }).first()).toBeVisible();
  // Témoin : plus aucun bouton visible sans nom accessible.
  const sansNom = await page.locator('button:visible').evaluateAll(bs =>
    bs.filter(b => !(b.getAttribute('aria-label') || b.textContent || b.getAttribute('title') || '').trim()).length);
  expect(sansNom).toBe(0);
});

test('la recherche a une étiquette, pas seulement un texte indicatif', async ({ page }) => {
  // Le texte indicatif disparaît à la saisie : il ne vaut pas étiquette (WCAG 3.3.2).
  const champ = page.getByPlaceholder('Rechercher par dirigeant…');
  await champ.fill('Alice');
  await expect(page.getByRole('textbox', { name: 'Rechercher par dirigeant' })).toBeVisible();
  await expect(champ).toHaveAttribute('aria-label', 'Rechercher par dirigeant');
});

test('« Absences à venir » ne pointe pas vers un bloc inexistant', async ({ page }) => {
  const bouton = page.getByRole('button', { name: /Absences à venir/ });
  await expect(bouton).toBeVisible();
  const cible = await bouton.getAttribute('aria-controls');
  if (cible) await expect(page.locator(`#${cible}`)).toHaveCount(1);
});

test('le bouton WhatsApp est lisible : contraste d’au moins 4,5:1', async ({ page }) => {
  const bouton = page.getByRole('button', { name: 'WhatsApp', exact: true }).first();
  await expect(bouton).toBeVisible();
  const { texte, fond } = await bouton.evaluate(b => {
    // Le fond semi-transparent est composé sur le blanc de la carte : on le mesure peint.
    const c = getComputedStyle(b);
    const m = c.backgroundColor.match(/[\d.]+/g)!.map(Number);
    const a = m[3] ?? 1;
    const peint = m.slice(0, 3).map(v => Math.round(v * a + 255 * (1 - a)));
    return { texte: c.color, fond: `rgb(${peint.join(',')})` };
  });
  expect(contraste(texte, fond)).toBeGreaterThanOrEqual(4.5);
});

test('les boutons des cartes font au moins 24 px de haut', async ({ page }) => {
  for (const nom of ['WhatsApp', 'Dispo']) {
    const h = await page.getByRole('button', { name: nom, exact: true }).first().evaluate(b => b.getBoundingClientRect().height);
    expect(h, nom).toBeGreaterThanOrEqual(24);
  }
  const retirer = await page.getByRole('button', { name: /^Retirer / }).first().evaluate(b => b.getBoundingClientRect().height);
  expect(retirer).toBeGreaterThanOrEqual(24);
});
