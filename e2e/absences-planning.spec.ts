import { expect, test } from '@playwright/test';
import { setupAuthenticatedPage } from './fixtures/mockApi';
import { PERMISSIONS, TEST_USER } from './fixtures/data';

/**
 * Rapprochement absences ↔ planning : le panneau « Absences à venir » de la
 * gestion du planning.
 *
 * Avant lui, une absence déclarée un mois à l'avance n'apparaissait qu'en barrant
 * un nom dans le kanban — du mois affiché, et seulement si l'on allait le voir.
 *
 * Horloge figée au lundi 26 octobre 2026 : le mois affiché par défaut est donc
 * octobre, vide, et les services sont en novembre — ce qui permet de vérifier
 * que « Voir le service » amène bien le kanban sur le bon mois.
 */
const U = { ...TEST_USER, effective_permissions: [...TEST_USER.effective_permissions, 'planning_edit'] };

const MEMBRES = [
  { id: '11', first_name: 'Alice', last_name: 'Martin', role: 'conducteur_louange,choriste', is_active: 1, department_ids: [1] },
  { id: '12', first_name: 'Bruno', last_name: 'Nkosi', role: 'pianiste', is_active: 1, department_ids: [1] },
  { id: '13', first_name: 'Chloé', last_name: 'Durand', role: 'sonorisateur', is_active: 1, department_ids: [1] },
];

const PLANNING = [
  {
    id: '301', date: '2026-11-08', label: '', start_time: '10:00', event_id: null,
    dirigeant_id: '11',
    assignments: [{ pole: 'piano', user_id: '12', profiles: { first_name: 'Bruno', last_name: 'Nkosi' } }],
  },
  { id: '302', date: '2026-11-15', label: '', start_time: '10:00', event_id: null, assignments: [] },
];

const ABSENCES = [
  // Programmé au piano le 8 : à remplacer.
  { id: 'a1', user_id: '12', first_name: 'Bruno', last_name: 'Nkosi', date_start: '2026-11-07', date_end: '2026-11-09',
    type: 'vacances', reason: 'Mariage de ma sœur' },
  // Rien d'affecté le 15, mais la seule conductrice sera absente.
  { id: 'a2', user_id: '11', first_name: 'Alice', last_name: 'Martin', date_start: '2026-11-15', date_end: '2026-11-15',
    type: 'maladie', reason: 'Opération prévue' },
  // Témoin hors horizon (8 semaines) : ne doit pas apparaître.
  { id: 'a3', user_id: '13', first_name: 'Chloé', last_name: 'Durand', date_start: '2027-02-01', date_end: '2027-02-28',
    type: 'deplacement', reason: null },
];

const ROUTES = {
  'GET /auth/me': U,
  'GET /members/me': U,
  'GET /permissions': [...PERMISSIONS, { permission_key: 'planning_edit', roles: 'dev' }],
  'GET /planning': PLANNING,
  'GET /members': MEMBRES,
  'GET /absences': ABSENCES,
};

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-10-26T12:00:00+01:00'));
});

test('le panneau signale le poste à remplacer et les absents service par service', async ({ page }) => {
  await setupAuthenticatedPage(page, ROUTES);
  await page.goto('/planning-gestion');

  const panneau = page.getByRole('region', { name: 'Absences à venir' });
  await expect(panneau).toBeVisible();
  await expect(panneau.getByText('1 à remplacer')).toBeVisible();

  // 1. Le poste à remplacer : Bruno, au piano, le dimanche 8.
  const aRemplacer = panneau.getByRole('list', { name: 'Postes à remplacer' }).getByRole('listitem');
  await expect(aRemplacer).toHaveCount(1);
  await expect(aRemplacer.first()).toContainText('Bruno Nkosi');
  await expect(aRemplacer.first()).toContainText('Piano');
  await expect(aRemplacer.first()).toContainText('Vacances');
  await expect(aRemplacer.first()).toContainText(/dim\.? 8 nov/);

  // 2. Le 15 : la seule conductrice est absente — le poste est découvert.
  const parService = panneau.getByRole('list', { name: 'Absences par service' }).getByRole('listitem');
  await expect(parService).toHaveCount(2);
  await expect(parService.nth(1)).toContainText(/dim\.? 15 nov/);
  await expect(parService.nth(1)).toContainText('Dirigeant 1/1');
  await expect(parService.nth(1)).toContainText('Alice Martin');
  await expect(parService.nth(1)).toContainText("Personne d'autre pour tenir ce poste");

  // Le motif est privé : seul le type s'affiche.
  await expect(panneau).not.toContainText('Mariage');
  await expect(panneau).not.toContainText('Opération');
  // Témoin hors horizon.
  await expect(panneau).not.toContainText('Chloé Durand');
});

test('« Voir le service » amène le kanban sur le mois du service', async ({ page }) => {
  await setupAuthenticatedPage(page, ROUTES);
  await page.goto('/planning-gestion');

  await expect(page.getByText('Aucun service planifié pour Octobre 2026')).toBeVisible();
  await page.getByRole('button', { name: 'Voir le service' }).click();
  await expect(page.getByText('2 services', { exact: true })).toBeVisible();
});

test('sans absence déclarée, le panneau le dit en une ligne', async ({ page }) => {
  await setupAuthenticatedPage(page, { ...ROUTES, 'GET /absences': [] });
  await page.goto('/planning-gestion');

  const panneau = page.getByRole('region', { name: 'Absences à venir' });
  await expect(panneau.getByText('Aucune absence déclarée sur les 8 prochaines semaines')).toBeVisible();
  await expect(panneau.getByRole('list')).toHaveCount(0);
});
