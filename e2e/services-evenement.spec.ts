import { expect, test } from '@playwright/test';
import { setupAuthenticatedPage, respond } from './fixtures/mockApi';
import { PERMISSIONS, TEST_USER } from './fixtures/data';

/**
 * Ce que couvre cette suite : la création d'un service depuis « Gestion du
 * planning ». Avant cette tâche, aucun écran ne le permettait — les services
 * n'existaient que par génération automatique, douze dimanches d'avance.
 *
 * `planning_edit` conditionne le rendu de la page (garde `isAdmin`) : sans
 * elle, la page affiche « Accès réservé » et le bouton n'est jamais rendu.
 * La fixture partagée ne la porte pas.
 */
const U = { ...TEST_USER, effective_permissions: [...TEST_USER.effective_permissions, 'planning_edit'] };

/**
 * Conférence multi-jours (29 oct. → 1er nov. 2026) utilisée par les tests de
 * la Task 7 (`/evenements`, panneau « Sessions de louange »). `end_date` >
 * `date` est ce qui déclenche l'affichage de la fiche.
 */
const CONFERENCE = {
  id: '4',
  title: 'Conférence 2026',
  date: '2026-10-29',
  end_date: '2026-11-01',
  type: 'conference',
};

/**
 * ⚠️ L'horloge du navigateur est FIGÉE au 19 octobre 2026.
 *
 * Toute cette suite épingle des dates absolues — la conférence du 29 oct. au
 * 1er nov., des sessions d'octobre, des fichiers `planning-octobre-2026.pdf`,
 * un export à cheval sur octobre et novembre. Écrite quand ces dates étaient
 * futures, elle s'est mise à échouer TOUTE SEULE le 1er novembre : la vue
 * liste n'affichait alors que ce qui commençait aujourd'hui ou plus tard, et la
 * conférence venait de commencer. Ce défaut est corrigé depuis (voir le test
 * « un événement EN COURS… ») ; l'horloge reste figée parce que les autres
 * dates en dur, elles, expireraient quand même.
 *
 * `calendrier-evenements.spec.ts` a réglé le même problème (#111) en calculant
 * ses dates depuis aujourd'hui. Ce n'est pas tenable ici : les assertions
 * portent des noms de mois et l'un des tests EXIGE un événement qui chevauche
 * deux mois. Figer « aujourd'hui » à la veille de la conférence redonne à la
 * suite exactement les conditions dans lesquelles elle a été écrite, pour
 * toujours.
 *
 * `setFixedTime` ne fige que `Date` ; les minuteurs continuent de tourner, donc
 * React Query et les animations se comportent normalement.
 */
test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-10-19T12:00:00+02:00'));
});

const ROUTES = {
  'GET /auth/me': U,
  'GET /members/me': U,
  'GET /permissions': [...PERMISSIONS, { permission_key: 'planning_edit', roles: 'dev' }],
  'POST /planning/sunday': respond(201, { id: '900' }),
  'GET /events': [CONFERENCE],
};

/**
 * Ouvre la fiche d'un événement sur `/evenements`.
 *
 * Par le BOUTON de l'accordéon, et non par `getByText` : depuis que la carte
 * « Prochain événement » affiche le titre COMPLET (et non son premier mot), le
 * texte apparaît deux fois sur la page et le mode strict refusait le clic.
 */
async function ouvrirFiche(page: import('@playwright/test').Page, titre: string) {
  await page.getByRole('button', { name: titre }).first().click();
}

