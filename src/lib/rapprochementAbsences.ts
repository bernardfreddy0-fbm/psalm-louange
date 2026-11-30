/**
 * Rapprochement absences ↔ planning — la partie qui se raisonne sans React.
 *
 * Le constat qui motive ce module (`docs/passation/09`, §4) : 82 % des absences
 * sont déclarées plus d'un mois à l'avance, alors que le planning n'est rempli que
 * deux dimanches d'avance. L'information existe en base ; personne ne la voit au
 * moment où elle servirait. La génération automatique écarte bien les absents,
 * et le kanban les barre — mais seulement dans le mois qu'on regarde, et seulement
 * si l'on pense à le regarder.
 *
 * Ce module répond, pour les semaines à venir, à deux questions :
 *
 *   1. **Qui est programmé alors qu'il a déclaré une absence ?** — un poste à
 *      remplacer. C'est le cas grave : l'absence a été posée après l'affectation,
 *      ou l'affectation a été faite à la main sans voir l'absence.
 *   2. **Qui manquera, pôle par pôle, à chaque service ?** — avec l'effectif du
 *      pôle, pour que « 2 absents sur 3 sonorisateurs » se lise d'un coup d'œil
 *      avant de remplir le planning, et non le samedi soir.
 *
 * La règle « absent ce jour-là » est celle de `getAbsentMemberIds` (`api.ts`), que
 * la génération et le kanban utilisent déjà : une absence couvre un service si sa
 * date tombe entre `date_start` et `date_end`, bornes incluses. Ne pas en inventer
 * une seconde — le panneau dirait autre chose que le kanban juste en dessous.
 *
 * Dates : chaînes `YYYY-MM-DD`, comparées lexicographiquement, sans `Date`.
 */

import { dayOrdinal } from './absenceModel';

/** Un poste du planning : clé, libellé, et les rôles qui y donnent accès. */
export interface PostePlanning {
  key: string;
  label: string;
  roles: string[];
}

/** Ce dont ce module a besoin d'un service. */
export interface ServiceRapprochable {
  id: string;
  date: string;
  label?: string | null;
  dirigeant_id?: string | null;
  assignments?: Record<string, { user_id: string }[]>;
}

/** Ce dont ce module a besoin d'un membre. `role` : rôles séparés par des virgules. */
export interface MembreRapprochable {
  id: string;
  first_name: string;
  last_name: string;
  role: string;
}

/** Ce dont ce module a besoin d'une absence. Le motif n'est JAMAIS lu : il est privé. */
export interface AbsenceRapprochable {
  user_id: string;
  date_start: string;
  date_end: string;
  type?: string | null;
}

export interface MembreAbsent {
  userId: string;
  nom: string;
  /** Slug du type d'absence (`vacances`, `maladie`…), à résoudre par `absenceType`. */
  type: string;
}

/** Une affectation existante sur un membre absent ce jour-là. */
export interface PosteARemplacer extends MembreAbsent {
  serviceId: string;
  date: string;
  label: string | null;
  posteKey: string;
  posteLabel: string;
}

export interface AbsencesDuPoste {
  posteKey: string;
  posteLabel: string;
  /** Membres du périmètre qui tiennent ce poste — le dénominateur de « 2 sur 3 ». */
  effectif: number;
  absents: MembreAbsent[];
}

export interface AbsencesDuService {
  serviceId: string;
  date: string;
  label: string | null;
  /** Membres absents distincts, tous postes confondus. */
  nbAbsents: number;
  /** Seuls les postes qui comptent au moins un absent, dans l'ordre des postes. */
  postes: AbsencesDuPoste[];
}

export interface Rapprochement {
  aRemplacer: PosteARemplacer[];
  parService: AbsencesDuService[];
}

/** Horizon par défaut : huit semaines, soit deux mois de planning. */
export const HORIZON_JOURS = 56;

const parseRoles = (role: string) => role.split(',').map(r => r.trim()).filter(Boolean);

/**
 * Croise absences et planning sur `[aujourdhui, aujourdhui + horizon]`.
 *
 * Seuls les membres de `membres` sont considérés : la page passe la liste DÉJÀ
 * restreinte au périmètre de l'utilisateur, si bien qu'un responsable de
 * département ne voit que les absences qu'il peut traiter.
 *
 * Les services verrouillés sont inclus : verrouiller un planning ne fait pas
 * revenir quelqu'un de vacances.
 */
