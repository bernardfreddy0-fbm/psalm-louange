/**
 * Remplaçants suggérés — pour un poste à remplacer, qui mettre à la place ?
 *
 * Le panneau « Absences à venir » (#116) dit QUI manque. Restait au responsable à
 * chercher, souvent au dernier moment, qui pouvait le remplacer : quelqu'un qui
 * tient ce poste, qui n'est pas absent ce jour-là et qui ne sert pas déjà. Ce
 * module fait cette recherche et propose les candidats dans un ordre lisible.
 *
 * L'ordre est volontairement SIMPLE : jamais programmé d'abord, puis celui dont le
 * dernier service est le plus ancien. Ce n'est pas le moteur d'équité
 * (`equityEngine.ts`, Gini), auquel ce module ne touche pas et qu'il ne lit pas :
 * c'est une aide à la décision, le responsable choisit.
 *
 * La règle d'absence est celle de `getAbsentMemberIds` : on reçoit la liste
 * d'absences DÉJÀ complétée des refus (`absencesEffectives`), comme le kanban.
 */

import type { PostePlanning } from './rapprochementAbsences';

export interface ServiceCandidat {
  id: string;
  date: string;
  dirigeant_id?: string | null;
  assignments?: Record<string, { user_id: string }[]>;
}

export interface MembreCandidat {
  id: string;
  first_name: string;
  last_name: string;
  role: string;
}

export interface AbsenceCandidat {
  user_id: string;
  date_start: string;
  date_end: string;
}

export interface Remplacant {
  userId: string;
  nom: string;
  /** Date du dernier service AVANT celui à pourvoir, ou `null` s'il n'a jamais servi. */
  dernierService: string | null;
}

/** Nombre de candidats proposés par défaut : assez pour choisir, peu pour lire. */
export const NB_REMPLACANTS = 3;

const parseRoles = (role: string) => role.split(',').map(r => r.trim()).filter(Boolean);

/** Tous les membres affectés à un service, dirigeant compris. */
export function personnesDuService(s: ServiceCandidat): Set<string> {
  const ids = new Set<string>();
  if (s.dirigeant_id) ids.add(String(s.dirigeant_id));
  for (const personnes of Object.values(s.assignments ?? {})) {
    for (const p of personnes) ids.add(String(p.user_id));
  }
  return ids;
}

export function suggererRemplacants(args: {
  serviceId: string;
  posteKey: string;
  services: ServiceCandidat[];
  membres: MembreCandidat[];
  absences: AbsenceCandidat[];
  postes: PostePlanning[];
  max?: number;
}): Remplacant[] {
  const { serviceId, posteKey, services, membres, absences, postes, max = NB_REMPLACANTS } = args;
  const service = services.find(s => s.id === serviceId);
  const poste = postes.find(p => p.key === posteKey);
  if (!service || !poste) return [];
  const date = service.date;

  // Occupés ce jour-là : dans ce service, ou dans un autre service du même jour.
  const occupes = new Set<string>();
  for (const s of services) {
    if (s.date === date) for (const id of personnesDuService(s)) occupes.add(id);
  }
  const absents = new Set(
    absences.filter(a => a.date_start <= date && a.date_end >= date).map(a => String(a.user_id)),
  );

  // Dernier service de chacun, strictement avant la date à pourvoir.
  const dernier = new Map<string, string>();
  for (const s of services) {
    if (s.date >= date) continue;
    for (const id of personnesDuService(s)) {
      const d = dernier.get(id);
      if (!d || s.date > d) dernier.set(id, s.date);
    }
  }

  const nom = (m: MembreCandidat) => `${m.first_name} ${m.last_name}`.trim();
  return membres
    .filter(m => parseRoles(m.role).some(r => poste.roles.includes(r)))
    .filter(m => !occupes.has(m.id) && !absents.has(m.id))
    .map(m => ({ userId: m.id, nom: nom(m), dernierService: dernier.get(m.id) ?? null }))
    .sort((a, b) => {
      if (a.dernierService !== b.dernierService) {
        if (a.dernierService === null) return -1;
        if (b.dernierService === null) return 1;
        return a.dernierService.localeCompare(b.dernierService);
      }
      return a.nom.localeCompare(b.nom, 'fr');
    })
    .slice(0, max);
}

/** Les affectations d'un service, sous la forme qu'attend `PUT /planning/sunday/:id/assign`. */
export interface AffectationsService {
  dirigeant_id: string | null;
  note: string | null;
  poles: Record<string, string[]>;
}

/**
 * Remplace `ancien` par `nouveau` sur `posteKey`, sans toucher au reste.
 * L'ordre du pôle est conservé : le remplaçant prend la place de l'absent.
 */
export function remplacer(
  affectations: AffectationsService,
  posteKey: string,
  ancien: string,
  nouveau: string,
): AffectationsService {
  if (posteKey === 'dirigeant') {
    return { ...affectations, dirigeant_id: affectations.dirigeant_id === ancien ? nouveau : affectations.dirigeant_id };
  }
  const pole = affectations.poles[posteKey] ?? [];
  return {
    ...affectations,
    poles: { ...affectations.poles, [posteKey]: pole.map(id => (id === ancien ? nouveau : id)) },
  };
}
