import { apiFetch, apiUpload, setTokens, clearTokens } from './apiClient';
import { trierParNom, cleAnnuaire } from './triNoms';

// ── Auth ──────────────────────────────────────────────────────────────────────

export interface User {
  id: string;
  first_name: string;
  last_name: string;
  email: string;
  role: string;
  phone?: string;
  photo?: string;
  /** Permissions effectives = union (via_role ∪ direct) — renvoyées par GET /members/me */
  effective_permissions?: string[];
  /** Modèle départements (app unique) — renvoyés par login + GET /members/me */
  is_admin_general?: boolean;
  admin_department_ids?: number[];   // déjà étendus aux descendants
  member_department_ids?: number[];
}

export async function login(email: string, password: string): Promise<User> {
  const data = await apiFetch<{ access_token: string; refresh_token: string; user: User }>('/auth/login', {
    method: 'POST',
    json: { email, password },
  });
  setTokens(data.access_token, data.refresh_token);
  return data.user;
}

export async function checkAuth(): Promise<User | null> {
  // ⚠️ Ne PAS court-circuiter sur l'absence de jeton local. La session vit
  // désormais dans un cookie `httpOnly`, INVISIBLE depuis le JavaScript : le
  // garde `if (!getToken()) return null` aurait déclaré tout le monde déconnecté
  // à chaque rechargement, alors que la session est valide. Seul /auth/me tranche.
  try {
    return await apiFetch<User>('/auth/me');
  } catch {
    return null;
  }
}

export async function logout(): Promise<void> {
  try { await apiFetch('/auth/logout', { method: 'POST' }); } catch { /* ignore */ }
  clearTokens();
}

export async function changePassword(currentPassword: string, newPassword: string): Promise<void> {
  await apiFetch('/auth/change-password', {
    method: 'POST',
    json: { current_password: currentPassword, new_password: newPassword },
  });
}

// ── Permissions ───────────────────────────────────────────────────────────────

export const getPermissions = async (): Promise<{ permissions: Record<string, string[]> }> => {
  // L'API retourne un tableau [{permission_key, roles}, ...] — on itère directement
  const data = await apiFetch<Array<{ permission_key?: string; key?: string; roles?: string }>>('/permissions');
  const permissions: Record<string, string[]> = {};
  if (Array.isArray(data)) {
    for (const row of data) {
      const key = row.permission_key ?? row.key;
      if (!key) continue;
      permissions[key] = typeof row.roles === 'string'
        ? row.roles.split(',').map(r => r.trim()).filter(Boolean)
        : [];
    }
  }
  return { permissions };
};

/** Sauvegarde la matrice { action → [rôles] } (un PUT /permissions/:key par action, roles en CSV). */
export async function savePermissions(matrix: Record<string, string[]>): Promise<void> {
  await Promise.all(
    Object.entries(matrix).map(([key, roles]) =>
      apiFetch(`/permissions/${key}`, { method: 'PUT', json: { roles: roles.join(',') } })
    )
  );
}

// ── Planning ──────────────────────────────────────────────────────────────────

export interface Assignment {
  sunday_id: string;
  date: string;
  role: string;
  confirmed?: string | null;
  instrument?: string | null;
}

export interface SundayPerson {
  user_id: string;
  pole: string;
  first_name: string;
  last_name: string;
  confirmed?: string | null;
}

export interface Sunday {
  id: string;
  date: string;
  label?: string;
  title?: string;
  /** `null` quand l'API n'en envoie pas : `getFullPlanning` le pose explicitement. */
  dirigeant?: string | null;
  dir_first?: string;
  dir_last?: string;
  dirigeant_id?: string | null;
  dir_id?: string | null;
  note?: string | null;
  is_jeunesse?: boolean;
  is_locked?: boolean;
  assignments?: Record<string, SundayPerson[]>;
  /** Heure de début (`HH:MM`). Distingue deux services d'un même jour. */
  start_time?: string | null;
  /** Rattachement à un événement multi-jours (conférence, etc.), s'il y a lieu. */
  event_id?: number | null;
  event_title?: string | null;
  event_type?: string | null;
}

// ── Formes BRUTES renvoyées par l'API ─────────────────────────────────────────
//
// Elles décrivent ce que l'API envoie, avant toute mise en forme, et remplacent
// des `any` qui laissaient passer n'importe quoi sans rien dire. Elles suivent ce
// que le code ci-dessous supposait déjà : les typer ne change rien à l'exécution.
// Quand une valeur est connue pour arriver sous plusieurs formes (héritage
// PHP/MySQL : `is_active` en '0'/0/false), le type le dit.

/** Une affectation telle que `/planning` la renvoie, à plat. */
interface AffectationBrute {
  pole?: string;
  user_id: string | number;
  confirmed?: string | null;
  profiles?: { first_name?: string; last_name?: string } | null;
}

