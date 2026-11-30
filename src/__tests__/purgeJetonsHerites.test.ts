import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { purgerJetonsHerites } from '../lib/apiClient';

/**
 * Le point 1 du plan de sécurisation devait sortir les jetons de `localStorage`.
 * Ils n'en sortaient en réalité qu'au renouvellement après 401 ou à la
 * déconnexion : un membre dont le cookie reste valide gardait indéfiniment un
 * jeton d'accès VALIDE, lisible par n'importe quel JavaScript.
 *
 * Constaté le 2026-08-21 dans un navigateur réel — `aef_token` présent,
 * expirant six jours plus tard, alors que le cookie authentifiait déjà seul.
 *
 * Le risque inverse est aussi grave : purger à l'aveugle déconnecterait une
 * session ouverte AVANT la bascule, en emportant `aef_refresh_token`, donc sans
 * rattrapage possible. D'où la sonde préalable, que ces tests gravent.
 */
describe('purge des jetons hérités', () => {
  let memoire: Map<string, string>;

  function garnir(entrees: [string, string][]) {
    memoire = new Map(entrees);
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => memoire.get(k) ?? null,
      setItem: (k: string, v: string) => { memoire.set(k, v); },
      removeItem: (k: string) => { memoire.delete(k); },
      clear: () => memoire.clear(),
      // `length` et `key(i)` sont nécessaires : la purge Supabase ÉNUMÈRE les
      // clés au lieu d'en connaître le nom (le préfixe dépend du projet).
      get length() { return memoire.size; },
      key: (i: number) => [...memoire.keys()][i] ?? null,
    });
  }

  beforeEach(() => garnir([
    ['aef_token', 'jeton-acces'],
    ['aef_refresh_token', 'jeton-renouvellement'],
    ['aef_user_token', 'cle-morte'],
  ]));
  afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

  it('efface les trois clés quand le cookie authentifie seul', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, status: 200 }));
    expect(await purgerJetonsHerites()).toBe(true);
    expect(memoire.size).toBe(0);
  });

  it('sonde SANS en-tête Authorization — sinon elle ne prouve rien', async () => {
    const f = vi.fn().mockResolvedValue({ ok: true, status: 200 });
    vi.stubGlobal('fetch', f);
    await purgerJetonsHerites();
    const [, init] = f.mock.calls[0];
    const entetes = new Headers(init?.headers ?? {});
    expect(entetes.has('Authorization')).toBe(false);
    expect(init?.credentials).toBe('include');
  });

  it('ne purge RIEN si le cookie ne suffit pas — sinon on déconnecte', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 401 }));
    expect(await purgerJetonsHerites()).toBe(false);
    expect(memoire.get('aef_refresh_token')).toBe('jeton-renouvellement');
  });

  it('ne purge rien hors ligne — l’absence de réseau n’est pas une preuve', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('hors ligne')));
    expect(await purgerJetonsHerites()).toBe(false);
    expect(memoire.size).toBe(3);
  });

  it('ne sonde même pas quand il n’y a rien à purger', async () => {
    garnir([]);
    const f = vi.fn();
    vi.stubGlobal('fetch', f);
    expect(await purgerJetonsHerites()).toBe(false);
    expect(f).not.toHaveBeenCalled();
  });

  it('purge aussi quand seule la clé morte subsiste', async () => {
    garnir([['aef_user_token', 'cle-morte']]);
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, status: 200 }));
    expect(await purgerJetonsHerites()).toBe(true);
    expect(memoire.size).toBe(0);
  });
});

/**
 * Les jetons Supabase, eux, partent SANS CONDITION.
 *
 * La pile est abandonnée : zéro référence dans le code, zéro dépendance. Ces
 * jetons ne peuvent donc plus rien authentifier dans cette application, et les
 * soumettre à la sonde reviendrait à les conserver précisément dans les cas où
 * elle échoue — hors ligne, ou session AEF en peine.
 *
 * Trouvés le 2026-08-21 dans un navigateur réel : 2 Ko contenant access_token,
 * refresh_token et l'adresse du compte, expirés depuis le 2 juin.
 */
describe('purge des jetons Supabase', () => {
  let memoire: Map<string, string>;

  function garnir(entrees: [string, string][]) {
    memoire = new Map(entrees);
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => memoire.get(k) ?? null,
      setItem: (k: string, v: string) => { memoire.set(k, v); },
      removeItem: (k: string) => { memoire.delete(k); },
      clear: () => memoire.clear(),
      get length() { return memoire.size; },
      key: (i: number) => [...memoire.keys()][i] ?? null,
    });
  }
  afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

  const SB = 'sb-thwgkwsuukcyxjevtzxb-auth-token';

  it('efface la clé Supabase même quand la sonde refuse (401)', async () => {
    garnir([[SB, '{}'], ['aef_token', 'jeton']]);
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 401 }));
    await purgerJetonsHerites();
    expect(memoire.has(SB)).toBe(false);
    // …tout en préservant le jeton AEF, qui lui peut encore servir.
    expect(memoire.get('aef_token')).toBe('jeton');
  });

  it('efface la clé Supabase même hors ligne', async () => {
    garnir([[SB, '{}']]);
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('hors ligne')));
    expect(await purgerJetonsHerites()).toBe(true);
    expect(memoire.size).toBe(0);
  });

  it('efface la clé Supabase sans même sonder quand il n’y a aucun jeton AEF', async () => {
    garnir([[SB, '{}']]);
    const f = vi.fn();
    vi.stubGlobal('fetch', f);
    expect(await purgerJetonsHerites()).toBe(true);
    expect(memoire.size).toBe(0);
    expect(f).not.toHaveBeenCalled();
  });

  it('reconnaît n’importe quelle référence de projet', async () => {
    garnir([['sb-abc123-auth-token', '{}'], ['sb-xyz789-auth-token', '{}']]);
    vi.stubGlobal('fetch', vi.fn());
    await purgerJetonsHerites();
    expect(memoire.size).toBe(0);
  });

  it('ne touche pas à une clé qui commence par sb- sans être un jeton', async () => {
    garnir([['sb-preferences', 'theme'], ['sbires', 'x']]);
    vi.stubGlobal('fetch', vi.fn());
    expect(await purgerJetonsHerites()).toBe(false);
    expect(memoire.size).toBe(2);
  });
});
