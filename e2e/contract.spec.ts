import { expect, request, test } from '@playwright/test';

/**
 * Tests de CONTRAT contre l'API de production — STRICTEMENT EN LECTURE.
 *
 * Pourquoi une couche séparée : les tests mockés prouvent que le frontend se
 * comporte bien face à une API conforme. Ils ne peuvent pas prouver que l'API
 * réelle EST conforme. C'est exactement l'angle mort qui a laissé passer le
 * bug CORS : la méthode PATCH manquait de `allowMethods`, donc tous les PATCH
 * du navigateur échouaient en « Failed to fetch » — build vert, tests verts,
 * fonctionnalité morte en production pendant des jours.
 *
 * RÈGLES DE CETTE SUITE :
 *  - aucune écriture, jamais (pas de POST/PUT/PATCH/DELETE métier) ;
 *  - opt-in : ne tourne que si E2E_CONTRACT=1, pour que le CI des PR reste
 *    hermétique et ne devienne pas rouge lors d'une indisponibilité de la prod ;
 *  - les identifiants, s'ils sont fournis, viennent de l'environnement et ne
 *    sont jamais écrits dans le dépôt.
 */

const API = process.env.E2E_API_URL ?? 'https://api.a-e-f.fr';

/** Origine réelle du frontend en production. */
const ORIGIN = 'https://psalm.a-e-f.fr';

/** Toutes les méthodes que `apiClient.ts` peut émettre. */
const METHODES_UTILISEES = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'];

test.describe('Contrat API de production', () => {
  test.skip(process.env.E2E_CONTRACT !== '1', 'Opt-in : E2E_CONTRACT=1 pour activer');
  test.describe.configure({ mode: 'parallel' });

  test('le préflight CORS autorise toutes les méthodes utilisées par le client', async () => {
    const ctx = await request.newContext();

    for (const methode of METHODES_UTILISEES) {
      const res = await ctx.fetch(`${API}/live/1`, {
        method: 'OPTIONS',
        headers: {
          Origin: ORIGIN,
          'Access-Control-Request-Method': methode,
          'Access-Control-Request-Headers': 'authorization,content-type',
        },
      });

      const allowMethods = (res.headers()['access-control-allow-methods'] ?? '').toUpperCase();
      expect(
        allowMethods,
        `Le préflight n'autorise pas ${methode} (reçu : « ${allowMethods || 'rien'} »). `
          + 'C\'est exactement la forme du bug qui avait cassé anchor/projection.',
      ).toContain(methode);
    }

    await ctx.dispose();
  });

  test('le préflight autorise les en-têtes Authorization et Content-Type', async () => {
    const ctx = await request.newContext();
    const res = await ctx.fetch(`${API}/live/1`, {
      method: 'OPTIONS',
      headers: {
        Origin: ORIGIN,
        'Access-Control-Request-Method': 'PATCH',
        'Access-Control-Request-Headers': 'authorization,content-type',
      },
    });

    const allowHeaders = (res.headers()['access-control-allow-headers'] ?? '').toLowerCase();
    expect(allowHeaders, 'Authorization non autorisé → toute requête authentifiée échoue')
      .toContain('authorization');
    expect(allowHeaders).toContain('content-type');
    await ctx.dispose();
  });

  test("l'origine de production est bien reflétée", async () => {
    const ctx = await request.newContext();
    const res = await ctx.fetch(`${API}/live/1`, {
      method: 'OPTIONS',
      headers: { Origin: ORIGIN, 'Access-Control-Request-Method': 'GET' },
    });

    const allowOrigin = res.headers()['access-control-allow-origin'] ?? '';
    expect(allowOrigin, `Origine ${ORIGIN} non autorisée`).toMatch(
      new RegExp(`(${ORIGIN.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}|\\*)`),
    );
    await ctx.dispose();
  });

  test('les routes live sont déployées (401, pas 404)', async () => {
    // Piège de vérification connu sur ce projet : sous /live/*, `requireAuth`
    // intercepte AVANT le routage. Une route absente renvoie donc 401 elle
    // aussi… mais une route INEXISTANTE hors de ce préfixe renvoie bien 404.
    // Le 401 reste le signal que le middleware d'auth est en place.
    const ctx = await request.newContext();
    const res = await ctx.fetch(`${API}/live/1`, { method: 'GET' });
    expect([401, 403], `Statut inattendu : ${res.status()}`).toContain(res.status());
    await ctx.dispose();
  });

  test('une route inexistante renvoie 404 (le routeur répond)', async () => {
    const ctx = await request.newContext();
    const res = await ctx.fetch(`${API}/__route-qui-n-existe-pas__`, { method: 'GET' });
    expect(res.status()).toBe(404);
    await ctx.dispose();
  });
});