test('crée un service à une date qui n\'est pas un dimanche', async ({ page }) => {
  const api = await setupAuthenticatedPage(page, { ...ROUTES, 'GET /planning/2026': [] });
  await page.goto('/planning-gestion');

  await page.getByRole('button', { name: /ajouter un service/i }).click();
  const formulaire = page.getByTestId('formulaire-service');
  await expect(formulaire).toBeVisible();

  await page.getByLabel('Date *', { exact: true }).fill('2026-10-29');
  await page.getByLabel('Heure', { exact: true }).fill('19:30');
  await page.getByLabel('Nom de la session', { exact: true }).fill('Soirée d\'ouverture');
  await page.getByRole('button', { name: /créer|enregistrer/i }).click();

  await expect.poll(() => api.calls.filter(c => c.method === 'POST' && c.path === '/planning/sunday').length).toBe(1);
  const envoi = api.calls.find(c => c.method === 'POST' && c.path === '/planning/sunday')!;
  expect(envoi.body).toMatchObject({ date: '2026-10-29', start_time: '19:30', label: 'Soirée d\'ouverture' });
  // Sans événement fourni, `event_id` doit être ABSENT du corps (et non présent à `null`) :
  // l'API déduit le périmètre du créateur quand le champ est absent.
  expect(envoi.body).not.toHaveProperty('event_id');

  // La modale se ferme après succès.
  await expect(formulaire).toBeHidden();
});

test('une date manquante est refusée côté formulaire, sans aller jusqu\'à l\'API', async ({ page }) => {
  const api = await setupAuthenticatedPage(page, { ...ROUTES, 'GET /planning/2026': [] });
  await page.goto('/planning-gestion');

  await page.getByRole('button', { name: /ajouter un service/i }).click();
  await page.getByRole('button', { name: /créer|enregistrer/i }).click();

  await expect(page.getByText(/date requise/i)).toBeVisible();
  expect(api.calls.filter(c => c.method === 'POST' && c.path === '/planning/sunday')).toHaveLength(0);
});

/**
 * Task 7 : le panneau « Sessions de louange » de la fiche d'un événement
 * multi-jours (`/evenements`). `pertesService.ts` et `deleteService` existent
 * depuis la Task 6 mais n'étaient appelés nulle part avant cette tâche — ces
 * deux tests les exercent réellement, y compris le texte de confirmation.
 */

test('rattache un service existant à la conférence', async ({ page }) => {
  const api = await setupAuthenticatedPage(page, {
    ...ROUTES,
    'GET /planning/2026': [
      { id: '77', date: '2026-11-01', label: '', start_time: '10:00', event_id: null },
    ],
    'PUT /planning/sunday/77': { ok: true },
  });
  await page.goto('/evenements');

  await ouvrirFiche(page, 'Conférence 2026');
  await page.getByRole('button', { name: /rattacher un service existant/i }).click();
  await page.getByRole('button', { name: /1 nov/i }).click();

  await expect.poll(() => api.calls.filter(c => c.method === 'PUT' && c.path === '/planning/sunday/77').length).toBe(1);
  expect(api.calls.find(c => c.method === 'PUT')!.body).toMatchObject({ event_id: 4 });
});

test('détache un service de la conférence sans le supprimer', async ({ page }) => {
  const api = await setupAuthenticatedPage(page, {
    ...ROUTES,
    'GET /planning/2026': [
      { id: '78', date: '2026-11-01', label: '', start_time: '10:00', event_id: 4 },
    ],
    'PUT /planning/sunday/78': { ok: true },
  });
  await page.goto('/evenements');

  await ouvrirFiche(page, 'Conférence 2026');
  await page.getByRole('button', { name: /détacher le service/i }).click();

  await expect.poll(() => api.calls.filter(c => c.method === 'PUT' && c.path === '/planning/sunday/78').length).toBe(1);
  // Détacher ≠ supprimer : le corps envoyé met `event_id` à `null`, jamais
  // d'appel DELETE — le service doit survivre à la conférence.
  expect(api.calls.find(c => c.method === 'PUT')!.body).toMatchObject({ event_id: null });
  expect(api.calls.filter(c => c.method === 'DELETE')).toHaveLength(0);
});

