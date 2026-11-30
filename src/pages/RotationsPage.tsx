import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getFullPlanning, getMembers, type Sunday, type Member } from '@/lib/api';
import { computeEquityReport, type EquityReport } from '@/lib/equityEngine';
import { useAuth } from '@/contexts/AuthContext';
import { filterMembersToScope, isDepartmentScoped } from '@/lib/scope';
import { cleDate } from '@/lib/calendrierDates';
import {
  Users, BarChart3, AlertTriangle, RefreshCw,
  TrendingUp, TrendingDown, Shield, Target, Lightbulb, Activity,
} from 'lucide-react';

type ViewTab = 'overview' | 'members' | 'roles' | 'equity';
type Period = 'annee' | 'semestre' | 'trimestre';

export default function RotationsPage() {
  const [viewTab, setViewTab] = useState<ViewTab>('overview');
  const [periodFilter, setPeriodFilter] = useState<Period>('annee');
  const [roleFilter, setRoleFilter] = useState('Tous');

  const { data: sundays = [], isLoading: lSundays } = useQuery({
    queryKey: ['full-planning', new Date().getFullYear()],
    queryFn: getFullPlanning,
    staleTime: 300000,
  });

  const { data: allMembers = [], isLoading: lMembers } = useQuery({
    queryKey: ['members'],
    queryFn: getMembers,
    staleTime: 300000,
  });

  // Périmètre : un admin de département ne voit l'équité que pour ses membres.
  const { user } = useAuth();
  const scoped = isDepartmentScoped(user);
  const members = useMemo(() => filterMembersToScope(user, allMembers), [user, allMembers]);

  const loading = lSundays || lMembers;

  const filteredSundays = useMemo(() => {
    const list = (sundays as Sunday[]) ?? [];
    if (periodFilter === 'annee') return list;
    const months = periodFilter === 'semestre' ? 6 : 3;
    const cutoff = new Date();
    cutoff.setMonth(cutoff.getMonth() - months);
    // `cleDate` et non `toISOString()` : cette borne est comparée à des dates de
    // service, qui sont des jours civils — pas des instants.
    const cutoffStr = cleDate(cutoff);
    return list.filter(s => s.date >= cutoffStr);
  }, [sundays, periodFilter]);

  const report: EquityReport | null = useMemo(() => {
    if (!filteredSundays.length && !members.length) return null;
    return computeEquityReport(filteredSundays, members as Member[], { restrictToMembers: scoped });
  }, [filteredSundays, members, scoped]);

  const ROLE_FILTERS = ['Tous', 'Dirigeant', 'Choriste', 'Piano', 'Batterie', 'Guitare', 'Basse', 'Sonorisation', 'Projection', 'Vidéo'];

  const filteredMembers = useMemo(() => {
    if (!report) return [];
    const active = report.members.filter(m => m.count > 0);
    if (roleFilter === 'Tous') return active;
    return active.filter(m => Object.keys(m.roles).some(r => r.toLowerCase().includes(roleFilter.toLowerCase())));
  }, [report, roleFilter]);

  const maxCount = Math.max(...filteredMembers.map(m => m.count), 1);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-16">
        <RefreshCw className="w-8 h-8 text-muted-foreground animate-spin" />
      </div>
    );
  }

  if (!report) {
    return <div className="text-center py-12 text-sm text-muted-foreground">Aucune donnée disponible</div>;
  }

  const activeCount = report.members.filter(m => m.count > 0).length;
  const inactiveCount = report.members.filter(m => m.count === 0).length;
  const giniColor = report.globalGini < 0.2 ? 'text-green-500' : report.globalGini < 0.35 ? 'text-amber-500' : 'text-destructive';
  const giniLabel = report.globalGini < 0.2 ? 'Excellent' : report.globalGini < 0.35 ? 'Acceptable' : 'Déséquilibré';

  return (
    <div className="max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex items-start justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Rotations & Équité</h1>
          <p className="text-sm text-muted-foreground mt-0.5">Algorithme de répartition équitable · {new Date().getFullYear()}</p>
        </div>
        <div className="flex gap-1 p-1 bg-muted rounded-xl">
          {([{ key: 'annee', label: 'Année' }, { key: 'semestre', label: 'Semestre' }, { key: 'trimestre', label: 'Trimestre' }] as const).map(p => (
            <button key={p.key} onClick={() => setPeriodFilter(p.key)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                periodFilter === p.key ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'
              }`}>
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {scoped && (
        <div className="mb-5 flex items-center gap-2 text-xs text-muted-foreground bg-muted/50 border border-border rounded-lg px-3 py-2">
          <Shield size={13} className="text-primary shrink-0" />
          Équité calculée sur les membres de votre (vos) département(s).
        </div>
      )}

      {/* Score cards */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 mb-5">
        {[
          { v: `${report.globalScore}%`, l: "Score d'équité", icon: Shield, iconBg: `${giniColor.replace('text-', 'bg-').replace('-500', '-100').replace('-foreground', '')} dark:${giniColor.replace('text-', 'bg-').replace('-500', '-950/50')}`, color: giniColor },
          { v: activeCount, l: 'Participants actifs', icon: Users, iconBg: 'bg-primary/10', color: 'text-primary' },
          { v: inactiveCount, l: 'Non assignés', icon: AlertTriangle, iconBg: inactiveCount > 5 ? 'bg-destructive/10' : 'bg-muted', color: inactiveCount > 5 ? 'text-destructive' : 'text-muted-foreground' },
          { v: report.avgParticipation, l: 'Moy. services', icon: BarChart3, iconBg: 'bg-green-100 dark:bg-green-950/50', color: 'text-green-600 dark:text-green-400' },
          { v: report.alerts.filter(a => a.severity === 'critical').length, l: 'Alertes critiques', icon: Activity, iconBg: 'bg-destructive/10', color: 'text-destructive' },
        ].map((s) => (
          <div key={s.l} className="bg-card rounded-xl border border-border p-4 shadow-sm">
            <div className="flex items-center gap-2.5 mb-1.5">
              <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${s.iconBg}`}>
                <s.icon className={`w-4 h-4 ${s.color}`} />
              </div>
              <span className={`text-2xl font-black leading-none ${s.color}`}>{s.v}</span>
            </div>
            <p className="text-[10px] text-muted-foreground uppercase tracking-wide leading-tight">{s.l}</p>
          </div>
        ))}
      </div>

      {/* Gini meter */}
      <div className="bg-card rounded-xl border border-border p-5 mb-5 shadow-sm">
        <div className="flex items-center justify-between mb-3">
          <div>
            <p className="text-sm font-semibold text-foreground">Indice d'équité globale (Gini)</p>
            <p className="text-xs text-muted-foreground mt-0.5">Plus la valeur est proche de 0, plus la répartition est équitable</p>
          </div>
          <div className={`text-right shrink-0 ml-4`}>
            <p className={`text-xl font-black ${giniColor}`}>{(report.globalGini * 100).toFixed(1)}%</p>
            <p className={`text-xs font-semibold ${giniColor}`}>{giniLabel}</p>
          </div>
        </div>
        <div className="w-full bg-muted rounded-full h-2.5 overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-700 ${report.globalGini < 0.2 ? 'bg-green-500' : report.globalGini < 0.35 ? 'bg-amber-500' : 'bg-destructive'}`}
            style={{ width: `${Math.min(report.globalGini * 200, 100)}%` }}
          />
        </div>
        <div className="flex justify-between mt-1.5">
          <span className="text-[10px] text-green-600 dark:text-green-400 font-medium">Parfait (0%)</span>
          <span className="text-[10px] text-amber-600 font-medium">Acceptable (35%)</span>
          <span className="text-[10px] text-destructive font-medium">Critique (50%+)</span>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 p-1 bg-muted rounded-xl w-fit mb-5 overflow-x-auto">
        {[
          { key: 'overview' as ViewTab, label: "Vue d'ensemble", icon: <BarChart3 className="w-3.5 h-3.5" /> },
          { key: 'members' as ViewTab, label: 'Par membre', icon: <Users className="w-3.5 h-3.5" /> },
          { key: 'roles' as ViewTab, label: 'Par poste', icon: <Target className="w-3.5 h-3.5" /> },
          { key: 'equity' as ViewTab, label: 'Alertes & conseils', icon: <Lightbulb className="w-3.5 h-3.5" /> },
        ].map(t => (
          <button key={t.key} onClick={() => setViewTab(t.key)}
            className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium whitespace-nowrap transition-all ${
              viewTab === t.key ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'
            }`}>
            {t.icon} {t.label}
          </button>
        ))}
      </div>

      {/* ===== VUE D'ENSEMBLE ===== */}
      {viewTab === 'overview' && (
        <div className="space-y-4">
          <div className="bg-card rounded-xl border border-border p-6 shadow-sm">
            <h3 className="text-sm font-bold text-foreground mb-4">📊 Distribution de la charge</h3>
            <div className="flex items-end gap-[2px] h-36">
              {report.members.filter(m => m.count > 0).map(p => (
                <div key={p.name} className="flex-1 flex flex-col items-center justify-end group relative" style={{ minWidth: '3px' }}>
                  <div className="absolute -top-8 left-1/2 -translate-x-1/2 bg-foreground text-background text-[9px] px-1.5 py-0.5 rounded whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-10">
                    {p.name}: {p.count}
                  </div>
                  <div className={`w-full rounded-t ${p.status === 'overworked' ? 'bg-destructive' : p.status === 'underused' ? 'bg-amber-500' : 'bg-primary'}`}
                    style={{ height: `${(p.count / maxCount) * 100}%`, minHeight: '2px' }} />
                </div>
              ))}
            </div>
            <div className="flex items-center justify-center gap-4 mt-3">
              <span className="flex items-center gap-1 text-[10px] text-muted-foreground"><span className="w-2.5 h-2.5 rounded bg-destructive inline-block" /> Sur-sollicité</span>
              <span className="flex items-center gap-1 text-[10px] text-muted-foreground"><span className="w-2.5 h-2.5 rounded bg-amber-500 inline-block" /> Sous-sollicité</span>
              <span className="flex items-center gap-1 text-[10px] text-muted-foreground"><span className="w-2.5 h-2.5 rounded bg-primary inline-block" /> Équilibré</span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="bg-card rounded-xl border border-border p-5 shadow-sm">
              <h3 className="text-sm font-bold text-foreground mb-3 flex items-center gap-1.5">
                <TrendingUp className="w-4 h-4 text-destructive" /> Top 5 — Plus sollicités
              </h3>
              <div className="space-y-2">
                {report.members.filter(m => m.count > 0).slice(0, 5).map((p, i) => (
                  <div key={p.name} className="flex items-center gap-2">
                    <span className="text-xs font-bold text-muted-foreground w-5">{i + 1}.</span>
                    <span className="text-sm font-medium text-foreground flex-1 truncate">{p.name}</span>
                    <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${p.status === 'overworked' ? 'bg-destructive/10 text-destructive' : 'bg-muted text-foreground'}`}>{p.count}</span>
                  </div>
                ))}
              </div>
            </div>
            <div className="bg-card rounded-xl border border-border p-5 shadow-sm">
              <h3 className="text-sm font-bold text-foreground mb-3 flex items-center gap-1.5">
                <TrendingDown className="w-4 h-4 text-amber-500" /> Top 5 — Moins sollicités
              </h3>
              <div className="space-y-2">
                {[...report.members.filter(m => m.count > 0)].reverse().slice(0, 5).map((p, i) => (
                  <div key={p.name} className="flex items-center gap-2">
                    <span className="text-xs font-bold text-muted-foreground w-5">{i + 1}.</span>
                    <span className="text-sm font-medium text-foreground flex-1 truncate">{p.name}</span>
                    <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-muted text-foreground">{p.count}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===== PAR MEMBRE ===== */}
      {viewTab === 'members' && (
        <div className="space-y-3">
          {/* Role filter */}
          <div className="flex gap-1.5 flex-wrap">
            {ROLE_FILTERS.map(r => (
              <button key={r} onClick={() => setRoleFilter(r)}
                className={`px-3 py-1 rounded-full text-xs font-medium transition-colors ${
                  roleFilter === r ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground hover:text-foreground'
                }`}>
                {r}
              </button>
            ))}
          </div>

          <div className="bg-card rounded-xl border border-border shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-muted/40 border-b border-border">
                    <th className="text-left px-4 py-2.5 text-[10px] font-semibold text-muted-foreground uppercase">Membre</th>
                    <th className="text-left px-4 py-2.5 text-[10px] font-semibold text-muted-foreground uppercase">Postes</th>
                    <th className="px-4 py-2.5 text-[10px] font-semibold text-muted-foreground uppercase text-right">Services</th>
                    <th
                      className="px-4 py-2.5 text-[10px] font-semibold text-muted-foreground uppercase text-right"
                      title="Services rattachés à un événement (conférence, etc.) — comptés à part, hors score et Gini"
                    >
                      Événements
                    </th>
                    <th className="px-4 py-2.5 text-[10px] font-semibold text-muted-foreground uppercase text-right">Score</th>
                    <th className="px-4 py-2.5 text-[10px] font-semibold text-muted-foreground uppercase">Statut</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredMembers.map(m => (
                    <tr key={m.name} className="border-b border-border last:border-0 hover:bg-muted/20">
                      <td className="px-4 py-2.5 font-medium text-foreground">{m.name}</td>
                      <td className="px-4 py-2.5 text-muted-foreground">
                        {Object.entries(m.roles).map(([r, c]) => `${r} (${c})`).join(', ')}
                      </td>
                      <td className="px-4 py-2.5 text-right font-bold text-foreground">{m.count}</td>
                      <td className="px-4 py-2.5 text-right text-muted-foreground" title="Hors score et Gini">
                        {m.countEvenement > 0 ? m.countEvenement : '—'}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <span className={`font-bold ${m.equityScore >= 80 ? 'text-green-500' : m.equityScore >= 60 ? 'text-amber-500' : 'text-destructive'}`}>
                          {m.equityScore}%
                        </span>
                      </td>
                      <td className="px-4 py-2.5">
                        <span className={`text-[10px] px-2 py-0.5 rounded-full font-medium ${
                          m.status === 'overworked' ? 'bg-destructive/10 text-destructive' :
                          m.status === 'underused' ? 'bg-amber-100 text-amber-700 dark:bg-amber-950/30 dark:text-amber-400' :
                          'bg-green-100 text-green-700 dark:bg-green-950/30 dark:text-green-400'
                        }`}>
                          {m.status === 'overworked' ? 'Sur-sollicité' : m.status === 'underused' ? 'Sous-sollicité' : 'Équilibré'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ===== PAR POSTE ===== */}
      {viewTab === 'roles' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {report.roleEquity.map(r => (
            <div key={r.role} className="bg-card rounded-xl border border-border p-4 shadow-sm">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-semibold text-foreground">{r.role}</h3>
                <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${
                  r.gini < 0.2 ? 'bg-green-100 text-green-700 dark:bg-green-950/30 dark:text-green-400' :
                  r.gini < 0.35 ? 'bg-amber-100 text-amber-700 dark:bg-amber-950/30 dark:text-amber-400' :
                  'bg-destructive/10 text-destructive'
                }`}>Gini {(r.gini * 100).toFixed(0)}%</span>
              </div>
              <div className="space-y-1.5">
                {r.members.map(m => (
                  <div key={m.name} className="flex items-center gap-2">
                    <span className="text-xs text-muted-foreground flex-1 truncate">{m.name}</span>
                    <div className="flex items-center gap-1.5">
                      <div className="w-16 h-1.5 bg-muted rounded-full overflow-hidden">
                        <div className="h-full bg-primary rounded-full" style={{ width: `${(m.count / (r.max || 1)) * 100}%` }} />
                      </div>
                      <span className="text-xs font-bold text-foreground w-4 text-right">{m.count}</span>
                    </div>
                  </div>
                ))}
              </div>
              <div className="mt-2 pt-2 border-t border-border flex gap-3 text-[10px] text-muted-foreground">
                <span>Moy: {r.avg}</span>
                <span>Min: {r.min}</span>
                <span>Max: {r.max}</span>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ===== ALERTES & CONSEILS ===== */}
      {viewTab === 'equity' && (
        <div className="space-y-4">
          {report.alerts.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-sm font-semibold text-foreground">Alertes</h3>
              {report.alerts.map((a, i) => (
                <div key={i} className={`rounded-xl border p-4 flex items-start gap-3 ${
                  a.severity === 'critical' ? 'border-destructive/30 bg-destructive/5' : 'border-amber-200 bg-amber-50 dark:border-amber-900/30 dark:bg-amber-950/10'
                }`}>
                  <AlertTriangle className={`w-4 h-4 shrink-0 mt-0.5 ${a.severity === 'critical' ? 'text-destructive' : 'text-amber-500'}`} />
                  <p className={`text-sm ${a.severity === 'critical' ? 'text-destructive' : 'text-amber-700 dark:text-amber-400'}`}>{a.message}</p>
                </div>
              ))}
            </div>
          )}

          {report.recommendations.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-sm font-semibold text-foreground">Recommandations</h3>
              {report.recommendations.map((r, i) => (
                <div key={i} className="bg-card rounded-xl border border-border p-4 shadow-sm flex items-start gap-3">
                  <Lightbulb className={`w-4 h-4 shrink-0 mt-0.5 ${r.priority === 'high' ? 'text-destructive' : r.priority === 'medium' ? 'text-amber-500' : 'text-muted-foreground'}`} />
                  <div>
                    <p className="text-sm font-medium text-foreground">{r.action}</p>
                    <p className="text-xs text-muted-foreground mt-0.5">{r.details}</p>
                  </div>
                </div>
              ))}
            </div>
          )}

          {report.alerts.length === 0 && report.recommendations.length === 0 && (
            <div className="text-center py-12 text-muted-foreground">
              <Shield className="w-12 h-12 mx-auto mb-3 opacity-30" />
              <p className="font-medium">Tout semble équilibré !</p>
              <p className="text-sm mt-1">Aucune alerte ni recommandation pour cette période.</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
