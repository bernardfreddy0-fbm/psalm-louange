/**
 * Captures d'écran de la documentation (README).
 *
 * Ne tourne que sur demande : `CAPTURES=1 npx playwright test e2e/captures.spec.ts`.
 * L'API est simulée et toutes les données sont FICTIVES : aucun membre réel,
 * aucune donnée de production. Les images sont écrites dans `docs/captures/`.
 */
import { test } from '@playwright/test';
import { setupAuthenticatedPage } from './fixtures/mockApi';
import { TEST_USER } from './fixtures/data';

test.skip(!process.env.CAPTURES, 'Captures de documentation : CAPTURES=1 pour les générer.');

const PRENOMS = ['Camille', 'Lucas', 'Inès', 'Noah', 'Léa', 'Gabriel', 'Chloé', 'Samuel', 'Emma', 'David', 'Sarah', 'Élie', 'Ruth', 'Daniel', 'Anna', 'Jonas'];
const NOMS = ['Martin', 'Bernier', 'Laurent', 'Mensah', 'Petit', 'Durand', 'Moreau', 'Kouassi', 'Lefèvre', 'Garnier', 'Rousseau', 'Diallo', 'Fontaine', 'Mercier', 'Blanc', 'Chevalier'];
const ROLES = ['conducteur_louange', 'pianiste', 'choriste', 'choriste', 'batteur', 'bassiste', 'guitariste_acoustique', 'guitariste_electrique', 'sonorisateur', 'projectionniste', 'videaste', 'choriste', 'responsable_louange', 'pianiste', 'choriste', 'sonorisateur'];

const MEMBRES = PRENOMS.map((p, i) => ({
  id: `m${i + 1}`,
  first_name: p,
  last_name: NOMS[i],
  email: `${p.toLowerCase()}@example.invalid`,
  phone: null,
  role: ROLES[i],
  is_active: true,
  department_ids: [1],
}));

const POLES = ['dirigeant', 'piano', 'choristes', 'choristes', 'batterie', 'basse', 'guitare_acou', 'guitare_elec', 'son', 'projection', 'video'];

/** Les prochains dimanches à partir d'aujourd'hui. */
function prochainsDimanches(n: number): string[] {
  const d = new Date();
  d.setDate(d.getDate() + ((7 - d.getDay()) % 7 || 7));
  return Array.from({ length: n }, (_, i) => {
    const x = new Date(d);
    x.setDate(d.getDate() + 7 * i);
    return x.toISOString().slice(0, 10);
  });
}

const THEMES = ['La fidélité de Dieu', 'Marcher dans la lumière', 'Noël : Emmanuel', 'Un cœur reconnaissant', 'Nouvelle année, même espérance', 'La prière qui transforme'];

const SERVICES = prochainsDimanches(6).map((date, i) => {
  const equipe = POLES.map((pole, k) => {
    const m = MEMBRES[(k + i * 3) % MEMBRES.length];
    return { pole, user_id: m.id, confirmed: k % 4 === 3 ? null : '1', profiles: { first_name: m.first_name, last_name: m.last_name } };
  });
  const dir = MEMBRES[(i * 3) % MEMBRES.length];
  return {
    id: 100 + i,
    date,
    label: 'Culte du dimanche',
    theme: THEMES[i],
    start_time: '10:00',
    is_jeunesse: i === 3,
    dirigeant: dir.id,
    dirigeant_id: dir.id,
    dir_first: dir.first_name,
    dir_last: dir.last_name,
    assignments: equipe,
  };
});