/**
 * Couche authentifiée réelle — lecture seule, opt-in par identifiants.
 *
 * Les identifiants ne sont JAMAIS dans le dépôt : renseigne-les dans un
 * `.env.e2e` local (gitignoré) ou dans l'environnement. Sans eux, ces tests se
 * skippent proprement.
 */
test.describe('Contrat API — authentifié (lecture seule)', () => {
  const email = process.env.E2E_EMAIL;
  const password = process.env.E2E_PASSWORD;

  test.skip(
    process.env.E2E_CONTRACT !== '1' || !email || !password,
    'Opt-in : E2E_CONTRACT=1 + E2E_EMAIL/E2E_PASSWORD requis',
  );

  test('login → /auth/me → /permissions répondent 200 et la forme est celle attendue', async () => {
    const ctx = await request.newContext();

    const loginRes = await ctx.fetch(`${API}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: ORIGIN },
      data: { email, password },
    });
    expect(loginRes.status(), 'Login refusé — vérifie E2E_EMAIL/E2E_PASSWORD').toBe(200);

    const { access_token: token, user } = await loginRes.json();
    expect(token, 'Aucun access_token renvoyé').toBeTruthy();
    expect(user).toMatchObject({ id: expect.anything(), role: expect.any(String) });

    const auth = { Authorization: `Bearer ${token}`, Origin: ORIGIN };

    // /auth/me — la forme consommée par AuthContext
    const meRes = await ctx.fetch(`${API}/auth/me`, { headers: auth });
    expect(meRes.status()).toBe(200);
    const me = await meRes.json();
    expect(me).toMatchObject({ role: expect.any(String), email: expect.any(String) });

    // /permissions — tableau [{ permission_key, roles }] attendu par getPermissions
    const permRes = await ctx.fetch(`${API}/permissions`, { headers: auth });
    expect(permRes.status()).toBe(200);
    const perms = await permRes.json();
    expect(Array.isArray(perms), '/permissions doit renvoyer un tableau').toBe(true);
    if (perms.length > 0) {
      const row = perms[0];
      expect(
        row.permission_key ?? row.key,
        'Ni permission_key ni key : getPermissions ignorerait la ligne',
      ).toBeTruthy();
    }

    await ctx.dispose();
  });

  test("GET /live/:id renvoie la forme attendue par le cockpit", async () => {
    const ctx = await request.newContext();

    const loginRes = await ctx.fetch(`${API}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: ORIGIN },
      data: { email, password },
    });
    expect(loginRes.status()).toBe(200);
    const { access_token: token } = await loginRes.json();
    const auth = { Authorization: `Bearer ${token}`, Origin: ORIGIN };

    // Résout un vrai dimanche par la lecture du planning — aucune écriture.
    const annee = new Date().getFullYear();
    const planRes = await ctx.fetch(`${API}/planning/${annee}`, { headers: auth });
    expect(planRes.status()).toBe(200);
    const dimanches = await planRes.json();
    test.skip(!Array.isArray(dimanches) || dimanches.length === 0, 'Aucun dimanche au planning');

    const res = await ctx.fetch(`${API}/live/${dimanches[0].id}`, { headers: auth });
    expect(res.status()).toBe(200);

    const body = await res.json();
    // Le contrat exact que `useLiveService` et `resolveCurrent` consomment.
    expect(body).toMatchObject({
      sunday_id: expect.anything(),
      server_now: expect.any(Number),
      state: expect.objectContaining({ status: expect.any(String) }),
    });
    expect(Array.isArray(body.sequences), '`sequences` doit être un tableau').toBe(true);
    expect(['idle', 'preparing', 'live', 'ended']).toContain(body.state.status);

    await ctx.dispose();
  });
});
