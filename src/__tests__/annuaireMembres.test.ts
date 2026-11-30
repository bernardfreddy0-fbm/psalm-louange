import { describe, it, expect } from 'vitest';
import { compterFamilles, filtrerMembres, ORDRE_FAMILLES } from '../lib/annuaireMembres';

const M = (first_name: string, last_name: string, role: string) => ({ first_name, last_name, role });
const MEMBRES = [
  M('Paul', 'Zola', 'pasteur'),
  M('Ana', 'Blanc', 'choriste, pianiste'),
  M('Cid', 'Arnaud', 'sonorisateur'),
  M('Dan', 'Arnaud', 'bassiste'),
  M('Eve', 'Morel', 'dev'),
];

describe('annuaire des membres', () => {
  it('chaque compteur annonce exactement ce que son filtre affiche', () => {
    const n = compterFamilles(MEMBRES);
    for (const f of ORDRE_FAMILLES) expect(n[f], f).toBe(filtrerMembres(MEMBRES, '', f).length);
  });

  it('un pasteur compte dans « Voix » (l\'ancien compteur l\'oubliait)', () => {
    expect(compterFamilles(MEMBRES).Voix).toBe(2);
  });

  it('un membre à plusieurs rôles appartient à plusieurs familles ; « Tous » inclut les rôles hors famille', () => {
    const n = compterFamilles(MEMBRES);
    expect(n).toEqual({ Tous: 5, Voix: 2, Musique: 2, Technique: 1 });
  });

  it('tri par nom puis prénom, recherche sur le nom et les rôles, insensible à la casse', () => {
    expect(filtrerMembres(MEMBRES, '', 'Tous').map(m => m.first_name)).toEqual(['Cid', 'Dan', 'Ana', 'Eve', 'Paul']);
    expect(filtrerMembres(MEMBRES, 'ARNAUD', 'Tous').map(m => m.first_name)).toEqual(['Cid', 'Dan']);
    expect(filtrerMembres(MEMBRES, 'piani', 'Tous').map(m => m.first_name)).toEqual(['Ana']);
    expect(filtrerMembres(MEMBRES, 'piani', 'Technique')).toEqual([]);
  });
});
