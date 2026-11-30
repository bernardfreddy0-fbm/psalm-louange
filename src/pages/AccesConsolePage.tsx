import { useState, type ReactNode } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { apiFetchText } from '@/lib/apiClient';
import { toast } from '@/components/ui/toast';
import { getAccessHealth, getAccessMatrix, assignMember, removeMember, type AnomalyFix } from '@/lib/departments';
import { setMemberPermissions } from '@/lib/api';
import AccesPage from '@/pages/AccesPage';
import DepartementsPage from '@/pages/DepartementsPage';
import { UserCog, Building2, Activity, Grid3x3, Download, ShieldAlert, Loader2, AlertTriangle, RefreshCw, CheckCircle2 } from 'lucide-react';
import { invaliderMembres } from '@/lib/invaliderMembres';

type Tab = 'personnes' | 'departements' | 'matrice' | 'sante';

const ANOMALY_LABEL: Record<string, string> = {
  legacy_admin_role: 'Rôle d\'admin hérité',
  dept_admin_no_caps: 'Département sans capacités',
  redundant_grant: 'Exception redondante',
  multiple_admin_general: 'Admins généraux multiples',
};

function MatricePanel() {
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState<number | ''>('');
  const { data, isLoading } = useQuery({ queryKey: ['access-matrix'], queryFn: getAccessMatrix, staleTime: 30_000 });

  const cellMut = useMutation({
    mutationFn: (v: { deptId: number; userId: string; next: 'none' | 'membre' | 'admin' }) =>
      v.next === 'none' ? removeMember(v.deptId, v.userId) : assignMember(v.deptId, v.userId, v.next),
    onSuccess: () => invaliderMembres(qc),
    onError: (e: Error) => toast.error('Erreur', e.message),
  });

  if (isLoading || !data) return <div className="flex items-center gap-2 text-sm text-muted-foreground py-8"><Loader2 size={16} className="animate-spin" /> Chargement…</div>;

  const depts = deptFilter === '' ? data.departments : data.departments.filter(d => d.id === deptFilter);
  const q = search.trim().toLowerCase();
  const people = data.people.filter(p => !q || p.name.toLowerCase().includes(q));

  const cycle = (cur: 'none' | 'membre' | 'admin'): 'none' | 'membre' | 'admin' =>
    cur === 'none' ? 'membre' : cur === 'membre' ? 'admin' : 'none';

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Rechercher un nom…"
          className="flex-1 min-w-[160px] bg-background border border-input rounded-md px-3 py-1.5 text-sm" />
        <select value={deptFilter} onChange={e => setDeptFilter(e.target.value ? Number(e.target.value) : '')}
          className="bg-background border border-input rounded-md px-2 py-1.5 text-sm">
          <option value="">Tous les départements</option>
          {data.departments.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
        </select>
      </div>
      <p className="text-[11px] text-muted-foreground">Clic sur une cellule pour changer le niveau : vide → Membre → Admin → vide.</p>

      <div className="overflow-x-auto border border-border rounded-lg">
        <table className="text-xs border-collapse">
          <thead>
            <tr className="bg-muted/50">
              <th className="sticky left-0 bg-muted/50 text-left px-3 py-2 font-medium text-foreground min-w-[150px] z-10">Personne</th>
              {depts.map(d => (
                <th key={d.id} className="px-2 py-2 font-medium text-muted-foreground whitespace-nowrap text-center">{d.code}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {people.map(p => {
              const levelOf = new Map(p.depts.map(x => [x.id, x.level]));
              return (
                <tr key={p.user_id} className="border-t border-border">
                  <td className="sticky left-0 bg-card px-3 py-1.5 text-foreground whitespace-nowrap z-10">
                    {p.name}
                    {p.is_admin_general && <span className="ml-1.5 text-[9px] px-1.5 py-0.5 rounded-full bg-primary/10 text-primary">Général</span>}
                  </td>
                  {depts.map(d => {
                    const lvl = (levelOf.get(d.id) ?? 'none') as 'none' | 'membre' | 'admin';
                    const cls = lvl === 'admin' ? 'bg-primary/15 text-primary' : lvl === 'membre' ? 'bg-muted text-muted-foreground' : 'text-muted-foreground/30';
                    return (
                      <td key={d.id} className="text-center px-1 py-1">
                        <button
                          onClick={() => cellMut.mutate({ deptId: d.id, userId: p.user_id, next: cycle(lvl) })}
                          disabled={cellMut.isPending}
                          title={`${p.name} · ${d.name}`}
                          className={`w-7 h-7 rounded ${cls} hover:ring-1 hover:ring-primary/40 transition-all disabled:opacity-50`}>
                          {lvl === 'admin' ? 'A' : lvl === 'membre' ? 'M' : '·'}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="text-[11px] text-muted-foreground">{people.length} personne(s) · A = admin, M = membre. Les admins généraux ont accès à tout.</p>
    </div>
  );
}

function SantePanel() {
  const qc = useQueryClient();
  const { data, isLoading, refetch, isFetching } = useQuery({
    queryKey: ['access-health'],
    queryFn: getAccessHealth,
    staleTime: 60_000,
  });
  const anomalies = data?.anomalies ?? [];

  const fixMut = useMutation({
    mutationFn: (fix: AnomalyFix) => setMemberPermissions(fix.user_id, fix.permissions),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['access-health'] });
      toast.success('Correction appliquée');
    },
    onError: (e: Error) => toast.error('Erreur', e.message),
  });

  const applyFix = (subject: string, fix: AnomalyFix) => {
    if (window.confirm(`${fix.label} pour ${subject} ?\n\nCette action modifie ses accès individuels.`)) {
      fixMut.mutate(fix);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          Détection automatique des incohérences d'accès.
        </p>
        <button onClick={() => refetch()} disabled={isFetching}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border text-xs text-muted-foreground hover:bg-muted disabled:opacity-50">
          <RefreshCw size={13} className={isFetching ? 'animate-spin' : ''} /> Réanalyser
        </button>
      </div>

      {isLoading ? (
        <div className="flex items-center gap-2 text-sm text-muted-foreground py-8"><Loader2 size={16} className="animate-spin" /> Analyse…</div>
      ) : anomalies.length === 0 ? (
        <div className="flex items-center gap-2 px-4 py-6 rounded-xl bg-green-500/10 text-green-600 dark:text-green-400">
          <CheckCircle2 size={18} /> <span className="text-sm font-medium">Aucune anomalie détectée.</span>
        </div>
      ) : (
        <div className="space-y-2">
          {anomalies.map((a, i) => (
            <div key={i} className="flex items-start gap-3 p-3 rounded-xl bg-card border border-amber-300/60 dark:border-amber-700/40">
              <AlertTriangle size={16} className="text-amber-500 shrink-0 mt-0.5" />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-foreground">
                  {a.subject}
                  <span className="ml-2 text-[10px] font-normal px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300">
                    {ANOMALY_LABEL[a.type] ?? a.type}
                  </span>
                </p>
                <p className="text-xs text-muted-foreground mt-0.5">{a.detail}</p>
              </div>
              {a.fix && (
                <button
                  onClick={() => applyFix(a.subject, a.fix!)}
                  disabled={fixMut.isPending}
                  className="shrink-0 text-xs px-3 py-1.5 rounded-lg bg-primary text-primary-foreground hover:opacity-90 disabled:opacity-50">
                  Corriger
                </button>
              )}
            </div>
          ))}
          <p className="text-[11px] text-muted-foreground pt-1">
            Les anomalies sans bouton « Corriger » se règlent dans l'onglet Personnes ou Départements (choix humain).
          </p>
        </div>
      )}
    </div>
  );
}

export default function AccesConsolePage() {
  const { user } = useAuth();
  const isAdminGeneral = !!user?.is_admin_general;
  const adminCount = user?.admin_department_ids?.length ?? 0;
  const isAdmin = isAdminGeneral || adminCount > 0;
  const [tab, setTab] = useState<Tab>('personnes');
  const [exporting, setExporting] = useState(false);

  if (!isAdmin) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[50vh] text-center gap-4">
        <ShieldAlert size={40} className="text-muted-foreground" />
        <p className="text-lg font-semibold text-foreground">Accès réservé</p>
        <p className="text-sm text-muted-foreground">Cette console est réservée aux administrateurs.</p>
      </div>
    );
  }

  const exportCsv = async () => {
    setExporting(true);
    try {
      const txt = await apiFetchText('/access/export.csv');
      const blob = new Blob([txt], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = 'acces-aef.csv'; a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      toast.error('Export impossible', (e as Error).message);
    } finally {
      setExporting(false);
    }
  };

  const tabs = ([
    { key: 'personnes',    label: 'Personnes',    icon: <UserCog className="w-3.5 h-3.5" />,   show: true },
    { key: 'departements', label: 'Départements', icon: <Building2 className="w-3.5 h-3.5" />, show: true },
    { key: 'matrice',      label: 'Matrice',      icon: <Grid3x3 className="w-3.5 h-3.5" />,   show: isAdminGeneral },
    { key: 'sante',        label: 'Santé',        icon: <Activity className="w-3.5 h-3.5" />,  show: isAdminGeneral },
  ] as { key: Tab; label: string; icon: ReactNode; show: boolean }[]).filter(t => t.show);

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <div>
          <h1 className="text-base font-bold text-foreground flex items-center gap-2">🔐 Accès et rôles</h1>
          <p className="text-xs text-muted-foreground">Identités, départements, niveaux et permissions — au même endroit.</p>
        </div>
        {isAdminGeneral && (
          <button onClick={exportCsv} disabled={exporting}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-border bg-card text-xs font-medium hover:bg-muted disabled:opacity-50">
            {exporting ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />} Export CSV
          </button>
        )}
      </div>

      <div className="flex gap-1 mb-5 border-b border-border">
        {tabs.map(t => (
          <button key={t.key} onClick={() => setTab(t.key)}
            className={`flex items-center gap-1.5 px-3 py-2 text-sm font-medium -mb-px border-b-2 transition-colors ${
              tab === t.key ? 'border-primary text-primary' : 'border-transparent text-muted-foreground hover:text-foreground'
            }`}>
            {t.icon} {t.label}
          </button>
        ))}
      </div>

      {tab === 'personnes' && <AccesPage />}
      {tab === 'departements' && <DepartementsPage />}
      {tab === 'matrice' && isAdminGeneral && <MatricePanel />}
      {tab === 'sante' && isAdminGeneral && <SantePanel />}
    </div>
  );
}
