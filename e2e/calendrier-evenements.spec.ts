import { expect, test } from '@playwright/test';
import { setupAuthenticatedPage } from './fixtures/mockApi';
import { PERMISSIONS, TEST_USER } from './fixtures/data';

/**
 * Deux bugs que cette suite verrouille, tous deux trouvés à l'usage :
 *
 * 1. Le calendrier indexait ses cellules avec `toISOString()` après les avoir
 *    construites en heure locale. À Paris, chaque cellule portait la clé du jour
 *    précédent : les cultes du dimanche s'affichaient le LUNDI.
 *
 * 2. Tout service était typé « culte », sans regarder son rattachement. Une
 *    soirée de conférence s'annonçait donc « Culte du dimanche » — en plus de
 *    l'événement déjà étalé sur ces dates — et gonflait le compteur de cultes.
 */

const U = { ...TEST_USER, effective_permissions: [...TEST_USER.effective_permissions, 'planning_edit'] };

/**
 * ⚠️ Les dates sont CALCULÉES depuis aujourd'hui, jamais écrites en dur.
 *
 * La version précédente épinglait octobre 2026 : deux dimanches les 4 et 11,
 * la conférence du 29 au 1er novembre. Écrite le 2026-09-19, alors que ces
 * dates étaient futures, elle s'est mise à échouer **toute seule** le
 * 2026-10-12 — le lendemain du second dimanche. Le test attend « 2 Cultes
 * À VENIR » ; deux dimanches passés n'en font plus deux.
 *
 * Personne ne l'a vu pendant une semaine : le dernier run de CI sur `main`
 * datait du 20 septembre, aucune fusion n'ayant eu lieu depuis. Le défaut n'est
 * apparu qu'au premier run suivant, sur une PR sans aucun rapport.
 *
 * D'où la règle que ce fichier applique désormais : **une suite qui parle de
 * « à venir » ne peut pas épingler de date absolue.** On vise le mois situé
 * deux mois plus loin — tous ses jours sont futurs quel que soit le jour où la
 * suite tourne, y compris un 31.
 */
const MOIS = [
  'Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin',
  'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre',
];