/** Un service tel que `/planning` ou `/planning/:annee` le renvoie. */
interface ServiceBrut {
  id: string | number;
  date: string;
  label?: string;
  theme?: string;
  is_jeunesse?: boolean | number;
  start_time?: string;
  is_locked?: boolean;
  dirigeant?: string | null;
  dirigeant_id?: string | null;
  dir_first?: string;
  dir_last?: string;
  note?: string | null;
  /** À plat (`/planning`) ou déjà groupé par pôle selon l'endpoint. */
  assignments?: AffectationBrute[] | Record<string, SundayPerson[]> | null;
  event_id?: number | null;
  event_title?: string | null;
  event_type?: string | null;
}

/** Un membre tel que `/members` le renvoie. */
interface MembreBrut {
  id: string | number;
  first_name: string;
  last_name: string;
  email?: string;
  phone?: string | null;
  role: string;
  is_active?: string | number | boolean | null;
  department_ids?: unknown;
}

/** Un chant tel que `/songs` le renvoie. */
interface ChantBrut {
  id: string | number;
  title: string;
  author?: string | null;
  key?: string | null;
  key_note?: string | null;
  tags?: string | null;
  youtube_url?: string | null;
  lyrics?: string | null;
  partition_url?: string | null;
  audio_url?: string | null;
  folder?: string | null;
}

/** Une absence telle que `/absences` ou `/absences/me` la renvoie. */
interface AbsenceBrute {
  id: string | number;
  date_start: string;
  date_end: string;
  reason?: string | null;
  type?: string | null;
  start_moment?: string | null;
  end_moment?: string | null;
  group_id?: string | null;
  created_at: string;
  user_id: string;
  first_name?: string | null;
  last_name?: string | null;
}

export const getMyPlanning = async (): Promise<Assignment[]> => {
  return apiFetch<Assignment[]>('/planning/my');
};

export const getFullPlanning = async (): Promise<Sunday[]> => {
  const [rawSundays, members] = await Promise.all([
    apiFetch<ServiceBrut[]>('/planning'),
    apiFetch<MembreBrut[]>('/members'),
  ]);
  return planningVersServices(rawSundays, members);
};

/**
 * Planning complet d'UNE année civile, pour la Gestion du planning.
 *
 * Fonction distincte de `getFullPlanning` à dessein : celle-ci est passée telle
 * quelle comme `queryFn` dans cinq pages, et React Query lui transmet son
 * contexte en premier argument — un paramètre « année » y recevrait un objet.
 *
 * L'année en cours passe par `/planning`, comme avant ; une autre année par
 * `/planning/:annee`, qui existe déjà (voir `getSundays`). Dans les deux cas le
 * résultat est filtré sur l'année demandée : rien ne garantit côté front que
 * `/planning` se limite à l'année en cours, et janvier 2026 ne doit jamais se
 * mêler à janvier 2027.
 */
export const getPlanningAnnee = async (annee: number): Promise<Sunday[]> => {
  const chemin = annee === new Date().getFullYear() ? '/planning' : `/planning/${annee}`;
  const [rawSundays, members] = await Promise.all([
    apiFetch<ServiceBrut[]>(chemin),
    apiFetch<MembreBrut[]>('/members'),
  ]);
  const prefixe = `${annee}-`;
  return planningVersServices(rawSundays.filter(s => String(s.date).startsWith(prefixe)), members);
};

function planningVersServices(rawSundays: ServiceBrut[], members: MembreBrut[]): Sunday[] {
  const membersMap = new Map(members.map(m => [String(m.id), m]));

  return rawSundays.map(s => {
    const assignments: Record<string, SundayPerson[]> = {};
    // `/planning` renvoie la forme à plat ; `/planning/:annee` peut renvoyer la
    // forme déjà groupée par pôle (voir `getSundays`). Les deux sont acceptées.
    if (Array.isArray(s.assignments)) {
      for (const a of s.assignments as AffectationBrute[]) {
        const pole = a?.pole as string;
        if (!pole) continue;
        if (!assignments[pole]) assignments[pole] = [];
        assignments[pole].push({
          user_id: String(a.user_id),
          pole,
          first_name: a.profiles?.first_name ?? '',
          last_name: a.profiles?.last_name ?? '',
          confirmed: a.confirmed ?? null,
        });
      }
    } else if (s.assignments && typeof s.assignments === 'object') {
      for (const [pole, personnes] of Object.entries(s.assignments)) {
        if (Array.isArray(personnes)) assignments[pole] = personnes.map(p => ({ ...p, pole }));
      }
    }
    // ── Tri À LA SOURCE ────────────────────────────────────────────────
    // Toutes les pages lisent `assignments` en sortant d'ici : kanban, export
    // PDF, Planning complet, Mon planning, Tableau de bord, statistiques,
    // message WhatsApp. Trier une seule fois, ici, les couvre TOUTES — y
    // compris celles qu'on ajoutera.
    //
    // Cette leçon a coûté quatre allers-retours : trier aux points d'usage
    // laissait chaque fois une surface de côté — le sélecteur de membres,
    // puis les choristes du PDF.
    //
    // L'ordre porte sur le NOM DE FAMILLE, le prénom départageant les
    // homonymes : trois Bernard et deux Nicolas dans l'équipe.
    for (const pole of Object.keys(assignments)) {
      assignments[pole] = trierParNom(assignments[pole], cleAnnuaire);
    }

    const dir = s.dirigeant_id ? membersMap.get(String(s.dirigeant_id)) : null;
    return {
      id: String(s.id),
      date: s.date,
      label: s.label,
      is_jeunesse: !!s.is_jeunesse,
      dirigeant_id: s.dirigeant_id ?? null,
      dir_id: s.dirigeant_id ?? null,
      dir_first: dir?.first_name ?? s.dir_first ?? '',
      dir_last: dir?.last_name ?? s.dir_last ?? '',
      dirigeant: s.dirigeant ?? null,
      note: s.note ?? null,
      is_locked: s.is_locked ?? false,
      assignments,
      start_time: s.start_time ?? null,
      event_id: s.event_id ?? null,
      event_title: s.event_title ?? null,
      event_type: s.event_type ?? null,
    };
  });
}

