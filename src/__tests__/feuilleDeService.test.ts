import { describe, it, expect } from 'vitest';
import { feuilleDeService } from '../lib/feuilleDeService';

const P = (user_id: string, first_name: string, confirmed: string | null = '1') =>
  ({ user_id, first_name, last_name: 'X', confirmed });

describe('feuilleDeService', () => {
  it('le dirigeant d\'abord, puis les pôles dans l\'ordre du planning, quel que soit l\'ordre reçu', () => {
    const f = feuilleDeService({
      dirigeant_id: '9', dir_first: 'Alice', dir_last: 'Martin',
      assignments: { video: [P('5', 'Eve')], choriste: [P('1', 'Ana'), P('2', 'Bea', null)], piano: [P('3', 'Cid')] },
    });
    expect(f.lignes.map(l => l.poste)).toEqual(['Dirigeant', 'Choristes', 'Piano', 'Vidéo']);
    expect(f.lignes[1].personnes).toEqual([
      { userId: '1', nom: 'Ana X', confirme: true },
      { userId: '2', nom: 'Bea X', confirme: false },
    ]);
  });

  it('compte les personnes distinctes, et les confirmations hors dirigeant', () => {
    const f = feuilleDeService({
      dirigeant_id: '9', dir_first: 'Alice', dir_last: 'Martin',
      // Ana tient deux pôles : comptée une fois.
      assignments: { choriste: [P('1', 'Ana'), P('2', 'Bea', null)], piano: [P('1', 'Ana')] },
    });
    expect(f.effectif).toBe(3);
    expect(f.suivis).toBe(2);
    expect(f.confirmes).toBe(1);
  });

  it('un pôle inconnu garde sa clé et passe après les pôles connus ; un pôle vide disparaît', () => {
    const f = feuilleDeService({ assignments: { regie: [P('7', 'Gil')], piano: [P('3', 'Cid')], basse: [] } });
    expect(f.lignes.map(l => l.poste)).toEqual(['Piano', 'regie']);
  });

  it('témoin : un service sans personne donne une feuille vide', () => {
    expect(feuilleDeService({ assignments: {} })).toEqual({ lignes: [], effectif: 0, confirmes: 0, suivis: 0 });
  });
});
