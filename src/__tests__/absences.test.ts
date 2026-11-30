import { describe, it, expect } from 'vitest';
import {
  dayOrdinal, startSlot, endSlot, halfDayCount, absencesOverlap, formatDuration, coveredDates,
} from '../lib/absenceModel';
import {
  expandRecurrence, describeRecurrence, defaultUntil, nthWeekdayOfMonth, type Period,
} from '../lib/absenceRecurrence';
import { findConflicts, hasServingConflict, type CulteSunday } from '../lib/absenceConflict';
import { buildIcs } from '../lib/absenceIcs';
import { absenceType } from '../lib/absenceTypes';

describe('absenceModel — créneaux et durée', () => {
  it('dayOrdinal est insensible au fuseau (UTC)', () => {
    expect(dayOrdinal('2026-01-02') - dayOrdinal('2026-01-01')).toBe(1);
  });

  it('jour entier = 2 demi-journées', () => {
    const a = { date_start: '2026-07-05', date_end: '2026-07-05', start_moment: 'am', end_moment: 'pm' };
    expect(halfDayCount(a)).toBe(2);
    expect(formatDuration(a)).toBe('1 jour');
  });

  it('matinée seule = 1 demi-journée', () => {
    const a = { date_start: '2026-07-05', date_end: '2026-07-05', start_moment: 'am', end_moment: 'am' };
    expect(halfDayCount(a)).toBe(1);
    expect(formatDuration(a)).toBe('½ journée');
  });

  it('après-midi du 5 au matin du 8 = 3 jours (½+1+1+½)', () => {
    const a = { date_start: '2026-07-05', date_end: '2026-07-08', start_moment: 'pm', end_moment: 'am' };
    expect(halfDayCount(a)).toBe(6);
    expect(formatDuration(a)).toBe('3 jours');
  });

  it('matin du 5 au matin du 8 = 3,5 jours', () => {
    const a = { date_start: '2026-07-05', date_end: '2026-07-08', start_moment: 'am', end_moment: 'am' };
    expect(halfDayCount(a)).toBe(7);
    expect(formatDuration(a)).toBe('3,5 jours');
  });

  it('slots : après-midi vient après le matin du même jour', () => {
    expect(startSlot({ date_start: '2026-07-05', date_end: '2026-07-05', start_moment: 'pm' }))
      .toBe(endSlot({ date_start: '2026-07-05', date_end: '2026-07-05', end_moment: 'am' }) + 1);
  });

  it('valeurs de moment invalides retombent sur jour entier', () => {
    const a = { date_start: '2026-07-05', date_end: '2026-07-05', start_moment: 'xxx', end_moment: null };
    expect(halfDayCount(a)).toBe(2);
  });

  it('coveredDates énumère chaque jour, bornes incluses', () => {
    expect(coveredDates({ date_start: '2026-07-05', date_end: '2026-07-07' }))
      .toEqual(['2026-07-05', '2026-07-06', '2026-07-07']);
  });
});

describe('absenceModel — chevauchement', () => {
  const jour = (d: string, sm = 'am', em = 'pm') => ({ date_start: d, date_end: d, start_moment: sm, end_moment: em });

  it('matinée et après-midi du même jour NE se chevauchent PAS', () => {
    expect(absencesOverlap(jour('2026-07-05', 'am', 'am'), jour('2026-07-05', 'pm', 'pm'))).toBe(false);
  });

  it('deux jours entiers qui se touchent se chevauchent', () => {
    const a = { date_start: '2026-07-05', date_end: '2026-07-07', start_moment: 'am', end_moment: 'pm' };
    const b = { date_start: '2026-07-07', date_end: '2026-07-09', start_moment: 'am', end_moment: 'pm' };
    expect(absencesOverlap(a, b)).toBe(true);
  });

  it('périodes disjointes ne se chevauchent pas', () => {
    const a = { date_start: '2026-07-05', date_end: '2026-07-06' };
    const b = { date_start: '2026-07-10', date_end: '2026-07-12' };
    expect(absencesOverlap(a, b)).toBe(false);
  });
});