export async function confirmAvailability(sundayId: string, confirmed: boolean | string): Promise<void> {
  await apiFetch(`/planning/sunday/${sundayId}/confirm`, {
    method: 'PUT',
    json: { confirmed },
  });
}

/** Crée un service. `event_id` le rattache à un événement multi-jours. */
export async function createService(data: {
  date: string; label?: string; start_time?: string; event_id?: number;
}): Promise<{ id: string }> {
  return apiFetch<{ id: string }>('/planning/sunday', { method: 'POST', json: data });
}

/**
 * Supprime un service. La réponse énumère ce qui a été détruit ; l'API refuse
 * (403) un service verrouillé.
 */
export async function deleteService(id: string): Promise<{ ok: boolean; pertes: string[] }> {
  return apiFetch<{ ok: boolean; pertes: string[] }>(`/planning/sunday/${id}`, { method: 'DELETE' });
}

// ── Events (services du dimanche) ─────────────────────────────────────────────

export interface Event {
  id: string;
  title: string;
  date: string;
  time?: string;
  type?: string;
  description?: string;
  location?: string;
}

export const getEvents = async (): Promise<Event[]> => {
  const data = await apiFetch<ServiceBrut[]>('/planning');
  return data.map(s => ({
    id: String(s.id),
    title: s.label || 'Culte du dimanche',
    date: s.date,
    type: s.is_jeunesse ? 'jeunesse' : 'culte',
    description: s.theme || undefined,
  }));
};

// ── Songs ─────────────────────────────────────────────────────────────────────

export interface Song {
  id: string;
  title: string;
  author?: string;
  key?: string;
  key_note?: string;
  tags?: string;
  link?: string;
  youtube_url?: string;
  lyrics?: string;
  partition_url?: string | null;
  audio_url?: string | null;
  folder?: string | null;
}

export const getSongs = async (): Promise<Song[]> => {
  const data = await apiFetch<ChantBrut[]>('/songs');
  return data.map(s => ({
    id: String(s.id),
    title: s.title,
    author: s.author ?? undefined,
    key: s.key_note ?? s.key ?? undefined,
    key_note: s.key_note ?? undefined,
    tags: s.tags ?? undefined,
    link: s.youtube_url ?? undefined,
    youtube_url: s.youtube_url ?? undefined,
    lyrics: s.lyrics ?? undefined,
    partition_url: s.partition_url ?? null,
    audio_url: s.audio_url ?? null,
    folder: s.folder ?? null,
  }));
};

export const getSongFolders = async (): Promise<string[]> => {
  const songs = await getSongs();
  return [...new Set(songs.map(s => s.folder).filter(Boolean))] as string[];
};

export async function createSong(data: Partial<Song>): Promise<void> {
  await apiFetch('/songs', {
    method: 'POST',
    json: {
      title: data.title,
      author: data.author || null,
      key_note: data.key || data.key_note || null,
      tags: data.tags || null,
      youtube_url: data.link || data.youtube_url || null,
      lyrics: data.lyrics || null,
      partition_url: data.partition_url || null,
      audio_url: data.audio_url || null,
      folder: data.folder || null,
    },
  });
}

export async function updateSong(id: string, data: Partial<Song>): Promise<void> {
  await apiFetch(`/songs/${id}`, {
    method: 'PUT',
    json: {
      title: data.title,
      author: data.author,
      key_note: data.key || data.key_note,
      tags: data.tags,
      youtube_url: data.link || data.youtube_url,
      lyrics: data.lyrics,
      partition_url: data.partition_url,
      audio_url: data.audio_url,
      folder: data.folder,
    },
  });
}

export async function deleteSong(id: string): Promise<void> {
  await apiFetch(`/songs/${id}`, { method: 'DELETE' });
}

