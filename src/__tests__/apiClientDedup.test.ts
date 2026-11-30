import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { fetchAuthentifie } from '../lib/apiClient';

function reponse(status: number, corps: unknown = {}) {
  return { ok: status >= 200 && status < 300, status, json: async () => corps, text: async () => '' };
}

describe('Un seul renouvellement pour des expirations simultanées', () => {
  let appels: string[];
  beforeEach(() => {
    appels = [];
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {}, clear: () => {} });
    vi.stubGlobal('window', { dispatchEvent: () => true });
  });
  afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

  function serveur(reussiteRenouvellement = true) {
    const dejaVu = new Set<string>();
    return vi.fn(async (url: string) => {
      const u = String(url);
      appels.push(u);
      if (u.includes('/auth/refresh')) {
        // Un aller-retour réseau réaliste : c'est pendant ce délai que les
        // autres appelants doivent se greffer au lieu d'en lancer un autre.
        await new Promise(r => setTimeout(r, 20));
        return reponse(reussiteRenouvellement ? 200 : 401, { access_token: 'neuf' });
      }
      if (!dejaVu.has(u)) { dejaVu.add(u); return reponse(401); }
      return reponse(200, { ok: true });
    });
  }

  it('six requêtes parallèles ne déclenchent QU’UN renouvellement', async () => {
    vi.stubGlobal('fetch', serveur());
    const chemins = ['/a', '/b', '/c', '/d', '/e', '/f'];
    const res = await Promise.all(chemins.map(p => fetchAuthentifie(p)));

    expect(res.every(r => r.status === 200)).toBe(true);
    expect(appels.filter(u => u.includes('/auth/refresh'))).toHaveLength(1);
    // Chaque appelant rejoue bien SA requête après le renouvellement partagé.
    for (const p of chemins) {
      expect(appels.filter(u => u.endsWith(p))).toHaveLength(2);
    }
  });

  it('une expiration ULTÉRIEURE relance un renouvellement neuf', async () => {
    // La promesse partagée ne doit pas être réutilisée indéfiniment : sinon la
    // deuxième expiration rejouerait un résultat périmé.
    vi.stubGlobal('fetch', serveur());
    await fetchAuthentifie('/premier');
    expect(appels.filter(u => u.includes('/auth/refresh'))).toHaveLength(1);

    appels.length = 0;
    vi.stubGlobal('fetch', serveur());
    await fetchAuthentifie('/second');
    expect(appels.filter(u => u.includes('/auth/refresh'))).toHaveLength(1);
  });

  it('un renouvellement en échec est partagé lui aussi — pas six échecs', async () => {
    vi.stubGlobal('fetch', serveur(false));
    const res = await Promise.all(['/a', '/b', '/c'].map(p => fetchAuthentifie(p)));
    expect(res.every(r => r.status === 401)).toBe(true);
    expect(appels.filter(u => u.includes('/auth/refresh'))).toHaveLength(1);
  });
});
