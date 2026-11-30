import type { Page, Route } from '@playwright/test';
import { PERMISSIONS, PLANNING, RUNSHEET, TEST_USER, liveResponse } from './data';
import { blockExternalRequests } from './hermetic';

/**
 * Base d'API utilisée par le build de test (voir `playwright.config.ts`).
 *
 * Elle est volontairement SAME-ORIGIN : le navigateur applique le contrôle CORS
 * même aux réponses servies par `route.fulfill()`, et l'app envoie un header
 * `Authorization` — ce qui déclencherait un préflight sur chaque appel. Servir
 * l'API sous la même origine que la page supprime tout ce bruit : le harnais
 * teste l'application, pas la mécanique CORS du mock.
 *
 * Le vrai CORS, lui, est vérifié contre l'API de production dans `contract.spec.ts`.
 */
export const MOCK_API_BASE = '/__mock-api';

/** Un handler reçoit la requête et renvoie le corps JSON (ou un objet réponse). */
export type MockHandler =
  | unknown
  | ((ctx: { method: string; path: string; body: unknown }) => unknown);

export interface MockResponse {
  status?: number;
  body?: unknown;
}

/** Marque une réponse explicite (statut personnalisé) plutôt qu'un simple corps. */
export function respond(status: number, body: unknown = {}): MockResponse {
  return { __mock: true, status, body } as unknown as MockResponse;
}

function isMockResponse(v: unknown): v is { __mock: true; status: number; body: unknown } {
  return typeof v === 'object' && v !== null && (v as { __mock?: boolean }).__mock === true;
}

export interface ApiCall {
  method: string;
  path: string;
  body: unknown;
}

export interface MockApi {
  /** Tous les appels d'API observés, dans l'ordre. */
  calls: ApiCall[];
  /** Appels qu'aucune route déclarée ne couvrait (servis par le repli). */
  unmatched: ApiCall[];
  /** Filtre pratique : les appels vers un chemin donné. */
  callsTo(pattern: string | RegExp): ApiCall[];
}

/**
 * Routes servies par défaut : le strict nécessaire pour franchir le mur d'auth
 * et faire démarrer une page. Tout le reste est couvert par le repli.
 */
function defaultRoutes(): Record<string, MockHandler> {
  return {
    'GET /auth/me': TEST_USER,
    'GET /members/me': TEST_USER,
    'GET /permissions': PERMISSIONS,
    [`GET /planning/${new Date().getFullYear()}`]: PLANNING,
    'POST /auth/logout': { ok: true },

    // Endpoints à forme d'OBJET : le repli générique (`[]`) leur mentirait.
    'GET /runsheet/\\d+': RUNSHEET,
    'GET /dashboard/layout/.+': { layout: null },
  };
}

/**
 * Intercepte toute la couche API et la sert depuis des fixtures.
 *
 * Le repli renvoie `[]` avec un statut 200 pour toute route non déclarée : une
 * page inconnue rend alors ses états vides au lieu de cascader en erreurs, et
 * `unmatched` dit exactement ce qui n'était pas couvert — le harnais se
 * documente lui-même au lieu d'être fragile.
 */
export async function installMockApi(
  page: Page,
  routes: Record<string, MockHandler> = {},
  options: { fallback?: unknown } = {},
): Promise<MockApi> {
  const table = { ...defaultRoutes(), ...routes };
  const calls: ApiCall[] = [];
  const unmatched: ApiCall[] = [];

  await page.route(`**${MOCK_API_BASE}/**`, async (route: Route) => {
    const request = route.request();
    const method = request.method();
    const url = new URL(request.url());
    const path = url.pathname.slice(url.pathname.indexOf(MOCK_API_BASE) + MOCK_API_BASE.length)
      + (url.search || '');

    let body: unknown = null;
    try {
      const raw = request.postData();
      body = raw ? JSON.parse(raw) : null;
    } catch {
      body = request.postData();
    }

    const call: ApiCall = { method, path, body };
    calls.push(call);

    // Correspondance exacte, puis sans query string.
    const pathNoQuery = path.split('?')[0];
    const handler =
      table[`${method} ${path}`] ??
      table[`${method} ${pathNoQuery}`] ??
      matchByRegex(table, method, pathNoQuery);

    if (handler === undefined) {
      unmatched.push(call);
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(options.fallback ?? []),
      });
      return;
    }

    const value = typeof handler === 'function'
      ? (handler as (ctx: ApiCall) => unknown)({ method, path, body })
      : handler;

    if (isMockResponse(value)) {
      await route.fulfill({
        status: value.status,
        contentType: 'application/json',
        body: JSON.stringify(value.body ?? {}),
      });
      return;
    }

    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(value ?? {}),
    });
  });

  return {
    calls,
    unmatched,
    callsTo(pattern) {
      return calls.filter((c) =>
        typeof pattern === 'string' ? c.path.startsWith(pattern) : pattern.test(c.path),
      );
    },
  };
}