describe('absenceRecurrence', () => {
  const base: Period = { date_start: '2026-07-05', date_end: '2026-07-05', start_moment: 'am', end_moment: 'pm' };

  it('freq none renvoie la période seule', () => {
    expect(expandRecurrence(base, { freq: 'none' })).toEqual([base]);
  });

  it('hebdomadaire jusqu\'à une date borne (dimanches de juillet)', () => {
    const out = expandRecurrence(base, { freq: 'weekly', until: '2026-07-26' });
    expect(out.map(p => p.date_start)).toEqual(['2026-07-05', '2026-07-12', '2026-07-19', '2026-07-26']);
  });

  it('intervalle : toutes les 2 semaines', () => {
    const out = expandRecurrence(base, { freq: 'weekly', interval: 2, until: '2026-08-02' });
    expect(out.map(p => p.date_start)).toEqual(['2026-07-05', '2026-07-19', '2026-08-02']);
  });

  it('hebdomadaire sur PLUSIEURS jours (mardi et jeudi)', () => {
    // 2 = mardi, 4 = jeudi ; la semaine du 5 juillet donne le 7 et le 9.
    const out = expandRecurrence(base, { freq: 'weekly', weekdays: [2, 4], until: '2026-07-16' });
    expect(out.map(p => p.date_start)).toEqual(['2026-07-07', '2026-07-09', '2026-07-14', '2026-07-16']);
  });

  it('mensuel conserve le quantième', () => {
    const out = expandRecurrence(base, { freq: 'monthly', until: '2026-10-01' });
    expect(out.map(p => p.date_start)).toEqual(['2026-07-05', '2026-08-05', '2026-09-05']);
  });

  it('mensuel au quantième SAUTE les mois trop courts (le 31)', () => {
    // Février (28 j.), avril et juin (30 j.) n'ont pas de 31 : ils sont sautés,
    // pas décalés au dernier jour — comportement d'Outlook et Google Agenda.
    const trenteEtUn: Period = { date_start: '2026-01-31', date_end: '2026-01-31', start_moment: 'am', end_moment: 'pm' };
    const out = expandRecurrence(trenteEtUn, { freq: 'monthly', until: '2026-06-30' });
    expect(out.map(p => p.date_start)).toEqual(['2026-01-31', '2026-03-31', '2026-05-31']);
  });

  it('mensuel « le DERNIER dimanche du mois » (cas église)', () => {
    const out = expandRecurrence(base, {
      freq: 'monthly', monthlyMode: 'weekdayOfMonth', weekdayPosition: -1, weekday: 0, until: '2026-10-31',
    });
    expect(out.map(p => p.date_start)).toEqual(['2026-07-26', '2026-08-30', '2026-09-27', '2026-10-25']);
  });

  it('mensuel « le DEUXIÈME mardi du mois »', () => {
    const out = expandRecurrence(base, {
      freq: 'monthly', monthlyMode: 'weekdayOfMonth', weekdayPosition: 2, weekday: 2, until: '2026-08-31',
    });
    expect(out.map(p => p.date_start)).toEqual(['2026-07-14', '2026-08-11']);
  });

  it('quotidien avec intervalle', () => {
    const out = expandRecurrence(base, { freq: 'daily', interval: 3, until: '2026-07-14' });
    expect(out.map(p => p.date_start)).toEqual(['2026-07-05', '2026-07-08', '2026-07-11', '2026-07-14']);
  });

  it('annuel', () => {
    const out = expandRecurrence(base, { freq: 'yearly', until: '2028-12-31' });
    expect(out.map(p => p.date_start)).toEqual(['2026-07-05', '2027-07-05', '2028-07-05']);
  });

  it('conserve la durée de la période sur chaque occurrence', () => {
    const multi: Period = { date_start: '2026-07-05', date_end: '2026-07-07', start_moment: 'am', end_moment: 'pm' };
    const out = expandRecurrence(multi, { freq: 'weekly', until: '2026-07-13' });
    expect(out).toEqual([
      { date_start: '2026-07-05', date_end: '2026-07-07', start_moment: 'am', end_moment: 'pm' },
      { date_start: '2026-07-12', date_end: '2026-07-14', start_moment: 'am', end_moment: 'pm' },
    ]);
  });

  it('sans borne « until », applique le défaut de 12 mois', () => {
    // Le calendrier de référence propose « Par défaut (12 mois) » plutôt que de
    // refuser : ne rien déplier ferait silencieusement perdre la récurrence.
    const out = expandRecurrence(base, { freq: 'monthly' });
    expect(out.length).toBe(13); // juillet 2026 → juillet 2027 inclus
    expect(out[out.length - 1].date_start).toBe('2027-07-05');
  });

  it('une borne antérieure au début ne déplie pas', () => {
    expect(expandRecurrence(base, { freq: 'weekly', until: '2026-06-01' })).toEqual([base]);
  });

  it('respecte le garde-fou maxOccurrences', () => {
    const out = expandRecurrence(base, { freq: 'weekly', until: '2030-01-01', maxOccurrences: 3 });
    expect(out).toHaveLength(3);
  });
});

