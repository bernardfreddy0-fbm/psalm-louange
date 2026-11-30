import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { anneesProposees, dimanchesAPreparer, dimanchesDeLAnnee } from '../lib/preparerAnnee';
import { getPlanningAnnee } from '../lib/api';
import { PreparerAnneeCorps, PreparerAnneePied } from '../components/planning/PreparerAnneeModal';

// Données fictives.
describe('dimanches d’une année', () => {
  it('liste tous les dimanches, en date civile, du premier au dernier', () => {
    const d2027 = dimanchesDeLAnnee(2027);
    expect(d2027).toHaveLength(52);
    expect(d2027[0]).toBe('2027-01-03');
    expect(d2027.at(-1)).toBe('2027-12-26');
    expect(d2027.every(d => new Date(`${d}T12:00:00Z`).getUTCDay() === 0)).toBe(true);
  });

  it('compte 53 dimanches quand l’année commence un dimanche, et traverse les changements d’heure', () => {
    const d2034 = dimanchesDeLAnnee(2034); // 1er janvier 2034 : dimanche
    expect(d2034).toHaveLength(53);
    expect(d2034[0]).toBe('2034-01-01');
    expect(dimanchesDeLAnnee(2028)).toContain('2028-03-26'); // passage à l'heure d'été
    expect(dimanchesDeLAnnee(2028)).toContain('2028-10-29'); // retour à l'heure d'hiver
  });

  it('refuse une année invalide', () => {
    expect(dimanchesDeLAnnee(Number.NaN)).toEqual([]);
    expect(dimanchesDeLAnnee(20270)).toEqual([]);
  });
});

describe('dimanches à préparer', () => {
  it('écarte les dimanches qui ont déjà un service, de quelque nature qu’il soit', () => {
    const services = [{ date: '2027-01-03' }, { date: '2027-01-10T00:00:00' }, { date: '2027-01-12' }];
    const r = dimanchesAPreparer(2027, services, '2026-11-29');
    expect(r).toHaveLength(50);
    expect(r).not.toContain('2027-01-03');
    expect(r).not.toContain('2027-01-10');
    expect(r[0]).toBe('2027-01-17');
  });

  it('ne propose jamais un dimanche passé', () => {
    const r = dimanchesAPreparer(2026, [], '2026-11-29');
    expect(r).toEqual(['2026-11-29', '2026-12-06', '2026-12-13', '2026-12-20', '2026-12-27']);
    expect(dimanchesAPreparer(2025, [], '2026-11-29')).toEqual([]);
  });

  it('propose l’année passée, l’année en cours et les trois suivantes', () => {
    expect(anneesProposees(2026)).toEqual([2025, 2026, 2027, 2028, 2029]);
  });
});

describe('planning d’une année', () => {
  const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
  let fetchMock: ReturnType<typeof vi.fn>;
  beforeEach(() => {
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v); },
      removeItem: (k: string) => { store.delete(k); }, key: () => null, length: 0,
    });
    vi.stubGlobal('window', { dispatchEvent: () => true });
    fetchMock = vi.fn(async (url: string) => {
      if (String(url).endsWith('/members')) return json([{ id: 9, first_name: 'Dirigeant', last_name: 'Fictif' }]);
      return json([
        { id: 1, date: '2026-01-04', dirigeant_id: 9, assignments: [{ pole: 'choriste', user_id: 5, profiles: { first_name: 'Choriste', last_name: 'Démo' } }] },
        { id: 2, date: '2027-01-03', assignments: { piano: [{ user_id: '6', pole: 'piano', first_name: 'Pianiste', last_name: 'Démo' }] } },
      ]);
    });
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

  it('lit l’année en cours sur /planning et une autre année sur /planning/:annee', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-29T12:00:00Z'));
    await getPlanningAnnee(2026);
    await getPlanningAnnee(2027);
    const chemins = fetchMock.mock.calls.map(c => String(c[0])).filter(u => !u.endsWith('/members'));
    expect(chemins[0]).toMatch(/\/planning$/);
    expect(chemins[1]).toMatch(/\/planning\/2027$/);
  });

  it('ne mêle jamais deux années, et accepte les affectations à plat ou groupées', async () => {
    const a2026 = await getPlanningAnnee(2026);
    const a2027 = await getPlanningAnnee(2027);
    expect(a2026.map(s => s.id)).toEqual(['1']);
    expect(a2026[0]).toMatchObject({ dir_first: 'Dirigeant', assignments: { choriste: [{ first_name: 'Choriste', user_id: '5' }] } });
    expect(a2027.map(s => s.id)).toEqual(['2']);
    expect(a2027[0].assignments).toEqual({ piano: [{ user_id: '6', pole: 'piano', first_name: 'Pianiste', last_name: 'Démo' }] });
  });
});

describe('fenêtre « Préparer l’année » : rendu', () => {
  // La fenêtre elle-même (Radix) s'affiche dans un portail, absent d'un rendu
  // serveur : on rend son contenu et ses boutons, avec l'état d'ouverture.
  const rendre = (services: { date: string }[], annee = 2027) => {
    const etat = { annee, aCreer: dimanchesAPreparer(annee, services, '2026-11-29'), faits: 0, enCours: false, erreur: null, termine: false };
    return renderToStaticMarkup(createElement('div', null,
      createElement(PreparerAnneeCorps, etat),
      createElement(PreparerAnneePied, { ...etat, onClose: () => {}, onCreer: () => {} })));
  };

  it('annonce combien de dimanches seront créés, de quand à quand, sans rien créer à l’ouverture', () => {
    const fetch = vi.fn(() => { throw new Error('Aucun réseau'); });
    vi.stubGlobal('fetch', fetch);
    const html = rendre([{ date: '2027-01-03' }]);
    expect(html).toContain('51 dimanches');
    expect(html).toContain('du 10 janvier 2027 au 26 décembre 2027');
    expect(html).toContain('Créer 51 dimanches');
    expect(html).toContain('ne sont ni modifiés ni dédoublés');
    expect(fetch).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it('dit qu’il n’y a rien à créer quand l’année est déjà prête', () => {
    const html = rendre(dimanchesDeLAnnee(2027).map(date => ({ date })));
    expect(html).toContain('Il n’y a rien à créer');
    expect(html).not.toContain('Créer ');
  });
});
