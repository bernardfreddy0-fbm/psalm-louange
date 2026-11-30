import { useMemo, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from '@/components/ui/toast';
import { useAuth } from '@/contexts/AuthContext';
import {
  getDepartments, buildTree, createDepartment, updateDepartment, deleteDepartment,
  getDepartmentMembers, assignMember, removeMember, updateCapabilities, CAPABILITY_CATALOG,
  type Department, type DepartmentNode,
} from '@/lib/departments';
import { getMembers, type Member } from '@/lib/api';
import { Building2, ShieldCheck, UserCheck, Users, Plus, Trash2, Pencil, Loader2, X, Check, ChevronRight, ChevronDown, SlidersHorizontal } from 'lucide-react';

export default function DepartementsPage() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const isAdminGeneral = !!user?.is_admin_general;
  const adminIds = new Set(user?.admin_department_ids ?? []);
  const memberIds = new Set(user?.member_department_ids ?? []);

  const { data: departments = [], isLoading } = useQuery({
    queryKey: ['departments'],
    queryFn: getDepartments,
    staleTime: 5 * 60 * 1000,
  });

  const tree = useMemo(() => buildTree(departments as Department[]), [departments]);

  const [addUnder, setAddUnder] = useState<number | null | 'root'>(null);
  const [editId, setEditId] = useState<number | null>(null);
  const [expanded, setExpanded] = useState<number | null>(null);

  const invalidate = () => qc.invalidateQueries({ queryKey: ['departments'] });

  const createMut = useMutation({
    mutationFn: (b: { code: string; name: string; parent_id: number | null }) => createDepartment(b),
    onSuccess: () => { invalidate(); setAddUnder(null); toast.success('Département créé'); },
    onError: (e: Error) => toast.error('Erreur', e.message),
  });
  const updateMut = useMutation({
    mutationFn: (b: { id: number; name: string }) => updateDepartment(b.id, { name: b.name }),
    onSuccess: () => { invalidate(); setEditId(null); toast.success('Renommé'); },
    onError: (e: Error) => toast.error('Erreur', e.message),
  });
  const deleteMut = useMutation({
    mutationFn: (id: number) => deleteDepartment(id),
    onSuccess: () => { invalidate(); toast.success('Département supprimé'); },
    onError: (e: Error) => toast.error('Erreur', e.message),
  });

  if (!isAdminGeneral && adminIds.size === 0) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[50vh] text-center gap-4">
        <ShieldCheck size={40} className="text-muted-foreground" />
        <p className="text-lg font-semibold text-foreground">Accès réservé</p>
        <p className="text-sm text-muted-foreground">Cette page est réservée aux administrateurs.</p>
      </div>
    );
  }

  function DeptRow({ node, depth }: { node: DepartmentNode; depth: number }) {
    const isAdmin = isAdminGeneral || adminIds.has(node.id);
    const isMember = memberIds.has(node.id);
    return (
      <>
        <div
          className="flex items-center gap-2 py-2 border-b border-border/60"
          style={{ paddingLeft: `${depth * 20}px` }}
        >
          <Building2 size={15} className={depth === 0 ? 'text-primary' : 'text-muted-foreground'} />
          {editId === node.id ? (
            <InlineRename
              initial={node.name}
              saving={updateMut.isPending}
              onSave={(name) => updateMut.mutate({ id: node.id, name })}
              onCancel={() => setEditId(null)}
            />
          ) : (
            <span className={`text-sm ${depth === 0 ? 'font-semibold text-foreground' : 'text-foreground'}`}>
              {node.name}
            </span>
          )}
          <span className="text-[10px] font-mono text-muted-foreground/60 px-1.5 py-0.5 rounded bg-muted">{node.code}</span>

          {isAdmin && (
            <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full bg-primary/10 text-primary">
              <ShieldCheck size={10} /> Admin
            </span>
          )}
          {isMember && !isAdmin && (
            <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full bg-muted text-muted-foreground">
              <UserCheck size={10} /> Membre
            </span>
          )}

          {editId !== node.id && (
            <div className="ml-auto flex items-center gap-1">
              {isAdmin && (
                <button onClick={() => setExpanded(expanded === node.id ? null : node.id)} title="Gérer les membres"
                  className="flex items-center gap-1 px-1.5 py-1 rounded hover:bg-muted text-muted-foreground">
                  {expanded === node.id ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                  <Users size={13} />
                </button>
              )}
              {isAdminGeneral && (
                <>
                  <button onClick={() => setAddUnder(node.id)} title="Ajouter un sous-département"
                    className="p-1 rounded hover:bg-muted text-muted-foreground"><Plus size={13} /></button>
                  <button onClick={() => setEditId(node.id)} title="Renommer"
                    className="p-1 rounded hover:bg-muted text-muted-foreground"><Pencil size={13} /></button>
                  <button
                    onClick={() => { if (confirm(`Supprimer « ${node.name} » ?`)) deleteMut.mutate(node.id); }}
                    title="Supprimer"
                    className="p-1 rounded hover:bg-destructive/10 text-muted-foreground hover:text-destructive"><Trash2 size={13} /></button>
                </>
              )}
            </div>
          )}
        </div>

        {expanded === node.id && (
          <div style={{ paddingLeft: `${(depth + 1) * 20}px` }} className="py-2 border-b border-border/60 bg-muted/20 space-y-3">
            {isAdminGeneral && (
              <CapabilitiesEditor departmentId={node.id} current={node.admin_capabilities ?? []} />
            )}
            <MembersPanel departmentId={node.id} departmentName={node.name} />
          </div>
        )}

        {addUnder === node.id && (
          <div style={{ paddingLeft: `${(depth + 1) * 20}px` }} className="py-2 border-b border-border/60">
            <NewDeptForm
              saving={createMut.isPending}
              onCreate={(code, name) => createMut.mutate({ code, name, parent_id: node.id })}
              onCancel={() => setAddUnder(null)}
            />
          </div>
        )}

        {node.children.map(child => <DeptRow key={child.id} node={child} depth={depth + 1} />)}
      </>
    );
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-5">
        <div>
          <h1 className="text-base font-bold text-foreground flex items-center gap-2">
            <Building2 size={18} /> Départements & rôles
          </h1>
          <p className="text-xs text-muted-foreground">
            {isAdminGeneral
              ? 'Administrateur général — vous gérez toute la structure.'
              : `Vous administrez ${adminIds.size} département${adminIds.size > 1 ? 's' : ''}.`}
          </p>
        </div>
        {isAdminGeneral && (
          <button onClick={() => setAddUnder('root')}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-primary/40 bg-primary/10 text-primary text-xs font-medium">
            <Plus size={14} /> Département racine
          </button>
        )}
      </div>

      <div className="bg-card rounded-xl border border-border p-4">
        {isLoading ? (
          <div className="flex items-center justify-center py-12"><Loader2 className="animate-spin text-primary" /></div>
        ) : (
          <>
            {addUnder === 'root' && (
              <div className="py-2 border-b border-border/60">
                <NewDeptForm
                  saving={createMut.isPending}
                  onCreate={(code, name) => createMut.mutate({ code, name, parent_id: null })}
                  onCancel={() => setAddUnder(null)}
                />
              </div>
            )}
            {tree.map(node => <DeptRow key={node.id} node={node} depth={0} />)}
          </>
        )}
      </div>
    </div>
  );
}

