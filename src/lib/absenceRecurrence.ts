/**
 * Dépliage d'une déclaration en périodes concrètes.
 *
 * Choix d'ingénierie : on ne stocke PAS de règle de récurrence type RRULE que le
 * serveur devrait réinterpréter. On matérialise les occurrences en lignes d'absence
 * dès la déclaration. Le calendrier reste trivial (une barre = une ligne), et éditer
 * une occurrence n'oblige pas à « casser » une série. Le groupId les relie pour un
 * traitement d'ensemble. Cette fonction fait ce dépliage, côté client, en logique PURE.
 *
 * Le modèle suit celui des calendriers grand public (Outlook / Samsung / Google) :
 * fréquence + intervalle + mode mensuel (quantième OU rang de semaine) + date limite.
 * Le rang de semaine — « le dernier dimanche du mois » — est le cas qui compte le plus
 * pour une église, et c'est précisément celui qu'une simple répétition ne sait pas dire.
 */

import { dayOrdinal, type Moment } from './absenceModel';

export interface Period {
  date_start: string;
  date_end: string;
  start_moment: Moment;
  end_moment: Moment;
}

export type RecurrenceFreq = 'none' | 'daily' | 'weekly' | 'monthly' | 'yearly';

/** Mensuel : même quantième (« le 28 »), ou même rang de semaine (« le dernier dimanche »). */
export type MonthlyMode = 'dayOfMonth' | 'weekdayOfMonth';

/** 1..4 = premier…quatrième ; -1 = dernier (même convention que BYSETPOS en iCalendar). */
export type WeekdayPosition = 1 | 2 | 3 | 4 | -1;

export interface RecurrenceRule {
  freq: RecurrenceFreq;
  /** « toutes les N semaines », « tous les N mois »… Défaut 1. */
  interval?: number;
  /** Date limite INCLUSE. Absente ⇒ défaut à 12 mois (cf. `defaultUntil`). */
  until?: string;
  /** Hebdomadaire : jours retenus (0 = dimanche). Défaut : le jour de la date de début. */
  weekdays?: number[];
  /** Mensuel : mode de calcul du jour. Défaut `dayOfMonth`. */
  monthlyMode?: MonthlyMode;
  /** Mensuel `weekdayOfMonth` : rang (premier…dernier). Défaut 1. */
  weekdayPosition?: WeekdayPosition;
  /** Mensuel `weekdayOfMonth` : jour visé. Défaut : celui de la date de début. */
  weekday?: number;
  /** Garde-fou dur contre une récurrence non bornée. */
  maxOccurrences?: number;
}

const CAP_DEFAUT = 260; // ~5 ans d'hebdomadaire : borne de sûreté

const JOURS_FR = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const RANGS_FR: Record<string, string> = {
  '1': 'premier', '2': 'deuxième', '3': 'troisième', '4': 'quatrième', '-1': 'dernier',
};

function iso(ordinal: number): string {
  return new Date(ordinal * 86400000).toISOString().slice(0, 10);
}
/** [année, mois 0-indexé, quantième] */
function parts(date: string): [number, number, number] {
  const [y, m, d] = date.split('-').map(Number);
  return [y, m - 1, d];
}
function isoFrom(y: number, m0: number, d: number): string {
  return new Date(Date.UTC(y, m0, d)).toISOString().slice(0, 10);
}
function weekdayOf(date: string): number {
  return new Date(date + 'T00:00:00Z').getUTCDay();
}
function daysInMonth(y: number, m0: number): number {
  return new Date(Date.UTC(y, m0 + 1, 0)).getUTCDate();
}

/**
 * Le n-ième `weekday` du mois — position -1 = le dernier.
 * Retourne `null` quand il n'existe pas (il n'y a pas toujours un 5ᵉ mardi).
 */
export function nthWeekdayOfMonth(
  y: number, m0: number, position: WeekdayPosition, weekday: number,
): string | null {
  if (position === -1) {
    const dernier = daysInMonth(y, m0);
    const wdDernier = new Date(Date.UTC(y, m0, dernier)).getUTCDay();
    return isoFrom(y, m0, dernier - ((wdDernier - weekday + 7) % 7));
  }
  const wdPremier = new Date(Date.UTC(y, m0, 1)).getUTCDay();
  const jour = 1 + ((weekday - wdPremier + 7) % 7) + (position - 1) * 7;
  return jour <= daysInMonth(y, m0) ? isoFrom(y, m0, jour) : null;
}

/**
 * Date limite par défaut : + `months` mois, comme le « Par défaut (12 mois) » des
 * calendriers. Évite le piège d'une récurrence qui ne déplie rien faute de borne.
 */
export function defaultUntil(startDate: string, months = 12): string {
  const [y, m0, d] = parts(startDate);
  return new Date(Date.UTC(y, m0 + months, d)).toISOString().slice(0, 10);
}