/**
 * Permet de déclarer une route par expression régulière :
 *   { 'GET /live/\\d+': liveResponse() }
 */
function matchByRegex(
  table: Record<string, MockHandler>,
  method: string,
  path: string,
): MockHandler | undefined {
  for (const [key, handler] of Object.entries(table)) {
    const [m, pattern] = key.split(' ', 2);
    if (m !== method || !pattern) continue;
    if (!/[\\^$.*+?()[\]{}|]/.test(pattern)) continue; // route littérale, déjà testée
    try {
      if (new RegExp(`^${pattern}$`).test(path)) return handler;
    } catch {
      // motif invalide → ignoré, la route littérale reste possible
    }
  }
  return undefined;
}

/**
 * Place une session valide AVANT le démarrage de l'app.
 *
 * La session de Psalm vit dans des cookies `httpOnly` posés par l'API
 * (`aef_access` / `aef_refresh`), plus dans `localStorage` — c'était le
 * mécanisme d'AVANT, retiré par la migration du 2026-08-08. Le harnais pose
 * donc de vrais cookies via le contexte du navigateur : `document.cookie` ne
 * peut pas écrire un cookie `httpOnly`, seul Playwright le peut.
 *
 * Pourquoi ne PAS retomber sur `localStorage` « au cas où » : le front lit
 * encore l'ancien jeton et envoie un en-tête `Authorization` s'il en trouve un
 * (chemin de transition, voir `apiClient.ts`). En injectant ce jeton, le harnais
 * testerait le chemin DÉPRÉCIÉ à chaque requête et resterait vert le jour où il
 * sera retiré — exactement ce qu'un test ne doit pas faire.
 *
 * Aucun vrai jeton n'est utilisé : `GET /auth/me` est mocké et le client ne
 * lit jamais le contenu du cookie — il ne peut pas, c'est tout l'intérêt.
 */
export async function authenticate(page: Page): Promise<void> {
  await page.context().addCookies([
    // `secure: false` : le serveur de preview est en http://localhost. En
    // production ces cookies sont `Secure`, ce que le harnais ne peut pas
    // reproduire sans TLS local — et n'a pas à reproduire, l'attribut ne change
    // rien au comportement testé ici.
    { name: 'aef_access',  value: 'e2e-fake-access',  url: 'http://localhost:4173', httpOnly: true, sameSite: 'Lax' },
    { name: 'aef_refresh', value: 'e2e-fake-refresh', url: 'http://localhost:4173', httpOnly: true, sameSite: 'Lax' },
  ]);
}

/**
 * Raccourci : session + herméticité + API mockée, dans cet ordre.
 *
 * Le blocage externe est posé AVANT le mock pour que les requêtes locales
 * retombent (via `route.fallback()`) sur le handler d'API.
 */
export async function setupAuthenticatedPage(
  page: Page,
  routes: Record<string, MockHandler> = {},
): Promise<MockApi & { blockedExternal: string[] }> {
  await authenticate(page);
  const guard = await blockExternalRequests(page);
  const api = await installMockApi(page, routes);
  return Object.assign(api, { blockedExternal: guard.blocked });
}

export { liveResponse };
