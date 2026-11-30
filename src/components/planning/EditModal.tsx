import { useState, useMemo } from 'react';
import { assignSunday, getAbsentMemberIds, type AbsenceWithMember } from '@/lib/api';
import { X, AlertCircle, Check, Loader2, Plus, Search, Moon } from 'lucide-react';
import {
  type EditState,
  type MemberOption,
  POLE_KEYS,
  POLE_LABEL,
  POLE_ROLES,
  fmtDateLong,
  getInitials,
  type PoleKey,
} from './planningTypes';

// ── MemberPill ────────────────────────────────────────────────────────────────
// Pastille « tap pour basculer » : remplace les anciens <select>.
// state: 'on' = assigné · 'off' = disponible · 'absent' = indisponible ce dimanche

function MemberPill({
  name,
  state,
  onClick,
}: {
  name: string;
  state: 'on' | 'off' | 'absent';
  onClick?: () => void;
}) {
  const initials = getInitials(name);
  const base =
    'inline-flex items-center gap-1.5 pl-1 pr-2.5 py-1 rounded-full text-xs border transition-colors touch-manipulation';

  if (state === 'absent') {
    return (
      <span
        className={`${base} border-amber-300 bg-amber-50 text-amber-700 dark:border-amber-700/50 dark:bg-amber-900/20 dark:text-amber-400 opacity-70 cursor-not-allowed`}
        title="Absent ce dimanche"
      >
        <span className="w-5 h-5 rounded-full bg-amber-200 text-amber-800 dark:bg-amber-800/40 dark:text-amber-300 flex items-center justify-center text-[11px] font-semibold">
          {initials}
        </span>
        <span className="line-through">{name}</span>
        <Moon size={11} />
      </span>
    );
  }

  const on = state === 'on';
  return (
    <button
      type="button"
      onClick={onClick}
      className={`${base} ${
        on
          ? 'border-primary/40 bg-primary/10 text-primary'
          : 'border-border bg-background text-foreground hover:border-primary/40 hover:bg-muted active:scale-95'
      }`}
    >
      <span
        className={`w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-semibold ${
          on ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground'
        }`}
      >
        {initials}
      </span>
      {name}
      {on ? <Check size={12} /> : <Plus size={12} className="text-muted-foreground" />}
    </button>
  );
}

// ── EditModal ─────────────────────────────────────────────────────────────────

interface EditModalProps {
  edit: EditState;
  members: MemberOption[];
  absences: AbsenceWithMember[];
  onClose: () => void;
  onSaved: () => void;
}

