import type { QueryClient } from '@tanstack/react-query';

/**
 * Invalide TOUTES les vues qui dérivent de la liste des services.
 *
 * Pourquoi un point unique. La même donnée est lue sous deux clés selon les
 * écrans :
 *
 *   • `['full-planning']`  — Événements, Mon planning, Gestion du planning
 *   • `['sundays', année]` — Chants & projection, Programme, panneau des
 *                            sessions d'un événement
 *
 * Chaque point d'écriture n'invalidait que la famille qu'il connaissait. Le
 * panneau des sessions ne touchait que `['sundays', année]` : après avoir ajouté
 * une soirée de conférence, le calendrier de la MÊME page — qui lit
 * `['full-planning']` — continuait d'afficher l'état d'avant, et le dimanche
 * qu'on venait de rattacher gardait sa pastille « Culte ». Il fallait recharger.
 * Constaté en production, jamais attrapé par les tests : chacun d'eux ne charge
 * la page qu'une fois.
 *
 * La symétrie était vraie aussi : la Gestion du planning n'invalidait pas
 * `['sundays', année]`, laissant Chants & projection et Programme sur des
 * données périmées après une création de service.
 *
 * D'où cette fonction : le jour où une troisième clé apparaîtra, c'est ici
 * qu'on l'ajoutera — une fois — au lieu de la semer dans chaque appelant.
 *
 * `['sundays']` sans année est délibéré : React Query invalide par PRÉFIXE,
 * donc toutes les années d'un coup, y compris celles qu'un événement à cheval
 * sur le Nouvel An ferait apparaître.
 */
export function invaliderServices(qc: QueryClient): void {
  qc.invalidateQueries({ queryKey: ['full-planning'] });
  qc.invalidateQueries({ queryKey: ['sundays'] });
  qc.invalidateQueries({ queryKey: ['members-planning'] });
}