export async function uploadPartition(songId: string, file: File): Promise<void> {
  await apiUpload(`/songs/${songId}/partition`, file);
}

export async function deletePartition(songId: string): Promise<void> {
  await apiFetch(`/songs/${songId}/partition`, { method: 'DELETE' });
}

// ── Profile ───────────────────────────────────────────────────────────────────

export const getProfile = async (): Promise<User> => {
  return apiFetch<User>('/auth/me');
};

export async function updateProfile(data: Partial<User>): Promise<void> {
  await apiFetch('/members/me', {
    method: 'PUT',
    json: {
      first_name: data.first_name,
      last_name: data.last_name,
      phone: data.phone,
    },
  });
}

// ── Members ───────────────────────────────────────────────────────────────────

export interface Member {
  id: string;
  first_name: string;
  last_name: string;
  email?: string;
  phone?: string;
  role: string;
  is_active?: boolean;
  /** Départements de rattachement (modèle app unique) — pour le scoping des vues admin. */
  department_ids?: number[];
}

/**
 * Un compte est-il actif ?
 *
 * Source unique de vérité : l'annuaire (Membres) et la console (Accès & rôles)
 * doivent répondre la même chose, sans quoi une personne apparaît dans l'un et
 * pas dans l'autre.
 *
 * `is_active` est nullable en base (`boolean('is_active').default(true)`) : une
 * ligne à `null` est active. L'API Hono renvoie de vrais booléens JSON, mais on
 * tolère encore les formes '0'/0/'false' héritées de l'API PHP.
 */
export function estActif(m: { is_active?: string | number | boolean | null }): boolean {
  const v = m.is_active;
  if (v === undefined || v === null) return true;
  if (typeof v === 'boolean') return v;
  const s = String(v).toLowerCase();
  return s !== '0' && s !== 'false';
}

export const getMembers = async (): Promise<Member[]> => {
  const data = await apiFetch<MembreBrut[]>('/members');
  return data
    .filter(m => estActif(m) && m.first_name !== '[Supprimé]')
    .map(m => ({
      id: String(m.id),
      first_name: m.first_name,
      last_name: m.last_name,
      email: m.email,
      phone: m.phone ?? undefined,
      role: m.role,
      // Transmis TEL QUEL, comme avant : il peut valoir '0' ou 0 (voir `estActif`).
      is_active: m.is_active as Member['is_active'],
      department_ids: Array.isArray(m.department_ids) ? m.department_ids as number[] : [],
    }));
};

export async function createMember(data: {
  first_name: string;
  last_name: string;
  email: string;
  phone?: string;
  role: string;
  password?: string;
  instrument?: string;
  /**
   * Départements de rattachement. Omettre ce champ n'est PAS équivalent à
   * envoyer `[]` : l'API déduit alors le périmètre du créateur, tandis qu'un
   * tableau vide dit « aucun rattachement ». La réponse porte ce qui a été
   * réellement écrit.
   */
  department_ids?: number[];
}): Promise<Member & { password?: string }> {
  const result = await apiFetch<{ id: string; password?: string; department_ids?: number[] }>('/members', {
    method: 'POST',
    json: data,
  });
  return {
    id: result.id, first_name: data.first_name, last_name: data.last_name, email: data.email,
    role: data.role, is_active: true, password: result.password,
    department_ids: result.department_ids ?? [],
  };
}

export async function updateMember(id: string, data: Partial<{
  first_name: string;
  last_name: string;
  email: string;
  phone: string;
  role: string;
  is_active: string | boolean;
}>): Promise<void> {
  const payload: Record<string, unknown> = { ...data };
  // is_active peut arriver en string ('0'/'1') ou en booléen — normaliser sans jamais transformer false en true.
  if (data.is_active !== undefined) payload.is_active = data.is_active !== '0' && data.is_active !== false;
  await apiFetch(`/members/${id}`, { method: 'PUT', json: payload });
}

// ── Accès : comptes complets + permissions par membre ─────────────────────────

/** Liste complète pour la gestion des accès (inclut inactifs + created_at + is_protected). */
export const getAllAccounts = async (): Promise<Member[]> => {
  const data = await apiFetch<MembreBrut[]>('/members');
  return (data || [])
    .filter(m => m.first_name !== '[Supprimé]')
    // Champs transmis tels quels (inactifs, created_at, is_protected…) : la console
    // d'accès les lit directement.
    .map(m => ({ ...m, id: String(m.id) }) as Member);
};

/** Réinitialise le mot de passe d'un membre (POST /members/:id/reset-password). */
export const resetMemberPassword = async (userId: string, newPassword: string): Promise<void> => {
  await apiFetch(`/members/${userId}/reset-password`, { method: 'POST', json: { password: newPassword } });
};

/** Accorde/retire la protection d'un compte (réservé dev / members_manage). */
export const setMemberProtected = async (memberId: string, protect: boolean): Promise<void> => {
  await apiFetch(`/members/${memberId}/protected`, { method: 'PUT', json: { protected: protect } });
};

