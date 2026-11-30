import { expect, test } from '@playwright/test';
import { setupAuthenticatedPage } from './fixtures/mockApi';
import { PERMISSIONS, TEST_USER } from './fixtures/data';

/**
 * Présence — fusion de Disponibilités, Absences et confirmation
 * (docs/passation/11-presence.md).
 *
 * Avant : un membre qui cliquait « Absent » dans Mon planning ou « Non
 * disponible » dans Disponibilités pouvait être reprogrammé le jour même — le
 * planning ne lisait que les absences, que seul le responsable pouvait saisir.
 *
 * Horloge figée au lundi 26 octobre 2026.
 */
test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-10-26T12:00:00+01:00'));
});

const MES_SERVICES = [
  { sunday_id: '301', date: '2026-11-08', role: 'Piano', confirmed: null },
  { sunday_id: '302', date: '2026-11-22', role: 'Piano', confirmed: null },
];

test('Disponibilités a disparu : la navigation n\'y mène plus, l\'ancienne adresse ouvre Mon planning', async ({ page }) => {
  await setupAuthenticatedPage(page, { 'GET /planning/my': MES_SERVICES });
  await page.goto('/disponibilites');
  await expect(page).toHaveURL(/\/mon-planning$/);
  await expect(page.getByRole('region', { name: 'Mes absences' })).toBeVisible();
  // Témoin : la navigation est rendue, avec « Mon planning ».
  const nav = page.getByRole('navigation').first();
  await expect(nav.getByRole('link', { name: 'Mon planning' })).toBeVisible();
  await expect(page.getByRole('link', { name: /^Disponibilit/ })).toHaveCount(0);
});

test('le membre déclare lui-même une absence, et voit les services qu\'elle touche', async ({ page }) => {
  const api = await setupAuthenticatedPage(page, {
    'GET /planning/my': MES_SERVICES,
    'GET /absences/me': [],
    'POST /absences': { ids: ['900'], group_id: null, count: 1 },
  });
  await page.goto('/mon-planning');

  const section = page.getByRole('region', { name: 'Mes absences' });
  await section.getByRole('button', { name: 'Je ne serai pas là' }).click();
  const form = section.getByRole('form', { name: 'Déclarer une absence' });
  await form.getByLabel('Du').fill('2026-11-07');
  await form.getByLabel('Au (inclus)').fill('2026-11-09');
  await form.getByLabel('Type').selectOption('vacances');

  // Le 8 est un service où il est programmé ; le 22, hors période, ne l'est pas.
  const alerte = form.getByRole('status');
  await expect(alerte).toContainText('Vous êtes programmé sur cette période');
  await expect(alerte).toContainText(/dim\.? 8 nov/);
  await expect(alerte).not.toContainText(/22 nov/);

  await form.getByRole('button', { name: 'Enregistrer' }).click();
  await expect.poll(() => api.callsTo('/absences').filter(c => c.method === 'POST').length).toBe(1);
  const envoi = api.callsTo('/absences').find(c => c.method === 'POST')!;
  // Pas de user_id : c'est pour soi-même que le membre déclare.
  expect(envoi.body).toEqual({
    type: 'vacances',
    periods: [{ date_start: '2026-11-07', date_end: '2026-11-09', start_moment: 'am', end_moment: 'pm' }],
  });
});

test('une période dont la fin précède le début est refusée sans appel à l\'API', async ({ page }) => {
  const api = await setupAuthenticatedPage(page, { 'GET /planning/my': MES_SERVICES, 'GET /absences/me': [] });
  await page.goto('/mon-planning');
  const section = page.getByRole('region', { name: 'Mes absences' });
  await section.getByRole('button', { name: 'Je ne serai pas là' }).click();
  const form = section.getByRole('form', { name: 'Déclarer une absence' });
  await form.getByLabel('Du').fill('2026-11-09');
  // `min` du champ empêche de choisir au clavier une fin antérieure ; on force la valeur.
  await form.getByLabel('Au (inclus)').evaluate((el: HTMLInputElement) => {
    el.removeAttribute('min');
  });
  await form.getByLabel('Au (inclus)').fill('2026-11-07');
  await form.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(form.getByRole('alert')).toContainText('ne peut pas précéder');
  expect(api.callsTo('/absences').filter(c => c.method === 'POST')).toHaveLength(0);
});

test('« Je ne peux plus » est enregistré sur le service', async ({ page }) => {
  const api = await setupAuthenticatedPage(page, {
    'GET /planning/my': MES_SERVICES,
    'GET /absences/me': [],
    'PUT /planning/sunday/301/confirm': { ok: true },
  });
  await page.goto('/mon-planning');
  // Le premier « Je ne peux plus » est celui du prochain service (le 8).
  await page.getByRole('button', { name: 'Je ne peux plus' }).first().click();
  await expect.poll(() => api.callsTo('/planning/sunday/301/confirm').length).toBe(1);
  expect(api.callsTo('/planning/sunday/301/confirm')[0].body).toEqual({ confirmed: false });
});

test('un service décliné ne compte plus « à confirmer »', async ({ page }) => {
  await setupAuthenticatedPage(page, {
    'GET /planning/my': [
      { sunday_id: '301', date: '2026-11-08', role: 'Piano', confirmed: null },
      { sunday_id: '302', date: '2026-11-22', role: 'Piano', confirmed: '0' },
      { sunday_id: '303', date: '2026-12-06', role: 'Piano', confirmed: '1' },
    ],
    'GET /absences/me': [],
  });
  await page.goto('/mon-planning');
  await expect(page.getByText('1 à confirmer', { exact: true })).toBeVisible();
});

/** Côté responsable : le refus remonte dans le panneau « Absences à venir ». */
test('un « Je ne peux plus » apparaît dans le panneau du responsable, comme une absence', async ({ page }) => {
  const U = { ...TEST_USER, effective_permissions: [...TEST_USER.effective_permissions, 'planning_edit'] };
  await setupAuthenticatedPage(page, {
    'GET /auth/me': U,
    'GET /members/me': U,
    'GET /permissions': [...PERMISSIONS, { permission_key: 'planning_edit', roles: 'dev' }],
    'GET /members': [
      { id: '12', first_name: 'Bruno', last_name: 'Nkosi', role: 'pianiste', is_active: 1 },
      { id: '13', first_name: 'Chloé', last_name: 'Durand', role: 'choriste', is_active: 1 },
    ],
    'GET /planning': [{
      id: '301', date: '2026-11-08', label: '', event_id: null,
      assignments: [
        { pole: 'piano', user_id: '12', confirmed: '0', profiles: { first_name: 'Bruno', last_name: 'Nkosi' } },
        // Témoin : confirmé, il ne doit pas être signalé.
        { pole: 'choriste', user_id: '13', confirmed: '1', profiles: { first_name: 'Chloé', last_name: 'Durand' } },
      ],
    }],
    'GET /absences': [],
  });
  await page.goto('/planning-gestion');

  const aRemplacer = page.getByRole('region', { name: 'Absences à venir' })
    .getByRole('list', { name: 'Postes à remplacer' }).getByRole('listitem');
  await expect(aRemplacer).toHaveCount(1);
  await expect(aRemplacer.first()).toContainText('Bruno Nkosi');
  await expect(aRemplacer.first()).toContainText('Indisponible');
});
