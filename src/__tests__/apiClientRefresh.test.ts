import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { fetchAuthentifie, apiFetchText, apiUpload } from '../lib/apiClient';

/**
 * Ces tests gravent le PRÉREQUIS du raccourcissement du jeton d'accès.
 *
 * Le rejeu après 401 n'existait que dans `doFetch`. `apiFetchText`, `apiUpload`
 * et les neuf appels d'`archivesMeta.ts` échouaient sur un jeton expiré au lieu
 * de le renouveler. Invisible tant que le jeton vit 7 jours ; permanent le jour
 * où il vit quinze minutes.
 */
function reponse(status: number, corps: unknown = {}) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => corps,
    text: async () => JSON.stringify(corps),
  };
}

describe('Un 401 déclenche un renouvellement puis UN rejeu', () => {
  let appels: string[];
  beforeEach(() => {
    appels = [];
    vi.stubGlobal('localStorage', {
      getItem: () => null, setItem: () => {}, removeItem: () => {}, clear: () => {},
    });
    vi.stubGlobal('window', { dispatchEvent: () => true });
  });
  afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

  it('rejoue une fois après renouvellement réussi', async () => {
    const f = vi.fn(async (url: string) => {
      appels.push(String(url));
      if (String(url).includes('/auth/refresh')) return reponse(200, { access_token: 'neuf' });
      return appels.filter(u => u.includes('/cible')).length === 1 ? reponse(401) : reponse(200, { ok: true });
    });
    vi.stubGlobal('fetch', f);

    const res = await fetchAuthentifie('/cible');
    expect(res.status).toBe(200);
    // 1re tentative → refresh → 2e tentative
    expect(appels.filter(u => u.includes('/cible'))).toHaveLength(2);
    expect(appels.some(u => u.includes('/auth/refresh'))).toBe(true);
  });

  it('ne rejoue QU’UNE fois — pas de boucle infinie', async () => {
    const f = vi.fn(async (url: string) => {
      appels.push(String(url));
      if (String(url).includes('/auth/refresh')) return reponse(200, { access_token: 'neuf' });
      return reponse(401);
    });
    vi.stubGlobal('fetch', f);

    const res = await fetchAuthentifie('/cible');
    expect(res.status).toBe(401);
    expect(appels.filter(u => u.includes('/cible'))).toHaveLength(2);
  });

  it('abandonne si le renouvellement échoue', async () => {
    const f = vi.fn(async (url: string) => {
      appels.push(String(url));
      if (String(url).includes('/auth/refresh')) return reponse(401);
      return reponse(401);
    });
    vi.stubGlobal('fetch', f);

    const res = await fetchAuthentifie('/cible');
    expect(res.status).toBe(401);
    expect(appels.filter(u => u.includes('/cible'))).toHaveLength(1);
  });
});

describe('Tous les chemins d’appel bénéficient du rejeu', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {}, clear: () => {} });
    vi.stubGlobal('window', { dispatchEvent: () => true });
  });
  afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

  it('apiFetchText — l’export CSV ne mourait pas sur un jeton expiré', async () => {
    const vus: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      vus.push(String(url));
      if (String(url).includes('/auth/refresh')) return reponse(200, { access_token: 'neuf' });
      return vus.filter(u => u.includes('export.csv')).length === 1 ? reponse(401) : reponse(200, { a: 1 });
    }));
    await expect(apiFetchText('/access/export.csv')).resolves.toBeTruthy();
    expect(vus.some(u => u.includes('/auth/refresh'))).toBe(true);
  });

  it('apiUpload — et ne fixe JAMAIS de Content-Type', async () => {
    // Le navigateur doit poser lui-même la frontière multipart.
    let entetes: Headers | undefined;
    vi.stubGlobal('FormData', class { append() {} } as unknown as typeof FormData);
    vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) => {
      if (String(url).includes('/auth/refresh')) return reponse(200, { access_token: 'neuf' });
      entetes = init.headers as Headers;
      return reponse(200, { id: 1 });
    }));
    await apiUpload('/songs/1/partition', {} as File);
    expect(entetes?.has('Content-Type')).toBe(false);
  });
});