function CapabilitiesEditor({ departmentId, current }: { departmentId: number; current: string[] }) {
  const qc = useQueryClient();
  const [caps, setCaps] = useState<string[]>(current);
  const [savingKey, setSavingKey] = useState<string | null>(null);

  const mut = useMutation({
    mutationFn: (next: string[]) => updateCapabilities(departmentId, next),
    onSuccess: (res) => {
      setCaps(res.capabilities);
      qc.invalidateQueries({ queryKey: ['departments'] });
    },
    onError: (e: Error) => { setCaps(current); toast.error('Erreur', e.message); },
    onSettled: () => setSavingKey(null),
  });

  const toggle = (key: string) => {
    const next = caps.includes(key) ? caps.filter(k => k !== key) : [...caps, key];
    setCaps(next);
    setSavingKey(key);
    mut.mutate(next);
  };

  return (
    <div className="bg-card border border-border rounded-lg p-3">
      <div className="flex items-center gap-1.5 mb-2 text-xs font-semibold text-foreground">
        <SlidersHorizontal size={13} className="text-primary" />
        Capacités des admins de ce département
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
        {CAPABILITY_CATALOG.map(cap => {
          const on = caps.includes(cap.key);
          return (
            <button
              key={cap.key}
              onClick={() => toggle(cap.key)}
              disabled={mut.isPending && savingKey === cap.key}
              className={`flex items-center gap-1.5 px-2 py-1.5 rounded-md border text-[11px] text-left transition-colors ${
                on ? 'border-primary/40 bg-primary/10 text-primary' : 'border-border bg-background text-muted-foreground hover:bg-muted'
              }`}
            >
              <span className={`w-3.5 h-3.5 rounded border flex items-center justify-center shrink-0 ${on ? 'bg-primary border-primary text-primary-foreground' : 'border-border'}`}>
                {mut.isPending && savingKey === cap.key ? <Loader2 size={9} className="animate-spin" /> : on && <Check size={9} />}
              </span>
              {cap.label}
            </button>
          );
        })}
      </div>
      <p className="text-[10px] text-muted-foreground mt-2">Chants et configuration restent réservés à l'administrateur général.</p>
    </div>
  );
}

