import { useState, useMemo, useEffect, useCallback } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from '@/components/ui/toast';
import {
  getAllAbsences, createAbsence, updateAbsence, deleteAbsence, deleteAbsenceGroup,
  getAbsenceConflicts, getMembersForPlanning,
  type AbsenceWithMember, type Member,
} from '@/lib/api';
import { getDepartments } from '@/lib/departments';
import {
  ChevronLeft, ChevronRight, Plus, X, AlertTriangle, CalendarOff, Trash2, Pencil,
  CalendarDays, List, LayoutGrid, Download, Filter, Palmtree, Thermometer, Plane,
  GraduationCap, HeartHandshake, CircleSlash, Info,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { ABSENCE_TYPES, absenceType } from '@/lib/absenceTypes';
import { halfDayCount, formatDuration, absencesOverlap, dayOrdinal, type Moment } from '@/lib/absenceModel';
import {
  expandRecurrence, describeRecurrence, defaultUntil,
  type Period, type RecurrenceFreq, type RecurrenceRule, type MonthlyMode, type WeekdayPosition,
} from '@/lib/absenceRecurrence';
import { findConflicts, type Conflict } from '@/lib/absenceConflict';
import { buildIcs } from '@/lib/absenceIcs';

// ── Constantes ──────────────────────────────────────────────────────────────
const DAY_W = 36, ROW_H = 54, HEAD_H = 54, LEFT_W = 156;
const WEEKDAYS_FR = ['Di', 'Lu', 'Ma', 'Me', 'Je', 'Ve', 'Sa'];
const MONTHS_FR = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'];
const MONTHS_ABBR = ['Jan', 'Fév', 'Mar', 'Avr', 'Mai', 'Juin', 'Juil', 'Aoû', 'Sep', 'Oct', 'Nov', 'Déc'];

const TYPE_ICON: Record<string, typeof Palmtree> = {
  Palmtree, Thermometer, Plane, GraduationCap, HeartHandshake, CircleSlash, CalendarOff,
};

// Couleur d'avatar par membre (les BARRES, elles, sont colorées par TYPE d'absence).
const AVATAR_PALETTE = ['#2563eb', '#059669', '#7c3aed', '#d97706', '#dc2626', '#0891b2', '#ea580c', '#db2777'];
function memberColor(userId: string) {
  let h = 0;
  for (let i = 0; i < userId.length; i++) h = userId.charCodeAt(i) + ((h << 5) - h);
  return AVATAR_PALETTE[Math.abs(h) % AVATAR_PALETTE.length];
}

interface DayInfo { date: string; day: number; weekday: number; isSunday: boolean; isSaturday: boolean; isToday: boolean; }
function getDaysInMonth(year: number, month: number): DayInfo[] {
  const today = new Date().toISOString().slice(0, 10);
  const count = new Date(year, month + 1, 0).getDate();
  return Array.from({ length: count }, (_, i) => {
    const d = i + 1;
    const date = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const wd = new Date(date + 'T00:00:00').getDay();
    return { date, day: d, weekday: wd, isSunday: wd === 0, isSaturday: wd === 6, isToday: date === today };
  });
}
function getInitials(f: string, l: string) { return `${f?.[0] ?? ''}${l?.[0] ?? ''}`.toUpperCase(); }
function fmtShort(d: string) { return new Date(d + 'T00:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }); }

const inputCls = 'w-full border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring bg-background text-foreground';

// ── Sélecteur de type coloré ─────────────────────────────────────────────────
function TypePicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {ABSENCE_TYPES.map(t => {
        const Icon = TYPE_ICON[t.icon] ?? CalendarOff;
        const active = value === t.slug;
        return (
          <button
            key={t.slug} type="button" onClick={() => onChange(t.slug)}
            className={cn('flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors',
              active ? 'text-white' : 'border-border text-foreground hover:bg-muted')}
            style={active ? { backgroundColor: t.accent, borderColor: t.accent } : undefined}
          >
            <Icon size={13} /> {t.label}
          </button>
        );
      })}
    </div>
  );
}

// ── Éditeur de récurrence ─────────────────────────────────────────────────────
// Reprend le modèle des calendriers grand public : fréquence + intervalle + mode
// mensuel + date limite, et surtout une phrase récapitulative — un empilement de
// sélecteurs ne se relit pas, la phrase confirme ce qui a été réellement configuré.

const JOURS_COURTS = ['D', 'L', 'M', 'M', 'J', 'V', 'S'];
const JOURS_LONGS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const RANGS: { value: WeekdayPosition; label: string }[] = [
  { value: 1, label: 'Premier' }, { value: 2, label: 'Deuxième' }, { value: 3, label: 'Troisième' },
  { value: 4, label: 'Quatrième' }, { value: -1, label: 'Dernier' },
];
const UNITE_INTERVALLE: Record<string, string> = {
  daily: 'jour(s)', weekly: 'semaine(s)', monthly: 'mois', yearly: 'an(s)',
};

function RecurrenceEditor({ base, rule, onChange }: {
  base: Period | null;
  rule: RecurrenceRule;
  onChange: (r: RecurrenceRule) => void;
}) {
  const set = (patch: Partial<RecurrenceRule>) => onChange({ ...rule, ...patch });
  const jourDeBase = base?.date_start ? new Date(base.date_start + 'T00:00:00Z').getUTCDay() : 0;
  const quantiemeBase = base?.date_start ? Number(base.date_start.slice(8, 10)) : 1;
  const mode: MonthlyMode = rule.monthlyMode ?? 'dayOfMonth';

  // Choisir une fréquence pré-remplit la date limite (« Par défaut (12 mois) »),
  // pour qu'une récurrence ne reste jamais sans borne.
  function setFreq(freq: RecurrenceFreq) {
    if (freq === 'none') { onChange({ freq: 'none' }); return; }
    set({
      freq,
      until: rule.until || (base?.date_start ? defaultUntil(base.date_start) : ''),
      interval: rule.interval ?? 1,
    });
  }

  return (
    <div className="rounded-lg border border-border p-2.5 space-y-2.5">
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="block text-[10px] text-muted-foreground mb-1">Fréquence</label>
          <select value={rule.freq} onChange={e => setFreq(e.target.value as RecurrenceFreq)} className={inputCls}>
            <option value="none">Jamais</option>
            <option value="daily">Tous les jours</option>
            <option value="weekly">Toutes les semaines</option>
            <option value="monthly">Tous les mois</option>
            <option value="yearly">Tous les ans</option>
          </select>
        </div>
        {rule.freq !== 'none' && (
          <div>
            <label className="block text-[10px] text-muted-foreground mb-1">
              Intervalle — tous les … {UNITE_INTERVALLE[rule.freq]}
            </label>
            <input type="number" min={1} max={99} value={rule.interval ?? 1}
              onChange={e => set({ interval: Math.max(1, Number(e.target.value) || 1) })} className={inputCls} />
          </div>
        )}
      </div>

      {/* Hebdomadaire : quels jours ? */}
      {rule.freq === 'weekly' && (
        <div>
          <label className="block text-[10px] text-muted-foreground mb-1">Les</label>
          <div className="flex gap-1">
            {JOURS_COURTS.map((lettre, j) => {
              const choisis = rule.weekdays?.length ? rule.weekdays : [jourDeBase];
              const actif = choisis.includes(j);
              return (
                <button key={j} type="button" title={JOURS_LONGS[j]}
                  onClick={() => {
                    const suivant = actif ? choisis.filter(x => x !== j) : [...choisis, j];
                    set({ weekdays: suivant.length ? suivant : [jourDeBase] });
                  }}
                  className={cn('w-8 h-8 rounded-full text-xs font-semibold border transition-colors',
                    actif ? 'bg-primary text-primary-foreground border-primary' : 'border-border text-muted-foreground hover:bg-muted')}>
                  {lettre}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Mensuel : même quantième, ou même rang de semaine */}
      {rule.freq === 'monthly' && (
        <div className="space-y-1.5">
          <label className="block text-[10px] text-muted-foreground">Répéter le jour</label>
          <label className="flex items-center gap-2 text-xs text-foreground cursor-pointer">
            <input type="radio" checked={mode === 'dayOfMonth'} onChange={() => set({ monthlyMode: 'dayOfMonth' })} />
            Même jour chaque mois <span className="text-muted-foreground">(le {quantiemeBase})</span>
          </label>
          <label className="flex items-center gap-2 text-xs text-foreground cursor-pointer">
            <input type="radio" checked={mode === 'weekdayOfMonth'} onChange={() => set({ monthlyMode: 'weekdayOfMonth', weekdayPosition: rule.weekdayPosition ?? 1, weekday: rule.weekday ?? jourDeBase })} />
            Même semaine chaque mois
          </label>
          {mode === 'weekdayOfMonth' && (
            <div className="grid grid-cols-2 gap-2 pl-6">
              <select value={String(rule.weekdayPosition ?? 1)}
                onChange={e => set({ weekdayPosition: Number(e.target.value) as WeekdayPosition })} className={inputCls}>
                {RANGS.map(r => <option key={r.value} value={r.value}>{r.label}</option>)}
              </select>
              <select value={String(rule.weekday ?? jourDeBase)}
                onChange={e => set({ weekday: Number(e.target.value) })} className={inputCls}>
                {JOURS_LONGS.map((j, i) => <option key={i} value={i}>{j}</option>)}
              </select>
            </div>
          )}
        </div>
      )}

      {rule.freq !== 'none' && (
        <div>
          <label className="block text-[10px] text-muted-foreground mb-1">Jusqu'à</label>
          <input type="date" value={rule.until ?? ''} min={base?.date_start}
            onChange={e => set({ until: e.target.value })} className={inputCls} />
        </div>
      )}

      {/* Phrase récapitulative */}
      {rule.freq !== 'none' && base && (
        <p className="text-xs text-primary font-medium">{describeRecurrence(base, rule)}</p>
      )}
    </div>
  );
}

// ── Formulaire (déclaration + édition) ────────────────────────────────────────
interface EditTarget { id: string; user_id: string; type: string; reason: string; date_start: string; date_end: string; start_moment: string; end_moment: string; }

function AbsenceForm({
  members, existing, editing, onClose, onSaved,
}: {
  members: Member[];
  existing: AbsenceWithMember[];
  editing: EditTarget | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const isEdit = !!editing;
  const [memberId, setMemberId] = useState(editing?.user_id ?? '');
  const [type, setType] = useState(editing?.type ?? 'vacances');
  const [reason, setReason] = useState(editing?.reason ?? '');
  const [periods, setPeriods] = useState<Period[]>([
    editing
      ? { date_start: editing.date_start, date_end: editing.date_end, start_moment: editing.start_moment as Moment, end_moment: editing.end_moment as Moment }
      : { date_start: '', date_end: '', start_moment: 'am', end_moment: 'pm' },
  ]);
  const [rule, setRule] = useState<RecurrenceRule>({ freq: 'none' });
  const [error, setError] = useState('');
  const [conflicts, setConflicts] = useState<Conflict[]>([]);

  const sorted = useMemo(() => {
    const uniq = [...new Map(members.map(m => [String(m.id), m])).values()];
    return uniq.sort((a, b) => `${a.first_name} ${a.last_name}`.localeCompare(`${b.first_name} ${b.last_name}`));
  }, [members]);

  // Périodes concrètes = périodes saisies, chacune éventuellement dépliée par la récurrence.
  const expanded = useMemo<Period[]>(() => {
    const valid = periods.filter(p => p.date_start && p.date_end && p.date_end >= p.date_start);
    if (rule.freq === 'none') return valid;
    return valid.flatMap(p => expandRecurrence(p, rule));
  }, [periods, rule]);

  // Chevauchement avec les absences existantes du membre (hors celle qu'on édite).
  const overlap = useMemo(() => {
    if (!memberId) return false;
    const others = existing.filter(a => String(a.user_id) === memberId && a.id !== editing?.id);
    return expanded.some(p => others.some(o => absencesOverlap(p, o)));
  }, [memberId, existing, expanded, editing]);

  // Sans membre ni période, aucun conflit à montrer — dérivé, plutôt que vidé dans
  // l'effet (react-hooks/set-state-in-effect).
  const conflitsAffiches = memberId && expanded.length > 0 ? conflicts : [];

  // Conflits culte : on interroge le serveur sur l'enveloppe [min..max], puis on
  // attribue précisément aux périodes (une plage large peut couvrir des dimanches
  // situés dans les « trous » entre deux périodes).
  useEffect(() => {
    // Rien à interroger : l'affichage les masque déjà (`conflitsAffiches`).
    if (!memberId || expanded.length === 0) return;
    const min = expanded.reduce((m, p) => p.date_start < m ? p.date_start : m, expanded[0].date_start);
    const max = expanded.reduce((m, p) => p.date_end > m ? p.date_end : m, expanded[0].date_end);
    let alive = true;
    const t = setTimeout(() => {
      getAbsenceConflicts({ user_id: memberId, date_start: min, date_end: max })
        .then(sundays => { if (alive) setConflicts(findConflicts(expanded, sundays)); })
        .catch(() => { if (alive) setConflicts([]); });
    }, 350);
    return () => { alive = false; clearTimeout(t); };
  }, [memberId, expanded]);

  const setPeriod = (i: number, patch: Partial<Period>) =>
    setPeriods(ps => ps.map((p, j) => j === i ? { ...p, ...patch } : p));
  const addPeriod = () => setPeriods(ps => [...ps, { date_start: '', date_end: '', start_moment: 'am', end_moment: 'pm' }]);
  const removePeriod = (i: number) => setPeriods(ps => ps.filter((_, j) => j !== i));

  const createMut = useMutation({ mutationFn: createAbsence, onSuccess: onSaved, onError: (e: Error) => setError(e.message) });
  const updateMut = useMutation({
    mutationFn: (v: { id: string; patch: Parameters<typeof updateAbsence>[1] }) => updateAbsence(v.id, v.patch),
    onSuccess: onSaved, onError: (e: Error) => setError(e.message),
  });

  function submit(ev: React.FormEvent) {
    ev.preventDefault();
    setError('');
    if (!memberId) { setError('Sélectionnez un membre'); return; }
    if (expanded.length === 0) { setError('Renseignez au moins une période valide'); return; }
    // Plus de contrôle sur la date limite : elle est pré-remplie à 12 mois et
    // `expandRecurrence` retombe sur ce même défaut si elle venait à manquer.

    if (isEdit && editing) {
      const p = expanded[0];
      updateMut.mutate({ id: editing.id, patch: {
        type, reason: reason || '', date_start: p.date_start, date_end: p.date_end,
        start_moment: p.start_moment, end_moment: p.end_moment,
      } });
    } else {
      createMut.mutate({
        user_id: memberId, type, reason: reason || undefined,
        periods: expanded.map(p => ({ date_start: p.date_start, date_end: p.date_end, start_moment: p.start_moment, end_moment: p.end_moment })),
      });
    }
  }

  const pending = createMut.isPending || updateMut.isPending;
  const totalHalfDays = expanded.reduce((s, p) => s + halfDayCount(p), 0);

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-card rounded-2xl border border-border w-full max-w-lg shadow-2xl max-h-[90vh] flex flex-col" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between px-6 py-4 border-b border-border shrink-0">
          <h3 className="font-bold text-foreground">{isEdit ? 'Modifier l\'absence' : 'Déclarer une absence'}</h3>
          <button onClick={onClose} className="p-1 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted"><X size={17} /></button>
        </div>

        <form onSubmit={submit} className="p-6 space-y-4 overflow-y-auto">
          {/* Membre */}
          <div>
            <label className="block text-xs font-semibold text-muted-foreground mb-1.5">Membre</label>
            <select value={memberId} onChange={e => setMemberId(e.target.value)} className={inputCls} disabled={isEdit} required>
              <option value="">Sélectionner un membre…</option>
              {sorted.map(m => <option key={m.id} value={m.id}>{m.first_name} {m.last_name}</option>)}
            </select>
          </div>

          {/* Type */}
          <div>
            <label className="block text-xs font-semibold text-muted-foreground mb-1.5">Type</label>
            <TypePicker value={type} onChange={setType} />
          </div>

          {/* Périodes */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-semibold text-muted-foreground">{isEdit ? 'Période' : 'Période(s)'}</label>
              {!isEdit && (
                <button type="button" onClick={addPeriod} className="text-xs text-primary hover:underline flex items-center gap-1">
                  <Plus size={12} /> Ajouter une période
                </button>
              )}
            </div>
            <div className="space-y-2">
              {periods.map((p, i) => (
                <div key={i} className="rounded-lg border border-border p-2.5 space-y-2">
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <span className="block text-[10px] text-muted-foreground mb-1">Du</span>
                      <input type="date" value={p.date_start} onChange={e => setPeriod(i, { date_start: e.target.value })} className={inputCls} required />
                      <div className="flex gap-1 mt-1">
                        {(['am', 'pm'] as Moment[]).map(m => (
                          <button key={m} type="button" onClick={() => setPeriod(i, { start_moment: m })}
                            className={cn('flex-1 rounded px-1 py-0.5 text-[10px] font-medium border', p.start_moment === m ? 'bg-primary text-primary-foreground border-primary' : 'border-border text-muted-foreground')}>
                            {m === 'am' ? 'Matin' : 'Après-m.'}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div>
                      <span className="block text-[10px] text-muted-foreground mb-1">Au</span>
                      <input type="date" value={p.date_end} min={p.date_start} onChange={e => setPeriod(i, { date_end: e.target.value })} className={inputCls} required />
                      <div className="flex gap-1 mt-1">
                        {(['am', 'pm'] as Moment[]).map(m => (
                          <button key={m} type="button" onClick={() => setPeriod(i, { end_moment: m })}
                            className={cn('flex-1 rounded px-1 py-0.5 text-[10px] font-medium border', p.end_moment === m ? 'bg-primary text-primary-foreground border-primary' : 'border-border text-muted-foreground')}>
                            {m === 'am' ? 'Matin' : 'Après-m.'}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                  {periods.length > 1 && (
                    <button type="button" onClick={() => removePeriod(i)} className="text-[10px] text-destructive hover:underline flex items-center gap-1">
                      <Trash2 size={11} /> Retirer
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Récurrence — masquée en édition (on édite UNE occurrence, pas la série) */}
          {!isEdit && (
            <div>
              <label className="block text-xs font-semibold text-muted-foreground mb-1.5">Répétition</label>
              <RecurrenceEditor base={periods[0]?.date_start ? periods[0] : null} rule={rule} onChange={setRule} />
            </div>
          )}

          {/* Raison */}
          <div>
            <label className="block text-xs font-semibold text-muted-foreground mb-1.5">Note <span className="font-normal opacity-60">(optionnel)</span></label>
            <input type="text" value={reason} onChange={e => setReason(e.target.value)} placeholder="Précision…" className={inputCls} />
          </div>

          {/* Récapitulatif */}
          {expanded.length > 0 && (
            <p className="text-xs text-muted-foreground">
              {expanded.length > 1 ? `${expanded.length} périodes · ` : ''}{(totalHalfDays / 2).toString().replace('.', ',')} jour(s) au total
            </p>
          )}

          {/* Chevauchement */}
          {overlap && (
            <div className="flex items-start gap-2 text-xs text-amber-600 bg-amber-500/10 px-3 py-2 rounded-lg">
              <AlertTriangle size={13} className="mt-0.5 shrink-0" />
              <span>Ce membre a déjà une absence qui chevauche cette période.</span>
            </div>
          )}

          {/* Conflits culte */}
          {conflitsAffiches.length > 0 && (
            <div className={cn('rounded-lg px-3 py-2.5 text-xs space-y-1.5',
              conflitsAffiches.some(c => c.serving) ? 'bg-destructive/10 text-destructive' : 'bg-amber-500/10 text-amber-700')}>
              <div className="flex items-center gap-1.5 font-semibold">
                <AlertTriangle size={13} /> {conflitsAffiches.some(c => c.serving) ? 'Programmé pour servir un jour d\'absence' : 'Cultes couverts'}
              </div>
              {conflitsAffiches.map(c => (
                <div key={c.sunday_id} className="flex items-center gap-1.5 pl-4">
                  <span className="font-medium">{fmtShort(c.date)}</span>
                  {c.serving
                    ? <span>— programmé{c.poles.length ? ` (${c.poles.join(', ')})` : ''}</span>
                    : <span className="opacity-70">— {c.label || 'culte'}</span>}
                </div>
              ))}
            </div>
          )}

          {error && (
            <div className="flex items-center gap-2 text-xs text-destructive bg-destructive/10 px-3 py-2 rounded-lg">
              <AlertTriangle size={13} /> {error}
            </div>
          )}

          <div className="flex gap-2 justify-end pt-1">
            <button type="button" onClick={onClose} className="px-4 py-2 text-sm text-muted-foreground hover:text-foreground">Annuler</button>
            <button type="submit" disabled={pending} className="px-5 py-2 text-sm bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 disabled:opacity-50 font-medium">
              {pending ? 'Enregistrement…' : isEdit ? 'Enregistrer' : expanded.length > 1 ? `Déclarer ${expanded.length} périodes` : 'Déclarer'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ── Géométrie d'une barre (demi-journées comprises) ───────────────────────────
function barGeometry(a: AbsenceWithMember, days: DayInfo[]): { left: number; width: number } | null {
  if (!days.length) return null;
  const ms = days[0].date, me = days[days.length - 1].date;
  if (a.date_end < ms || a.date_start > me) return null;
  const cs = a.date_start < ms ? ms : a.date_start;
  const ce = a.date_end > me ? me : a.date_end;
  const si = days.findIndex(d => d.date === cs);
  const ei = days.findIndex(d => d.date === ce);
  if (si < 0 || ei < 0) return null;
  // Décalage demi-journée seulement si la borne réelle est dans la vue (non tronquée).
  const startPm = a.date_start >= ms && a.start_moment === 'pm';
  const endAm = a.date_end <= me && a.end_moment === 'am';
  const left = si * DAY_W + (startPm ? DAY_W / 2 : 0);
  const right = (ei + 1) * DAY_W - (endAm ? DAY_W / 2 : 0);
  return { left, width: Math.max(right - left, 6) };
}

interface MemberRow { userId: string; first_name: string; last_name: string; absences: AbsenceWithMember[]; }

function MonthGantt({ absences, rawMembers, days, onEdit, onDelete }: {
  absences: AbsenceWithMember[]; rawMembers: Member[]; days: DayInfo[];
  onEdit: (a: AbsenceWithMember) => void; onDelete: (id: string) => void;
}) {
  const totalW = days.length * DAY_W;
  const todayIdx = days.findIndex(d => d.isToday);

  const rows: MemberRow[] = useMemo(() => {
    if (!days.length) return [];
    const ms = days[0].date, me = days[days.length - 1].date;
    const visible = absences.filter(a => a.date_end >= ms && a.date_start <= me);
    const map = new Map<string, AbsenceWithMember[]>();
    visible.forEach(a => {
      const uid = String(a.user_id);
      if (!map.has(uid)) map.set(uid, []);
      map.get(uid)!.push(a);
    });
    return [...map.entries()].map(([userId, abs]) => {
      const m = rawMembers.find(x => String(x.id) === userId);
      return { userId, first_name: m?.first_name ?? abs[0]?.first_name ?? '', last_name: m?.last_name ?? abs[0]?.last_name ?? '', absences: abs };
    }).sort((a, b) => `${a.first_name} ${a.last_name}`.localeCompare(`${b.first_name} ${b.last_name}`));
  }, [absences, rawMembers, days]);

  if (rows.length === 0) {
    return (
      <div className="bg-card rounded-2xl border border-border flex flex-col items-center justify-center py-20 text-muted-foreground">
        <CalendarOff size={36} className="mb-3 opacity-25" />
        <p className="text-sm font-semibold">Aucune absence ce mois-ci</p>
        <p className="text-xs mt-1 opacity-60">Toute l'équipe est disponible</p>
      </div>
    );
  }

  return (
    <div className="bg-card rounded-2xl border border-border overflow-hidden flex">
      <div className="shrink-0 border-r border-border" style={{ width: LEFT_W }}>
        <div className="border-b border-border bg-muted/30" style={{ height: HEAD_H }} />
        {rows.map(row => (
          <div key={row.userId} className="flex items-center gap-2.5 px-3 border-b border-border/60 last:border-b-0" style={{ height: ROW_H }}>
            <div className="w-8 h-8 rounded-full flex items-center justify-center text-white text-[10px] font-bold shrink-0 shadow-sm" style={{ backgroundColor: memberColor(row.userId) }}>
              {getInitials(row.first_name, row.last_name)}
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-foreground leading-tight truncate">{row.first_name}</p>
              <p className="text-[10px] text-muted-foreground leading-tight truncate">{row.last_name}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="flex-1 overflow-x-auto">
        <div style={{ width: Math.max(totalW, 100) }}>
          <div className="flex border-b border-border bg-muted/30 relative" style={{ height: HEAD_H }}>
            {days.map(d => (
              <div key={d.date} className={cn('flex-none flex flex-col items-center justify-center border-r border-border/40 last:border-r-0',
                d.isSunday && 'bg-primary/10', d.isSaturday && 'bg-muted/40', d.isToday && 'bg-primary/20')} style={{ width: DAY_W }}>
                <span className={cn('text-[9px] font-semibold leading-none mb-1', d.isSunday ? 'text-primary' : 'text-muted-foreground')}>{WEEKDAYS_FR[d.weekday]}</span>
                {d.isToday
                  ? <span className="w-5 h-5 rounded-full bg-primary text-primary-foreground text-[10px] font-bold flex items-center justify-center leading-none">{d.day}</span>
                  : <span className={cn('text-xs font-bold leading-none', d.isSunday ? 'text-primary' : 'text-foreground/80')}>{d.day}</span>}
              </div>
            ))}
          </div>
          {rows.map(row => (
            <div key={row.userId} className="relative border-b border-border/60 last:border-b-0" style={{ height: ROW_H, width: totalW }}>
              {days.map((d, i) => (d.isSunday || d.isSaturday) && (
                <div key={d.date} className={cn('absolute inset-y-0', d.isSunday ? 'bg-primary/5' : 'bg-muted/20')} style={{ left: i * DAY_W, width: DAY_W }} />
              ))}
              {todayIdx >= 0 && <div className="absolute inset-y-0 w-px bg-primary/50 z-10" style={{ left: todayIdx * DAY_W + DAY_W / 2 }} />}
              {row.absences.map(a => {
                const geo = barGeometry(a, days);
                if (!geo) return null;
                const t = absenceType(a.type);
                const showLabel = geo.width >= DAY_W * 2;
                const half = halfDayCount(a) % 2 === 1;
                const tooltip = `${t.label} · ${fmtShort(a.date_start)} → ${fmtShort(a.date_end)} · ${formatDuration(a)}${a.reason ? ` · ${a.reason}` : ''}`;
                return (
                  <div key={a.id} title={tooltip} onClick={() => onEdit(a)}
                    className="absolute group flex items-center rounded-md overflow-hidden select-none cursor-pointer hover:ring-2 hover:ring-offset-1 hover:ring-primary/40"
                    style={{ left: geo.left + 2, width: geo.width - 4, top: 10, height: ROW_H - 20, backgroundColor: t.bar, borderLeft: `3px solid ${t.accent}` }}>
                    {showLabel && (
                      <span className="text-[10px] font-semibold px-2 truncate flex-1 leading-none" style={{ color: t.text }}>
                        {t.label}{half ? ' ½' : ''}
                      </span>
                    )}
                    <button onClick={e => { e.stopPropagation(); onDelete(a.id); }} title="Supprimer"
                      className="shrink-0 mr-1 rounded p-0.5 opacity-0 group-hover:opacity-100 transition-opacity hover:bg-black/10" style={{ color: t.text }}>
                      <X size={10} />
                    </button>
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ── Vue liste ─────────────────────────────────────────────────────────────────
function ListView({ absences, onEdit, onDelete, onDeleteGroup }: {
  absences: AbsenceWithMember[];
  onEdit: (a: AbsenceWithMember) => void; onDelete: (id: string) => void; onDeleteGroup: (g: string) => void;
}) {
  const today = new Date().toISOString().slice(0, 10);
  const sorted = [...absences].sort((a, b) => b.date_start.localeCompare(a.date_start));
  if (sorted.length === 0) {
    return <div className="bg-card rounded-2xl border border-border py-16 text-center text-sm text-muted-foreground">Aucune absence</div>;
  }
  return (
    <div className="bg-card rounded-2xl border border-border overflow-hidden divide-y divide-border/60">
      {sorted.map(a => {
        const t = absenceType(a.type);
        const Icon = TYPE_ICON[t.icon] ?? CalendarOff;
        const past = a.date_end < today;
        return (
          <div key={a.id} className={cn('flex items-center gap-3 px-4 py-3', past && 'opacity-55')}>
            <div className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0" style={{ backgroundColor: t.bar, color: t.accent }}><Icon size={16} /></div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-foreground truncate">{a.first_name} {a.last_name}</p>
              <p className="text-xs text-muted-foreground truncate">
                {t.label} · {fmtShort(a.date_start)} → {fmtShort(a.date_end)} · {formatDuration(a)}{a.reason ? ` · ${a.reason}` : ''}
              </p>
            </div>
            {a.group_id && <span className="text-[9px] uppercase tracking-wide text-muted-foreground border border-border rounded px-1.5 py-0.5 shrink-0">série</span>}
            <button onClick={() => onEdit(a)} className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted shrink-0"><Pencil size={14} /></button>
            <button onClick={() => a.group_id ? onDeleteGroup(a.group_id) : onDelete(a.id)}
              className="p-1.5 rounded-lg text-muted-foreground hover:text-destructive hover:bg-muted shrink-0" title={a.group_id ? 'Supprimer la série' : 'Supprimer'}><Trash2 size={14} /></button>
          </div>
        );
      })}
    </div>
  );
}

// ── Vue année ─────────────────────────────────────────────────────────────────
function YearView({ absences, year }: { absences: AbsenceWithMember[]; year: number }) {
  // Compte les demi-journées par mois et par type (une absence peut couvrir 2 mois :
  // on impute chaque jour couvert à son mois).
  const perMonth = useMemo(() => {
    const grid = Array.from({ length: 12 }, () => ({ total: 0, byType: {} as Record<string, number> }));
    for (const a of absences) {
      let d = dayOrdinal(a.date_start);
      const end = dayOrdinal(a.date_end);
      for (; d <= end; d++) {
        const dt = new Date(d * 86400000);
        if (dt.getUTCFullYear() !== year) continue;
        const m = dt.getUTCMonth();
        grid[m].total += 1;
        grid[m].byType[a.type] = (grid[m].byType[a.type] ?? 0) + 1;
      }
    }
    return grid;
  }, [absences, year]);

  const max = Math.max(1, ...perMonth.map(m => m.total));
  return (
    <div className="bg-card rounded-2xl border border-border p-4">
      <div className="grid grid-cols-12 gap-2 items-end" style={{ height: 180 }}>
        {perMonth.map((m, i) => (
          <div key={i} className="flex flex-col items-center justify-end gap-1 h-full">
            <div className="flex-1 w-full flex flex-col justify-end gap-px rounded-t overflow-hidden" title={`${m.total} jour(s) d'absence`}>
              {ABSENCE_TYPES.filter(t => m.byType[t.slug]).map(t => (
                <div key={t.slug} style={{ backgroundColor: t.accent, height: `${(m.byType[t.slug] / max) * 100}%` }} />
              ))}
            </div>
            <span className="text-[9px] text-muted-foreground">{MONTHS_ABBR[i]}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ── Légende des types ─────────────────────────────────────────────────────────
function TypeLegend({ active, onToggle }: { active: string | null; onToggle: (s: string | null) => void }) {
  return (
    <div className="flex items-center gap-1.5 flex-wrap">
      {ABSENCE_TYPES.map(t => (
        <button key={t.slug} onClick={() => onToggle(active === t.slug ? null : t.slug)}
          className={cn('flex items-center gap-1.5 text-[10px] rounded-full px-2 py-0.5 border transition-colors',
            active === t.slug ? 'text-white' : active ? 'opacity-40 border-border' : 'border-border')}
          style={active === t.slug ? { backgroundColor: t.accent, borderColor: t.accent } : undefined}>
          <span className="inline-block w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: t.accent }} />{t.label}
        </button>
      ))}
    </div>
  );
}

// ── Page ────────────────────────────────────────────────────────────────────
type View = 'month' | 'list' | 'year';

export default function AbsencesPage() {
  const queryClient = useQueryClient();
  const now = new Date();
  const [view, setView] = useState<View>('month');
  const [viewYear, setViewYear] = useState(now.getFullYear());
  const [viewMonth, setViewMonth] = useState(now.getMonth());
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<EditTarget | null>(null);
  const [deptFilter, setDeptFilter] = useState<number | null>(null);
  const [typeFilter, setTypeFilter] = useState<string | null>(null);

  const days = useMemo(() => getDaysInMonth(viewYear, viewMonth), [viewYear, viewMonth]);

  const { data: rawMembers = [] } = useQuery({ queryKey: ['members-planning'], queryFn: getMembersForPlanning });
  const { data: departments = [] } = useQuery({ queryKey: ['departments'], queryFn: getDepartments });
  const { data: allAbsences = [], isLoading } = useQuery({ queryKey: ['all-absences'], queryFn: getAllAbsences });

  // Filtres : département (via appartenance du membre) + type.
  const memberDept = useMemo(() => {
    const m = new Map<string, number[]>();
    (rawMembers as Member[]).forEach(x => m.set(String(x.id), x.department_ids ?? []));
    return m;
  }, [rawMembers]);

  const absences = useMemo(() => allAbsences.filter(a => {
    if (typeFilter && a.type !== typeFilter) return false;
    if (deptFilter && !(memberDept.get(String(a.user_id)) ?? []).includes(deptFilter)) return false;
    return true;
  }), [allAbsences, typeFilter, deptFilter, memberDept]);

  const { mutate: remove } = useMutation({
    mutationFn: deleteAbsence,
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['all-absences'] }); toast.success('Absence supprimée'); },
    onError: (e: Error) => toast.error('Erreur', e.message),
  });
  const { mutate: removeGroup } = useMutation({
    mutationFn: deleteAbsenceGroup,
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['all-absences'] }); toast.success('Série supprimée'); },
    onError: (e: Error) => toast.error('Erreur', e.message),
  });

  const onSaved = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: ['all-absences'] });
    setShowForm(false); setEditing(null);
    toast.success('Absence enregistrée');
  }, [queryClient]);

  function openEdit(a: AbsenceWithMember) {
    setEditing({ id: a.id, user_id: String(a.user_id), type: a.type, reason: a.reason ?? '', date_start: a.date_start, date_end: a.date_end, start_moment: a.start_moment, end_moment: a.end_moment });
    setShowForm(true);
  }

  function exportIcs() {
    const ics = buildIcs(absences.map(a => ({ ...a })), new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z');
    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url; link.download = `absences-aef-${viewYear}.ics`;
    link.click(); URL.revokeObjectURL(url);
    toast.success('Calendrier exporté', `${absences.length} absence(s)`);
  }

  function prevMonth() {
    if (viewMonth === 0) { setViewYear(y => y - 1); setViewMonth(11); }
    else setViewMonth(m => m - 1);
  }
  function nextMonth() {
    if (viewMonth === 11) { setViewYear(y => y + 1); setViewMonth(0); }
    else setViewMonth(m => m + 1);
  }

  const today = new Date().toISOString().slice(0, 10);
  const upcoming = absences.filter(a => a.date_end >= today);
  const activeToday = absences.filter(a => a.date_start <= today && a.date_end >= today);
  const memberCount = new Set(upcoming.map(a => a.user_id)).size;

  const yearAbsences = useMemo(() => allAbsences.filter(a => {
    if (typeFilter && a.type !== typeFilter) return false;
    if (deptFilter && !(memberDept.get(String(a.user_id)) ?? []).includes(deptFilter)) return false;
    return a.date_start.slice(0, 4) === String(viewYear) || a.date_end.slice(0, 4) === String(viewYear);
  }), [allAbsences, typeFilter, deptFilter, memberDept, viewYear]);

  return (
    <div className="space-y-5">
      {/* En-tête */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-foreground">Absences des membres</h1>
          <p className="text-sm text-muted-foreground mt-0.5">Planification, conflits de culte et export calendrier</p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={exportIcs} className="flex items-center gap-1.5 border border-border bg-card px-3 py-2 rounded-lg text-sm hover:bg-muted transition-colors" title="Exporter au format iCalendar">
            <Download size={15} /> .ics
          </button>
          <button onClick={() => { setEditing(null); setShowForm(true); }} className="flex items-center gap-2 bg-primary text-primary-foreground px-4 py-2 rounded-lg text-sm font-medium hover:bg-primary/90 shadow-sm">
            <Plus size={15} /> Déclarer une absence
          </button>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-3 gap-3">
        <div className="bg-card rounded-xl border border-border px-4 py-3">
          <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-wide">À venir</p>
          <p className="text-2xl font-bold text-foreground mt-1">{upcoming.length}</p>
          <p className="text-xs text-muted-foreground">absence{upcoming.length !== 1 ? 's' : ''}</p>
        </div>
        <div className="bg-card rounded-xl border border-border px-4 py-3">
          <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-wide">Membres</p>
          <p className="text-2xl font-bold text-foreground mt-1">{memberCount}</p>
          <p className="text-xs text-muted-foreground">concerné{memberCount !== 1 ? 's' : ''}</p>
        </div>
        <div className="bg-card rounded-xl border border-border px-4 py-3">
          <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-wide">Aujourd'hui</p>
          <p className={cn('text-2xl font-bold mt-1', activeToday.length > 0 ? 'text-amber-500' : 'text-foreground')}>{activeToday.length}</p>
          <p className="text-xs text-muted-foreground">absent{activeToday.length !== 1 ? 's' : ''}</p>
        </div>
      </div>

      {/* Barre d'outils : vues + filtres */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex rounded-lg border border-border overflow-hidden">
          {([['month', CalendarDays, 'Mois'], ['list', List, 'Liste'], ['year', LayoutGrid, 'Année']] as const).map(([v, Icon, label]) => (
            <button key={v} onClick={() => setView(v)} className={cn('flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium transition-colors', view === v ? 'bg-primary text-primary-foreground' : 'bg-card text-muted-foreground hover:bg-muted')}>
              <Icon size={13} /> {label}
            </button>
          ))}
        </div>

        {/* Filtre département */}
        {departments.length > 0 && (
          <div className="flex items-center gap-1.5">
            <Filter size={13} className="text-muted-foreground" />
            <select value={deptFilter ?? ''} onChange={e => setDeptFilter(e.target.value ? Number(e.target.value) : null)}
              className="border border-border rounded-lg px-2 py-1.5 text-xs bg-card text-foreground">
              <option value="">Tous les départements</option>
              {departments.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          </div>
        )}

        {/* Navigation temporelle selon la vue */}
        {view === 'month' && (
          <div className="flex items-center gap-2 ml-auto">
            <button onClick={prevMonth} className="p-1.5 rounded-lg border border-border bg-card hover:bg-muted"><ChevronLeft size={15} /></button>
            <h2 className="font-bold text-foreground text-sm min-w-[140px] text-center">{MONTHS_FR[viewMonth]} {viewYear}</h2>
            <button onClick={nextMonth} className="p-1.5 rounded-lg border border-border bg-card hover:bg-muted"><ChevronRight size={15} /></button>
            <button onClick={() => { setViewYear(now.getFullYear()); setViewMonth(now.getMonth()); }} className="text-xs text-muted-foreground hover:text-foreground border border-border bg-card px-2.5 py-1.5 rounded-lg hover:bg-muted">Ce mois</button>
          </div>
        )}
        {view === 'year' && (
          <div className="flex items-center gap-2 ml-auto">
            <button onClick={() => setViewYear(y => y - 1)} className="p-1.5 rounded-lg border border-border bg-card hover:bg-muted"><ChevronLeft size={15} /></button>
            <h2 className="font-bold text-foreground text-sm min-w-[70px] text-center">{viewYear}</h2>
            <button onClick={() => setViewYear(y => y + 1)} className="p-1.5 rounded-lg border border-border bg-card hover:bg-muted"><ChevronRight size={15} /></button>
          </div>
        )}
      </div>

      {/* Légende = filtre par type */}
      <TypeLegend active={typeFilter} onToggle={setTypeFilter} />

      {/* Contenu */}
      {isLoading ? (
        <div className="bg-card rounded-2xl border border-border h-48 animate-pulse" />
      ) : view === 'month' ? (
        <MonthGantt absences={absences} rawMembers={rawMembers as Member[]} days={days} onEdit={openEdit} onDelete={id => remove(id)} />
      ) : view === 'list' ? (
        <ListView absences={absences} onEdit={openEdit} onDelete={id => remove(id)} onDeleteGroup={g => removeGroup(g)} />
      ) : (
        <YearView absences={yearAbsences} year={viewYear} />
      )}

      {view === 'month' && (
        <div className="flex items-center gap-2 text-[10px] text-muted-foreground">
          <Info size={11} /> Cliquez une barre pour la modifier · ✕ pour supprimer
        </div>
      )}

      {showForm && (
        <AbsenceForm members={rawMembers as Member[]} existing={allAbsences} editing={editing}
          onClose={() => { setShowForm(false); setEditing(null); }} onSaved={onSaved} />
      )}
    </div>
  );
}
