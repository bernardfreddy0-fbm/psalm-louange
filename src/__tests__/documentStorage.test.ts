import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { saveDocumentToServer, loadDocumentFromServer, saveDocument } from '../lib/documentStorage';

/**
 * Ces tests gravent un défaut qui a vécu des mois sans être vu : la
 * synchronisation serveur s'authentifiait avec `localStorage['aef_user_token']`,
 * une clé que rien n'écrit nulle part. L'API répondait 401, le `.catch()`
 * avalait tout, et 0 document sur 52 dimanches a jamais été enregistré.
 */
describe('documentStorage — authentification', () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ html: '<p>x</p>' }) });
    vi.stubGlobal('fetch', fetchMock);
    // L'environnement de test est `node` : pas de localStorage. On en simule un
    // GARNI de jetons, précisément pour prouver que le code n'y touche plus.
    // (Aucune dépendance jsdom ajoutée pour si peu — cf. philosophie du dépôt.)
    const memoire = new Map<string, string>([
      ['aef_user_token', 'jeton-fantome'],
      ['aef_token', 'jeton-herite'],
    ]);
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => memoire.get(k) ?? null,
      setItem: (k: string, v: string) => { memoire.set(k, v); },
      removeItem: (k: string) => { memoire.delete(k); },
      clear: () => memoire.clear(),
    });
  });
  afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

  it('envoie le cookie, et AUCUN en-tête Authorization', async () => {
    await saveDocumentToServer('42', '<p>déroulé</p>');
    const [, init] = fetchMock.mock.calls[0];
    expect(init.credentials).toBe('include');
    expect(init.headers).not.toHaveProperty('Authorization');
    // Même avec un jeton en localStorage : c'est le cookie qui authentifie.
    expect(JSON.stringify(init.headers)).not.toContain('Bearer');
  });

  it('la lecture aussi passe par le cookie seul', async () => {
    await loadDocumentFromServer('42');
    const [, init] = fetchMock.mock.calls[0];
    expect(init.credentials).toBe('include');
    expect(init?.headers ?? {}).not.toHaveProperty('Authorization');
  });

  it('appelle api.a-e-f.fr, jamais api-psalm.a-e-f.fr', async () => {
    // L'ancien hôte ne reçoit pas le cookie : il est host-only.
    await saveDocumentToServer('42', '<p>x</p>');
    const [url] = fetchMock.mock.calls[0];
    expect(String(url)).not.toContain('api-psalm');
  });
});

describe('documentStorage — un refus laisse une trace', () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

  it('un 401 est signalé en console au lieu d’être avalé', async () => {
    // C'est ce silence qui a permis au défaut de vivre des mois.
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 401 }));
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    await saveDocumentToServer('42', '<p>x</p>');
    expect(warn).toHaveBeenCalledOnce();
    expect(warn.mock.calls[0][0]).toContain('401');
  });

  it('hors ligne reste silencieux — c’est le cas nominal', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    await expect(saveDocumentToServer('42', '<p>x</p>')).resolves.toBe(false);
    expect(warn).not.toHaveBeenCalled();
  });

  /**
   * Le refus du serveur doit REMONTER.
   *
   * L'éditeur prévoyait un statut « Synchronisé »… que rien n'atteignait
   * jamais : `setSaveStatus('synced')` n'était appelé nulle part, et
   * `saveDocument` ne rendait rien. Un 403 s'affichait donc « Sauvegardé »,
   * exactement comme un succès. Mesuré en production le 2026-08-21 : 18 des
   * 21 personnes pouvant ouvrir l'éditeur étaient dans ce cas.
   */
  describe('le verdict du serveur remonte à l’appelant', () => {
    function memoireLocale() {
      const m = new Map<string, string>();
      vi.stubGlobal('localStorage', {
        getItem: (k: string) => m.get(k) ?? null,
        setItem: (k: string, v: string) => { m.set(k, v); },
        removeItem: (k: string) => { m.delete(k); },
        clear: () => m.clear(),
      });
    }

    it('rend true quand le serveur accepte', async () => {
      memoireLocale();
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, status: 200 }));
      expect(await saveDocument('7', '<p>ok</p>')).toBe(true);
    });

    it('rend false sur un refus de permission (403)', async () => {
      memoireLocale();
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 403 }));
      vi.spyOn(console, 'warn').mockImplementation(() => {});
      expect(await saveDocument('7', '<p>refus</p>')).toBe(false);
    });

    it('rend false hors ligne, sans jamais rejeter', async () => {
      memoireLocale();
      vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('réseau injoignable')));
      await expect(saveDocument('7', '<p>hors ligne</p>')).resolves.toBe(false);
    });

    it('conserve la frappe dans localStorage même quand le serveur refuse', async () => {
      memoireLocale();
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 403 }));
      vi.spyOn(console, 'warn').mockImplementation(() => {});
      await saveDocument('7', '<p>frappe conservée</p>');
      expect(localStorage.getItem('aef_doc_7')).toContain('frappe conservée');
    });
  });
});
