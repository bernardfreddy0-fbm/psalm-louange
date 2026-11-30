import { describe, it, expect, vi, afterEach } from 'vitest';
import { nettoyerUrl, nettoyerEvenement, consignerErreur } from '../lib/observabilite';

/**
 * Deux exigences : inerte sans DSN, et aucune donnée sensible ne sort.
 * L'application affiche des noms, e-mails, téléphones et absences de membres.
 */
describe('Nettoyage des URL', () => {
  it('retire un jeton de réinitialisation', () => {
    const u = nettoyerUrl('https://psalm.a-e-f.fr/reset-password?token=SECRET-A-NE-PAS-FUITER');
    expect(u).not.toContain('SECRET-A-NE-PAS-FUITER');
    expect(u).toContain('token=RETIRE');
  });

  it('retire aussi key et les jetons d’accès', () => {
    for (const p of ['key', 'access_token', 'refresh_token']) {
      expect(nettoyerUrl(`https://x.fr/a?${p}=VALEUR`)).not.toContain('VALEUR');
    }
  });

  it('laisse intacte une URL sans secret', () => {
    const u = 'https://psalm.a-e-f.fr/planning?annee=2026';
    expect(nettoyerUrl(u)).toBe(u);
  });

  it('ne casse pas sur une URL malformée', () => {
    expect(() => nettoyerUrl('pas://une url du tout ???')).not.toThrow();
  });
});

describe('Nettoyage des évènements', () => {
  it('nettoie l’URL de la requête', () => {
    const e = nettoyerEvenement({ request: { url: 'https://x.fr/a?token=FUITE' } } as never) as never as
      { request: { url: string } };
    expect(e.request.url).not.toContain('FUITE');
  });

  it('nettoie aussi les fils d’Ariane — ils enregistrent les requêtes réseau', () => {
    const e = nettoyerEvenement({
      breadcrumbs: [{ data: { url: 'https://api.a-e-f.fr/x?access_token=FUITE' } }],
    } as never) as never as { breadcrumbs: Array<{ data: { url: string } }> };
    expect(e.breadcrumbs[0].data.url).not.toContain('FUITE');
  });

  it('un évènement sans requête ni fil traverse sans dommage', () => {
    expect(() => nettoyerEvenement({ message: 'panne' } as never)).not.toThrow();
  });
});

describe('Inerte sans DSN', () => {
  afterEach(() => vi.restoreAllMocks());

  it('consignerErreur journalise quand même en console', () => {
    // Sans DSN, on ne perd rien de ce qu'on avait avant.
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    consignerErreur(new Error('panne'), { composant: 'X' });
    expect(err).toHaveBeenCalledOnce();
  });
});
