// ── Archives vidéo — API client ───────────────────────────────────────────────

// Ce module avait sa propre couche de requêtes : base codée en dur, lecture du
// jeton, en-têtes maison — et AUCUN renouvellement après un 401. Ses neuf
// appels échouaient donc sur un jeton expiré au lieu de le renouveler, ce qui
// ne se voyait pas tant que le jeton vivait 7 jours.
// Tout passe désormais par `fetchAuthentifie`, seul chemin authentifié du front.
import { fetchAuthentifie } from './apiClient';

const JSON_HEADERS = { 'Content-Type': 'application/json' };

// ── Types ─────────────────────────────────────────────────────────────────────

export interface SetlistEntry {
  time:  string;
  title: string;
}

export interface Checklist {
  montage:        boolean;
  subtitles:      boolean;
  thumbnail:      boolean;
  description_yt: boolean;
  published:      boolean;
}

export type VideoStatus = 'brut' | 'montage' | 'validation' | 'publie';

export const STATUS_LABELS: Record<VideoStatus, string> = {
  brut:       'Brut',
  montage:    'Montage',
  validation: 'Validation',
  publie:     'Publié',
};

export const STATUS_COLORS: Record<VideoStatus, string> = {
  brut:       'bg-blue-500/15 text-blue-400',
  montage:    'bg-amber-500/15 text-amber-400',
  validation: 'bg-purple-500/15 text-purple-400',
  publie:     'bg-emerald-500/15 text-emerald-400',
};

export interface VideoMeta {
  video_id:     string;
  sunday_id:    number | null;
  preacher:     string | null;
  theme:        string | null;
  tags:         string[];
  setlist:      SetlistEntry[];
  notes:        string | null;
  status:       VideoStatus;
  assigned_to:  string | null;
  filmed_by:    string | null;
  published_at: string | null;
  checklist:    Checklist;
  updated_at:   string | null;
}

export interface VideoMetaSummary {
  video_id:    string;
  sunday_id:   number | null;
  preacher:    string | null;
  theme:       string | null;
  status:      VideoStatus;
  assigned_to: string | null;
  filmed_by:   string | null;
  checklist:   Checklist;
  updated_at:  string | null;
}

// ── Équipe AEFV ───────────────────────────────────────────────────────────────

export interface AEFVMember {
  id:         string;
  first_name: string;
  last_name:  string;
  role:       string | null;
  phone:      string | null;
  email:      string;
}

// ── Planning mensuel ──────────────────────────────────────────────────────────

export interface VideoAssignment {
  assignment_id: number;
  sunday_id:     number;
  sunday_date:   string;
  sunday_label:  string | null;
  videaste: {
    id:         string;
    first_name: string;
    last_name:  string;
    phone:      string | null;
  };
  assigned_by: string | null;
  note:        string | null;
  created_at:  string | null;
}

// ── Prochains dimanches ───────────────────────────────────────────────────────

export interface NextSundayAssignment {
  videaste_id: string;
  first_name:  string;
  last_name:   string;
  phone:       string | null;
  role:        string | null;
  note:        string | null;
}

export interface NextSunday {
  sunday_id:    number;
  sunday_date:  string; // YYYY-MM-DD
  sunday_label: string | null;
  assignment:   NextSundayAssignment | null;
  has_programme: boolean;
}

// ── Programme du culte ────────────────────────────────────────────────────────

export type SequenceType = 'louange' | 'prédication' | 'prière' | 'annonces' | 'témoignage' | 'autre';

export interface ProgrammeSequence {
  ordre:  number;
  type:   SequenceType;
  titre:  string;
  notes:  string;
}

export interface ProgrammeCulte {
  id:                number;
  sunday_id:         number;
  submitted_by_name: string;
  submitted_at:      string;
  sequences:         ProgrammeSequence[];
  notes:             string | null;
}

export const SEQUENCE_TYPE_LABELS: Record<SequenceType, string> = {
  louange:      'Louange',
  prédication:  'Prédication',
  prière:       'Prière',
  annonces:     'Annonces',
  témoignage:   'Témoignage',
  autre:        'Autre',
};

export const DEFAULT_CHECKLIST: Checklist = {
  montage: false, subtitles: false, thumbnail: false,
  description_yt: false, published: false,
};

export function checklistCount(c: Checklist): number {
  return [c.montage, c.subtitles, c.thumbnail, c.description_yt, c.published]
    .filter(Boolean).length;
}

// ── API ───────────────────────────────────────────────────────────────────────

/**
 * Récupère les résumés de toutes les fiches (pour la page liste).
 */
