import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { setupAuthenticatedPage } from './fixtures/mockApi';
import { PERMISSIONS, TEST_USER } from './fixtures/data';

/**
 * Deux aides qui vont chercher l'information là où elle sert :
 *   1. « Ajouter à mon agenda » — les services du membre dans son agenda ;
 *   2. les remplaçants suggérés du panneau « Absences à venir ».
 *
 * Horloge figée au lundi 26 octobre 2026.
 */
test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-10-26T12:00:00+01:00'));
});

test('« Ajouter à mon agenda » télécharge les services à venir et non déclinés', async ({ page }) => {
  await setupAuthenticatedPage(page, {
    'GET /planning/my': [
      { sunday_id: '300', date: '2026-10-18', role: 'Piano', confirmed: '1' },   // passé
      { sunday_id: '301', date: '2026-11-08', role: 'Piano', confirmed: null },
      { sunday_id: '302', date: '2026-11-15', role: 'Piano', confirmed: '0' },   // décliné
      { sunday_id: '303', date: '2026-11-22', role: 'Piano', confirmed: '1' },
    ],
    'GET /absences/me': [],
  });
  await page.goto('/mon-planning');

  const telechargement = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Ajouter à mon agenda' }).click();
  const fichier = await telechargement;
  expect(fichier.suggestedFilename()).toBe('mes-services-louange-aef.ics');

  const ics = readFileSync((await fichier.path())!, 'utf8');
  expect(ics.startsWith('BEGIN:VCALENDAR')).toBe(true);
  expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(2);
  expect(ics).toContain('UID:service-301-piano@psalm.a-e-f.fr');
  expect(ics).toContain('UID:service-303-piano@psalm.a-e-f.fr');
  expect(ics).not.toContain('service-300-');
  expect(ics).not.toContain('service-302-');
  await expect(page.getByText('2 services exportés').first()).toBeVisible();
});

test('sans service à venir, le bouton n\'apparaît pas', async ({ page }) => {
  await setupAuthenticatedPage(page, { 'GET /planning/my': [], 'GET /absences/me': [] });
  await page.goto('/mon-planning');
  await expect(page.getByText('Aucun service à venir')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Ajouter à mon agenda' })).toHaveCount(0);
});

const U = { ...TEST_USER, effective_permissions: [...TEST_USER.effective_permissions, 'planning_edit'] };
const ROUTES_GESTION = {
  'GET /auth/me': U,
  'GET /members/me': U,
  'GET /permissions': [...PERMISSIONS, { permission_key: 'planning_edit', roles: 'dev' }],
  'GET /members': [
    { id: '11', first_name: 'Alice', last_name: 'Martin', role: 'conducteur_louange', is_active: 1 },
    { id: '12', first_name: 'Bruno', last_name: 'Nkosi', role: 'pianiste', is_active: 1 },
    { id: '13', first_name: 'Chloé', last_name: 'Durand', role: 'pianiste', is_active: 1 },
    { id: '14', first_name: 'David', last_name: 'Roux', role: 'pianiste', is_active: 1 },
    { id: '15', first_name: 'Emma', last_name: 'Blanc', role: 'pianiste', is_active: 1 },
  ],
  'GET /planning': [
    { id: '290', date: '2026-10-04', label: '', event_id: null,
      assignments: [{ pole: 'piano', user_id: '14', profiles: { first_name: 'David', last_name: 'Roux' } }] },
    { id: '301', date: '2026-11-08', label: '', event_id: null, dirigeant_id: '11',
      assignments: [{ pole: 'piano', user_id: '12', profiles: { first_name: 'Bruno', last_name: 'Nkosi' } }] },
  ],
  'GET /absences': [
    { id: 'a1', user_id: '12', first_name: 'Bruno', last_name: 'Nkosi', date_start: '2026-11-08', date_end: '2026-11-08', type: 'vacances' },
    // Emma est absente elle aussi ce jour-là : elle ne doit pas être proposée.
    { id: 'a2', user_id: '15', first_name: 'Emma', last_name: 'Blanc', date_start: '2026-11-01', date_end: '2026-11-30', type: 'deplacement' },
  ],
  'PUT /planning/sunday/301/assign': { ok: true },
};

test('les remplaçants suggérés excluent les absents, et l\'affectation demande une confirmation', async ({ page }) => {
  const api = await setupAuthenticatedPage(page, ROUTES_GESTION);
  await page.goto('/planning-gestion');

  const groupe = page.getByRole('group', { name: 'Remplaçants suggérés pour Bruno Nkosi' });
  const choix = groupe.getByRole('button');
  // Chloé n'a jamais servi : elle passe avant David, dont le dernier service est le 4 oct.
  await expect(choix).toHaveCount(2);
  await expect(choix.nth(0)).toContainText('Chloé Durand');
  await expect(choix.nth(0)).toContainText('jamais programmé');
  await expect(choix.nth(1)).toContainText('David Roux');
  await expect(choix.nth(1)).toContainText(/dernier dim\.? 4 oct/);
  await expect(groupe).not.toContainText('Emma Blanc');

  // Un clic choisit, il n'écrit rien.
  await choix.nth(0).click();
  expect(api.callsTo('/planning/sunday/301/assign')).toHaveLength(0);

  await page.getByRole('button', { name: 'Confirmer le remplacement' }).click();
  await expect.poll(() => api.callsTo('/planning/sunday/301/assign').length).toBe(1);
  const corps = api.callsTo('/planning/sunday/301/assign')[0].body as { dirigeant_id: string; poles: Record<string, string[]> };
  expect(corps.dirigeant_id).toBe('11');          // le reste du service est intact
  expect(corps.poles.piano).toEqual(['13']);      // Chloé prend la place de Bruno
});

test('un service verrouillé montre les suggestions sans permettre l\'affectation', async ({ page }) => {
  const planning = ROUTES_GESTION['GET /planning'].map(s => s.id === '301' ? { ...s, is_locked: true } : s);
  await setupAuthenticatedPage(page, { ...ROUTES_GESTION, 'GET /planning': planning });
  await page.goto('/planning-gestion');
  const groupe = page.getByRole('group', { name: 'Remplaçants suggérés pour Bruno Nkosi' });
  await expect(groupe).toContainText('Service verrouillé');
  await expect(groupe.getByRole('button').first()).toBeDisabled();
});