export interface MemberPermissions {
  via_role: string[];   // accordées par le rôle (lecture seule)
  direct: string[];     // accordées directement à l'utilisateur
  effective: string[];  // union via_role ∪ direct
}

export const getMemberPermissions = async (memberId: string): Promise<MemberPermissions> => {
  return apiFetch<MemberPermissions>(`/members/${memberId}/permissions`);
};

export const setMemberPermissions = async (memberId: string, permKeys: string[]): Promise<void> => {
  await apiFetch(`/members/${memberId}/permissions`, { method: 'PUT', json: { permissions: permKeys } });
};

export async function deleteMember(id: string): Promise<void> {
  await apiFetch(`/members/${id}`, { method: 'DELETE' });
}

// ── Sundays ───────────────────────────────────────────────────────────────────

export interface SundayBasic {
  id: string;
  date: string;
  label?: string;
  is_jeunesse?: boolean;
  start_time?: string;
  /**
   * Service verrouillé : `DELETE /planning/sunday/:id` le refuse (403, voir
   * `evaluerSuppression` côté API). L'API renvoie le champ depuis toujours,
   * mais il n'était pas mappé ici — les écrans laissaient donc « Supprimer »
   * actif et l'utilisateur traversait tout le dialogue destructif pour récolter
   * un refus (revue finale).
   */
  is_locked?: boolean;
  dirigeant?: string;
  dirigeant_id?: string | null;
  dir_first?: string;
  dir_last?: string;
  assignments?: Record<string, SundayPerson[]>;
  /** Rattachement à un événement multi-jours (conférence, etc.), s'il y a lieu. */
  event_id?: number | null;
  event_title?: string | null;
  event_type?: string | null;
}

export const getSundays = async (year?: number): Promise<SundayBasic[]> => {
  const y = year || new Date().getFullYear();
  const data = await apiFetch<ServiceBrut[]>(`/planning/${y}`);
  return data.map(s => {
    // `s.assignments` peut arriver sous deux formes selon l'endpoint : un
    // tableau plat (comme `/planning`, voir `getFullPlanning`) ou déjà groupé
    // par pôle. On tolère les deux, et l'absence des deux.
    const assignments: Record<string, SundayPerson[]> = {};
    if (Array.isArray(s.assignments)) {
      for (const a of s.assignments) {
        const pole = a?.pole;
        if (!pole) continue;
        if (!assignments[pole]) assignments[pole] = [];
        assignments[pole].push({
          user_id: String(a.user_id),
          pole,
          first_name: a.profiles?.first_name ?? '',
          last_name: a.profiles?.last_name ?? '',
          confirmed: a.confirmed ?? null,
        });
      }
    } else if (s.assignments && typeof s.assignments === 'object') {
      Object.assign(assignments, s.assignments);
    }
    return {
      id: String(s.id),
      date: s.date,
      label: s.label,
      is_jeunesse: !!s.is_jeunesse,
      start_time: s.start_time,
      is_locked: s.is_locked ?? false,
      dirigeant: s.dirigeant ?? undefined,
      dirigeant_id: s.dirigeant_id ?? null,
      dir_first: s.dir_first,
      dir_last: s.dir_last,
      assignments,
      event_id: s.event_id ?? null,
      event_title: s.event_title ?? null,
      event_type: s.event_type ?? null,
    };
  });
};

/**
 * Modifie un service existant : date, heure, nom, rattachement.
 *
 * Omettre un champ le laisse intact — la route construit sa mise à jour avec
 * `if (x !== undefined)`. Passer `event_id: null` détache explicitement.
 */
export async function updateService(id: string, data: {
  date?: string; start_time?: string; label?: string; event_id?: number | null;
}): Promise<void> {
  await apiFetch(`/planning/sunday/${id}`, { method: 'PUT', json: data });
}

/** Rattache un service à un événement, ou l'en détache avec `null`. */
export async function attacherService(id: string, eventId: number | null): Promise<void> {
  await apiFetch(`/planning/sunday/${id}`, { method: 'PUT', json: { event_id: eventId } });
}

// ── Absences ──────────────────────────────────────────────────────────────────

export interface Absence {
  id: string;
  date_start: string;
  date_end: string;
  reason?: string | null;
  /** Catégorie (voir absenceTypes) ; par défaut « autre » côté serveur. */
  type: string;
  /** Demi-journées : 'am' | 'pm'. */
  start_moment: string;
  end_moment: string;
  /** Relie les périodes d'une même déclaration (dates multiples/récurrence). */
  group_id?: string | null;
  created_at: string;
}

export interface AbsenceWithMember extends Absence {
  user_id: string;
  first_name: string;
  last_name: string;
}

