/**
 * Bilan d'après-service : ce qui était PRÉVU face à ce qui s'est RÉELLEMENT passé.
 *
 * Pourquoi c'est la pièce manquante : le cockpit sait à chaque seconde quel élément
 * est en cours, mais ne l'écrivait nulle part. Sans historique, on ne peut rien
 * revoir — on ne pouvait que constater la durée totale. Une fois les transitions
 * enregistrées, on peut comparer élément par élément, et c'est là que le tableau
 * de bord cesse d'être un simple afficheur pour devenir un outil d'apprentissage.
 *
 * ⚠️ Le piège principal : les PAUSES. Un service interrompu 5 minutes ne doit pas
 * imputer ces 5 minutes à l'élément en cours, sinon le bilan est faux là où il
 * compte le plus. Les intervalles de pause sont donc retranchés de chaque segment.
 *
 * Logique PURE, testée. Aucune dépendance réseau.
 */

export interface ServiceEvent {
  type: string;
  at: number;
  payload?: unknown;
}

/** Élément du déroulé tel que le connaît le résolveur. */
export interface ReportTimelineElement {
  id: string;
  durationSec?: number;
}

export interface ReportRow {
  elementId: string;
  /** Libellé figé AU MOMENT du passage : le programme peut changer après coup. */
  label: string;
  /** Durée prévue, si le déroulé en portait une. */
  plannedSec: number | null;
  /** Temps réellement passé sur l'élément, pauses déduites. `null` = jamais atteint. */
  actualSec: number | null;
  /** réel − prévu. Positif = a débordé. `null` si l'un des deux manque. */
  deltaSec: number | null;
  /** L'élément a été atteint plusieurs fois (retour en arrière). */
  visits: number;
}

/** Intervalles [début, fin] pendant lesquels le service était en pause. */
export function pausedIntervals(events: ServiceEvent[], until: number): Array<[number, number]> {
  const tries = [...events].sort((a, b) => a.at - b.at);
  const out: Array<[number, number]> = [];
  let debut: number | null = null;
  for (const e of tries) {
    if (e.type === 'pause' && debut === null) debut = e.at;
    else if (e.type === 'resume' && debut !== null) { out.push([debut, e.at]); debut = null; }
  }
  // Une pause jamais reprise court jusqu'à la fin du service.
  if (debut !== null) out.push([debut, until]);
  return out;
}

/** Durée de recouvrement entre [a1,a2] et une liste d'intervalles. */
function chevauchement(a1: number, a2: number, intervalles: Array<[number, number]>): number {
  let total = 0;
  for (const [b1, b2] of intervalles) {
    const d = Math.min(a2, b2) - Math.max(a1, b1);
    if (d > 0) total += d;
  }
  return total;
}

function libelleDe(payload: unknown): string {
  if (payload && typeof payload === 'object') {
    const l = (payload as Record<string, unknown>).label;
    if (typeof l === 'string' && l.trim().length > 0) return l.trim();
  }
  return '';
}

function elementIdDe(payload: unknown): string | null {
  if (payload && typeof payload === 'object') {
    const id = (payload as Record<string, unknown>).elementId;
    if (typeof id === 'string' && id.length > 0) return id;
  }
  return null;
}

/**
 * Construit le bilan : une ligne par élément du déroulé, dans l'ordre prévu.
 *
 * `endedAt` borne le dernier segment. Si le service n'est pas terminé, passer
 * l'instant courant permet d'obtenir un bilan « en cours ».
 */
