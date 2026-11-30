import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  getMyPlanning,
  confirmAvailability,
  getFullPlanning,
  getMembersForPlanning,
  assignSunday,
  type Assignment,
  type Sunday,
  type SundayPerson,
} from '@/lib/api';
import { formatDateShort, hasRole } from '@/lib/utils';
import {
  CheckCircle,
  XCircle,
  Clock,
  ChevronDown,
  ChevronUp,
  CalendarDays,
  Users,
  AlertCircle,
  Pencil,
  X,
  Mic2,
  CalendarPlus,
} from 'lucide-react';
import { useState, useCallback } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from '@/components/ui/toast';
import { cleDate } from '@/lib/calendrierDates';
import { MesAbsences } from '@/components/presence/MesAbsences';
import { buildServicesIcs, servicesPourAgenda } from '@/lib/servicesIcs';

// ── Helpers ───────────────────────────────────────────────────────────────────

function isFuture(d: string) {
  const x = new Date(d); x.setHours(0, 0, 0, 0);
  const t = new Date(); t.setHours(0, 0, 0, 0);
  return x >= t;
}
function daysUntil(d: string) {
  const t = new Date(); t.setHours(0, 0, 0, 0);
  const x = new Date(d); x.setHours(0, 0, 0, 0);
  return Math.round((x.getTime() - t.getTime()) / 86400000);
}
function fbox(d: string) {
  const x = new Date(d);
  return {
    day: x.toLocaleDateString('fr-FR', { day: '2-digit' }),
    month: x.toLocaleDateString('fr-FR', { month: 'short' }).replace('.', ''),
    monthLong: x.toLocaleDateString('fr-FR', { month: 'long' }),
    wday: x.toLocaleDateString('fr-FR', { weekday: 'short' }),
    full: x.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }),
  };
}

// ── Constantes pôles ──────────────────────────────────────────────────────────

const POLE: Record<string, string> = {
  choriste: 'Choriste',
  piano: 'Piano',
  batterie: 'Batterie',
  guitare_elec: 'Guitare élec.',
  guitare_acou: 'Guitare acou.',
  basse: 'Basse',
  sonorisation: 'Sonorisation',
  projection: 'Projection',
  video: 'Vidéo',
  dirigeant: 'Dirigeant',
};

const POLE_KEYS = [
  'choriste',
  'piano',
  'batterie',
  'guitare_elec',
  'guitare_acou',
  'basse',
  'sonorisation',
  'projection',
  'video',
] as const;

// Neutres : le pôle se lit dans le libellé, une couleur par pôle n'ajoutait rien.
const ROLE_COLORS: Record<string, string> = {
  choriste: 'bg-muted text-muted-foreground',
  piano: 'bg-muted text-muted-foreground',
  batterie: 'bg-muted text-muted-foreground',
  guitare_elec: 'bg-muted text-muted-foreground',
  guitare_acou: 'bg-muted text-muted-foreground',
  basse: 'bg-muted text-muted-foreground',
  sonorisation: 'bg-muted text-muted-foreground',
  projection: 'bg-muted text-muted-foreground',
  video: 'bg-muted text-muted-foreground',
  dirigeant: 'bg-primary/10 text-foreground',
};

// ── Types locaux ──────────────────────────────────────────────────────────────

interface MemberOption {
  id: string;
  first_name: string;
  last_name: string;
  role: string;
}

interface EditState {
  sundayId: string;
  date: string;
  dirigeant_id: string;
  note: string;
  poles: Record<string, string[]>;
}

// ── Composant : Hero prochain service ─────────────────────────────────────────