function toAbsence(a: AbsenceBrute): AbsenceWithMember {
  return {
    id: String(a.id),
    date_start: a.date_start,
    date_end: a.date_end,
    reason: a.reason ?? null,
    type: a.type ?? 'autre',
    start_moment: a.start_moment ?? 'am',
    end_moment: a.end_moment ?? 'pm',
    group_id: a.group_id ?? null,
    created_at: a.created_at,
    user_id: a.user_id,
    first_name: a.first_name ?? '',
    last_name: a.last_name ?? '',
  };
}

export const getMyAbsences = async (): Promise<Absence[]> => {
  const data = await apiFetch<AbsenceBrute[]>('/absences/me');
  return data.map(toAbsence);
};

export const getAllAbsences = async (): Promise<AbsenceWithMember[]> => {
  const data = await apiFetch<AbsenceBrute[]>('/absences');
  return data.map(toAbsence);
};

/** Une période d'une déclaration (dates multiples / récurrence dépliée). */
export interface AbsencePeriod {
  date_start: string;
  date_end: string;
  start_moment: string;
  end_moment: string;
}

/**
 * Crée une déclaration : une ou plusieurs périodes en un appel. Le serveur affecte un
 * `group_id` partagé dès qu'il y a plus d'une période.
 */
export async function createAbsence(data: {
  user_id?: string;
  type?: string;
  reason?: string;
  periods: AbsencePeriod[];
}): Promise<{ ids: string[]; group_id: string | null; count: number }> {
  return apiFetch('/absences', { method: 'POST', json: data });
}

export async function updateAbsence(id: string, patch: {
  date_start?: string;
  date_end?: string;
  reason?: string;
  type?: string;
  start_moment?: string;
  end_moment?: string;
}): Promise<void> {
  await apiFetch(`/absences/${id}`, { method: 'PUT', json: patch });
}

export async function deleteAbsence(id: string): Promise<void> {
  await apiFetch(`/absences/${id}`, { method: 'DELETE' });
}

/** Supprime toutes les périodes d'une déclaration groupée. */
export async function deleteAbsenceGroup(groupId: string): Promise<void> {
  await apiFetch(`/absences/group/${groupId}`, { method: 'DELETE' });
}

/** Dimanches de culte couverts par une période, avec l'info « programmé pour servir ». */
export async function getAbsenceConflicts(params: {
  user_id: string;
  date_start: string;
  date_end: string;
}): Promise<Array<{ sunday_id: number; date: string; label?: string | null; assigned: boolean; poles: string[] }>> {
  const q = new URLSearchParams({
    user_id: params.user_id, date_start: params.date_start, date_end: params.date_end,
  });
  return apiFetch(`/absences/conflicts?${q.toString()}`);
}

export function getAbsentMemberIds(absences: AbsenceWithMember[], date: string): Set<string> {
  return new Set(
    absences
      .filter(a => a.date_start <= date && a.date_end >= date)
      .map(a => String(a.user_id))
  );
}

// ── Disponibilités — retirées ───────────────────────────────────────────────
// La page « Disponibilités » et ses appels (`/disponibilites`, `/disponibilites/team`)
// sont retirés : remplacés par « Mes absences » et « Je ne peux plus » dans Mon
// planning (docs/passation/11-presence.md). Les routes API existent toujours ; le
// Journal lit encore `GET /disponibilites` pour l'historique.

// ── Runsheet ──────────────────────────────────────────────────────────────────

export interface RunsheetItem {
  id?: string;
  sunday_id?: string;
  position: number;
  type: 'chant' | 'priere' | 'predication' | 'annonce' | 'autre';
  title: string;
  duration_min: number;
  notes?: string | null;
  song_id?: string | null;
  is_published?: boolean;
}

export interface RunsheetData {
  items: RunsheetItem[];
  start_time: string;
}

export const getRunsheet = async (sundayId: string): Promise<RunsheetData> => {
  return apiFetch<RunsheetData>(`/runsheet/${sundayId}`);
};

export async function saveRunsheet(sundayId: string, items: RunsheetItem[]): Promise<void> {
  await apiFetch(`/runsheet/${sundayId}`, {
    method: 'PUT',
    json: { items },
  });
}

export async function publishRunsheet(sundayId: string, published: boolean): Promise<void> {
  await apiFetch(`/runsheet/${sundayId}/publish`, {
    method: 'PATCH',
    json: { published },
  });
}

export async function updateRunsheetStartTime(sundayId: string, startTime: string): Promise<void> {
  await apiFetch(`/planning/sunday/${sundayId}`, {
    method: 'PUT',
    json: { start_time: startTime },
  });
}

// ── Events spéciaux ───────────────────────────────────────────────────────────

export interface SpecialEvent {
  id: string;
  title: string;
  date: string;
  end_date?: string;
  type?: string;
  description?: string;
  location?: string;
}

export const getSpecialEvents = async (): Promise<SpecialEvent[]> => {
  const data = await apiFetch<(Omit<SpecialEvent, 'id'> & { id: string | number })[]>('/events');
  return data.map(e => ({ ...e, id: String(e.id) }));
};