test('supprime un service depuis la fiche, via la confirmation de pertesService', async ({ page }) => {
  const api = await setupAuthenticatedPage(page, {
    ...ROUTES,
    'GET /planning/2026': [
      {
        id: '88', date: '2026-10-30', label: 'Culte de conférence', start_time: '10:00', event_id: 4,
        dirigeant_id: '5', dir_first: 'Jean', dir_last: 'Dupont',
        assignments: [
          { pole: 'choriste', user_id: '1', profiles: { first_name: 'A', last_name: 'B' } },
          { pole: 'choriste', user_id: '2', profiles: { first_name: 'C', last_name: 'D' } },
        ],
      },
    ],
    'DELETE /planning/sunday/88': { ok: true, pertes: ['2 personnes affectées', 'le dirigeant désigné'] },
  });
  await page.goto('/evenements');

  await ouvrirFiche(page, 'Conférence 2026');
  await page.getByRole('button', { name: /supprimer le service/i }).click();

  // La confirmation vient de `pertesService` : elle énumère les pertes VISIBLES
  // sans jamais prétendre à l'exhaustivité (« notamment »), et prévient de
  // l'irréversibilité — c'est ce texte, affiché, que ce test vérifie.
  await expect(page.getByText(/cette suppression effacera notamment/i)).toBeVisible();
  await expect(page.getByText(/2 personnes affectées/i)).toBeVisible();
  await expect(page.getByText(/le dirigeant désigné/i)).toBeVisible();
  await expect(page.getByText(/irréversible/i)).toBeVisible();

  // Le bouton de confirmation du dialogue est nommé exactement « Supprimer » ;
  // le bouton de la ligne, lui, porte un intitulé plus long (accessible name
  // via aria-label) et ne peut donc pas être repris par erreur ici.
  expect(api.calls.filter(c => c.method === 'DELETE')).toHaveLength(0);
  await page.getByRole('button', { name: 'Supprimer', exact: true }).click();

  await expect.poll(() => api.calls.filter(c => c.method === 'DELETE' && c.path === '/planning/sunday/88').length).toBe(1);
});

test('annuler la confirmation de suppression n\'appelle pas l\'API', async ({ page }) => {
  const api = await setupAuthenticatedPage(page, {
    ...ROUTES,
    'GET /planning/2026': [
      { id: '89', date: '2026-10-31', label: '', start_time: '10:00', event_id: 4 },
    ],
  });
  await page.goto('/evenements');

  await ouvrirFiche(page, 'Conférence 2026');
  await page.getByRole('button', { name: /supprimer le service/i }).click();
  await expect(page.getByText(/irréversible/i)).toBeVisible();
  await page.getByRole('button', { name: 'Annuler', exact: true }).click();

  expect(api.calls.filter(c => c.method === 'DELETE')).toHaveLength(0);
});

/**
 * ─────────────────────────────────────────────────────────────────────────────
 * Revue finale — le filtre par événement doit borner les ACTIONS, pas seulement
 * l'affichage.
 *
 * Le bug : `filteredMonthSundays` n'alimentait que le rendu du kanban, tandis
 * que la génération, l'export et le partage lisaient `monthSundays`, non filtré.
 * Filtrer sur « Conférence 2026 » puis lancer la génération réécrivait les
 * affectations de TOUT le mois — y compris des services invisibles à l'écran, et
 * « Conserver assignations existantes » est décoché par défaut. Perte de données
 * silencieuse.
 *
 * Ce test le reproduit de bout en bout : trois services en octobre, un seul
 * rattaché à la conférence ; filtre posé ; génération confirmée ; seul le
 * service filtré doit être écrit.
 */

/** Membres : « Régénérer » reste désactivé tant que la liste est vide. */
const MEMBRES = [
  { id: '11', first_name: 'Alice', last_name: 'Martin', role: 'dirigeant,choriste', is_active: 1, department_ids: [1] },
  { id: '12', first_name: 'Bruno', last_name: 'Nkosi', role: 'pianiste', is_active: 1, department_ids: [1] },
];

/** Octobre 2026 : deux dimanches ordinaires + une session de la conférence. */
const OCTOBRE_2026 = [
  { id: '201', date: '2026-10-04', label: '', start_time: '10:00', event_id: null },
  { id: '202', date: '2026-10-11', label: '', start_time: '10:00', event_id: null },
  // `event_title` / `event_type` viennent de la jointure côté API (voir
  // `evenementDe` dans routes/planning.ts) — c'est eux que la pastille affiche.
  {
    id: '203', date: '2026-10-29', label: 'Soirée d\'ouverture', start_time: '19:30',
    event_id: 4, event_title: 'Conférence 2026', event_type: 'conference',
  },
];

