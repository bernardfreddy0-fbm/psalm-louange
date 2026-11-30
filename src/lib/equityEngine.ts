/**
 * Equity Engine — adapted for member app nested assignments format
 * sunday.assignments[pole][] = [{user_id, first_name, last_name, ...}]
 */
import type { SundayPerson, Member } from './api';

export interface MemberParticipation {
  name: string;
  role: string;
  count: number;
  /**
   * Participations à des services rattachés à un événement (conférence, etc.).
   * Comptées à part et affichées en regard : elles n'entrent dans aucun calcul
   * d'équité (score, Gini, statut, lastDate, daysSinceLast), pour ne pas fausser
   * la rotation ordinaire.
   */
  countEvenement: number;
  roles: Record<string, number>;
  lastDate: string;
  daysSinceLast: number;
  equityScore: number;
  status: 'balanced' | 'overworked' | 'underused' | 'inactive';
}

export interface RoleEquity {
  role: string;
  members: { name: string; count: number }[];
  gini: number;
  avg: number;
  min: number;
  max: number;
  spread: number;
}

export interface EquityReport {
  globalGini: number;
  globalScore: number;
  totalSundays: number;
  avgParticipation: number;
  members: MemberParticipation[];
  roleEquity: RoleEquity[];
  alerts: EquityAlert[];
  recommendations: Recommendation[];
}

export interface EquityAlert {
  type: 'overworked' | 'underused' | 'long_gap' | 'monopoly';
  severity: 'warning' | 'critical';
  member: string;
  message: string;
}

export interface Recommendation {
  action: string;
  priority: 'high' | 'medium' | 'low';
  details: string;
}

function calculateGini(values: number[]): number {
  if (values.length <= 1) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const n = sorted.length;
  const mean = sorted.reduce((s, v) => s + v, 0) / n;
  if (mean === 0) return 0;
  let sumDiffs = 0;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) sumDiffs += Math.abs(sorted[i] - sorted[j]);
  }
  return sumDiffs / (2 * n * n * mean);
}

const POLE_LABELS: Record<string, string> = {
  choriste: 'Choriste',
  piano: 'Piano',
  batterie: 'Batterie',
  guitare_elec: 'Guitare élec.',
  guitare_acou: 'Guitare acou.',
  basse: 'Basse',
  sonorisation: 'Sonorisation',
  projection: 'Projection',
  video: 'Vidéo',
};