export async function createSpecialEvent(data: Partial<SpecialEvent>): Promise<void> {
  await apiFetch('/events', { method: 'POST', json: data });
}

export async function updateSpecialEvent(id: string, data: Partial<SpecialEvent>): Promise<void> {
  await apiFetch(`/events/${id}`, { method: 'PUT', json: data });
}

export async function deleteSpecialEvent(id: string): Promise<void> {
  await apiFetch(`/events/${id}`, { method: 'DELETE' });
}

// ── Préférences (stub — not in Hono schema) ───────────────────────────────────

export async function updateUserPreferences(_prefs: object): Promise<void> {
  // Preferences stored locally; server-side sync not implemented
}

// ── Programme du culte (config table) ────────────────────────────────────────

/**
 * Publie le déroulé vers `programme_culte` — LA source lue par le cockpit live
 * (`GET /live/:sundayId`). Distincte de `saveProgram()`, qui archive le document
 * complet (heure, prédicateur, mise en page) dans le config store.
 *
 * Sans cet appel, un programme peut être sauvegardé sans jamais atteindre le
 * tableau de bord : les deux stockages étaient déconnectés.
 * Permission requise : `programme_culte_submit`.
 */
export async function publishProgrammeCulte(
  sundayId: string | number,
  sequences: unknown[],
  notes?: string | null,
): Promise<void> {
  await apiFetch('/archives/programme-culte', {
    method: 'POST',
    json: { sunday_id: Number(sundayId), sequences, notes: notes ?? null },
  });
}

export async function saveProgram(date: string, data: object): Promise<void> {
  await apiFetch(`/config/programme_${date}`, {
    method: 'PUT',
    json: { value: JSON.stringify(data) },
  });
}

export async function loadPrograms(): Promise<Array<{ key_name: string; value: string }>> {
  const config = await apiFetch<Record<string, string>>('/config');
  return Object.entries(config)
    .filter(([key]) => key.startsWith('programme_'))
    .map(([key, value]) => ({ key_name: key.replace('programme_', ''), value }));
}

// ── Sermons (stub) ────────────────────────────────────────────────────────────

export interface Sermon {
  id?: string;
  title: string;
  date: string;
  preacher: string;
  scripture?: string | null;
  series?: string | null;
  notes?: string | null;
  youtube_url?: string | null;
}

// Les prédications sont stockées dans la table config (clés `sermon_*`).
export async function getSermons(): Promise<Sermon[]> {
  try {
    const data = await apiFetch<Record<string, unknown>>('/config');
    return Object.entries(data || {})
      .filter(([key]) => key.startsWith('sermon_'))
      .sort(([a], [b]) => b.localeCompare(a))
      .map(([key, value]) => {
        try { return { id: key, ...(typeof value === 'string' ? JSON.parse(value) : value) }; }
        catch { return null; }
      }).filter(Boolean) as Sermon[];
  } catch {
    return [];
  }
}

export async function saveSermon(sermon: Sermon): Promise<void> {
  const key = sermon.id || `sermon_${sermon.date}_${Date.now()}`;
  const { id: _id, ...rest } = sermon;
  await apiFetch(`/config/${key}`, { method: 'PUT', json: { value: JSON.stringify(rest) } });
}

export async function deleteSermon(id: string): Promise<void> {
  await apiFetch(`/config/${id}`, { method: 'DELETE' });
}

// ── Paramètres (settings) — stockés dans config avec convention `catégorie_clé` ─

export interface Setting { key_name: string; value: string; is_encrypted?: boolean }

export async function getSettingsByCategory(category: string): Promise<Setting[]> {
  const data = await apiFetch<Record<string, string>>('/config');
  const result: Setting[] = [];
  for (const [key, value] of Object.entries(data || {})) {
    if (key.startsWith(`${category}_`)) {
      result.push({ key_name: key.replace(`${category}_`, ''), value });
    }
  }
  return result;
}

export async function saveSettingsBulk(settings: { category: string; key: string; value: string }[]): Promise<void> {
  await Promise.all(
    settings.map(s =>
      apiFetch(`/config/${s.category}_${s.key}`, {
        method: 'PUT',
        json: { value: typeof s.value === 'string' ? s.value : JSON.stringify(s.value) },
      })
    )
  );
}

// ── Journal d'activité (agrégé côté client depuis les endpoints existants) ─────

export interface ActivityLog {
  id: string;
  type: 'absence' | 'dispo' | 'member' | 'planning' | 'song';
  action: string;
  description: string;
  user_name: string;
  detail?: string;
  created_at: string;
}