export function buildServiceReport(
  events: unknown,
  timeline: ReportTimelineElement[],
  endedAt: number,
): ReportRow[] {
  const evts: ServiceEvent[] = Array.isArray(events)
    ? (events as ServiceEvent[]).filter(e => e && typeof e.type === 'string' && Number.isFinite(e.at))
    : [];

  const pauses = pausedIntervals(evts, endedAt);

  // Transitions d'élément, dans l'ordre, dédoublonnées des répétitions immédiates.
  const transitions = evts
    .filter(e => e.type === 'element')
    .map(e => ({ id: elementIdDe(e.payload), label: libelleDe(e.payload), at: e.at }))
    .filter((t): t is { id: string; label: string; at: number } => t.id !== null)
    .sort((a, b) => a.at - b.at)
    .filter((t, i, arr) => i === 0 || arr[i - 1].id !== t.id);

  // Temps cumulé et nombre de passages par élément.
  const cumul = new Map<string, { sec: number; visits: number; label: string }>();
  for (let i = 0; i < transitions.length; i += 1) {
    const debut = transitions[i].at;
    const fin = i + 1 < transitions.length ? transitions[i + 1].at : endedAt;
    if (!Number.isFinite(fin) || fin <= debut) continue;
    const brut = fin - debut;
    const net = Math.max(0, brut - chevauchement(debut, fin, pauses));
    const cle = transitions[i].id;
    const prec = cumul.get(cle);
    cumul.set(cle, {
      sec: (prec?.sec ?? 0) + Math.round(net / 1000),
      visits: (prec?.visits ?? 0) + 1,
      label: prec?.label || transitions[i].label,
    });
  }

  const lignes: ReportRow[] = [];
  const vus = new Set<string>();

  for (const el of Array.isArray(timeline) ? timeline : []) {
    if (!el || typeof el.id !== 'string') continue;
    vus.add(el.id);
    const c = cumul.get(el.id);
    const planned = typeof el.durationSec === 'number' && el.durationSec > 0 ? el.durationSec : null;
    const actual = c ? c.sec : null;
    lignes.push({
      elementId: el.id,
      label: c?.label || '',
      plannedSec: planned,
      actualSec: actual,
      deltaSec: planned !== null && actual !== null ? actual - planned : null,
      visits: c?.visits ?? 0,
    });
  }

  // Un élément parcouru mais absent du déroulé actuel (programme modifié après coup)
  // ne doit pas disparaître du bilan.
  for (const [id, c] of cumul) {
    if (vus.has(id)) continue;
    lignes.push({
      elementId: id, label: c.label, plannedSec: null,
      actualSec: c.sec, deltaSec: null, visits: c.visits,
    });
  }

  return lignes;
}

/** Totaux du service, pauses déduites. */
export function reportTotals(rows: ReportRow[]): {
  plannedSec: number; actualSec: number; deltaSec: number; reached: number; total: number;
} {
  let planned = 0, actual = 0, reached = 0;
  for (const r of rows) {
    if (r.plannedSec !== null) planned += r.plannedSec;
    if (r.actualSec !== null) { actual += r.actualSec; reached += 1; }
  }
  return { plannedSec: planned, actualSec: actual, deltaSec: actual - planned, reached, total: rows.length };
}

/**
 * Dérive sur l'horaire, EN DIRECT : sommes-nous en avance ou en retard à cet instant ?
 *
 * Le minuteur global ne répond pas à cette question — il ne signale le dépassement
 * qu'une fois la durée totale consommée, c'est-à-dire trop tard pour réagir. Ici on
 * compare l'heure de début PRÉVUE de l'élément en cours au temps réellement écoulé :
 * si le troisième chant devait commencer à la 20ᵉ minute et qu'on y est à la 25ᵉ,
 * la régie a 5 minutes de retard et peut encore rattraper.
 *
 * Retourne le nombre de secondes de retard (positif) ou d'avance (négatif),
 * ou `null` si l'élément courant n'est pas planifié.
 */
export function scheduleDrift(
  timeline: ReportTimelineElement[],
  currentElementId: string | null | undefined,
  elapsedSec: number,
): number | null {
  if (!currentElementId || !Array.isArray(timeline)) return null;
  let cumul = 0;
  for (const el of timeline) {
    if (!el || typeof el.id !== 'string') continue;
    if (el.id === currentElementId) return Math.round(elapsedSec - cumul);
    // Un élément sans durée prévue n'avance pas l'horaire théorique : on ne peut
    // rien en déduire, mieux vaut ne pas inventer de retard.
    cumul += typeof el.durationSec === 'number' && el.durationSec > 0 ? el.durationSec : 0;
  }
  return null; // élément hors déroulé
}

/** « 4 min 56 s », « 36 s », « — ». */
export function formatSec(sec: number | null): string {
  if (sec === null) return '—';
  const s = Math.abs(sec);
  const m = Math.floor(s / 60);
  const r = s % 60;
  const signe = sec < 0 ? '−' : '';
  if (m === 0) return `${signe}${r} s`;
  return `${signe}${m} min ${String(r).padStart(2, '0')} s`;
}

/** Écart signé, lisible : « +17 min 17 s », « −4 min 20 s ». */
export function formatDelta(sec: number | null): string {
  if (sec === null) return '—';
  if (sec === 0) return '±0 s';
  return (sec > 0 ? '+' : '−') + formatSec(Math.abs(sec)).replace('−', '');
}