const ROUTES_PLANNING = {
  ...ROUTES,
  'GET /planning': OCTOBRE_2026,
  'GET /members': MEMBRES,
  'PUT /planning/sunday/201/assign': { ok: true },
  'PUT /planning/sunday/202/assign': { ok: true },
  'PUT /planning/sunday/203/assign': { ok: true },
};

test('filtrer par événement borne la génération aux seuls services affichés', async ({ page }) => {
  const api = await setupAuthenticatedPage(page, ROUTES_PLANNING);
  await page.goto('/planning-gestion');

  await page.getByRole('button', { name: /^Octobre/ }).click();
  // `exact` : l'en-tête d'année porte « 3 services planifiés », même texte.
  await expect(page.getByText('3 services', { exact: true })).toBeVisible();

  // Filtre posé sur la conférence : l'écran ne montre plus qu'un service.
  await page.getByRole('button', { name: 'Conférence 2026' }).click();
  await expect(page.getByText('1 service', { exact: true })).toBeVisible();

  await page.getByRole('button', { name: /régénérer/i }).click();

  // La prévisualisation ne porte QUE le service affiché — c'est ici que la
  // version buguée annonçait trois dimanches.
  await expect(page.getByText(/Prévisualisation — 1 service(?!s)/)).toBeVisible();

  await page.getByRole('button', { name: /^Appliquer la variante/ }).click();

  await expect.poll(() => api.calls.filter(c => c.method === 'PUT' && /\/assign$/.test(c.path)).length).toBe(1);
  const ecrits = api.calls.filter(c => c.method === 'PUT' && /\/assign$/.test(c.path)).map(c => c.path);
  expect(ecrits).toEqual(['/planning/sunday/203/assign']);
  // Les deux dimanches ordinaires, invisibles sous le filtre, restent intacts.
  expect(ecrits).not.toContain('/planning/sunday/201/assign');
  expect(ecrits).not.toContain('/planning/sunday/202/assign');
});

test('sans filtre, la génération porte bien sur tout le mois affiché', async ({ page }) => {
  const api = await setupAuthenticatedPage(page, ROUTES_PLANNING);
  await page.goto('/planning-gestion');

  await page.getByRole('button', { name: /^Octobre/ }).click();
  await page.getByRole('button', { name: /régénérer/i }).click();
  await expect(page.getByText(/Prévisualisation — 3 services/)).toBeVisible();

  await page.getByRole('button', { name: /^Appliquer la variante/ }).click();

  await expect.poll(() => api.calls.filter(c => c.method === 'PUT' && /\/assign$/.test(c.path)).length).toBe(3);
});

/**
 * ─────────────────────────────────────────────────────────────────────────────
 * Revue finale — les trois points d'entrée qui manquaient.
 */

test('le panneau de l\'événement expose le lien de disponibilité unique', async ({ page }) => {
  const api = await setupAuthenticatedPage(page, {
    ...ROUTES,
    'GET /planning/2026': [
      { id: '90', date: '2026-10-30', label: 'Veillée', start_time: '19:30', event_id: 4 },
    ],
    'GET /planning/event/4/dispo-link': { token: 'jeton-e2e', expires_at: 0 },
  });
  await page.goto('/evenements');
  await ouvrirFiche(page, 'Conférence 2026');

  // « Copier » plutôt que le partage WhatsApp : même appel serveur, sans ouvrir
  // d'onglet vers wa.me — le harnais est hermétique.
  await page.getByRole('button', { name: /copier le lien de disponibilité/i }).click();

  // La route `GET /planning/event/:id/dispo-link` existait depuis la Task 8 mais
  // AUCUN écran ne l'appelait : toute la fonctionnalité était morte à l'usage.
  await expect.poll(() =>
    api.calls.filter(c => c.method === 'GET' && c.path === '/planning/event/4/dispo-link').length,
  ).toBe(1);
  // Le lien par service reste distinct : on n'a pas détourné l'ancien chemin.
  expect(api.calls.filter(c => /\/planning\/sunday\/\d+\/dispo-link/.test(c.path))).toHaveLength(0);
});