export function EditModal({ edit, members, absences, onClose, onSaved }: EditModalProps) {
  const [state, setState] = useState<EditState>(edit);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  // IDs des membres absents ce dimanche
  const absentIds = useMemo(() => getAbsentMemberIds(absences, state.date), [absences, state.date]);

  // Filtre texte appliqué aux listes de membres
  const q = search.trim().toLowerCase();
  const matchesName = (m: MemberOption) =>
    !q || `${m.first_name} ${m.last_name}`.toLowerCase().includes(q);

  const dirigeants = members.filter(m =>
    ['responsable_louange','conducteur_louange','dirigeant','pasteur'].some(r =>
      m.role.split(',').map((x: string) => x.trim()).includes(r)
    )
  );

  function addToPole(pole: string, memberId: string) {
    if (!memberId || state.poles[pole]?.includes(memberId)) return;
    const alreadyInOtherPole = Object.entries(state.poles).some(([p, ids]) => p !== pole && ids.includes(memberId));
    if (alreadyInOtherPole) {
      setError(`Ce membre est déjà assigné à un autre pôle pour ce dimanche.`);
      return;
    }
    setError(null);
    setState(s => ({ ...s, poles: { ...s.poles, [pole]: [...(s.poles[pole] ?? []), memberId] } }));
  }

  function removeFromPole(pole: string, memberId: string) {
    setState(s => ({ ...s, poles: { ...s.poles, [pole]: (s.poles[pole] ?? []).filter((id: string) => id !== memberId) } }));
  }

  async function handleSave() {
    setSaving(true); setError(null);
    try {
      await assignSunday(state.sundayId, {
        dirigeant_id: state.dirigeant_id || null,
        note: state.note || null,
        poles: state.poles,
      });
      onSaved();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-start justify-center p-4 overflow-y-auto" onClick={onClose}>
      <div
        className="bg-card rounded-xl border border-border w-full max-w-2xl my-8 shadow-xl"
        onClick={(e: React.MouseEvent) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-border">
          <h2 className="font-semibold text-foreground flex items-center gap-2">
            {fmtDateLong(state.date)}
          </h2>
          <button onClick={onClose} aria-label="Fermer" className="flex h-9 w-9 items-center justify-center rounded-md hover:bg-muted text-muted-foreground">
            <X size={18} />
          </button>
        </div>

        <div className="px-6 py-5 space-y-5">
          {/* Barre de recherche — filtre toutes les listes */}
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
            <input
              value={search}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => setSearch(e.target.value)}
              placeholder="Filtrer un nom dans les listes…"
              className="w-full pl-8 pr-3 py-2 rounded-lg border border-input bg-background text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>

          {/* Légende */}
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
            <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-primary" />Assigné — tap pour retirer</span>
            <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full border border-border" />Disponible — tap pour ajouter</span>
            <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-amber-300" />Absent ce dimanche</span>
          </div>

          {/* Dirigeant */}
          <div>
            <label className="block text-sm font-medium text-foreground mb-1.5">Dirigeant</label>
            <div className="flex flex-wrap gap-1.5">
              {dirigeants.filter(m => matchesName(m) || m.id === state.dirigeant_id).map((m: MemberOption) => {
                const selected = state.dirigeant_id === m.id;
                return (
                  <MemberPill
                    key={m.id}
                    name={`${m.first_name} ${m.last_name}`}
                    state={selected ? 'on' : 'off'}
                    onClick={() => setState(s => ({ ...s, dirigeant_id: selected ? '' : m.id }))}
                  />
                );
              })}
              {dirigeants.filter(m => matchesName(m) || m.id === state.dirigeant_id).length === 0 && (
                <span className="text-xs text-muted-foreground italic">
                  {q ? 'Aucun dirigeant ne correspond' : 'Aucun dirigeant disponible'}
                </span>
              )}
            </div>
          </div>

          {/* Poles */}
          {POLE_KEYS.map((pole: PoleKey) => {
            const assigned = state.poles[pole] ?? [];
            const poleRoles = POLE_ROLES[pole] ?? [];
            const polePool = poleRoles.length > 0
              ? members.filter((m: MemberOption) =>
                  m.role.split(',').map((r: string) => r.trim()).some(r => poleRoles.includes(r))
                )
              : members;
            // Membres assignés (toujours affichés, même si la recherche ne matche pas)
            const assignedMembers = assigned
              .map((id: string) => polePool.find(m => m.id === id) ?? members.find(m => m.id === id))
              .filter((m): m is MemberOption => !!m);
            // Non-assignés filtrés par la recherche, séparés disponibles / absents
            const notAssigned = polePool.filter((m: MemberOption) => !assigned.includes(m.id) && matchesName(m));
            const disponibles = notAssigned.filter((m: MemberOption) => !absentIds.has(m.id));
            const absentsPool = notAssigned.filter((m: MemberOption) => absentIds.has(m.id));
            const isEmpty = assignedMembers.length === 0 && disponibles.length === 0 && absentsPool.length === 0;

            return (
              <div key={pole}>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-[11px] font-semibold text-primary ">
                    {POLE_LABEL[pole]}
                  </label>
                  {assigned.length > 0 && (
                    <span className="text-[11px] text-muted-foreground">
                      {assigned.length} assigné{assigned.length > 1 ? 's' : ''}
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {assignedMembers.map((m: MemberOption) => (
                    <MemberPill
                      key={m.id}
                      name={`${m.first_name} ${m.last_name}`}
                      state="on"
                      onClick={() => removeFromPole(pole, m.id)}
                    />
                  ))}
                  {disponibles.map((m: MemberOption) => (
                    <MemberPill
                      key={m.id}
                      name={`${m.first_name} ${m.last_name}`}
                      state="off"
                      onClick={() => addToPole(pole, m.id)}
                    />
                  ))}
                  {absentsPool.map((m: MemberOption) => (
                    <MemberPill key={m.id} name={`${m.first_name} ${m.last_name}`} state="absent" />
                  ))}
                  {isEmpty && (
                    <span className="text-xs text-muted-foreground italic">
                      {q ? 'Aucun membre ne correspond' : 'Aucun membre pour ce pôle'}
                    </span>
                  )}
                </div>
                {absentsPool.length > 0 && (
                  <p className="text-[11px] text-amber-600 mt-1">
                    {absentsPool.length} membre{absentsPool.length > 1 ? 's' : ''} absent{absentsPool.length > 1 ? 's' : ''} ce dimanche
                  </p>
                )}
              </div>
            );
          })}

          {/* Note */}
          <div>
            <label className="block text-sm font-medium text-foreground mb-1">Note</label>
            <textarea
              rows={2}
              value={state.note}
              onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => setState(s => ({ ...s, note: e.target.value }))}
              placeholder="Note interne..."
              className="w-full bg-background border border-input rounded-md px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring resize-none"
            />
          </div>

          {error && (
            <div className="flex items-center gap-2 text-sm text-destructive bg-destructive/10 px-3 py-2 rounded-lg">
              <AlertCircle size={14} />{error}
            </div>
          )}
        </div>

        <div className="px-6 py-4 border-t border-border flex justify-end gap-3">
          <button onClick={onClose} className="px-4 py-2 text-sm font-medium text-muted-foreground hover:text-foreground hover:bg-muted rounded-md transition-colors">
            Annuler
          </button>
          <button
            onClick={handleSave}
            disabled={saving}
            className="flex items-center gap-2 px-4 py-2 text-sm font-medium bg-primary text-primary-foreground rounded-md hover:opacity-90 disabled:opacity-60 transition-opacity"
          >
            {saving ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
            Sauvegarder
          </button>
        </div>
      </div>
    </div>
  );
}