function NextServiceHero({
  a,
  onConfirm,
}: {
  a: Assignment;
  onConfirm: (id: string, v: boolean) => void;
}) {
  const box = fbox(a.date);
  const days = daysUntil(a.date);
  const confirmed = a.confirmed === '1';
  const declined = a.confirmed === '0';

  const urgency = days === 0 ? 'Aujourd\'hui' : days === 1 ? 'Demain' : `Dans ${days} jours`;

  // Même pièce que la feuille du tableau de bord : surface de marque unie, la
  // date en grand dans l'or du thème. Plus de dégradé ni de bulles décoratives.
  return (
    <section aria-label="Prochain service" className="rounded-xl bg-sidebar p-6 text-white sm:p-8 dark:border dark:border-border">
      <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <p className="text-sm text-white/70">Prochain service · {urgency}</p>
          <p className="titre-serif mt-3 flex items-baseline gap-3 leading-none">
            <span className="text-6xl font-semibold tabular-nums text-(color:--connexion-accent)">{Number(box.day)}</span>
            <span className="text-2xl font-semibold">{box.monthLong}</span>
          </p>
          <p className="mt-3 text-sm text-white/85">
            Votre poste : <span className="font-medium text-white">{a.role}</span>
            {a.instrument && <span className="text-white/70"> · {a.instrument}</span>}
          </p>
        </div>

        <div className="flex w-full shrink-0 gap-2 sm:w-auto">
          {confirmed ? (
            <p className="inline-flex items-center gap-2 text-sm text-white">
              <CheckCircle size={16} strokeWidth={1.75} aria-hidden />
              Présence confirmée
            </p>
          ) : declined ? (
            <p className="inline-flex items-center gap-2 text-sm text-white">
              <XCircle size={16} strokeWidth={1.75} aria-hidden />
              Vous ne pouvez plus — le responsable est prévenu
            </p>
          ) : (
            <>
              <button
                onClick={() => onConfirm(a.sunday_id, true)}
                className="flex h-10 flex-1 items-center justify-center gap-2 rounded-md bg-white px-4 text-sm font-medium text-sidebar transition-colors hover:bg-white/90 sm:flex-none"
              >
                <CheckCircle size={16} strokeWidth={1.75} aria-hidden />
                Je confirme
              </button>
              <button
                onClick={() => onConfirm(a.sunday_id, false)}
                className="flex h-10 flex-1 items-center justify-center gap-2 rounded-md border border-white/30 px-4 text-sm text-white transition-colors hover:bg-white/10 sm:flex-none"
              >
                <XCircle size={16} strokeWidth={1.75} aria-hidden />
                Je ne peux plus
              </button>
            </>
          )}
        </div>
      </div>
    </section>
  );
}

// ── Composant : ligne d'affectation ──────────────────────────────────────────