/** Titres de cantiques du domaine public, sans paroles. */
const CHANTS = [
  ['À toi la gloire', 'Edmond Budry', 'Ré'], ['Grand Dieu, nous te bénissons', 'Ignaz Franz', 'Sol'],
  ['Quel ami fidèle et tendre', 'Joseph Scriven', 'Fa'], ['Ô Dieu de mon salut', 'Cantique traditionnel', 'Mi'],
  ['Tel que je suis', 'Charlotte Elliott', 'Ré'], ['Dieu tout-puissant', 'Carl Boberg', 'Si♭'],
  ['Il est un fleuve', 'Cantique traditionnel', 'Do'], ['Merveilleuse grâce', 'John Newton', 'Sol'],
  ['Saint ! Saint ! Saint !', 'Reginald Heber', 'Mi♭'], ['Mon Rédempteur est vivant', 'Cantique traditionnel', 'La'],
  ['Comme un cerf altéré', 'Psaume 42', 'Ré'], ['Ma vie entière', 'Cantique traditionnel', 'Fa'],
].map(([title, author, key], i) => ({
  id: `song-${i + 1}`,
  title,
  author,
  key_note: key,
  tags: ['Louange', 'Adoration', 'Méditation'][i % 3],
  folder: i % 2 ? 'Adoration' : 'Louange',
  youtube_url: i % 3 === 0 ? 'https://www.youtube.com/watch?v=exemple' : null,
  partition_url: i % 2 === 0 ? '/partitions/exemple.pdf' : null,
  times_used: 12 - i,
}));

const MOI = {
  ...TEST_USER,
  first_name: 'Camille',
  last_name: 'Martin',
  role: 'responsable_louange',
  effective_permissions: [...TEST_USER.effective_permissions, 'planning_edit', 'config_edit'],
};

const MON_PLANNING = SERVICES.slice(0, 4).map((s, i) => ({
  sunday_id: String(s.id),
  date: s.date,
  role: ['dirigeant', 'piano', 'choristes', 'dirigeant'][i],
  confirmed: i === 2 ? null : '1',
}));

const ROUTES = {
  'GET /auth/me': MOI,
  'GET /members/me': MOI,
  'GET /members': MEMBRES,
  'GET /planning': SERVICES,
  [`GET /planning/${new Date().getFullYear()}`]: SERVICES,
  [`GET /planning/${new Date().getFullYear() + 1}`]: SERVICES,
  'GET /planning/my': MON_PLANNING,
  'GET /songs': CHANTS,
  'GET /absences': [],
  'GET /absences/me': [],
  'GET /disponibilites': [],
  'GET /events': [],
};

const PAGES: Array<[string, string]> = [
  ['tableau-de-bord', '/'],
  ['mon-planning', '/mon-planning'],
  ['planning-gestion', '/planning-gestion'],
  ['chants', '/chants'],
  ['programme', '/programme'],
  ['membres', '/membres'],
];

for (const theme of ['light', 'dark'] as const) {
  for (const [nom, chemin] of PAGES) {
    test(`capture ${nom} (${theme})`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: theme });
      await page.setViewportSize({ width: 1440, height: 900 });
      await setupAuthenticatedPage(page, ROUTES);
      await page.addInitScript((t) => {
        try { localStorage.setItem('aef_theme_prefs', JSON.stringify({ mode: t })); } catch { /* ignore */ }
      }, theme);
      await page.goto(chemin);
      await page.waitForLoadState('networkidle');
      if (nom === 'planning-gestion') {
        // Le mois en cours peut être vide : on ouvre celui du prochain service.
        const mois = new Date(SERVICES[0].date).toLocaleDateString('fr-FR', { month: 'long' });
        await page.getByRole('button', { name: new RegExp(`^${mois}`, 'i') }).first().click();
      }
      await page.waitForTimeout(800);
      await page.screenshot({ path: `docs/captures/${nom}-${theme}.png` });
    });
  }
}

test('capture mobile', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await setupAuthenticatedPage(page, ROUTES);
  await page.goto('/mon-planning');
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(800);
  await page.screenshot({ path: 'docs/captures/mobile.png' });
});

test('capture connexion', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/connexion');
  await page.waitForLoadState('networkidle');
  await page.screenshot({ path: 'docs/captures/connexion.png' });
});
