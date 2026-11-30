import { describe, it, expect } from 'vitest';
import { filterMembersToScope, isDepartmentScoped, memberInScope } from '../lib/scope';
import type { Member, User } from '../lib/api';

const membre = (id: string, department_ids: number[] = []): Member =>
  ({ id, first_name: `P${id}`, last_name: `N${id}`, role: 'choriste', department_ids });

const utilisateur = (id: string, patch: Partial<User>): User => ({
  id, first_name: 'Prénom', last_name: 'Nom', email: `${id}@test.fr`, role: 'choriste', ...patch,
});

const adminDept = (ids: number[], id = 'admin-1'): User =>
  utilisateur(id, { is_admin_general: false, admin_department_ids: ids });

const adminGeneral = utilisateur('ag-1', { is_admin_general: true, admin_department_ids: [] });

describe('périmètre départemental — même règle pour l\'annuaire et la console', () => {
  it('ne restreint ni l\'admin général ni un membre sans département administré', () => {
    expect(isDepartmentScoped(adminGeneral)).toBe(false);
    expect(isDepartmentScoped(adminDept([]))).toBe(false);
    expect(isDepartmentScoped(null)).toBe(false);
    expect(isDepartmentScoped(adminDept([3]))).toBe(true);
  });

  it('laisse passer toute la liste pour un admin général', () => {
    const liste = [membre('a', [1]), membre('b', [2])];
    expect(filterMembersToScope(adminGeneral, liste)).toHaveLength(2);
  });

  it('ne garde que les membres du périmètre pour un admin de département', () => {
    const liste = [membre('a', [3]), membre('b', [7]), membre('c', [3, 9])];
    const vus = filterMembersToScope(adminDept([3]), liste).map(m => m.id);
    expect(vus).toEqual(['a', 'c']);
  });

  it('montre toujours l\'admin à lui-même, même sans rattachement', () => {
    const liste = [membre('admin-1', []), membre('b', [3])];
    const vus = filterMembersToScope(adminDept([3]), liste).map(m => m.id);
    expect(vus).toContain('admin-1');
    expect(memberInScope(adminDept([3]), membre('admin-1', []))).toBe(true);
  });

  /*
   * Le fail-open est délibéré : tant qu'AUCUN membre de la liste n'est
   * rattaché, la vue n'est pas vidée. Il cesse de protéger dès le premier
   * rattachement — c'est pourquoi POST /members rattache le nouveau venu au
   * périmètre de son créateur, sans quoi celui-ci crée un membre invisible.
   */
  it('ne vide pas la vue quand aucun rattachement n\'existe encore', () => {
    const liste = [membre('a'), membre('b')];
    expect(filterMembersToScope(adminDept([3]), liste)).toHaveLength(2);
  });

  it('masque en revanche le membre non rattaché dès qu\'un autre l\'est', () => {
    const liste = [membre('nouveau'), membre('b', [3])];
    const vus = filterMembersToScope(adminDept([3]), liste).map(m => m.id);
    expect(vus).toEqual(['b']);
  });
});