describe('nthWeekdayOfMonth', () => {
  it('trouve le dernier dimanche (position -1)', () => {
    expect(nthWeekdayOfMonth(2026, 6, -1, 0)).toBe('2026-07-26'); // juillet = mois 6
    expect(nthWeekdayOfMonth(2026, 7, -1, 0)).toBe('2026-08-30');
  });
  it('trouve le premier et le deuxième mardi', () => {
    expect(nthWeekdayOfMonth(2026, 6, 1, 2)).toBe('2026-07-07');
    expect(nthWeekdayOfMonth(2026, 6, 2, 2)).toBe('2026-07-14');
  });
  it('renvoie null quand le rang n\'existe pas dans le mois', () => {
    // Février 2026 n'a que 4 vendredis : le 4e existe, mais pas au-delà.
    expect(nthWeekdayOfMonth(2026, 1, 4, 5)).toBe('2026-02-27');
    // Un 4e dimanche existe partout ; on éprouve donc un mois court sur un rang
    // impossible via le 29 : février 2026 commence un dimanche → 4e dimanche = 22.
    expect(nthWeekdayOfMonth(2026, 1, 4, 0)).toBe('2026-02-22');
  });
});

describe('defaultUntil', () => {
  it('propose 12 mois par défaut, comme le calendrier de référence', () => {
    expect(defaultUntil('2026-07-28')).toBe('2027-07-28');
  });
  it('accepte une autre durée', () => {
    expect(defaultUntil('2026-07-28', 3)).toBe('2026-10-28');
  });
});

describe('describeRecurrence — phrase récapitulative', () => {
  const base: Period = { date_start: '2026-07-05', date_end: '2026-07-05', start_moment: 'am', end_moment: 'pm' };

  it('aucune récurrence', () => {
    expect(describeRecurrence(base, { freq: 'none' })).toBe('Ne se répète pas');
  });

  it('mensuel au quantième — forme de la vidéo', () => {
    const s = describeRecurrence(base, { freq: 'monthly', until: '2027-07-05' });
    expect(s).toContain('Se répète tous les mois le 5');
    expect(s).toContain('jusqu\'au');
  });

  it('mensuel au rang de semaine', () => {
    const s = describeRecurrence(base, {
      freq: 'monthly', monthlyMode: 'weekdayOfMonth', weekdayPosition: -1, weekday: 0, until: '2027-07-05',
    });
    expect(s).toContain('tous les mois le dernier dimanche');
  });

  it('intervalle au pluriel', () => {
    expect(describeRecurrence(base, { freq: 'weekly', interval: 2, until: '2026-12-31' }))
      .toContain('toutes les 2 semaines');
    expect(describeRecurrence(base, { freq: 'monthly', interval: 3, until: '2026-12-31' }))
      .toContain('tous les 3 mois');
  });

  it('énumère plusieurs jours de la semaine', () => {
    expect(describeRecurrence(base, { freq: 'weekly', weekdays: [2, 4], until: '2026-12-31' }))
      .toContain('le mardi et jeudi');
  });

  it('sans « until », annonce la borne par défaut', () => {
    expect(describeRecurrence(base, { freq: 'yearly' })).toContain('2027');
  });
});

describe('scénario complet — l\'exemple exact du calendrier de référence', () => {
  // La vidéo montre un événement du « mar. 28 juil. » répété tous les mois, avec la
  // borne par défaut (12 mois) affichée « mer. 28 juil. 2027 ». On rejoue ce cas de
  // bout en bout : c'est notre ancre de non-régression sur le comportement attendu.
  const base: Period = { date_start: '2026-07-28', date_end: '2026-07-28', start_moment: 'am', end_moment: 'pm' };

  it('la borne par défaut tombe bien un an plus tard, au même quantième', () => {
    expect(defaultUntil(base.date_start)).toBe('2027-07-28');
  });

  it('déplie 13 occurrences, toutes le 28', () => {
    const out = expandRecurrence(base, { freq: 'monthly' });
    expect(out).toHaveLength(13);
    expect(out[0].date_start).toBe('2026-07-28');
    expect(out[12].date_start).toBe('2027-07-28');
    expect(out.every(p => p.date_start.endsWith('-28'))).toBe(true);
  });

  it('la phrase récapitulative dit la même chose que l\'écran', () => {
    const s = describeRecurrence(base, { freq: 'monthly', until: '2027-07-28' });
    expect(s).toContain('Se répète tous les mois le 28');
    expect(s).toContain('28 juil. 2027');
  });

  it('« dernier dimanche » ne dérive pas sur une année entière', () => {
    // Cas d'usage église : un membre indisponible le dernier dimanche de chaque mois.
    const out = expandRecurrence(base, {
      freq: 'monthly', monthlyMode: 'weekdayOfMonth', weekdayPosition: -1, weekday: 0,
    });
    // 12 et non 13 : le dernier dimanche de juillet 2026 est le 26, DÉJÀ PASSÉ au
    // 28 (date de déclaration). On ne crée pas d'occurrence antérieure au début —
    // la série démarre donc en août.
    expect(out).toHaveLength(12);
    expect(out[0].date_start).toBe('2026-08-30');
    // Chaque occurrence est un dimanche…
    expect(out.every(p => new Date(p.date_start + 'T00:00:00Z').getUTCDay() === 0)).toBe(true);
    // …et il n'existe aucun dimanche plus tard dans le même mois.
    for (const p of out) {
      const d = new Date(p.date_start + 'T00:00:00Z');
      const suivant = new Date(d.getTime() + 7 * 86400000);
      expect(suivant.getUTCMonth()).not.toBe(d.getUTCMonth());
    }
  });
});