export function rapprocherAbsences(args: {
  services: ServiceRapprochable[];
  membres: MembreRapprochable[];
  absences: AbsenceRapprochable[];
  postes: PostePlanning[];
  aujourdhui: string;
  horizonJours?: number;
}): Rapprochement {
  const { services, membres, absences, postes, aujourdhui, horizonJours = HORIZON_JOURS } = args;
  const debut = dayOrdinal(aujourdhui);
  const fin = debut + horizonJours;

  const parId = new Map(membres.map(m => [m.id, m]));
  const nom = (m: MembreRapprochable) => `${m.first_name} ${m.last_name}`.trim();
  const posteParCle = new Map(postes.map(p => [p.key, p]));
  const rolesDe = new Map(membres.map(m => [m.id, parseRoles(m.role)]));
  const effectif = new Map(
    postes.map(p => [p.key, membres.filter(m => rolesDe.get(m.id)!.some(r => p.roles.includes(r))).length]),
  );

  /** Première absence du membre couvrant `date`, ou `undefined`. Même règle que `getAbsentMemberIds`. */
  const absenceLe = (userId: string, date: string) =>
    absences.find(a => String(a.user_id) === userId && a.date_start <= date && a.date_end >= date);

  const aVenir = services
    .filter(s => {
      const j = dayOrdinal(s.date);
      return j >= debut && j <= fin;
    })
    .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));

  const aRemplacer: PosteARemplacer[] = [];
  const parService: AbsencesDuService[] = [];

  for (const s of aVenir) {
    const label = s.label ?? null;

    // 1. Affectations existantes sur un absent.
    const affectations: { posteKey: string; userId: string }[] = [];
    if (s.dirigeant_id) affectations.push({ posteKey: 'dirigeant', userId: String(s.dirigeant_id) });
    for (const [posteKey, personnes] of Object.entries(s.assignments ?? {})) {
      for (const p of personnes) affectations.push({ posteKey, userId: String(p.user_id) });
    }
    // Dédoublonner : selon la source, le dirigeant peut aussi figurer dans `assignments`.
    const vus = new Set<string>();
    for (const { posteKey, userId } of affectations) {
      const cle = `${posteKey}:${userId}`;
      if (vus.has(cle)) continue;
      vus.add(cle);
      const membre = parId.get(userId);
      if (!membre) continue; // hors périmètre
      const absence = absenceLe(userId, s.date);
      if (!absence) continue;
      aRemplacer.push({
        serviceId: s.id,
        date: s.date,
        label,
        posteKey,
        posteLabel: posteParCle.get(posteKey)?.label ?? posteKey,
        userId,
        nom: nom(membre),
        type: absence.type || 'autre',
      });
    }

    // 2. Absents du service, poste par poste.
    const absentsDuJour = membres
      .map(m => ({ m, absence: absenceLe(m.id, s.date) }))
      .filter((x): x is { m: MembreRapprochable; absence: AbsenceRapprochable } => !!x.absence);
    if (absentsDuJour.length === 0) continue;

    const postesTouches: AbsencesDuPoste[] = [];
    for (const p of postes) {
      const absents = absentsDuJour
        .filter(({ m }) => rolesDe.get(m.id)!.some(r => p.roles.includes(r)))
        .map(({ m, absence }) => ({ userId: m.id, nom: nom(m), type: absence.type || 'autre' }))
        .sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
      if (absents.length > 0) {
        postesTouches.push({ posteKey: p.key, posteLabel: p.label, effectif: effectif.get(p.key) ?? 0, absents });
      }
    }
    // Un absent sans aucun rôle de planning ne gêne aucun poste : rien à signaler.
    if (postesTouches.length === 0) continue;

    const distincts = new Set(postesTouches.flatMap(p => p.absents.map(a => a.userId)));
    parService.push({ serviceId: s.id, date: s.date, label, nbAbsents: distincts.size, postes: postesTouches });
  }

  return { aRemplacer, parService };
}

/** « tout le pôle absent » : plus personne pour tenir le poste ce jour-là. */
export function posteDecouvert(p: AbsencesDuPoste): boolean {
  return p.effectif > 0 && p.absents.length >= p.effectif;
}