/** Déplie la période de base selon la règle. `freq: 'none'` renvoie la période seule. */
export function expandRecurrence(base: Period, rule: RecurrenceRule): Period[] {
  if (rule.freq === 'none') return [base];

  const cap = Math.max(1, rule.maxOccurrences ?? CAP_DEFAUT);
  const interval = Math.max(1, rule.interval ?? 1);
  const until = rule.until || defaultUntil(base.date_start);
  const startOrd = dayOrdinal(base.date_start);
  const untilOrd = dayOrdinal(until);
  const span = dayOrdinal(base.date_end) - startOrd;
  if (untilOrd < startOrd) return [base];

  const debuts: number[] = [];

  if (rule.freq === 'daily') {
    for (let i = 0; debuts.length < cap; i++) {
      const s = startOrd + i * interval;
      if (s > untilOrd) break;
      debuts.push(s);
    }

  } else if (rule.freq === 'weekly') {
    const jours = rule.weekdays?.length
      ? [...new Set(rule.weekdays)].sort((a, b) => a - b)
      : [weekdayOf(base.date_start)];
    // Ancrage sur le dimanche de la semaine de départ, pour que l'intervalle
    // compte des SEMAINES entières et non des décalages de 7 jours depuis la date.
    const debutSemaine = startOrd - weekdayOf(base.date_start);
    for (let w = 0; w < cap * 7 && debuts.length < cap; w++) {
      const semaine = debutSemaine + w * interval * 7;
      if (semaine > untilOrd) break;
      for (const j of jours) {
        const s = semaine + j;
        if (s >= startOrd && s <= untilOrd && debuts.length < cap) debuts.push(s);
      }
    }

  } else if (rule.freq === 'monthly') {
    const [y0, m0, d0] = parts(base.date_start);
    const mode = rule.monthlyMode ?? 'dayOfMonth';
    const rang = rule.weekdayPosition ?? 1;
    const jourVise = rule.weekday ?? weekdayOf(base.date_start);
    for (let i = 0; i < cap * 2 && debuts.length < cap; i++) {
      const mAbs = m0 + i * interval;
      const y = y0 + Math.floor(mAbs / 12);
      const mm = ((mAbs % 12) + 12) % 12;
      // Borne évaluée sur le 1er du mois : un mois « sauté » (quantième inexistant)
      // ne doit pas empêcher de détecter qu'on a dépassé la date limite.
      if (dayOrdinal(isoFrom(y, mm, 1)) > untilOrd) break;
      const dateIso = mode === 'weekdayOfMonth'
        ? nthWeekdayOfMonth(y, mm, rang, jourVise)
        // Quantième : un mois trop court est SAUTÉ (pas de 31 en février), comme le
        // font Outlook et Google Agenda — plutôt que de décaler silencieusement au 28.
        : (d0 <= daysInMonth(y, mm) ? isoFrom(y, mm, d0) : null);
      if (!dateIso) continue;
      const s = dayOrdinal(dateIso);
      if (s > untilOrd) break;
      if (s >= startOrd) debuts.push(s);
    }

  } else if (rule.freq === 'yearly') {
    const [y0, m0, d0] = parts(base.date_start);
    for (let i = 0; i < cap && debuts.length < cap; i++) {
      const y = y0 + i * interval;
      if (dayOrdinal(isoFrom(y, m0, 1)) > untilOrd) break;
      if (d0 > daysInMonth(y, m0)) continue; // 29 février hors année bissextile
      const s = dayOrdinal(isoFrom(y, m0, d0));
      if (s > untilOrd) break;
      if (s >= startOrd) debuts.push(s);
    }
  }

  const out = debuts.slice(0, cap).map(s => ({
    date_start: iso(s),
    date_end: iso(s + span),
    start_moment: base.start_moment,
    end_moment: base.end_moment,
  }));
  return out.length > 0 ? out : [base];
}

function enumereFr(items: string[]): string {
  if (items.length <= 1) return items[0] ?? '';
  return `${items.slice(0, -1).join(', ')} et ${items[items.length - 1]}`;
}

/**
 * Phrase récapitulative en français — « Se répète tous les mois le dernier dimanche
 * jusqu'au 28 juil. 2027 ». Reprend l'idée du calendrier : confirmer en clair ce que
 * la règle produit, parce qu'un empilement de sélecteurs ne se relit pas.
 */
export function describeRecurrence(base: Period, rule: RecurrenceRule): string {
  if (rule.freq === 'none') return 'Ne se répète pas';

  const n = Math.max(1, rule.interval ?? 1);
  const until = rule.until || defaultUntil(base.date_start);
  const fin = new Date(until + 'T00:00:00Z').toLocaleDateString('fr-FR', {
    day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
  });

  let corps = '';
  switch (rule.freq) {
    case 'daily':
      corps = n === 1 ? 'tous les jours' : `tous les ${n} jours`;
      break;
    case 'weekly': {
      const jours = (rule.weekdays?.length
        ? [...new Set(rule.weekdays)].sort((a, b) => a - b)
        : [weekdayOf(base.date_start)]).map(j => JOURS_FR[j]);
      corps = `${n === 1 ? 'toutes les semaines' : `toutes les ${n} semaines`} le ${enumereFr(jours)}`;
      break;
    }
    case 'monthly': {
      const tete = n === 1 ? 'tous les mois' : `tous les ${n} mois`;
      if ((rule.monthlyMode ?? 'dayOfMonth') === 'weekdayOfMonth') {
        const rang = RANGS_FR[String(rule.weekdayPosition ?? 1)];
        const jour = JOURS_FR[rule.weekday ?? weekdayOf(base.date_start)];
        corps = `${tete} le ${rang} ${jour}`;
      } else {
        corps = `${tete} le ${parts(base.date_start)[2]}`;
      }
      break;
    }
    case 'yearly':
      corps = n === 1 ? 'tous les ans' : `tous les ${n} ans`;
      break;
  }
  return `Se répète ${corps} jusqu'au ${fin}`;
}