test('un service verrouillé ne propose pas la suppression', async ({ page }) => {
  const api = await setupAuthenticatedPage(page, {
    ...ROUTES,
    'GET /planning/2026': [
      { id: '91', date: '2026-10-31', label: '', start_time: '10:00', event_id: 4, is_locked: true },
    ],
  });
  await page.goto('/evenements');
  await ouvrirFiche(page, 'Conférence 2026');

  // Sans le mappage de `is_locked`, le bouton restait actif et l'utilisateur
  // traversait tout le dialogue destructif pour récolter un 403.
  await expect(page.getByRole('button', { name: /supprimer le service.*verrouillé/i })).toBeDisabled();
  expect(api.calls.filter(c => c.method === 'DELETE')).toHaveLength(0);
});

test('supprime un service ORDINAIRE depuis la Gestion du planning', async ({ page }) => {
  const api = await setupAuthenticatedPage(page, {
    ...ROUTES_PLANNING,
    'DELETE /planning/sunday/201': { ok: true, pertes: [] },
  });
  await page.goto('/planning-gestion');
  await page.getByRole('button', { name: /^Octobre/ }).click();

  // Avant la revue finale, `supprimerServiceAvecConfirmation` n'avait qu'un
  // appelant (la fiche d'événement) : un service créé par erreur depuis
  // « Ajouter un service », sans événement, était définitif.
  await page.getByRole('button', { name: /supprimer le service du 4 octobre/i }).click();

  // Même confirmation que le chemin par événement — et, ce service ne portant
  // aucune affectation, la formulation reste OUVERTE : plus de « ne porte
  // aucune affectation visible », qui taisait le conducteur et la feuille de chants.
  await expect(page.getByText(/irréversible/i)).toBeVisible();
  await expect(page.getByText(/aucune affectation visible/i)).toHaveCount(0);
  await expect(page.getByText(/conducteur de culte/i)).toBeVisible();

  await page.getByRole('button', { name: 'Supprimer', exact: true }).click();
  await expect.poll(() =>
    api.calls.filter(c => c.method === 'DELETE' && c.path === '/planning/sunday/201').length,
  ).toBe(1);
});

/**
 * Un événement à cheval sur le Nouvel An : le panneau n'interrogeait que
 * l'année de `event.date`, donc une session datée de l'année suivante restait
 * invisible — ni détachable, ni supprimable (revue finale).
 */
const NOUVEL_AN = {
  id: '9',
  title: 'Retraite de fin d\'année',
  date: '2026-12-30',
  end_date: '2027-01-02',
  type: 'conference',
};

