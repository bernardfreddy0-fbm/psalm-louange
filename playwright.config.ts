import { readFileSync } from 'node:fs';
import { defineConfig, devices } from '@playwright/test';

/**
 * Charge `.env.e2e` (gitignoré) s'il existe — identifiants des tests de contrat.
 * Fait à la main pour n'ajouter aucune dépendance, et sans jamais écraser une
 * variable déjà fournie par l'environnement (CI).
 */
function loadEnvFile(path: string): void {
  let contenu: string;
  try {
    contenu = readFileSync(path, 'utf8');
  } catch {
    return; // absent = normal
  }
  for (const ligne of contenu.split('\n')) {
    const trim = ligne.trim();
    if (!trim || trim.startsWith('#')) continue;
    const i = trim.indexOf('=');
    if (i === -1) continue;
    const cle = trim.slice(0, i).trim();
    const valeur = trim.slice(i + 1).trim().replace(/^["']|["']$/g, '');
    if (!(cle in process.env)) process.env[cle] = valeur;
  }
}

loadEnvFile(new URL('.env.e2e', import.meta.url).pathname);

/**
 * Chromium fourni par l'environnement plutôt que par Playwright.
 *
 * Un agent cloud (ou une image CI sans egress) embarque son propre navigateur et
 * ne peut pas exécuter `playwright install` : la révision épinglée par la
 * bibliothèque n'y sera jamais présente. `PW_CHROMIUM_PATH` pointe le binaire
 * disponible. Variable absente — le cas du CI — Playwright reprend le navigateur
 * qu'il gère lui-même, donc rien ne change.
 */
const CHROMIUM_FOURNI = process.env.PW_CHROMIUM_PATH;

/** Les tests de contrat n'utilisent pas le navigateur : inutile de builder l'app. */
const contratSeul = process.env.E2E_CONTRACT_ONLY === '1';

/**
 * Base d'API du build de test : SAME-ORIGIN et volontairement inexistante.
 *
 * Deux raisons :
 *  1. Aucun test ne peut atteindre accidentellement l'API de production — même
 *     une route oubliée par le mock tombe sur le serveur de preview local.
 *  2. Same-origin ⇒ pas de préflight CORS sur les réponses simulées. L'app
 *     envoie un header `Authorization` ; en cross-origin, chaque appel mocké
 *     déclencherait un OPTIONS et le harnais deviendrait fragile pour une
 *     raison sans rapport avec le code testé.
 *
 * Le vrai CORS de production est vérifié séparément par `e2e/contract.spec.ts`.
 * (À noter : `http://localhost:4173` n'est PAS dans la liste d'origines
 * autorisées de l'API — un test authentifié tapant la vraie API depuis ce
 * serveur échouerait donc en CORS.)
 */
const MOCK_API_BASE = 'http://localhost:4173/__mock-api';

/**
 * L'app ne parle pas qu'à une seule API. Ces deux-là partaient vers des
 * services RÉELS pendant les tests, découvert au premier run complet :
 *  - l'API push de production (usePushNotifications) répondait 429 ;
 *  - l'API YouTube était appelée avec la vraie clé compilée dans le bundle.
 * Une clé vide désactive proprement tous les appels YouTube (`if (!YT_API_KEY)`).
 */
const MOCK_PUSH_BASE = 'http://localhost:4173/__mock-push';

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: 'list',
  use: {
    baseURL: 'http://localhost:4173',
    trace: 'on-first-retry',
    /**
     * Le NAVIGATEUR tourne à l'heure de Paris, pas à celle du runner.
     *
     * Même raison qu'en unitaire (voir `vitest.config.ts`) : les garde-fous de
     * date sont inertes en UTC, puisque `toISOString()` y rend le même jour que
     * les composants locaux. Le fuseau du processus ne suffit pas — c'est le
     * contexte du navigateur qui détermine ce que `new Date()` renvoie dans la
     * page.
     */
    timezoneId: 'Europe/Paris',
  },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        ...(CHROMIUM_FOURNI ? { launchOptions: { executablePath: CHROMIUM_FOURNI } } : {}),
      },
    },
  ],
  webServer: contratSeul
    ? undefined
    : {
        command: 'npm run build && npx vite preview --port 4173 --strictPort',
        port: 4173,
        reuseExistingServer: !process.env.CI,
        timeout: 120_000,
        // Vite donne la priorité aux variables déjà présentes dans
        // l'environnement : celle-ci l'emporte donc sur `.env.production`.
        env: {
          VITE_API_URL: MOCK_API_BASE,
          VITE_PUSH_API_URL: MOCK_PUSH_BASE,
          VITE_YOUTUBE_API_KEY: '',
        },
      },
});