function MembersPanel({ departmentId, departmentName }: { departmentId: number; departmentName: string }) {
  const qc = useQueryClient();
  const [adding, setAdding] = useState(false);
  const [search, setSearch] = useState('');

  const { data: members = [], isLoading } = useQuery({
    queryKey: ['department-members', departmentId],
    queryFn: () => getDepartmentMembers(departmentId),
  });
  const { data: allMembers = [] } = useQuery({
    queryKey: ['members'],
    queryFn: getMembers,
    enabled: adding,
    staleTime: 5 * 60 * 1000,
  });

  const invalidate = () => qc.invalidateQueries({ queryKey: ['department-members', departmentId] });
  const assignMut = useMutation({
    mutationFn: (v: { userId: string; level: 'membre' | 'admin' }) => assignMember(departmentId, v.userId, v.level),
    onSuccess: () => { invalidate(); toast.success('Membre ajouté'); },
    onError: (e: Error) => toast.error('Erreur', e.message),
  });
  const removeMut = useMutation({
    mutationFn: (userId: string) => removeMember(departmentId, userId),
    onSuccess: () => { invalidate(); toast.success('Retiré'); },
    onError: (e: Error) => toast.error('Erreur', e.message),
  });

  const assignedIds = new Set(members.map(m => m.user_id));
  const q = search.trim().toLowerCase();
  const candidates = (allMembers as Member[])
    .filter(m => !assignedIds.has(m.id) && m.is_active !== false)
    .filter(m => !q || `${m.first_name} ${m.last_name}`.toLowerCase().includes(q))
    .slice(0, 8);

  return (
    <div className="space-y-2">
      {isLoading ? (
        <div className="flex items-center gap-2 text-xs text-muted-foreground"><Loader2 size={13} className="animate-spin" /> Chargement…</div>
      ) : members.length === 0 ? (
        <p className="text-xs text-muted-foreground italic">Aucun membre rattaché à « {departmentName} ».</p>
      ) : (
        <div className="flex flex-wrap gap-1.5">
          {members.map(m => (
            <span key={m.user_id} className="inline-flex items-center gap-1.5 text-xs pl-2 pr-1 py-1 rounded-full bg-card border border-border">
              <span className="text-foreground">{m.first_name} {m.last_name}</span>
              <span className={`text-[9px] px-1.5 py-0.5 rounded-full ${m.level === 'admin' ? 'bg-primary/10 text-primary' : 'bg-muted text-muted-foreground'}`}>
                {m.level === 'admin' ? 'Admin' : 'Membre'}
              </span>
              <button onClick={() => removeMut.mutate(m.user_id)} title="Retirer"
                className="p-0.5 rounded hover:text-destructive text-muted-foreground"><X size={12} /></button>
            </span>
          ))}
        </div>
      )}

      {adding ? (
        <div className="bg-card border border-border rounded-lg p-2 space-y-1.5">
          <input autoFocus value={search} onChange={e => setSearch(e.target.value)} placeholder="Rechercher un membre…"
            className="w-full px-2 py-1 rounded border border-input bg-background text-sm" />
          <div className="max-h-48 overflow-y-auto divide-y divide-border/60">
            {candidates.length === 0 && <p className="text-xs text-muted-foreground py-2 px-1">Aucun membre disponible.</p>}
            {candidates.map(m => (
              <div key={m.id} className="flex items-center gap-2 py-1.5 px-1">
                <span className="text-sm text-foreground flex-1">{m.first_name} {m.last_name}</span>
                <button disabled={assignMut.isPending} onClick={() => assignMut.mutate({ userId: m.id, level: 'membre' })}
                  className="text-[11px] px-2 py-0.5 rounded border border-border hover:bg-muted">+ Membre</button>
                <button disabled={assignMut.isPending} onClick={() => assignMut.mutate({ userId: m.id, level: 'admin' })}
                  className="text-[11px] px-2 py-0.5 rounded border border-primary/40 bg-primary/10 text-primary">+ Admin</button>
              </div>
            ))}
          </div>
          <button onClick={() => { setAdding(false); setSearch(''); }} className="text-xs text-muted-foreground hover:text-foreground">Fermer</button>
        </div>
      ) : (
        <button onClick={() => setAdding(true)}
          className="inline-flex items-center gap-1 text-xs px-2 py-1 rounded-md border border-border hover:bg-muted text-muted-foreground">
          <Plus size={12} /> Ajouter un membre
        </button>
      )}
    </div>
  );
}