test('les sessions d\'une année suivante restent visibles et actionnables', async ({ page }) => {
  const api = await setupAuthenticatedPage(page, {
    ...ROUTES,
    'GET /events': [NOUVEL_AN],
    'GET /planning/2026': [
      { id: '301', date: '2026-12-31', label: 'Veillée de fin d\'année', start_time: '21:00', event_id: 9 },
    ],
    'GET /planning/2027': [
      { id: '302', date: '2027-01-01', label: 'Culte du Nouvel An', start_time: '10:00', event_id: 9 },
    ],
    'PUT /planning/sunday/302': { ok: true },
  });
  await page.goto('/evenements');
  await ouvrirFiche(page, 'Retraite de fin d\'année');

  // Les deux années sont interrogées, et les deux sessions listées.
  await expect.poll(() => api.calls.some(c => c.path === '/planning/2027')).toBe(true);
  await expect(page.getByText(/Veillée de fin d'année/)).toBeVisible();
  await expect(page.getByText(/Culte du Nouvel An/)).toBeVisible();

  // Et la session de janvier est bien actionnable, pas seulement affichée.
  await page.getByRole('button', { name: /détacher le service du.*1 janv/i }).click();
  await expect.poll(() =>
    api.calls.filter(c => c.method === 'PUT' && c.path === '/planning/sunday/302').length,
  ).toBe(1);
});

test('supprimer la fiche d\'un événement avertit du détachement de ses sessions', async ({ page }) => {
  const api = await setupAuthenticatedPage(page, {
    ...ROUTES,
    // `GET /planning` (getFullPlanning) : c'est là que la page compte les
    // sessions rattachées à l'événement.
    'GET /planning': [
      { id: '401', date: '2026-10-29', label: 'Soirée d\'ouverture', event_id: 4 },
      { id: '402', date: '2026-10-30', label: 'Veillée', event_id: 4 },
      { id: '403', date: '2026-10-04', label: '', event_id: null },
    ],
    'GET /planning/2026': [],
  });
  await page.goto('/evenements');
  await page.getByRole('button', { name: /vue liste/i }).click();
  await page.getByRole('button', { name: /supprimer la fiche de l'événement/i }).click();

  // `sundays.event_id` est en ON DELETE SET NULL : les sessions survivent, mais
  // détachées — et leurs participations rentrent alors dans le score d'équité et
  // le Gini, rétroactivement. Le message générique le taisait (revue finale).
  await expect(page.getByText(/2 sessions de louange sont rattachées/i)).toBeVisible();
  await expect(page.getByText(/ne seront pas supprimées/i)).toBeVisible();
  await expect(page.getByText(/score d'équité/i)).toBeVisible();

  await page.getByRole('button', { name: 'Annuler', exact: true }).click();
  expect(api.calls.filter(c => c.method === 'DELETE')).toHaveLength(0);
});

test('un événement EN COURS reste dans la vue liste et dans le compteur', async ({ page }) => {
  // La vue liste et le compteur « Événements spéciaux » filtraient sur la date de
  // DÉBUT : du 29 oct. au 1er nov., la conférence disparaissait des deux le jour
  // même où elle avait lieu. Le témoin, terminé la veille, doit lui rester exclu
  // — sans lui, « tout s'affiche » passerait aussi.
  await page.clock.setFixedTime(new Date('2026-10-30T12:00:00+01:00'));
  const TERMINE = { id: '5', title: 'Retraite d\'automne', date: '2026-10-24', end_date: '2026-10-29', type: 'special' };
  await setupAuthenticatedPage(page, {
    ...ROUTES,
    'GET /events': [CONFERENCE, TERMINE],
    'GET /planning': [],
    'GET /planning/2026': [],
  });
  await page.goto('/evenements');

  const compteur = page.getByText('Événements spéciaux', { exact: true }).locator('xpath=preceding-sibling::p');
  await expect(compteur).toHaveText('1');

  await page.getByRole('button', { name: /vue liste/i }).click();
  await expect(page.getByRole('button', { name: 'Supprimer la fiche de l\'événement « Conférence 2026 »' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Retraite d'automne/ })).toHaveCount(0);
});

test('« Ajouter un service » propose un champ événement facultatif', async ({ page }) => {
  const api = await setupAuthenticatedPage(page, { ...ROUTES, 'GET /planning/2026': [] });
  await page.goto('/planning-gestion');

  await page.getByRole('button', { name: /ajouter un service/i }).click();
  await page.getByLabel('Date *', { exact: true }).fill('2026-10-30');

  // Le contrat de conception promettait ce champ (§ 5) ; `eventId` n'était
  // qu'une prop, non saisissable depuis la Gestion du planning (revue finale).
  await page.getByLabel('Événement').selectOption('4');
  await page.getByRole('button', { name: /créer|enregistrer/i }).click();

  await expect.poll(() => api.calls.filter(c => c.method === 'POST' && c.path === '/planning/sunday').length).toBe(1);
  expect(api.calls.find(c => c.method === 'POST' && c.path === '/planning/sunday')!.body)
    .toMatchObject({ date: '2026-10-30', event_id: 4 });
});

/**
 * Page PUBLIQUE `/dispo/:token` — aucune session, le jeton HMAC est la seule
 * barrière. Le POST pouvait échouer (400 « Session manquante », 404 « Session
 * hors de cet événement », 429) sans que la page en dise rien : la case ne
 * bougeait pas et l'utilisateur croyait avoir coché (revue finale).
 */
const TABLEAU_EVENEMENT = {
  type: 'evenement',
  titre: 'Conférence 2026',
  sessions: [
    {
      id: 5, date: '2026-10-30', label: 'Veillée', start_time: '19:30', is_jeunesse: false,
      personnes: [
        { id: 12, role: 'assignment', pole: 'choriste', prenom: 'Alice', nom: 'Martin', confirmed: null },
      ],
      resume: { total: 1, confirmes: 0, refuses: 0, en_attente: 1 },
    },
  ],
};

test('la page de disponibilité annonce une coche refusée par le serveur', async ({ page }) => {
  await setupAuthenticatedPage(page, {
    'GET /dispo/jeton-e2e': TABLEAU_EVENEMENT,
    'POST /dispo/jeton-e2e': respond(404, { error: 'Session hors de cet événement' }),
  });
  await page.goto('/dispo/jeton-e2e');

  await expect(page.getByText('Conférence 2026')).toBeVisible();
  await page.getByRole('button', { name: /Présent/ }).click();

  // Le message du serveur est repris tel quel : il ne porte aucune donnée
  // personnelle, et c'est lui qui dit ce qui s'est passé.
  await expect(page.getByRole('alert')).toContainText(/Session hors de cet événement/);
  // Et rien n'a bougé : le compteur reste à zéro confirmé.
  await expect(page.getByText('0 / 1 confirmés')).toBeVisible();
});

test('une coche acceptée n\'affiche aucune erreur', async ({ page }) => {
  await setupAuthenticatedPage(page, {
    'GET /dispo/jeton-e2e': TABLEAU_EVENEMENT,
    'POST /dispo/jeton-e2e': { ok: true },
  });
  await page.goto('/dispo/jeton-e2e');

  await page.getByRole('button', { name: /Présent/ }).click();
  await expect(page.getByText('✅ Toute l’équipe a confirmé')).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
});

/**
 * Le manque qui a coûté cher en production : rien ne permettait de corriger une
 * session déjà créée. Pour changer une heure ou un nom, il fallait supprimer
 * puis recréer — et un service détaché repartait sans nom, annoncé « Culte du
 * dimanche » un jeudi.
 */
test('modifie une session existante — heure, nom et rattachement', async ({ page }) => {
  const api = await setupAuthenticatedPage(page, {
    ...ROUTES_PLANNING,
    'GET /planning/2026': [
      { id: '301', date: '2026-10-29', label: 'Soirée d\'ouverture', start_time: '19:30',
        event_id: 4, event_title: 'Conférence 2026', event_type: 'conference' },
    ],
    'PUT /planning/sunday/301': { ok: true },
  });
  await page.goto('/evenements');

  await page.getByRole('button', { name: 'Conférence 2026' }).first().click();
  await page.getByRole('button', { name: /^Modifier le service/ }).click();

  // Le formulaire s'ouvre PRÉ-REMPLI : c'est ce qui distingue une modification
  // d'une re-création, et ce qui évite de ressaisir ce qui était déjà juste.
  await expect(page.getByLabel('Date *', { exact: true })).toHaveValue('2026-10-29');
  await expect(page.getByLabel('Heure', { exact: true })).toHaveValue('19:30');
  await expect(page.getByLabel('Nom de la session', { exact: true })).toHaveValue('Soirée d\'ouverture');

  await page.getByLabel('Heure', { exact: true }).fill('19:00');
  await page.getByLabel('Nom de la session', { exact: true }).fill('Conférence AEF');
  await page.getByRole('button', { name: /^Enregistrer/ }).click();

  await expect.poll(() =>
    api.calls.filter(c => c.method === 'PUT' && c.path === '/planning/sunday/301').length).toBe(1);
  const envoi = api.calls.find(c => c.method === 'PUT' && c.path === '/planning/sunday/301')!;
  // Le rattachement est envoyé explicitement : en modification, un champ vidé
  // veut dire « détache », ce que l'absence ne saurait exprimer.
  expect(envoi.body).toMatchObject({
    date: '2026-10-29', start_time: '19:00', label: 'Conférence AEF', event_id: 4,
  });
});

test('détacher une session en la modifiant envoie event_id à null', async ({ page }) => {
  const api = await setupAuthenticatedPage(page, {
    ...ROUTES_PLANNING,
    'GET /planning/2026': [
      { id: '302', date: '2026-10-30', label: 'Veillée', start_time: '19:30',
        event_id: 4, event_title: 'Conférence 2026', event_type: 'conference' },
    ],
    'PUT /planning/sunday/302': { ok: true },
  });
  await page.goto('/evenements');

  await page.getByRole('button', { name: 'Conférence 2026' }).first().click();
  await page.getByRole('button', { name: /^Modifier le service/ }).click();
  await page.getByLabel('Événement', { exact: true }).selectOption('');
  await page.getByRole('button', { name: /^Enregistrer/ }).click();

  await expect.poll(() =>
    api.calls.filter(c => c.method === 'PUT' && c.path === '/planning/sunday/302').length).toBe(1);
  const envoi = api.calls.find(c => c.method === 'PUT' && c.path === '/planning/sunday/302')!;
  expect(envoi.body).toMatchObject({ event_id: null });
});

/**
 * L'export de la Gestion du planning raisonnait par MOIS. Une conférence à
 * cheval sur octobre et novembre en sortait coupée en deux fichiers, chacun
 * titré d'un nom de mois — même en filtrant correctement sur elle.
 *
 * Le filtre commande désormais la PORTÉE de l'export, et pas seulement
 * l'affichage.
 */
const AVEC_NOVEMBRE = [
  ...OCTOBRE_2026,
  // Le dimanche de clôture est en NOVEMBRE : c'est lui que l'export mensuel
  // laissait systématiquement de côté.
  { id: '204', date: '2026-11-01', label: 'Clôture', start_time: '10:00',
    event_id: 4, event_title: 'Conférence 2026', event_type: 'conference' },
];

const ROUTES_EXPORT = {
  ...ROUTES_PLANNING,
  'GET /planning': AVEC_NOVEMBRE,
  'GET /events': [{ id: '4', date: '2026-10-29', end_date: '2026-11-01',
    title: 'Conférence 2026', type: 'conference' }],
};

test('filtré sur un événement, l\'export porte sur tout l\'événement', async ({ page }) => {
  await setupAuthenticatedPage(page, ROUTES_EXPORT);
  await page.goto('/planning-gestion');
  await page.getByRole('button', { name: /^Octobre/ }).click();

  await page.getByRole('button', { name: 'Conférence 2026' }).click();
  const telechargement = page.waitForEvent('download');
  await page.getByRole('button', { name: /export pdf/i }).click();

  // Nom de l'événement, pas du mois : le document couvre les deux mois.
  expect((await telechargement).suggestedFilename()).toBe('planning-conference-2026.pdf');
});

test('filtré sur « Cultes », l\'export reste mensuel et écarte les sessions', async ({ page }) => {
  await setupAuthenticatedPage(page, ROUTES_EXPORT);
  await page.goto('/planning-gestion');
  await page.getByRole('button', { name: /^Octobre/ }).click();

  await page.getByRole('button', { name: /^Cultes$/ }).click();
  // Deux dimanches ordinaires : la soirée du 29 est écartée.
  await expect(page.getByText('2 services', { exact: true })).toBeVisible();

  const telechargement = page.waitForEvent('download');
  await page.getByRole('button', { name: /export pdf/i }).click();
  expect((await telechargement).suggestedFilename()).toBe('planning-octobre-2026.pdf');
});

test('sans filtre, l\'export du mois ne change pas de comportement', async ({ page }) => {
  await setupAuthenticatedPage(page, ROUTES_EXPORT);
  await page.goto('/planning-gestion');
  await page.getByRole('button', { name: /^Octobre/ }).click();

  const telechargement = page.waitForEvent('download');
  await page.getByRole('button', { name: /export pdf/i }).click();
  expect((await telechargement).suggestedFilename()).toBe('planning-octobre-2026.pdf');
});