function AssignmentRow({ a, onConfirm }: { a: Assignment; onConfirm: (id: string, v: boolean) => void }) {
  const future = isFuture(a.date);
  const confirmed = a.confirmed === '1';
  const declined = a.confirmed === '0';
  const box = fbox(a.date);
  const days = future ? daysUntil(a.date) : null;

  return (
    <div className={`flex items-center gap-4 px-5 py-3 ${!future ? 'text-muted-foreground' : ''}`}>
      {/* Date */}
      <div className="shrink-0 w-10 text-center leading-tight">
        <p className="text-xs text-muted-foreground">{box.wday.replace('.', '')}</p>
        <p className={`text-lg font-medium tabular-nums ${future ? 'text-foreground' : 'text-muted-foreground'}`}>{Number(box.day)}</p>
        <p className="text-xs text-muted-foreground">{box.month}</p>
      </div>

      {/* Role & info */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <p className={`text-sm font-medium ${future ? 'text-foreground' : 'text-muted-foreground'}`}>{a.role}</p>
          {a.instrument && (
            <span className="text-xs text-muted-foreground">· {a.instrument}</span>
          )}
        </div>
        {future && days !== null && (
          <p className="text-xs text-muted-foreground mt-0.5">
            {days === 0 ? "Aujourd'hui" : days === 1 ? 'Demain' : `Dans ${days} jours`}
          </p>
        )}
        {!future && <p className="text-xs text-muted-foreground">{box.full.replace(/^\w/, c => c.toUpperCase())}</p>}
      </div>

      {/* Status / actions */}
      {future ? (
        <div className="flex gap-1.5 shrink-0">
          <button
            onClick={() => onConfirm(a.sunday_id, true)}
            title="Je confirme ma présence"
            aria-label="Je confirme"
            aria-pressed={confirmed}
            className={`flex h-9 items-center gap-1.5 px-3 rounded-md border text-sm transition-colors ${
              confirmed
                ? 'border-emerald-600/40 bg-emerald-50 text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-950/40 dark:text-emerald-300'
                : 'border-border text-muted-foreground hover:bg-muted hover:text-foreground'
            }`}
          >
            <CheckCircle size={16} strokeWidth={1.75} aria-hidden />
            <span className="hidden sm:inline">Je confirme</span>
          </button>
          <button
            onClick={() => onConfirm(a.sunday_id, false)}
            title="Je ne peux plus : le responsable le verra dans son planning"
            aria-label="Je ne peux plus"
            aria-pressed={declined}
            className={`flex h-9 items-center gap-1.5 px-3 rounded-md border text-sm transition-colors ${
              declined
                ? 'border-destructive/40 bg-red-50 text-red-800 dark:bg-red-950/40 dark:text-red-300'
                : 'border-border text-muted-foreground hover:bg-muted hover:text-foreground'
            }`}
          >
            <XCircle size={16} strokeWidth={1.75} aria-hidden />
            <span className="hidden sm:inline">Je ne peux plus</span>
          </button>
        </div>
      ) : (
        <span className="shrink-0 inline-flex items-center gap-1.5 text-xs text-muted-foreground">
          {confirmed ? <><CheckCircle size={14} strokeWidth={1.75} aria-hidden />Présent</> : declined ? <><XCircle size={14} strokeWidth={1.75} aria-hidden />Absent</> : 'Passé'}
        </span>
      )}
    </div>
  );
}

// ── Composant : sidebar KPI ───────────────────────────────────────────────────

function StatsCard({
  upcoming,
  confirmed,
  pending,
  past,
}: {
  upcoming: number;
  confirmed: number;
  pending: number;
  past: number;
}) {
  const stats = [
    { label: 'À venir', value: upcoming },
    { label: 'Confirmés', value: confirmed },
    { label: 'En attente', value: pending },
    { label: 'Passés', value: past },
  ];
  const taux = upcoming > 0 ? Math.round((confirmed / upcoming) * 100) : 0;

  return (
    <section aria-labelledby="resume-titre" className="bg-card border border-border rounded-xl overflow-hidden">
      <div className="h-14 px-5 border-b border-border flex items-center">
        <h2 id="resume-titre" className="font-medium text-sm text-foreground">Résumé</h2>
      </div>
      <dl className="px-5 py-2 divide-y divide-border">
        {stats.map(s => (
          <div key={s.label} className="flex items-center justify-between py-2.5">
            <dt className="text-sm text-muted-foreground">{s.label}</dt>
            <dd className="text-sm font-medium text-foreground tabular-nums">{s.value}</dd>
          </div>
        ))}
      </dl>
      {upcoming > 0 && (
        <div className="px-5 pb-5">
          <div className="flex justify-between text-sm mb-2">
            <span className="text-muted-foreground">Taux de confirmation</span>
            <span className="font-medium text-foreground tabular-nums">{taux} %</span>
          </div>
          <div className="h-1.5 bg-muted rounded-full overflow-hidden" role="presentation">
            <div className="h-full bg-emerald-600 dark:bg-emerald-500 rounded-full" style={{ width: `${taux}%` }} />
          </div>
        </div>
      )}
    </section>
  );
}

// ── Modal d'édition d'un dimanche ─────────────────────────────────────────────

function EditModal({
  edit,
  members,
  onClose,
  onSaved,
}: {
  edit: EditState;
  members: MemberOption[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [form, setForm] = useState<EditState>(edit);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const dirigeants = members.filter(m =>
    hasRole(m.role, ['responsable_louange', 'conducteur_louange'])
  );

  const setDirigeant = (id: string) => setForm(f => ({ ...f, dirigeant_id: id }));
  const setNote = (v: string) => setForm(f => ({ ...f, note: v }));

  const removeMemberFromPole = (pole: string, userId: string) => {
    setForm(f => ({
      ...f,
      poles: { ...f.poles, [pole]: (f.poles[pole] || []).filter(id => id !== userId) },
    }));
  };

  const addMemberToPole = (pole: string, userId: string) => {
    if (!userId) return;
    setForm(f => {
      const current = f.poles[pole] || [];
      if (current.includes(userId)) return f;
      return { ...f, poles: { ...f.poles, [pole]: [...current, userId] } };
    });
  };

  const getMemberName = (id: string) => {
    const m = members.find(m => m.id === id);
    return m ? `${m.first_name} ${m.last_name}` : id;
  };

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    try {
      await assignSunday(form.sundayId, {
        dirigeant_id: form.dirigeant_id || null,
        note: form.note || null,
        poles: form.poles,
      });
      toast.success('Planning sauvegardé', 'Les modifications ont été enregistrées.');
      onSaved();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Erreur lors de la sauvegarde');
      toast.error('Erreur de sauvegarde', e instanceof Error ? e.message : 'Veuillez réessayer.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4"
      onClick={e => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="max-w-2xl w-full max-h-[90vh] overflow-y-auto bg-card rounded-2xl shadow-2xl border border-border">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-border sticky top-0 bg-card z-10">
          <div>
            <h2 className="text-base font-bold text-foreground">Modifier le planning</h2>
            <p className="text-xs text-muted-foreground">{formatDateShort(form.date)}</p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-muted transition-colors text-muted-foreground hover:text-foreground"
          >
            <X size={16} />
          </button>
        </div>

        <div className="px-6 py-5 space-y-5">
          {/* Dirigeant */}
          <div>
            <label className="block text-xs font-bold text-muted-foreground mb-2">Dirigeant</label>
            <select
              value={form.dirigeant_id}
              onChange={e => setDirigeant(e.target.value)}
              className="w-full border border-border rounded-lg px-3 py-2 text-sm bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
            >
              <option value="">— Aucun dirigeant —</option>
              {dirigeants.map(m => (
                <option key={m.id} value={m.id}>{m.first_name} {m.last_name}</option>
              ))}
            </select>
          </div>

          {/* Pôles */}
          <div>
            <p className="text-xs font-bold text-muted-foreground mb-3">Membres par pôle</p>
            <div className="space-y-2">
              {POLE_KEYS.map(pole => {
                const assignedIds = form.poles[pole] || [];
                const available = members.filter(m => !assignedIds.includes(m.id));
                const roleColor = ROLE_COLORS[pole] || 'bg-muted text-muted-foreground';
                return (
                  <div key={pole} className="border border-border rounded-xl overflow-hidden">
                    <div className="flex items-center gap-3 px-4 py-2.5 bg-muted/40">
                      <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${roleColor}`}>
                        {POLE[pole]}
                      </span>
                      <span className="text-xs text-muted-foreground ml-auto">{assignedIds.length} membre{assignedIds.length !== 1 ? 's' : ''}</span>
                    </div>
                    <div className="px-4 py-3 space-y-2">
                      {assignedIds.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {assignedIds.map(uid => (
                            <span
                              key={uid}
                              className="inline-flex items-center gap-1.5 text-xs bg-primary/10 text-primary px-2.5 py-1 rounded-full font-medium"
                            >
                              {getMemberName(uid)}
                              <button
                                onClick={() => removeMemberFromPole(pole, uid)}
                                className="text-primary/60 hover:text-red-500 transition-colors"
                              >
                                <X size={10} />
                              </button>
                            </span>
                          ))}
                        </div>
                      )}
                      <select
                        defaultValue=""
                        onChange={e => { addMemberToPole(pole, e.target.value); e.target.value = ''; }}
                        className="w-full border border-dashed border-border rounded-lg px-2.5 py-1.5 text-xs bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30 text-muted-foreground"
                      >
                        <option value="">+ Ajouter un membre…</option>
                        {available.map(m => (
                          <option key={m.id} value={m.id}>{m.first_name} {m.last_name}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Note */}
          <div>
            <label className="block text-xs font-bold text-muted-foreground mb-2">Note (optionnel)</label>
            <textarea
              value={form.note}
              onChange={e => setNote(e.target.value)}
              rows={3}
              placeholder="Informations complémentaires…"
              className="w-full border border-border rounded-lg px-3 py-2 text-sm bg-background text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 resize-none"
            />
          </div>

          {error && (
            <div className="flex items-start gap-2 text-sm text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800 rounded-lg px-3 py-2.5">
              <AlertCircle size={14} className="shrink-0 mt-0.5" />
              {error}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex justify-end gap-3 px-6 py-4 border-t border-border bg-muted/20">
          <button
            onClick={onClose}
            disabled={saving}
            className="px-4 py-2 rounded-lg text-sm font-medium text-muted-foreground bg-muted hover:bg-muted/80 transition-colors disabled:opacity-50"
          >
            Annuler
          </button>
          <button
            onClick={handleSave}
            disabled={saving}
            className="px-5 py-2 rounded-lg text-sm font-medium bg-primary text-primary-foreground hover:bg-primary/90 transition-colors disabled:opacity-50 flex items-center gap-2"
          >
            {saving ? (
              <>
                <span className="w-3.5 h-3.5 rounded-full border-2 border-primary-foreground/30 border-t-primary-foreground animate-spin" />
                Sauvegarde…
              </>
            ) : 'Sauvegarder'}
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Composant : card dimanche (vue équipe) ────────────────────────────────────

function SundayCard({
  s,
  isAdmin,
  onEdit,
}: {
  s: Sunday;
  isAdmin: boolean;
  onEdit: (sunday: Sunday) => void;
}) {
  const [open, setOpen] = useState(false);
  const dir = s.dir_first && s.dir_last ? `${s.dir_first} ${s.dir_last}` : s.dirigeant || null;
  const all = Object.entries(s.assignments || {}).flatMap(([pole, people]) =>
    (people || []).map((p: SundayPerson) => ({ role: POLE[pole] || pole, poleKey: pole, name: `${p.first_name} ${p.last_name}`, confirmed: p.confirmed }))
  );
  const okCount = all.filter(a => a.confirmed === '1').length;
  const pendingCount = all.filter(a => a.confirmed !== '1' && a.confirmed !== '0').length;
  const past = new Date(s.date) < new Date();
  const days = daysUntil(s.date);
  const box = fbox(s.date);
  const isToday = days === 0;

  return (
    <div className={`bg-card rounded-xl border shadow-sm overflow-hidden transition-colors ${
      isToday ? 'border-primary/50 ring-1 ring-primary/20' : 'border-border'
    } ${past ? 'opacity-60' : ''}`}>
      <div
        className="flex items-center gap-4 px-5 py-4 cursor-pointer hover:bg-muted/30 transition-colors select-none"
        onClick={() => setOpen(!open)}
      >
        {/* Date block */}
        <div className={`shrink-0 w-12 text-center rounded-lg py-1 px-1.5 ${isToday ? 'bg-primary/10' : ''}`}>
          <p className="text-[11px] font-bold text-muted-foreground uppercase leading-none">{box.wday}</p>
          <p className={`text-xl font-semibold leading-tight ${isToday ? 'text-primary' : 'text-foreground'}`}>{box.day}</p>
          <p className="text-[11px] text-muted-foreground uppercase">{box.month}</p>
        </div>
        <div className="w-px h-10 bg-border shrink-0" />

        {/* Info */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <p className="font-semibold text-foreground text-sm">{formatDateShort(s.date)}</p>
            {!!s.is_jeunesse && (
              <span className="text-[11px] px-1.5 py-0.5 rounded bg-muted text-muted-foreground font-medium">
                Jeunesse
              </span>
            )}
            {isToday && (
              <span className="text-[11px] px-2 py-0.5 rounded-full bg-primary/10 text-primary font-bold">Aujourd'hui</span>
            )}
            {!past && !isToday && (
              <span className="text-[11px] text-muted-foreground">Dans {days}j</span>
            )}
          </div>
          {dir && (
            <p className="text-xs text-muted-foreground mt-0.5 flex items-center gap-1">
              <Mic2 size={10} />
              {dir}
            </p>
          )}
        </div>

        {/* Badges */}
        <div className="flex items-center gap-2 shrink-0">
          {!dir && (
            <span className="hidden md:flex items-center gap-1 text-[11px] text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40 px-2 py-1 rounded-full">
              <AlertCircle size={9} />Sans dirigeant
            </span>
          )}
          <div className="flex items-center gap-1 text-xs text-muted-foreground">
            <Users size={12} />
            <span className="tabular-nums">{all.length}</span>
          </div>
          {okCount > 0 && (
            <span className="hidden sm:flex items-center gap-1 text-[11px] text-green-600 bg-green-50 dark:bg-green-950/40 dark:text-green-400 px-2 py-1 rounded-full">
              <CheckCircle size={9} />{okCount}/{all.length}
            </span>
          )}
          {pendingCount > 0 && !past && (
            <span className="hidden sm:flex items-center gap-1 text-[11px] text-amber-600 bg-amber-50 dark:bg-amber-950/40 dark:text-amber-400 px-2 py-1 rounded-full">
              <Clock size={9} />{pendingCount}
            </span>
          )}
          {isAdmin && (
            <button
              onClick={e => { e.stopPropagation(); onEdit(s); }}
              className="flex items-center gap-1 text-xs font-medium text-primary bg-primary/10 hover:bg-primary/20 px-2 py-1 rounded-lg transition-colors"
            >
              <Pencil size={11} />
              <span className="hidden sm:inline">Modifier</span>
            </button>
          )}
          <ChevronDown size={14} className={`text-muted-foreground transition-transform ${open ? 'rotate-180' : ''}`} />
        </div>
      </div>

      {/* Contenu dépliable */}
      {open && (
        <div className="border-t border-border">
          {all.length > 0 ? (
            <div className="divide-y divide-border/60">
              {all.map((a, i) => (
                <div key={i} className="flex items-center gap-3 px-5 py-2.5">
                  <span className={`text-[11px] font-medium px-2 py-0.5 rounded-full shrink-0 ${ROLE_COLORS[a.poleKey] || 'bg-muted text-muted-foreground'}`}>
                    {a.role}
                  </span>
                  <p className="text-sm text-foreground flex-1 truncate">{a.name}</p>
                  {a.confirmed === '1'
                    ? <CheckCircle size={13} className="text-green-500 shrink-0" />
                    : a.confirmed === '0'
                      ? <XCircle size={13} className="text-red-500 shrink-0" />
                      : <Clock size={13} className="text-amber-400 shrink-0" />}
                </div>
              ))}
            </div>
          ) : (
            <p className="px-5 py-4 text-sm text-muted-foreground text-center">Aucun membre planifié</p>
          )}
        </div>
      )}
    </div>
  );
}

// ── Helper : construire l'état initial d'édition ──────────────────────────────

function buildEditState(s: Sunday): EditState {
  const poles: Record<string, string[]> = {};
  for (const pole of POLE_KEYS) {
    const people = (s.assignments || {})[pole] || [];
    poles[pole] = people.map(p => String(p.user_id));
  }
  return {
    sundayId: String(s.id),
    date: s.date,
    dirigeant_id: s.dirigeant_id ? String(s.dirigeant_id) : (s.dir_id ? String(s.dir_id) : ''),
    note: s.note || '',
    poles,
  };
}

// ── Page principale ───────────────────────────────────────────────────────────

export default function MonPlanningPage() {
  const { hasPermission, user } = useAuth();
  const qc = useQueryClient();
  const [tab, setTab] = useState<'mine' | 'team'>('mine');
  const [showPast, setShowPast] = useState(false);
  const [tf, setTf] = useState<'upcoming' | 'all'>('upcoming');
  const [editTarget, setEditTarget] = useState<EditState | null>(null);

  const canTeam = hasPermission('planning_view') || (user?.role?.includes('dev') ?? false);
  const isAdmin = hasPermission('planning_edit');

  const { data: planning = [], isLoading: lMine } = useQuery({
    queryKey: ['my-planning'],
    queryFn: getMyPlanning,
  });

  const { data: full = [], isLoading: lFull } = useQuery({
    queryKey: ['full-planning'],
    queryFn: getFullPlanning,
    enabled: tab === 'team' && canTeam,
  });

  const { data: rawMembers = [] } = useQuery({
    queryKey: ['members-planning'],
    queryFn: getMembersForPlanning,
    enabled: isAdmin,
  });

  // Le backend filtre is_active=1 et member_visible=1 — dédupliquer par id pour robustesse
  const members: MemberOption[] = [...new Map(rawMembers.map(m => [String(m.id), m])).values()]
    .map(m => ({
      id: String(m.id),
      first_name: m.first_name,
      last_name: m.last_name,
      role: m.role || '',
    }));

  const { mutate: confirm } = useMutation({
    mutationFn: ({ id, confirmed }: { id: string; confirmed: boolean }) =>
      confirmAvailability(id, confirmed),
    onMutate: async ({ id, confirmed }) => {
      await qc.cancelQueries({ queryKey: ['my-planning'] });
      const prev = qc.getQueryData<Assignment[]>(['my-planning']);
      qc.setQueryData<Assignment[]>(['my-planning'], old =>
        old?.map(a => a.sunday_id === id ? { ...a, confirmed: confirmed ? '1' : '0' } : a) ?? []
      );
      return { prev };
    },
    onSuccess: (_, { confirmed }) => {
      if (confirmed) toast.success('Service confirmé', 'Votre présence a bien été enregistrée.');
      else toast.info('Réponse enregistrée', 'Le responsable verra qu\'il faut vous remplacer.');
    },
    onError: (_, __, ctx) => {
      if (ctx?.prev) qc.setQueryData(['my-planning'], ctx.prev);
      toast.error('Erreur', "Impossible d'enregistrer votre réponse.");
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ['my-planning'] });
      qc.invalidateQueries({ queryKey: ['full-planning'] });
    },
  });

  const sorted = [...planning].sort((a, b) => a.date.localeCompare(b.date));
  const upcomingList = sorted.filter(a => isFuture(a.date));
  const pastList = sorted.filter(a => !isFuture(a.date)).reverse();
  // « Sans réponse » seulement : un « Je ne peux plus » EST une réponse — le compter
  // « à confirmer » relançait le membre sur un service qu'il venait de décliner.
  const pendingCount = upcomingList.filter(a => a.confirmed !== '1' && a.confirmed !== '0').length;
  const confirmedCount = upcomingList.filter(a => a.confirmed === '1').length;
  const nextService = upcomingList[0] ?? null;
  const hc = (id: string, v: boolean) => confirm({ id, confirmed: v });

  // « Ajouter à mon agenda » : le membre vit dans son agenda, pas dans Psalm.
  // Services à venir et non déclinés (`lib/servicesIcs.ts`).
  const aAgenda = servicesPourAgenda(planning, cleDate(new Date()));
  function ajouterAMonAgenda() {
    const stamp = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
    const blob = new Blob([buildServicesIcs(aAgenda, stamp)], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const lien = document.createElement('a');
    lien.href = url; lien.download = 'mes-services-louange-aef.ics';
    lien.click(); URL.revokeObjectURL(url);
    toast.success(
      `${aAgenda.length} service${aAgenda.length > 1 ? 's' : ''} exporté${aAgenda.length > 1 ? 's' : ''}`,
      'Ouvrez le fichier pour l\'ajouter à votre agenda. Après un changement de planning, réimportez-le.',
    );
  }

  // `cleDate` et non `toISOString()` : après minuit, l'heure UTC est encore la
  // veille, et un service déjà passé restait annoncé « à venir ».
  const today = cleDate(new Date());
  const teamList = (tf === 'upcoming'
    ? full.filter((s: Sunday) => s.date >= today)
    : [...full]
  ).sort((a: Sunday, b: Sunday) => a.date.localeCompare(b.date));

  const handleEdit = useCallback((sunday: Sunday) => {
    setEditTarget(buildEditState(sunday));
  }, []);

  const handleSaved = useCallback(() => {
    setEditTarget(null);
    qc.invalidateQueries({ queryKey: ['full-planning'] });
  }, [qc]);

  return (
    <div className="max-w-7xl mx-auto">
      {/* Page header */}
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 mb-6">
        <div>
          <h1 className="text-3xl font-semibold leading-tight text-foreground">Mon planning</h1>
          <p className="text-sm text-muted-foreground mt-1">Confirmez vos services, déclarez vos absences</p>
        </div>
        {pendingCount > 0 && tab === 'mine' && (
          <span className="flex items-center gap-1.5 whitespace-nowrap text-sm text-amber-700 dark:text-amber-400">
            <Clock size={16} strokeWidth={1.75} aria-hidden />
            {pendingCount} à confirmer
          </span>
        )}
      </div>

      {/* Tabs */}
      <div className="flex gap-1 p-1 bg-muted rounded-lg w-fit mb-6" role="tablist" aria-label="Affichage">
        <button
          onClick={() => setTab('mine')}
          role="tab"
          aria-selected={tab === 'mine'}
          className={`h-9 px-4 rounded-md text-sm font-medium transition-colors flex items-center gap-2 ${
            tab === 'mine' ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'
          }`}
        >
          <CalendarDays size={14} />
          Mon planning
        </button>
        {canTeam && (
          <button
            onClick={() => setTab('team')}
            role="tab"
            aria-selected={tab === 'team'}
            className={`h-9 px-4 rounded-md text-sm font-medium transition-colors flex items-center gap-2 ${
              tab === 'team' ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <Users size={14} />
            Vue équipe
          </button>
        )}
      </div>

      {/* ── Onglet "Mon planning" ── */}
      {tab === 'mine' && (
        lMine ? (
          <div className="space-y-3">
            <div className="bg-card rounded-2xl h-32 border border-border animate-pulse" />
            {[1, 2, 3].map(i => <div key={i} className="bg-card rounded-xl h-16 border border-border animate-pulse" />)}
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Colonne principale */}
            <div className="lg:col-span-2 space-y-4">
              {/* Hero prochain service */}
              {nextService && (
                <NextServiceHero a={nextService} onConfirm={hc} />
              )}

              {/* Liste services à venir */}
              <div className="bg-card border border-border rounded-xl overflow-hidden">
                <div className="h-14 px-5 border-b border-border flex items-center justify-between gap-3">
                  <h2 className="font-medium text-sm text-foreground whitespace-nowrap">Services à venir</h2>
                  <div className="flex items-center gap-3">
                    <span className="hidden sm:inline text-xs text-muted-foreground tabular-nums">
                      {upcomingList.length} service{upcomingList.length !== 1 ? 's' : ''}
                    </span>
                    {aAgenda.length > 0 && (
                      <button
                        type="button"
                        onClick={ajouterAMonAgenda}
                        title="Télécharge vos services à venir pour Google Agenda, Apple Calendrier ou Outlook"
                        className="flex h-9 items-center gap-1.5 px-3 rounded-md border border-border text-sm text-foreground whitespace-nowrap hover:bg-muted transition-colors"
                      >
                        <CalendarPlus size={16} strokeWidth={1.75} aria-hidden />
                        Ajouter à mon agenda
                      </button>
                    )}
                  </div>
                </div>
                {upcomingList.length === 0 ? (
                  <div className="px-5 py-10 text-center">
                    <CalendarDays size={28} className="mx-auto mb-2 text-muted-foreground/30" />
                    <p className="text-sm text-muted-foreground">Aucun service à venir</p>
                  </div>
                ) : (
                  <div className="divide-y divide-border">
                    {upcomingList.map((a, i) => (
                      <AssignmentRow key={i} a={a} onConfirm={hc} />
                    ))}
                  </div>
                )}
              </div>

              {/* Historique */}
              {pastList.length > 0 && (
                <div className="bg-card border border-border rounded-xl overflow-hidden">
                  <button
                    onClick={() => setShowPast(!showPast)}
                    aria-expanded={showPast}
                    className="w-full h-14 px-5 flex items-center justify-between hover:bg-muted/40 transition-colors"
                  >
                    <span className="text-sm text-muted-foreground">
                      Historique — {pastList.length} service{pastList.length !== 1 ? 's' : ''}
                    </span>
                    {showPast
                      ? <ChevronUp size={15} className="text-muted-foreground" />
                      : <ChevronDown size={15} className="text-muted-foreground" />}
                  </button>
                  {showPast && (
                    <div className="border-t border-border divide-y divide-border">
                      {pastList.map((a, i) => <AssignmentRow key={i} a={a} onConfirm={hc} />)}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Sidebar KPI */}
            <div className="space-y-4">
              {/* Déclarer ses absences d'avance : remplace la page Disponibilités
                  (docs/passation/11-presence.md). */}
              <MesAbsences mesServices={upcomingList} />

              <StatsCard
                upcoming={upcomingList.length}
                confirmed={confirmedCount}
                pending={pendingCount}
                past={pastList.length}
              />

              {/* Mini alerte si services en attente */}
              {pendingCount > 0 && (
                <div className="flex items-start gap-3 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/50 rounded-xl p-4">
                  <AlertCircle size={16} strokeWidth={1.75} className="text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" aria-hidden />
                  <div>
                    <p className="text-sm font-medium text-amber-800 dark:text-amber-300">
                      {pendingCount} service{pendingCount !== 1 ? 's' : ''} sans réponse
                    </p>
                    <p className="text-xs text-amber-800/80 dark:text-amber-300/80 mt-0.5">
                      Confirmez votre présence pour aider à l'organisation
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>
        )
      )}

      {/* ── Onglet "Vue équipe" ── */}
      {tab === 'team' && canTeam && (
        <div>
          <div className="flex items-center justify-between mb-4">
            <p className="text-sm text-muted-foreground">
              {teamList.length} service{teamList.length !== 1 ? 's' : ''}
            </p>
            <div className="flex gap-1 p-1 bg-muted rounded-lg">
              {(['upcoming', 'all'] as const).map(f => (
                <button
                  key={f}
                  onClick={() => setTf(f)}
                  className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${
                    tf === f ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {f === 'upcoming' ? 'À venir' : 'Tous'}
                </button>
              ))}
            </div>
          </div>

          {lFull ? (
            <div className="space-y-3">
              {[1, 2, 3].map(i => <div key={i} className="bg-card rounded-xl h-16 border border-border animate-pulse" />)}
            </div>
          ) : teamList.length === 0 ? (
            <div className="bg-card rounded-xl border border-border p-10 text-center">
              <CalendarDays size={32} className="mx-auto mb-3 text-muted-foreground/30" />
              <p className="text-sm font-medium text-muted-foreground">Aucun service</p>
            </div>
          ) : (
            <div className="space-y-2">
              {teamList.map((s: Sunday) => (
                <SundayCard
                  key={s.id}
                  s={s}
                  isAdmin={isAdmin}
                  onEdit={handleEdit}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {/* Modal édition */}
      {editTarget && (
        <EditModal
          edit={editTarget}
          members={members}
          onClose={() => setEditTarget(null)}
          onSaved={handleSaved}
        />
      )}
    </div>
  );
}