function InlineRename({ initial, saving, onSave, onCancel }: {
  initial: string; saving: boolean; onSave: (n: string) => void; onCancel: () => void;
}) {
  const [v, setV] = useState(initial);
  return (
    <span className="flex items-center gap-1.5">
      <input autoFocus value={v} onChange={e => setV(e.target.value)}
        onKeyDown={e => { if (e.key === 'Enter' && v.trim()) onSave(v.trim()); if (e.key === 'Escape') onCancel(); }}
        className="px-2 py-1 rounded border border-input bg-background text-sm" />
      <button disabled={saving || !v.trim()} onClick={() => onSave(v.trim())}
        className="p-1 rounded text-primary hover:bg-primary/10">{saving ? <Loader2 size={13} className="animate-spin" /> : <Check size={14} />}</button>
      <button onClick={onCancel} className="p-1 rounded text-muted-foreground hover:bg-muted"><X size={14} /></button>
    </span>
  );
}

function NewDeptForm({ saving, onCreate, onCancel }: {
  saving: boolean; onCreate: (code: string, name: string) => void; onCancel: () => void;
}) {
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const valid = name.trim() && code.trim();
  return (
    <div className="flex flex-wrap items-center gap-2">
      <input autoFocus value={name} onChange={e => setName(e.target.value)} placeholder="Nom du département"
        className="px-2 py-1 rounded border border-input bg-background text-sm flex-1 min-w-[160px]" />
      <input value={code} onChange={e => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, ''))} placeholder="CODE"
        className="px-2 py-1 rounded border border-input bg-background text-sm w-28 font-mono" />
      <button disabled={saving || !valid} onClick={() => onCreate(code.trim(), name.trim())}
        className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-primary text-primary-foreground text-xs disabled:opacity-50">
        {saving ? <Loader2 size={12} className="animate-spin" /> : <Check size={12} />} Créer
      </button>
      <button onClick={onCancel} className="p-1 rounded text-muted-foreground hover:bg-muted"><X size={14} /></button>
    </div>
  );
}
