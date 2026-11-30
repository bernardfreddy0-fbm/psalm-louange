// Pure logic for the live service command center. No DB, no Hono.
// Shared verbatim with the frontend (aef-psalm Plan 2).

export interface TimelineElement {
  id: string;
  durationSec?: number;
}

/** Convertit `programme_culte.sequences` (jsonb) en timeline resolveur. */
export function sequencesToTimeline(sequences: unknown): TimelineElement[] {
  if (!Array.isArray(sequences)) return [];
  const out: TimelineElement[] = [];
  for (const el of sequences) {
    if (!el || typeof el !== 'object') continue;
    const id = (el as Record<string, unknown>).id;
    if (typeof id !== 'string' || id.length === 0) continue;
    const d = (el as Record<string, unknown>).durationSec;
    out.push({ id, durationSec: typeof d === 'number' && d > 0 ? d : undefined });
  }
  return out;
}

/** Retourne une fonction songId → elementId (premier chant portant ce songId). */
export function buildSongElementMap(sequences: unknown): (songId: string) => string | null {
  const map = new Map<string, string>();
  if (Array.isArray(sequences)) {
    for (const el of sequences) {
      if (!el || typeof el !== 'object') continue;
      const rec = el as Record<string, unknown>;
      if (rec.type === 'chant' && typeof rec.songId === 'string' && typeof rec.id === 'string') {
        if (!map.has(rec.songId)) map.set(rec.songId, rec.id);
      }
    }
  }
  return (songId: string) => map.get(songId) ?? null;
}

export type LiveStatus = 'idle' | 'preparing' | 'live' | 'ended';
export type Driver = 'projection' | 'manual' | 'clock';

export interface ProjectionSignal {
  songId: string | null;
  slideIndex: number | null;
  updatedAt: number | null; // epoch ms
}

export interface LiveState {
  status: LiveStatus;
  startedAt: number | null;     // epoch ms
  driver: Driver;
  anchorElementId: string | null;
  anchorAt: number | null;      // epoch ms
  projection: ProjectionSignal | null;
  /**
   * Instant de mise en pause (epoch ms), ou null si le service court.
   * Le temps est GELÉ à cet instant pour tous les chronos.
   * À la reprise, le serveur décale `startedAt`/`anchorAt` de la durée de pause :
   * tout le calcul ci-dessous reste donc inchangé, sans comptabilité de pause.
   */
  pausedAt?: number | null;
}

export interface ResolveInput {
  state: LiveState;
  timeline: TimelineElement[];
  now: number;                              // epoch ms (server-corrected)
  songElementId?: (songId: string) => string | null;
  projectionTtlMs?: number;                 // default 30_000
  defaultDurationSec?: number;              // default 300
}

export interface ResolveResult {
  status: LiveStatus;
  driver: Driver;
  index: number;                // -1 when none
  elementId: string | null;
  elapsedSec: number;
  remainingSec: number | null;  // null when no current element
}

const DEFAULT_TTL_MS = 30_000;
const DEFAULT_DURATION_SEC = 300;

export function resolveCurrent(input: ResolveInput): ResolveResult {
  const {
    state, timeline, songElementId,
    projectionTtlMs = DEFAULT_TTL_MS,
    defaultDurationSec = DEFAULT_DURATION_SEC,
  } = input;

  // Service en pause → le temps est gelé à l'instant de la pause.
  // C'est le SEUL endroit qui connaît la pause : à la reprise le serveur décale
  // les ancres, donc toute la suite du calcul ignore complètement le sujet.
  const now = state.pausedAt ?? input.now;

  const none = (driver: Driver): ResolveResult => ({
    status: state.status, driver, index: -1, elementId: null, elapsedSec: 0, remainingSec: null,
  });

  if (state.status !== 'live') return none(state.driver);

  const durSec = (el: TimelineElement) =>
    el.durationSec && el.durationSec > 0 ? el.durationSec : defaultDurationSec;

  const at = (index: number, driver: Driver, sinceMs: number): ResolveResult => {
    const el = timeline[index];
    const elapsedSec = Math.max(0, Math.floor((now - sinceMs) / 1000));
    return { status: 'live', driver, index, elementId: el.id, elapsedSec, remainingSec: Math.max(0, durSec(el) - elapsedSec) };
  };

  // 1. Projection native (signal le plus fort)
  const proj = state.projection;
  if (proj && proj.songId && proj.updatedAt && (now - proj.updatedAt) <= projectionTtlMs && songElementId) {
    const elId = songElementId(proj.songId);
    const idx = elId ? timeline.findIndex(e => e.id === elId) : -1;
    if (idx >= 0) return at(idx, 'projection', proj.updatedAt);
  }

  // 2. Ancre manuelle
  if (state.anchorElementId && state.anchorAt) {
    const idx = timeline.findIndex(e => e.id === state.anchorElementId);
    if (idx >= 0) return at(idx, 'manual', state.anchorAt);
  }

  // 3. Horloge / minutage
  if (state.startedAt != null) {
    let windowStart = state.startedAt;
    for (let i = 0; i < timeline.length; i++) {
      const windowEnd = windowStart + durSec(timeline[i]) * 1000;
      if (now < windowEnd) return at(i, 'clock', windowStart);
      windowStart = windowEnd;
    }
    if (timeline.length > 0) {
      const last = timeline.length - 1;
      return at(last, 'clock', windowStart - durSec(timeline[last]) * 1000);
    }
  }

  return none('clock');
}
