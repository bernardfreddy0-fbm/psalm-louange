import type { QueryClient } from '@tanstack/react-query';

/**
 * Invalide TOUTES les vues qui dérivent de la liste des membres.
 *
 * Même défaut, même remède que `invaliderServices` — et il s'est reproduit.
 *
 * La liste des membres est lue sous quatre clés selon les écrans :
 *
 *   • `['members']`           — Membres, Rotations, Départements
 *   • `['members-planning']`  — Gestion du planning, Mon planning, Absences
 *   • `['all-accounts']`      — Accès & rôles (inclut les comptes inactifs)
 *   • `['access-matrix']`     — la console d'accès
 *
 * Chaque point d'écriture n'invalidait que la famille qu'il connaissait.
 *
 * Constaté en production le 2026-10-19 : un rôle de choriste ajouté depuis
 * « Accès & rôles » n'apparaissait pas dans « Gestion du planning ». La page
 * des accès n'invalidait que `['all-accounts']`, sa propre liste ; le planning
 * lit `['members-planning']` avec un `staleTime` de cinq minutes et continuait
 * donc de servir l'état d'avant. La même modification faite depuis « Membres »
 * fonctionnait — cette page-là invalidait `['members']` ET `['members-planning']`.
 *
 * La dissymétrie jouait dans les deux sens : « Membres » n'invalidait pas
 * `['all-accounts']`, si bien qu'un rôle changé depuis l'annuaire laissait la
 * page des accès périmée. Personne ne l'avait vu parce que le trajet habituel
 * va des accès vers le planning, pas l'inverse.
 *
 * D'où ce point unique. Le jour où une cinquième clé apparaîtra, c'est ici
 * qu'on l'ajoutera — une fois — au lieu de la semer dans chaque appelant.
 *
 * ⚠️ À appeler après TOUTE écriture touchant un membre : rôle, identité,
 * activation, protection, création, suppression, mise à jour en masse.
 *
 * Un rôle ne pilote pas que l'affichage, il OUVRE DES PERMISSIONS. Les deux
 * dernières familles le reflètent : les permissions effectives d'un membre sont
 * l'union de celles de ses rôles et de celles qui lui sont accordées en propre,
 * donc changer un rôle les change. Sans ces deux lignes, le panneau « accès »
 * affichait encore les droits d'avant — ce qui, sur un écran d'administration
 * des permissions, est pire qu'un planning périmé.
 *
 * Elles sont volontairement invalidées SANS identifiant : React Query invalide
 * par PRÉFIXE, donc `['member-permissions']` couvre tous les membres d'un coup,
 * y compris celui qu'une mise à jour en masse vient de toucher sans qu'aucun
 * panneau ne soit ouvert sur lui.
 */
export function invaliderMembres(qc: QueryClient): void {
  qc.invalidateQueries({ queryKey: ['members'] });
  qc.invalidateQueries({ queryKey: ['members-planning'] });
  qc.invalidateQueries({ queryKey: ['all-accounts'] });
  qc.invalidateQueries({ queryKey: ['access-matrix'] });
  qc.invalidateQueries({ queryKey: ['member-permissions'] });
  qc.invalidateQueries({ queryKey: ['access-explain'] });
}