export function computeEquityReport(sundays: any[], members: any[], opts?: { restrictToMembers?: boolean }): EquityReport {
  const today = new Date();
  const stats: Record<string, { count: number; countEvenement: number; roles: Record<string, number>; lastDate: string }> = {};
  const roleMembers: Record<string, Record<string, number>> = {};

  // Init stats for all members
  members.forEach(m => {
    const name = `${m.first_name || ''} ${m.last_name || ''}`.trim();
    if (name) stats[name] = { count: 0, countEvenement: 0, roles: {}, lastDate: '' };
  });

  // Périmètre : si restrictToMembers, on n'agrège l'équité que pour les membres fournis
  // (sinon les personnes présentes dans les assignations d'autres départements seraient comptées).
  const restrict = opts?.restrictToMembers === true;
  const allowedNames = new Set(
    members.map(m => `${m.first_name || ''} ${m.last_name || ''}`.trim()).filter(Boolean)
  );

  const addParticipation = (name: string, role: string, date: string, isEvenement: boolean) => {
    if (!name) return;
    if (restrict && !allowedNames.has(name)) return;
    if (!stats[name]) stats[name] = { count: 0, countEvenement: 0, roles: {}, lastDate: '' };
    if (isEvenement) {
      // Participation événementielle (conférence, etc.) : comptée à part, à titre
      // d'information. Elle n'alimente ni count, ni roles, ni lastDate, ni
      // roleMembers — donc ni le score, ni le Gini (global ou par poste), ni le
      // statut, ni les alertes de monopole. Sinon, servir plusieurs soirs
      // d'affilée pendant une conférence ferait basculer toute l'équipe en
      // « surchargée » et rendrait l'indicateur global illisible.
      stats[name].countEvenement++;
      return;
    }
    stats[name].count++;
    stats[name].roles[role] = (stats[name].roles[role] || 0) + 1;
    if (!stats[name].lastDate || date > stats[name].lastDate) stats[name].lastDate = date;
    if (!roleMembers[role]) roleMembers[role] = {};
    roleMembers[role][name] = (roleMembers[role][name] || 0) + 1;
  };

  // Parse sundays with nested assignments format
  sundays.forEach(s => {
    const date = s.date || '';
    const isEvenement = s.event_id !== undefined && s.event_id !== null && s.event_id !== ('' as any);

    // Dirigeant
    const dirName = s.dir_first ? `${s.dir_first} ${s.dir_last || ''}`.trim() : '';
    if (dirName) addParticipation(dirName, 'Dirigeant', date, isEvenement);

    // Poles
    if (s.assignments) {
      Object.entries(s.assignments).forEach(([pole, people]: [string, any]) => {
        const label = POLE_LABELS[pole] || pole;
        if (Array.isArray(people)) {
          people.forEach((p: SundayPerson) => {
            const name = `${p.first_name || ''} ${p.last_name || ''}`.trim();
            if (name) addParticipation(name, label, date, isEvenement);
          });
        }
      });
    }
  });

  const activeCounts = Object.values(stats).filter(s => s.count > 0).map(s => s.count);
  const avgParticipation = activeCounts.length > 0
    ? activeCounts.reduce((s, v) => s + v, 0) / activeCounts.length : 0;

  const globalGini = calculateGini(activeCounts);
  const globalScore = Math.round((1 - globalGini) * 100);

  const memberList: MemberParticipation[] = Object.entries(stats).map(([name, s]) => {
    const daysSinceLast = s.lastDate
      ? Math.floor((today.getTime() - new Date(s.lastDate).getTime()) / 86400000) : -1;

    let status: MemberParticipation['status'] = 'balanced';
    if (s.count === 0) status = 'inactive';
    else if (s.count > avgParticipation * 1.5) status = 'overworked';
    else if (s.count < avgParticipation * 0.5) status = 'underused';

    const deviation = avgParticipation > 0 ? Math.abs(s.count - avgParticipation) / avgParticipation : 0;
    const equityScore = Math.max(0, Math.round((1 - Math.min(deviation, 1)) * 100));

    return {
      name,
      role: members.find((m: Member) => `${m.first_name} ${m.last_name}`.trim() === name)?.role || '',
      count: s.count,
      countEvenement: s.countEvenement,
      roles: s.roles,
      lastDate: s.lastDate,
      daysSinceLast,
      equityScore,
      status,
    };
  }).sort((a, b) => b.count - a.count);

  const roleEquity: RoleEquity[] = Object.entries(roleMembers).map(([role, mbrs]) => {
    const entries = Object.entries(mbrs).map(([name, count]) => ({ name, count }));
    const counts = entries.map(e => e.count);
    const avg = counts.reduce((s, v) => s + v, 0) / counts.length;
    const min = Math.min(...counts);
    const max = Math.max(...counts);
    return { role, members: entries.sort((a, b) => b.count - a.count), gini: calculateGini(counts), avg: Math.round(avg * 10) / 10, min, max, spread: max - min };
  }).sort((a, b) => b.gini - a.gini);

  const alerts: EquityAlert[] = [];
  memberList.forEach(m => {
    if (m.status === 'overworked') {
      alerts.push({ type: 'overworked', severity: m.count > avgParticipation * 2 ? 'critical' : 'warning', member: m.name, message: `${m.name} est sollicité ${m.count} fois (moy: ${Math.round(avgParticipation)})` });
    }
    if (m.daysSinceLast > 60 && m.count > 0) {
      alerts.push({ type: 'long_gap', severity: m.daysSinceLast > 90 ? 'critical' : 'warning', member: m.name, message: `${m.name} n'a pas servi depuis ${m.daysSinceLast} jours` });
    }
  });
  roleEquity.forEach(r => {
    if (r.members.length >= 2 && r.gini > 0.3) {
      const top = r.members[0];
      alerts.push({ type: 'monopoly', severity: r.gini > 0.5 ? 'critical' : 'warning', member: top.name, message: `"${r.role}" : ${top.name} fait ${top.count}/${r.members.reduce((s, m) => s + m.count, 0)} services` });
    }
  });

  const recommendations: Recommendation[] = [];
  if (globalGini > 0.3) {
    recommendations.push({ action: 'Rééquilibrer la charge globale', priority: globalGini > 0.5 ? 'high' : 'medium', details: `Coefficient de Gini global : ${(globalGini * 100).toFixed(0)}%. Objectif : < 20%.` });
  }
  const inactive = memberList.filter(m => m.status === 'inactive');
  if (inactive.length > 5) {
    recommendations.push({ action: 'Intégrer les membres inactifs', priority: 'medium', details: `${inactive.length} membres n'ont encore jamais été assignés cette année.` });
  }
  roleEquity.filter(r => r.spread > 3 && r.members.length > 2).forEach(r => {
    const underused = r.members.filter(m => m.count < r.avg * 0.5);
    if (underused.length > 0) {
      recommendations.push({ action: `Diversifier le poste "${r.role}"`, priority: 'medium', details: `${underused.map(m => m.name).join(', ')} pourrai${underused.length > 1 ? 'ent' : 't'} être davantage sollicité${underused.length > 1 ? 's' : ''}.` });
    }
  });

  return {
    globalGini, globalScore, totalSundays: sundays.length,
    avgParticipation: Math.round(avgParticipation * 10) / 10,
    members: memberList, roleEquity,
    alerts: alerts.sort((a, b) => (a.severity === 'critical' ? 0 : 1) - (b.severity === 'critical' ? 0 : 1)),
    recommendations: recommendations.sort((a, b) => ({ high: 0, medium: 1, low: 2 }[a.priority] - { high: 0, medium: 1, low: 2 }[b.priority])),
  };
}