export async function getActivityLogs(params?: { limit?: number; offset?: number; type?: string }): Promise<{ data: ActivityLog[]; items: ActivityLog[]; total: number }> {
  const limit = params?.limit ?? 20;
  const logs: ActivityLog[] = [];

  const [absencesRes, disposRes, membersRes, planningRes, songsRes] = await Promise.allSettled([
    apiFetch<Array<Record<string, unknown>>>('/absences'),
    apiFetch<Array<Record<string, unknown>>>('/disponibilites'),
    apiFetch<Array<Record<string, unknown>>>('/members'),
    apiFetch<Array<Record<string, unknown>>>(`/planning/${new Date().getFullYear()}`),
    apiFetch<Array<Record<string, unknown>>>('/songs'),
  ]);

  const val = <T,>(r: PromiseSettledResult<T[]>): T[] => (r.status === 'fulfilled' ? (r.value || []) : []);
  const name = (a: Record<string, unknown>) => [a.first_name, a.last_name].filter(Boolean).join(' ') || 'Membre';

  for (const a of val(absencesRes).slice(0, 40)) {
    const dateStr = a.date_start ? new Date(String(a.date_start) + 'T00:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }) : undefined;
    logs.push({ id: `abs_${a.id}`, type: 'absence', action: 'absence_declared', description: `${name(a)} a déclaré une absence`, user_name: name(a), detail: dateStr, created_at: String(a.created_at || new Date().toISOString()) });
  }
  for (const d of val(disposRes).slice(0, 40)) {
    logs.push({ id: `dispo_${d.id}`, type: 'dispo', action: 'dispo_updated', description: `${name(d)} s'est marqué ${d.available ? 'disponible' : 'indisponible'}`, user_name: name(d), created_at: String(d.responded_at || new Date().toISOString()) });
  }
  for (const p of val(membersRes).slice(0, 20)) {
    const n = [p.first_name, p.last_name].filter(Boolean).join(' ');
    if (!n) continue;
    logs.push({ id: `profile_${p.id}`, type: 'member', action: 'member_created', description: `Nouveau membre : ${n}`, user_name: n, detail: p.role ? String(p.role).split(',')[0].replace(/_/g, ' ') : 'Membre', created_at: String(p.created_at || new Date().toISOString()) });
  }
  for (const s of val(planningRes).slice(0, 20)) {
    const dateStr = s.date ? new Date(String(s.date) + 'T00:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }) : undefined;
    logs.push({ id: `sunday_${s.id}`, type: 'planning', action: 'planning_updated', description: `Planning modifié : ${s.label || 'Culte'}`, user_name: 'Administrateur', detail: dateStr, created_at: String(s.updated_at || new Date().toISOString()) });
  }
  for (const s of val(songsRes).slice(0, 15)) {
    logs.push({ id: `song_${s.id}`, type: 'song', action: 'song_created', description: `Nouveau chant : ${s.title}`, user_name: String(s.author || 'Inconnu'), detail: s.author ? String(s.author) : undefined, created_at: String(s.created_at || new Date().toISOString()) });
  }

  logs.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  const filtered = params?.type ? logs.filter(l => l.type === params.type) : logs;
  const page = filtered.slice(params?.offset ?? 0, (params?.offset ?? 0) + limit);
  return { data: page, items: page, total: filtered.length };
}

export async function getActivitySummary(days = 7): Promise<Record<string, number>> {
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - days);
  const cutoffStr = cutoff.toISOString();

  const [absences, dispos, members, songs] = await Promise.allSettled([
    apiFetch<Array<Record<string, unknown>>>('/absences'),
    apiFetch<Array<Record<string, unknown>>>('/disponibilites'),
    apiFetch<Array<Record<string, unknown>>>('/members'),
    apiFetch<Array<Record<string, unknown>>>('/songs'),
  ]);
  const countSince = (r: PromiseSettledResult<Array<Record<string, unknown>>>, field: string) =>
    r.status === 'fulfilled' ? (r.value || []).filter(x => x[field] && String(x[field]) >= cutoffStr).length : 0;

  return {
    absences: countSince(absences, 'created_at'),
    dispos:   countSince(dispos, 'responded_at'),
    members:  countSince(members, 'created_at'),
    songs:    countSince(songs, 'created_at'),
  };
}

// ── Chat (stub) ───────────────────────────────────────────────────────────────

export interface ChatMessage {
  id: string;
  user_id: string;
  first_name: string;
  last_name: string;
  content: string;
  created_at: string;
}

export const getChatMessages = async (_channel: string, _since?: string): Promise<ChatMessage[]> => [];
export const sendChatMessage = async (_channel: string, _content: string): Promise<ChatMessage> => {
  throw new Error('Chat non encore implémenté');
};

// ── Planning admin ────────────────────────────────────────────────────────────

export const getMembersForPlanning = () => getMembers();

const _savingIds = new Set<string>();

export async function assignSunday(
  sundayId: string,
  data: {
    dirigeant_id?: string | null;
    note?: string | null;
    poles: Record<string, string[]>;
  }
): Promise<void> {
  if (_savingIds.has(sundayId)) return;
  _savingIds.add(sundayId);
  try {
    await apiFetch(`/planning/sunday/${sundayId}/assign`, {
      method: 'PUT',
      json: data,
    });
  } finally {
    _savingIds.delete(sundayId);
  }
}