export async function fetchAllMeta(): Promise<VideoMetaSummary[]> {
  try {
    const res = await fetchAuthentifie(`/archives`);
    if (!res.ok) return [];
    return await res.json() as VideoMetaSummary[];
  } catch {
    return [];
  }
}

/**
 * Récupère la fiche complète d'une vidéo.
 * Retourne null si aucune fiche n'existe pour cette vidéo.
 */
export async function fetchVideoMeta(videoId: string): Promise<VideoMeta | null> {
  try {
    const res = await fetchAuthentifie(`/archives/${videoId}`);
    if (!res.ok) return null;
    return await res.json() as VideoMeta | null;
  } catch {
    return null;
  }
}

/**
 * Crée ou met à jour la fiche d'une vidéo.
 */
export async function saveVideoMeta(videoId: string, data: Partial<VideoMeta>): Promise<VideoMeta> {
  const res = await fetchAuthentifie(`/archives/${videoId}`, {
    method: 'PUT',
    headers: JSON_HEADERS,
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: 'Erreur serveur' })) as { error?: string };
    throw new Error(err.error ?? `Erreur ${res.status}`);
  }
  return await res.json() as VideoMeta;
}

/**
 * Récupère les membres de l'équipe AEFV.
 */
export async function fetchAEFVTeam(): Promise<AEFVMember[]> {
  try {
    const res = await fetchAuthentifie(`/archives/team`);
    if (!res.ok) return [];
    return await res.json() as AEFVMember[];
  } catch {
    return [];
  }
}

/**
 * Récupère le planning mensuel des vidéastes.
 */
export async function fetchVideoAssignments(year: number, month: number): Promise<VideoAssignment[]> {
  try {
    const res = await fetchAuthentifie(`/archives/assignments/${year}/${month}`);
    if (!res.ok) return [];
    return await res.json() as VideoAssignment[];
  } catch {
    return [];
  }
}

/**
 * Assigne un vidéaste à un dimanche.
 */
export async function saveVideoAssignment(sundayId: number, videasteId: string, note?: string): Promise<void> {
  const res = await fetchAuthentifie(`/archives/assignments/${sundayId}`, {
    method: 'PUT',
    headers: JSON_HEADERS,
    body: JSON.stringify({ videaste_id: videasteId, note: note ?? null }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: 'Erreur serveur' })) as { error?: string };
    throw new Error(err.error ?? `Erreur ${res.status}`);
  }
}

/**
 * Supprime l'assignation pour un dimanche.
 */
export async function deleteVideoAssignment(sundayId: number): Promise<void> {
  await fetchAuthentifie(`/archives/assignments/${sundayId}`, {
    method: 'DELETE',
    headers: JSON_HEADERS,
  });
}

// ── Génération description YouTube ───────────────────────────────────────────

/** Génère la description YouTube formatée à partir des métadonnées */
export function generateYoutubeDescription(meta: VideoMeta): string {
  const lines: string[] = [];

  if (meta.theme) {
    lines.push(`📖 ${meta.theme}`);
    lines.push('');
  }

  if (meta.preacher) {
    lines.push(`🎤 Prédication : ${meta.preacher}`);
    lines.push('');
  }

  if (meta.setlist.length > 0) {
    lines.push('🎵 SETLIST');
    for (const entry of meta.setlist) {
      lines.push(`${entry.time} — ${entry.title}`);
    }
    lines.push('');
  }

  lines.push('─────────────────────────────');
  lines.push('🏛️ Église AEF — Assemblée Évangélique Francophone');
  lines.push('📍 Paris, France');
  lines.push('');
  lines.push('Abonnez-vous pour ne manquer aucun culte :');
  lines.push('👉 https://www.youtube.com/@aef-paris');

  if (meta.tags.length > 0) {
    lines.push('');
    lines.push(meta.tags.map(t => `#${t.replace(/\s+/g, '')}`).join(' '));
  }

  return lines.join('\n');
}

/**
 * Récupère les 8 prochains dimanches avec assignment + flag has_programme.
 */
export async function fetchNextSundays(): Promise<NextSunday[]> {
  try {
    const res = await fetchAuthentifie(`/archives/next-sundays`);
    if (!res.ok) return [];
    return await res.json() as NextSunday[];
  } catch {
    return [];
  }
}

/**
 * Récupère le programme du culte d'un dimanche.
 */
export async function fetchProgrammeCulte(sundayId: number): Promise<ProgrammeCulte | null> {
  try {
    const res = await fetchAuthentifie(`/archives/programme-culte/${sundayId}`);
    if (!res.ok) return null;
    return await res.json() as ProgrammeCulte | null;
  } catch {
    return null;
  }
}