/** Date civile en ISO, en composants LOCAUX — `toISOString()` décalerait d'un jour. */
function iso(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const AUJOURD_HUI = new Date();
const MOIS_CIBLE = new Date(AUJOURD_HUI.getFullYear(), AUJOURD_HUI.getMonth() + 2, 1);
const TITRE_MOIS = new RegExp(`${MOIS[MOIS_CIBLE.getMonth()]} ${MOIS_CIBLE.getFullYear()}`, 'i');

/** Tous les jours du mois visé tombant un jour de semaine donné (0 = dimanche). */
function joursDuMois(jourSemaine: number): Date[] {
  const out: Date[] = [];
  const d = new Date(MOIS_CIBLE);
  while (d.getMonth() === MOIS_CIBLE.getMonth()) {
    if (d.getDay() === jourSemaine) out.push(new Date(d));
    d.setDate(d.getDate() + 1);
  }
  return out;
}

const [DIMANCHE_1, DIMANCHE_2] = joursDuMois(0);

/**
 * La conférence ouvre un jeudi et se poursuit le vendredi. On prend le dernier
 * jeudi dont le lendemain tient encore dans le mois : les deux sessions doivent
 * être visibles sur la MÊME grille que les deux dimanches.
 */
const JEUDI = joursDuMois(4).filter(j => {
  const surlendemain = new Date(j); surlendemain.setDate(j.getDate() + 2);
  return surlendemain.getMonth() === MOIS_CIBLE.getMonth();
}).pop()!;
const VENDREDI = new Date(JEUDI); VENDREDI.setDate(JEUDI.getDate() + 1);
/** Le samedi sert au dernier test, qui AJOUTE une session et la cherche sur la même grille. */
const SAMEDI = new Date(JEUDI); SAMEDI.setDate(JEUDI.getDate() + 2);
/** Fin de conférence le dimanche suivant, comme l'édition réelle (jeudi → dimanche). */
const FIN_CONF = new Date(JEUDI); FIN_CONF.setDate(JEUDI.getDate() + 3);

/** Le titre porte l'année : le dernier test cible ce bouton par son nom. */
const TITRE_EVENEMENT = `Conférence ${MOIS_CIBLE.getFullYear()}`;

const PLANNING = [
  { id: '1', date: iso(DIMANCHE_1), label: '', start_time: '10:00', event_id: null },
  { id: '2', date: iso(DIMANCHE_2), label: '', start_time: '10:00', event_id: null },
  { id: '3', date: iso(JEUDI), label: 'Soirée d\'ouverture', start_time: '19:30',
    event_id: 4, event_title: TITRE_EVENEMENT, event_type: 'conference' },
  { id: '4', date: iso(VENDREDI), label: 'Veillée', start_time: '19:30',
    event_id: 4, event_title: TITRE_EVENEMENT, event_type: 'conference' },
];

const ROUTES = {
  'GET /auth/me': U,
  'GET /members/me': U,
  'GET /permissions': [...PERMISSIONS, { permission_key: 'planning_edit', roles: 'dev' }],
  'GET /planning': PLANNING,
  'GET /members': [],
  'GET /events': [{ id: '4', date: iso(JEUDI), end_date: iso(FIN_CONF),
    title: TITRE_EVENEMENT, type: 'conference', location: 'Temple' }],
};

/** Avance le calendrier jusqu'au mois voulu. */
async function allerAuMois(page: import('@playwright/test').Page, titre: RegExp) {
  // Par son nom accessible, et non par la position du bouton à côté du titre :
  // l'ajout du bouton « Aujourd'hui » entre les deux a cassé le voisinage.
  const suivant = page.getByRole('button', { name: /mois suivant/i });
  for (let i = 0; i < 18; i++) {
    if (await page.getByRole('heading', { name: titre }).count()) return;
    await suivant.click();
    await page.waitForTimeout(100);
  }
  throw new Error(`mois ${titre} jamais atteint`);
}

/**
 * Index de la colonne (0 = lundi) de la cellule portant ce quantième.
 *
 * On écarte les jours de DÉBORD (`opacity-25`) : un « 29 » de septembre traîne
 * dans la première ligne d'octobre et serait trouvé en premier.
 */
async function colonneDuJour(page: import('@playwright/test').Page, jour: string): Promise<number> {
  return page.evaluate((q) => {
    const cellules = [...document.querySelectorAll('button')]
      .filter(b => b.className.includes('min-h-'));
    const cible = cellules.find(b =>
      b.querySelector('div')?.textContent?.trim() === q && !b.className.includes('opacity-25'));
    if (!cible) throw new Error(`cellule ${q} introuvable dans le mois courant`);
    return [...cible.parentElement!.children].indexOf(cible) % 7;
  }, jour);
}

/** Nombre de pastilles « Culte » DANS la grille — la légende du bas n'en est pas une. */
async function pastillesCulte(page: import('@playwright/test').Page): Promise<number> {
  return page.evaluate(() =>
    [...document.querySelectorAll('button')]
      .filter(b => b.className.includes('min-h-'))
      .reduce((n, b) => n + [...b.querySelectorAll('div')]
        .filter(d => d.textContent?.trim() === 'Culte').length, 0));
}

test.describe('Calendrier des événements', () => {
  test('un culte du dimanche tombe dans la colonne du dimanche, pas du lundi', async ({ page }) => {
    await setupAuthenticatedPage(page, ROUTES);
    await page.goto('/evenements');
    await allerAuMois(page, TITRE_MOIS);

    // Le dimanche est la 7e et dernière colonne d'une grille commençant lundi.
    expect(await colonneDuJour(page, String(DIMANCHE_1.getDate()))).toBe(6);
    expect(await colonneDuJour(page, String(DIMANCHE_2.getDate()))).toBe(6);
    // Le jeudi d'ouverture doit être en 4e colonne.
    expect(await colonneDuJour(page, String(JEUDI.getDate()))).toBe(3);
  });

  test('une session de conférence n\'est pas annoncée comme un culte', async ({ page }) => {
    await setupAuthenticatedPage(page, ROUTES);
    await page.goto('/evenements');
    await allerAuMois(page, TITRE_MOIS);

    // Les sessions portent leur nom et la couleur de l'événement…
    await expect(page.getByText(/Soirée d'ouv/).first()).toBeVisible();
    await expect(page.getByText('Veillée', { exact: false }).first()).toBeVisible();

    // …et les seules pastilles « Culte » de la grille sont celles des deux vrais
    // dimanches : aucune sur les deux soirées de conférence.
    expect(await pastillesCulte(page)).toBe(2);
  });

  test('le compteur de cultes ignore les sessions d\'événement', async ({ page }) => {
    await setupAuthenticatedPage(page, ROUTES);
    await page.goto('/evenements');

    // Deux cultes ordinaires à venir, pas quatre : les deux soirées de
    // conférence sont déjà représentées par leur événement.
    const carte = page.locator('div').filter({ hasText: /^2Cultes à venir$/ }).first();
    await expect(carte).toBeVisible();
  });
});

/**
 * Régression trouvée EN PRODUCTION, invisible pour les tests précédents : chacun
 * d'eux ne charge la page qu'une fois, alors que le défaut n'apparaît qu'à la
 * seconde lecture.
 *
 * Le panneau des sessions n'invalidait que sa propre liste (`['sundays', année]`).
 * Le calendrier de la MÊME page lit `['full-planning']` : il restait donc figé
 * sur l'état d'avant, et il fallait recharger pour voir la session apparaître.
 *
 * Ce test fait évoluer la réponse du serveur entre deux lectures — comme une
 * vraie base — et vérifie que l'écran suit sans rechargement.
 */
test('le calendrier se met à jour sans rechargement après l\'ajout d\'une session', async ({ page }) => {
  const planning = [...PLANNING];

  await setupAuthenticatedPage(page, {
    ...ROUTES,
    // Deux routes servent la même donnée : le calendrier lit `/planning`, le
    // panneau des sessions `/planning/<année>`. Les faire diverger masquerait
    // justement le défaut testé.
    'GET /planning': () => planning,
    [`GET /planning/${MOIS_CIBLE.getFullYear()}`]: () => planning,
    'POST /planning/sunday': () => {
      planning.push({
        id: '99', date: iso(SAMEDI), label: 'Soirée de louange', start_time: '18:00',
        event_id: 4, event_title: TITRE_EVENEMENT, event_type: 'conference',
      });
      return { id: '99' };
    },
  });
  await page.goto('/evenements');

  // La session n'existe pas encore.
  await expect(page.getByText(/Soirée de louange/)).toHaveCount(0);

  await page.getByRole('button', { name: TITRE_EVENEMENT }).first().click();
  await page.getByRole('button', { name: /ajouter une session/i }).click();
  // Sélecteurs exacts (de #104) : le bouton « Modifier » porte « date, heure,
  // nom » dans son aria-label et captait les expressions régulières larges.
  // La date, elle, est CALCULÉE (#111) : une date en dur expire toute seule.
  await page.getByLabel('Date *', { exact: true }).fill(iso(SAMEDI));
  await page.getByLabel('Heure', { exact: true }).fill('18:00');
  await page.getByLabel('Nom de la session', { exact: true }).fill('Soirée de louange');
  // « Créer la session », et non « Créer le service » : dans le contexte d'un
  // événement, la modale nomme ce qu'elle crée réellement.
  await page.getByRole('button', { name: /créer la session/i }).click();

  // Sans aucun rechargement : la session apparaît dans le panneau ET le
  // calendrier la connaît — c'est cette seconde partie qui manquait.
  await expect(page.getByText(/Soirée de louange/).first()).toBeVisible();
  await allerAuMois(page, TITRE_MOIS);
  await expect(page.getByTitle(/Soirée de louange/).first()).toBeVisible();
});