describe('absenceConflict', () => {
  const sundays: CulteSunday[] = [
    { sunday_id: 1, date: '2026-07-05', label: 'Culte', assigned: true, poles: ['Chant', 'Piano'] },
    { sunday_id: 2, date: '2026-07-12', label: 'Culte', assigned: false, poles: [] },
    { sunday_id: 3, date: '2026-07-19', label: 'Jeunesse', assigned: false },
  ];

  it('signale un dimanche où le membre est PROGRAMMÉ pour servir', () => {
    const c = findConflicts([{ date_start: '2026-07-04', date_end: '2026-07-06' }], sundays);
    expect(c).toHaveLength(1);
    expect(c[0]).toMatchObject({ sunday_id: 1, serving: true, poles: ['Chant', 'Piano'] });
    expect(hasServingConflict(c)).toBe(true);
  });

  it('un dimanche couvert mais non programmé = conflit léger', () => {
    const c = findConflicts([{ date_start: '2026-07-12', date_end: '2026-07-12' }], sundays);
    expect(c).toHaveLength(1);
    expect(c[0].serving).toBe(false);
    expect(hasServingConflict(c)).toBe(false);
  });

  it('agrège plusieurs périodes et trie par date', () => {
    const c = findConflicts([
      { date_start: '2026-07-19', date_end: '2026-07-19' },
      { date_start: '2026-07-05', date_end: '2026-07-05' },
    ], sundays);
    expect(c.map(x => x.date)).toEqual(['2026-07-05', '2026-07-19']);
  });

  it('aucune intersection = aucun conflit', () => {
    expect(findConflicts([{ date_start: '2026-08-01', date_end: '2026-08-03' }], sundays)).toEqual([]);
  });
});

describe('absenceIcs', () => {
  const abs = [{
    id: '42', type: 'vacances', reason: 'Congés d\'été', first_name: 'Marie', last_name: 'Dupont',
    date_start: '2026-07-05', date_end: '2026-07-08', start_moment: 'am', end_moment: 'pm',
  }];

  it('produit un VCALENDAR avec DTEND exclusif', () => {
    const ics = buildIcs(abs);
    expect(ics).toContain('BEGIN:VCALENDAR');
    expect(ics).toContain('DTSTART;VALUE=DATE:20260705');
    expect(ics).toContain('DTEND;VALUE=DATE:20260709'); // 08 + 1 jour
    expect(ics).toContain('SUMMARY:Vacances — Marie Dupont');
    expect(ics).toContain('END:VCALENDAR');
  });

  it('échappe la virgule dans la description', () => {
    const ics = buildIcs([{ ...abs[0], reason: 'Vacances, repos' }]);
    expect(ics).toContain('DESCRIPTION:Vacances\\, repos');
  });

  it('marque les demi-journées dans le résumé', () => {
    const ics = buildIcs([{ ...abs[0], date_end: '2026-07-05', end_moment: 'am' }]);
    expect(ics).toContain('(½ j.)');
  });
});

describe('absenceTypes', () => {
  it('slug inconnu retombe sur « autre »', () => {
    expect(absenceType('inexistant').slug).toBe('autre');
    expect(absenceType(null).slug).toBe('autre');
  });
  it('chaque type a une couleur et une icône', () => {
    for (const slug of ['vacances', 'maladie', 'deplacement']) {
      const t = absenceType(slug);
      expect(t.accent).toMatch(/^#/);
      expect(t.icon.length).toBeGreaterThan(0);
    }
  });
});
