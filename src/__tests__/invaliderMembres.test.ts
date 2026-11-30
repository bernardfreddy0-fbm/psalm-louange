import { describe, it, expect } from 'vitest';
import type { QueryClient } from '@tanstack/react-query';
import { invaliderMembres } from '../lib/invaliderMembres';

/**
 * Régression du 2026-10-19 : un rôle ajouté depuis « Accès & rôles »
 * n'apparaissait pas dans « Gestion du planning ».
 *
 * Ce test ne vérifie pas un rendu, il vérifie un CONTRAT : toute écriture sur
 * un membre doit invalider les quatre familles de clés sous lesquelles la liste
 * est lue. C'est le seul endroit où l'oubli d'une clé devient visible — aucun
 * test de composant ne l'aurait attrapé, puisque chacun ne charge la page
 * qu'une fois et ne voit donc jamais de cache périmé.
 */

/** Espion minimal : on ne teste que les clés demandées, pas React Query. */
function qcEspion() {
  const cles: unknown[][] = [];
  const qc = {
    invalidateQueries: ({ queryKey }: { queryKey: unknown[] }) => { cles.push(queryKey); },
  } as unknown as QueryClient;
  return { qc, cles };
}

describe('invaliderMembres', () => {
  it('invalide les six familles de clés qui dérivent des membres', () => {
    const { qc, cles } = qcEspion();

    invaliderMembres(qc);

    const plates = cles.map(k => JSON.stringify(k));
    // Gestion du planning, Mon planning, Absences — la clé oubliée par
    // « Accès & rôles », à l'origine du bug.
    expect(plates).toContain(JSON.stringify(['members-planning']));
    // Membres, Rotations, Départements.
    expect(plates).toContain(JSON.stringify(['members']));
    // Accès & rôles — la clé oubliée par « Membres », le bug symétrique.
    expect(plates).toContain(JSON.stringify(['all-accounts']));
    // La console d'accès.
    expect(plates).toContain(JSON.stringify(['access-matrix']));
    // Les permissions dérivent des rôles : les laisser périmées sur un écran
    // d'administration des droits est pire qu'un planning périmé.
    expect(plates).toContain(JSON.stringify(['member-permissions']));
    expect(plates).toContain(JSON.stringify(['access-explain']));
  });

  it('invalide les permissions SANS identifiant, pour couvrir tous les membres', () => {
    const { qc, cles } = qcEspion();

    invaliderMembres(qc);

    // React Query invalide par préfixe : une clé nue couvre
    // `['member-permissions', id]` pour tout id — y compris les membres touchés
    // par une mise à jour en masse, dont aucun panneau n'est ouvert.
    for (const k of cles) expect(k).toHaveLength(1);
  });

  it('n’invalide rien d’autre — une invalidation trop large recharge toute l’app', () => {
    const { qc, cles } = qcEspion();

    invaliderMembres(qc);

    expect(cles).toHaveLength(6);
  });
});
