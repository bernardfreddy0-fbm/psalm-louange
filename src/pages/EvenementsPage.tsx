import { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  getFullPlanning, getSpecialEvents,
  createSpecialEvent, updateSpecialEvent, deleteSpecialEvent,
  type SpecialEvent, type Sunday,
} from '@/lib/api';
import { useAuth } from '@/contexts/AuthContext';
import {
  ChevronLeft, ChevronRight, Plus, X, Trash2, Pencil, Loader2, AlertCircle,
  Calendar, List, MapPin, ChurchIcon, Star, ChevronDown, Music, CalendarDays
} from 'lucide-react';
import { toast } from '@/components/ui/toast';
import { useConfirm } from '@/components/ui/ConfirmDialog';
import { SessionsEvenement } from '@/components/planning/SessionsEvenement';
import { EVENT_TYPES, type EventTypeKey } from '@/lib/typesEvenement';
import { cleDate, grilleDuMois, datesDeLaPeriode } from '@/lib/calendrierDates';
import { invaliderServices } from '@/lib/invaliderServices';
import {
  evenementsAvecSessions, prochainEvenement, libelleDuree, erreurPlageEvenement, estTermine,
} from '@/lib/evenementsListe';
import { libelleService } from '@/lib/libelleService';

// ── Constants ──────────────────────────────────────────────────────────────────

const MONTHS = [
  'Janvier','Février','Mars','Avril','Mai','Juin',
  'Juillet','Août','Septembre','Octobre','Novembre','Décembre',
];
const DAYS_SHORT = ['Lun','Mar','Mer','Jeu','Ven','Sam','Dim'];

function getTypeInfo(key?: string) {
  return EVENT_TYPES.find(t => t.key === key) ?? EVENT_TYPES[EVENT_TYPES.length - 1];
}

// ── Types ──────────────────────────────────────────────────────────────────────

interface EventForm {
  title: string;
  date_start: string;
  date_end: string;
  type: EventTypeKey;
  description: string;
  location: string;
}

const emptyForm: EventForm = {
  title: '', date_start: '', date_end: '',
  type: 'special', description: '', location: '',
};

// ── EventModal ─────────────────────────────────────────────────────────────────

interface EventModalProps {
  initial?: EventForm & { id?: string };
  onClose: () => void;
  onSaved: () => void;
}

function EventModal({ initial, onClose, onSaved }: EventModalProps) {
  const [form, setForm] = useState<EventForm>(initial ?? emptyForm);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Message affiché en direct sous le champ, et barrière avant l'envoi : le
  // `min` de l'input ne retient pas une date tapée au clavier (A2).
  const erreurDates = erreurPlageEvenement(form.date_start, form.date_end);

  async function handleSave() {
    if (!form.title.trim() || !form.date_start) {
      setError('Titre et date de début requis');
      return;
    }
    if (erreurDates) {
      setError(erreurDates);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const payload: Partial<SpecialEvent> = {
        title: form.title,
        date: form.date_start,
        end_date: form.date_end || form.date_start,
        type: form.type,
        description: form.description || undefined,
        location: form.location || undefined,
      };
      if (initial?.id) {
        await updateSpecialEvent(initial.id, payload);
        toast.success('Événement modifié', `"${form.title}" a été mis à jour.`);
      } else {
        await createSpecialEvent(payload);
        toast.success('Événement créé', `"${form.title}" a été ajouté au calendrier.`);
      }
      onSaved();
    } catch (e) {
      setError((e as Error).message);
      toast.error('Erreur', (e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  const selectedType = getTypeInfo(form.type);

  return (
    <div
      className="fixed inset-0 bg-black/50 z-50 flex items-start justify-center p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="bg-card rounded-2xl border border-border w-full max-w-lg my-8 shadow-2xl overflow-hidden"
        onClick={e => e.stopPropagation()}
      >
        {/* Header with type color strip */}
        <div className={`px-6 py-4 border-b border-border flex items-center justify-between ${selectedType.bg}`}>
          <div className="flex items-center gap-2.5">
            <div className={`w-2 h-2 rounded-full ${selectedType.dotColor}`} />
            <h2 className="font-bold text-sm text-foreground">
              {initial?.id ? "Modifier l'événement" : 'Nouvel événement'}
            </h2>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-black/10 text-muted-foreground">
            <X size={15} />
          </button>
        </div>

        <div className="px-6 py-5 space-y-4">
          {/* Type selector — pill style */}
          <div>
            <label className="block text-[10px] font-bold text-muted-foreground uppercase tracking-wider mb-2">Type</label>
            <div className="flex flex-wrap gap-1.5">
              {EVENT_TYPES.map(t => (
                <button
                  key={t.key}
                  onClick={() => setForm(f => ({ ...f, type: t.key }))}
                  className={`flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-full border transition-all ${
                    form.type === t.key
                      ? `${t.bg} ${t.text} ${t.border} ring-2 ring-offset-1 ring-offset-card ${t.border.replace('border-', 'ring-')}`
                      : 'bg-muted text-muted-foreground border-transparent hover:bg-muted/80'
                  }`}
                >
                  <span className={`w-1.5 h-1.5 rounded-full ${t.dotColor}`} />
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          {/* Title */}
          <div>
            <label className="block text-[10px] font-bold text-muted-foreground uppercase tracking-wider mb-1.5">Titre *</label>
            <input
              value={form.title}
              onChange={e => setForm(f => ({ ...f, title: e.target.value }))}
              placeholder="Nom de l'événement"
              className="w-full bg-background border border-input rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>

          {/* Dates */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[10px] font-bold text-muted-foreground uppercase tracking-wider mb-1.5">Date début *</label>
              <input
                type="date"
                value={form.date_start}
                onChange={e => setForm(f => ({ ...f, date_start: e.target.value }))}
                className="w-full bg-background border border-input rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold text-muted-foreground uppercase tracking-wider mb-1.5">Date fin</label>
              <input
                type="date"
                value={form.date_end}
                min={form.date_start || undefined}
                onChange={e => setForm(f => ({ ...f, date_end: e.target.value }))}
                aria-invalid={!!erreurDates}
                className={`w-full bg-background border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring ${
                  erreurDates ? 'border-destructive' : 'border-input'
                }`}
              />
            </div>
          </div>

          {erreurDates && (
            <p className="flex items-center gap-2 text-xs text-destructive -mt-2">
              <AlertCircle size={12} />{erreurDates}
            </p>
          )}

          {/* Location */}
          <div>
            <label className="block text-[10px] font-bold text-muted-foreground uppercase tracking-wider mb-1.5">Lieu</label>
            <div className="relative">
              <MapPin size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <input
                value={form.location}
                onChange={e => setForm(f => ({ ...f, location: e.target.value }))}
                placeholder="Lieu de l'événement"
                className="w-full bg-background border border-input rounded-lg pl-8 pr-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
              />
            </div>
          </div>

          {/* Description */}
          <div>
            <label className="block text-[10px] font-bold text-muted-foreground uppercase tracking-wider mb-1.5">Description</label>
            <textarea
              rows={2}
              value={form.description}
              onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
              placeholder="Description..."
              className="w-full bg-background border border-input rounded-lg px-3 py-2 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>

          {error && (
            <div className="flex items-center gap-2 text-sm text-destructive bg-destructive/10 border border-destructive/20 px-3 py-2 rounded-lg">
              <AlertCircle size={13} />{error}
            </div>
          )}
        </div>

        <div className="px-6 py-4 border-t border-border bg-muted/20 flex justify-end gap-3">
          <button
            onClick={onClose}
            className="px-4 py-2 text-sm text-muted-foreground hover:text-foreground hover:bg-muted rounded-lg transition-colors"
          >
            Annuler
          </button>
          <button
            onClick={handleSave}
            disabled={saving || !!erreurDates}
            className="flex items-center gap-2 px-4 py-2 text-sm font-medium bg-primary text-primary-foreground rounded-lg hover:opacity-90 disabled:opacity-60 transition-opacity"
          >
            {saving && <Loader2 size={13} className="animate-spin" />}
            Enregistrer
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Day Detail Panel ───────────────────────────────────────────────────────────

function DayDetailPanel({
  date,
  items,
  canEdit,
  onEdit,
  onDelete,
}: {
  date: string | null;
  items: { type: 'sunday' | 'session' | 'special'; data: Sunday | SpecialEvent }[];
  canEdit: boolean;
  onEdit: (e: SpecialEvent) => void;
  onDelete: (id: string) => void;
}) {
  if (!date) {
    return (
      <div className="flex flex-col items-center justify-center h-full min-h-[220px] text-center px-4">
        <div className="w-12 h-12 rounded-xl bg-muted flex items-center justify-center mb-3">
          <Calendar size={20} className="text-muted-foreground/50" />
        </div>
        <p className="text-sm font-medium text-muted-foreground">Sélectionnez une date</p>
        <p className="text-xs text-muted-foreground/70 mt-1">Cliquez sur un jour du calendrier</p>
      </div>
    );
  }

  const d = new Date(date + 'T00:00:00');
  const label = d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

  return (
    <div>
      <div className="mb-4">
        <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">Sélection</p>
        <p className="text-sm font-semibold text-foreground capitalize">{label}</p>
      </div>
      {items.length === 0 ? (
        <div className="text-center py-6">
          <p className="text-xs text-muted-foreground">Aucun événement ce jour</p>
        </div>
      ) : (
        <div className="space-y-2">
          {items.map((item, i) => {
            if (item.type === 'session') {
              // Une session de conférence n'est pas un culte : elle est annoncée
              // sous le nom que le responsable lui a donné, aux couleurs de son
              // événement, avec l'heure qui la distingue des autres du même jour.
              const sess = item.data as Sunday;
              const ti = getTypeInfo(sess.event_type ?? undefined);
              return (
                <div key={i} className={`rounded-xl border p-3 ${ti.bg} ${ti.border}`}>
                  <div className="flex items-center gap-2 mb-1">
                    <Music size={13} className={ti.text} />
                    <span className={`text-xs font-semibold ${ti.text}`}>
                      {sess.label || 'Session de louange'}
                    </span>
                    {sess.start_time && (
                      <span className="text-[10px] text-muted-foreground ml-auto">{sess.start_time}</span>
                    )}
                  </div>
                  <p className="text-[11px] text-muted-foreground pl-5">
                    {sess.event_title ?? 'Événement'}
                    {sess.dir_first ? ` · Dirigeant : ${sess.dir_first} ${sess.dir_last ?? ''}` : ''}
                  </p>
                </div>
              );
            }
            if (item.type === 'sunday') {
              const s = item.data as Sunday;
              return (
                <div key={i} className="rounded-xl bg-primary/8 border border-primary/20 p-3">
                  <div className="flex items-center gap-2 mb-1">
                    <ChurchIcon size={13} className="text-primary" />
                    <span className="text-xs font-semibold text-primary">
                      {libelleService(s)}
                    </span>
                  </div>
                  {s.dir_first && (
                    <p className="text-[11px] text-muted-foreground pl-5">
                      Dirigeant : {s.dir_first} {s.dir_last}
                    </p>
                  )}
                </div>
              );
            }
            const e = item.data as SpecialEvent;
            const typeInfo = getTypeInfo(e.type);
            return (
              <div key={i} className={`rounded-xl border p-3 ${typeInfo.bg} ${typeInfo.border}`}>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <div className={`w-2 h-2 rounded-full shrink-0 ${typeInfo.dotColor}`} />
                    <span className={`text-xs font-semibold truncate ${typeInfo.text}`}>{e.title}</span>
                  </div>
                  {canEdit && (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        onClick={() => onEdit(e)}
                        className="p-1 rounded hover:bg-black/10 text-muted-foreground hover:text-foreground transition-colors"
                      >
                        <Pencil size={11} />
                      </button>
                      <button
                        onClick={() => onDelete(e.id)}
                        className="p-1 rounded hover:bg-black/10 text-muted-foreground hover:text-destructive transition-colors"
                      >
                        <Trash2 size={11} />
                      </button>
                    </div>
                  )}
                </div>
                {e.location && (
                  <p className={`text-[11px] mt-1 pl-4 flex items-center gap-1 ${typeInfo.text} opacity-70`}>
                    <MapPin size={9} />{e.location}
                  </p>
                )}
                {e.description && (
                  <p className={`text-[11px] mt-0.5 pl-4 ${typeInfo.text} opacity-70`}>{e.description}</p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ── Main page ──────────────────────────────────────────────────────────────────

export default function EvenementsPage() {
  const { hasPermission } = useAuth();
  const qc = useQueryClient();
  const canEdit = hasPermission('planning_edit');

  const now = new Date();
  // Lus UNE fois, avant les mémos : le compilateur React considère un appel de
  // méthode sur `now` comme une mutation possible, et un `now.getMonth()` plus
  // bas dans le corps invaliderait la mémoïsation de tout ce qui dérive de
  // `now` — `todayStr` en tête.
  const moisAujourdhui = now.getMonth();
  const anneeAujourdhui = now.getFullYear();
  const [month, setMonth] = useState(moisAujourdhui);
  const [year, setYear] = useState(anneeAujourdhui);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'calendar' | 'list'>('calendar');
  const [showModal, setShowModal] = useState(false);
  const [editingEvent, setEditingEvent] = useState<(EventForm & { id: string }) | null>(null);
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const [afficherPasses, setAfficherPasses] = useState(false);

  const { data: allSundays = [], isLoading: loadingSundays } = useQuery({
    queryKey: ['full-planning'],
    queryFn: getFullPlanning,
    staleTime: 300000,
  });

  const { data: specialEvents = [], isLoading: loadingEvents } = useQuery({
    queryKey: ['special-events'],
    queryFn: getSpecialEvents,
    staleTime: 300000,
  });

  /**
   * Après écriture sur un événement, la liste des événements NE SUFFIT PAS.
   * Un service porte le titre, le type et l'id de son événement (`event_title`,
   * `event_type`) : renommer une conférence laissait ses sessions affichées sous
   * l'ancien nom dans le panneau, le calendrier et Mon planning jusqu'au
   * rechargement. Supprimer l'événement détache ses services — même dérive.
   * D'où `invaliderServices`, le point unique des vues dérivées (A6).
   */
  function invaliderEvenements() {
    qc.invalidateQueries({ queryKey: ['special-events'] });
    invaliderServices(qc);
  }

  const deleteMutation = useMutation({
    mutationFn: deleteSpecialEvent,
    onSuccess: invaliderEvenements,
  });

  const { confirm, ConfirmModal } = useConfirm();

  const isLoading = loadingSundays || loadingEvents;
  // `cleDate` et non `toISOString()` : entre minuit et 2 h du matin, l'heure UTC
  // est encore la veille, et « à venir » aurait masqué le culte du jour même.
  const todayStr = cleDate(now);

  // Build dateMap for calendar
  const dateMap = useMemo(() => {
    const map = new Map<string, { type: 'sunday' | 'session' | 'special'; data: Sunday | SpecialEvent }[]>();
    const add = (date: string, item: { type: 'sunday' | 'session' | 'special'; data: Sunday | SpecialEvent }) => {
      if (!map.has(date)) map.set(date, []);
      map.get(date)!.push(item);
    };
    // Une session rattachée à un événement N'EST PAS un culte : elle porte les
    // couleurs de son événement. Sans cette distinction, une soirée de
    // conférence s'affichait « Culte du dimanche » — en plus de l'événement
    // lui-même, déjà étalé sur ces dates : deux marqueurs pour une réalité.
    (allSundays as Sunday[]).forEach(s =>
      add(s.date, { type: s.event_id != null ? 'session' : 'sunday', data: s }));
    (specialEvents as SpecialEvent[]).forEach(e => {
      datesDeLaPeriode(e.date, e.end_date).forEach(d => add(d, { type: 'special', data: e }));
    });
    return map;
  }, [allSundays, specialEvents]);

  // Grille de 42 cellules, commençant le lundi.
  //
  // Les clés de date viennent de `grilleDuMois` et NON d'un `toISOString()` :
  // celui-ci sérialise en UTC, alors que `new Date(year, month, i)` construit
  // minuit HEURE LOCALE. À Paris, la cellule « 1er novembre » portait donc la
  // clé du 31 octobre — et les cultes du dimanche s'affichaient le lundi.
  const calendarDays = useMemo(() => grilleDuMois(year, month), [month, year]);

  // Upcoming events list
  const upcomingItems = useMemo(() => {
    const items: { date: string; label: string; typeKey: string; id?: string; location?: string; isJeunesse?: boolean }[] = [];
    (allSundays as Sunday[]).filter(s => s.date >= todayStr).forEach(s => {
      // Rattachée à un événement : son type est celui de l'événement, et son
      // libellé le nom de la session — jamais « Culte du dimanche », qui
      // décrirait autre chose que ce qui se passe réellement ce jour-là.
      const rattachee = s.event_id != null;
      items.push({
        date: s.date,
        label: libelleService(s),
        typeKey: rattachee ? (s.event_type || 'autre') : (s.is_jeunesse ? 'jeunesse' : 'culte'),
        isJeunesse: !rattachee && !!s.is_jeunesse,
      });
    });
    // Filtre sur la FIN, pas sur le début : une conférence commencée hier et
    // finie demain est encore à vivre — l'écarter cachait aussi son bouton de
    // suppression le temps qu'elle dure. Son début passé la place en tête.
    (specialEvents as SpecialEvent[]).filter(e => !estTermine(e, todayStr)).forEach(e => {
      items.push({ date: e.date, label: e.title, typeKey: e.type || 'autre', id: e.id, location: e.location });
    });
    return items.sort((a, b) => a.date.localeCompare(b.date)).slice(0, 24);
  }, [allSundays, specialEvents, todayStr]);

  // Stats for header
  // Les sessions rattachées à un événement ne sont PAS des cultes : les compter
  // ici annoncerait « 5 cultes à venir » là où il y a deux cultes et trois
  // soirées de conférence. Elles sont déjà représentées par leur événement.
  const cultesAVenir = (allSundays as Sunday[])
    .filter(s => s.date >= todayStr && s.event_id == null);
  const upcomingSundayCount = cultesAVenir.length;
  // `find` sur la liste NON filtrée aurait pu désigner une soirée de conférence
  // un jeudi, annoncée comme « dimanche prochain ».
  const prochainCulte = cultesAVenir[0];
  // Même règle que la liste : un événement en cours compte encore.
  const upcomingEventCount = (specialEvents as SpecialEvent[]).filter(e => !estTermine(e, todayStr)).length;

  // TOUS les événements non terminés ont une fiche « Sessions de louange », y
  // compris ceux d'un seul jour (A1). Le filtre précédent — `end_date > date` —
  // reposait sur l'idée qu'une journée unique n'a rien à rattacher en plus du
  // culte ordinaire ; c'est faux pour une soirée en semaine, un concert ou une
  // veillée, qui n'ont pas de culte ce jour-là et restaient donc sans session
  // possible et sans lien de disponibilité.
  //
  // « Prochain événement » sort du même calcul : il inclut l'événement EN COURS,
  // là où l'ancien `find(e => e.date >= aujourd'hui)` annonçait déjà le suivant
  // dès le premier jour d'une conférence (A3).
  const { evenementsSessions, nbPasses, evenementProchain } = useMemo(() => {
    const tous = specialEvents as SpecialEvent[];
    const aVenir = evenementsAvecSessions(tous, todayStr);
    return {
      evenementsSessions: afficherPasses ? evenementsAvecSessions(tous, todayStr, true) : aVenir,
      nbPasses: tous.length - aVenir.length,
      evenementProchain: prochainEvenement(tous, todayStr),
    };
  }, [specialEvents, todayStr, afficherPasses]);

  function prevMonth() {
    if (month === 0) { setMonth(11); setYear(y => y - 1); }
    else setMonth(m => m - 1);
  }
  function nextMonth() {
    if (month === 11) { setMonth(0); setYear(y => y + 1); }
    else setMonth(m => m + 1);
  }
  /** Retour au mois courant — sans quoi il fallait reculer mois par mois (A6). */
  function moisCourant() {
    setMonth(moisAujourdhui);
    setYear(anneeAujourdhui);
  }
  const surMoisCourant = month === moisAujourdhui && year === anneeAujourdhui;

  /**
   * Supprimer la FICHE d'un événement ne supprime pas ses services : la colonne
   * `sundays.event_id` est en `ON DELETE SET NULL`, jamais `CASCADE` (§ 3 du
   * contrat de conception). Les sessions survivent — mais détachées.
   *
   * Ce détachement a une conséquence qu'un message générique taisait : une
   * participation événementielle est tenue HORS du score d'équité et du Gini
   * (§ 7). Détachées, ces participations y rentrent, rétroactivement, et
   * l'équipe de la conférence bascule d'un coup en « surchargée ». On nomme donc
   * le nombre de sessions concernées dans la confirmation (revue finale).
   */
  async function handleDelete(id: string) {
    const nbSessions = (allSundays as Sunday[])
      .filter(s => s.event_id != null && String(s.event_id) === String(id)).length;

    const avertissement = nbSessions > 0
      ? ` ${nbSessions} session${nbSessions > 1 ? 's' : ''} de louange ${nbSessions > 1 ? 'sont rattachées' : 'est rattachée'} à cet événement : ${nbSessions > 1 ? 'elles ne seront pas supprimées' : 'elle ne sera pas supprimée'}, mais ${nbSessions > 1 ? 'deviendront' : 'deviendra'} ${nbSessions > 1 ? 'des services ordinaires' : 'un service ordinaire'} — leurs participations rentreront alors dans le score d'équité et le coefficient de Gini, rétroactivement.`
      : '';

    const ok = await confirm({
      title: 'Supprimer l\'événement',
      message: `Voulez-vous vraiment supprimer cet événement ? Cette action est irréversible.${avertissement}`,
      confirmLabel: 'Supprimer',
      cancelLabel: 'Annuler',
      variant: 'danger',
    });
    if (!ok) return;
    deleteMutation.mutate(id, {
      onSuccess: () => toast.success('Événement supprimé'),
      onError: (e) => toast.error('Erreur', (e as Error).message),
    });
  }

  function openEdit(e: SpecialEvent) {
    setEditingEvent({
      id: e.id,
      title: e.title,
      date_start: e.date,
      date_end: e.end_date || e.date,
      type: (e.type as EventTypeKey) || 'autre',
      description: e.description || '',
      location: e.location || '',
    });
    setShowModal(true);
  }

  const selectedItems = selectedDate ? (dateMap.get(selectedDate) || []) : [];

  return (
    <div className="max-w-7xl mx-auto">
      <ConfirmModal />
      {/* Header */}
      <div className="flex items-start justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Événements</h1>
          <p className="text-sm text-muted-foreground mt-0.5">Calendrier des cultes et événements de l'équipe</p>
        </div>
        <div className="flex items-center gap-2">
          {/* View toggle */}
          <div className="flex gap-0.5 p-0.5 bg-muted rounded-lg">
            <button
              onClick={() => setViewMode('calendar')}
              title="Vue calendrier"
              className={`p-1.5 rounded-md transition-all ${
                viewMode === 'calendar' ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <Calendar size={15} />
            </button>
            <button
              onClick={() => setViewMode('list')}
              title="Vue liste"
              className={`p-1.5 rounded-md transition-all ${
                viewMode === 'list' ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <List size={15} />
            </button>
          </div>
          {canEdit && (
            <button
              onClick={() => { setEditingEvent(null); setShowModal(true); }}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:opacity-90 transition-opacity"
            >
              <Plus size={15} />
              Nouveau
            </button>
          )}
        </div>
      </div>

      {/* Stats strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
        {[
          { label: 'Cultes à venir', value: upcomingSundayCount, icon: ChurchIcon, colorClass: 'bg-primary/10 text-primary' },
          { label: 'Événements spéciaux', value: upcomingEventCount, icon: Star, colorClass: 'bg-purple-100 text-purple-600 dark:bg-purple-950/50 dark:text-purple-400' },
          { label: 'Dimanche prochain', value: prochainCulte
              ? new Date(prochainCulte.date + 'T00:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })
              : '—', icon: Calendar, colorClass: 'bg-blue-100 text-blue-600 dark:bg-blue-950/50 dark:text-blue-400', isText: true },
          // Titre COMPLET : `split(' ')[0]` affichait « Conférence » pour
          // « Conférence de la jeunesse 2026 », et le même mot pour trois
          // événements différents. La troncature revient au CSS, l'infobulle
          // rend le titre entier lisible (A3).
          { label: 'Prochain événement', value: evenementProchain?.title ?? '—',
            icon: Star, colorClass: 'bg-amber-100 text-amber-600 dark:bg-amber-950/50 dark:text-amber-400', isText: true },
        ].map(s => (
          <div key={s.label} className="bg-card border border-border rounded-xl p-4 shadow-sm flex items-center gap-3">
            <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${s.colorClass}`}>
              <s.icon size={16} />
            </div>
            <div className="min-w-0">
              <p title={typeof s.value === 'string' ? s.value : undefined}
                className={`font-bold leading-tight truncate ${'isText' in s && s.isText ? 'text-sm' : 'text-xl'} text-foreground`}>
                {s.value}
              </p>
              <p className="text-[10px] text-muted-foreground uppercase tracking-wide leading-none mt-0.5">{s.label}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Chaque événement — d'un jour comme d'une semaine — a sa fiche
          « Sessions de louange » : cliquer sur son titre l'ouvre. */}
      {!isLoading && (evenementsSessions.length > 0 || nbPasses > 0) && (
        <div className="bg-card rounded-xl border border-border shadow-sm mb-6 overflow-hidden">
          <div className="px-5 py-3 border-b border-border flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-foreground">Événements et sessions de louange</h2>
              <p className="text-xs text-muted-foreground mt-0.5">Cliquez sur un événement pour gérer ses sessions de louange.</p>
            </div>
            {nbPasses > 0 && (
              <label className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer shrink-0 select-none">
                <input
                  type="checkbox"
                  checked={afficherPasses}
                  onChange={e => setAfficherPasses(e.target.checked)}
                  className="rounded border-input accent-primary"
                />
                Afficher les événements passés ({nbPasses})
              </label>
            )}
          </div>
          {evenementsSessions.length === 0 && (
            <p className="px-5 py-6 text-xs text-muted-foreground text-center">
              Aucun événement à venir. Cochez « Afficher les événements passés » pour revoir les précédents.
            </p>
          )}
          <div className="divide-y divide-border">
            {evenementsSessions.map(e => {
              const typeInfo = getTypeInfo(e.type);
              const isOpen = selectedEventId === e.id;
              return (
                <div key={e.id}>
                  <button
                    onClick={() => setSelectedEventId(id => id === e.id ? null : e.id)}
                    className="w-full flex items-center justify-between gap-3 px-5 py-3 text-left hover:bg-muted/30 transition-colors"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <div className={`w-2 h-2 rounded-full shrink-0 ${typeInfo.dotColor}`} />
                      <span className="text-sm font-medium text-foreground truncate">{e.title}</span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {estTermine(e, todayStr) && (
                        <span className="text-[10px] font-medium px-1.5 py-0.5 rounded-full bg-muted text-muted-foreground">
                          Terminé
                        </span>
                      )}
                      <span className="text-xs text-muted-foreground">
                        {/* Durée plutôt que les dates : un bouton de l'accordéon ne doit pas
                            porter, dans son nom accessible, un texte qu'un autre bouton du
                            panneau (une date de session) pourrait aussi porter.
                            `libelleDuree` accorde le singulier : un événement d'un seul
                            jour affichait « 1 jours » dès qu'il a rejoint ce bloc (A1). */}
                        {libelleDuree(e)}
                      </span>
                      <ChevronDown size={14} className={`text-muted-foreground transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                    </div>
                  </button>
                  {isOpen && (
                    <div className="px-5 pb-4">
                      <SessionsEvenement event={e} canEdit={canEdit} />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {isLoading ? (
        <div className="flex items-center justify-center py-16">
          <Loader2 size={28} className="animate-spin text-primary" />
        </div>
      ) : viewMode === 'calendar' ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* Calendar */}
          <div className="lg:col-span-2 bg-card rounded-xl border border-border shadow-sm overflow-hidden">
            {/* Month nav */}
            <div className="flex items-center justify-between px-5 py-4 border-b border-border">
              <button onClick={prevMonth} aria-label="Mois précédent"
                className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground transition-colors">
                <ChevronLeft size={16} />
              </button>
              <div className="flex items-center gap-2 min-w-0">
                <h2 className="text-base font-bold text-foreground truncate">
                  {MONTHS[month]} {year}
                </h2>
                <button
                  onClick={moisCourant}
                  disabled={surMoisCourant}
                  aria-label="Revenir au mois courant"
                  title="Revenir au mois courant"
                  className="flex items-center gap-1 px-2 py-1 rounded-md border border-border text-[11px] font-medium text-muted-foreground hover:text-foreground hover:bg-muted disabled:opacity-40 disabled:hover:bg-transparent transition-colors"
                >
                  <CalendarDays size={11} /> Aujourd'hui
                </button>
              </div>
              <button onClick={nextMonth} aria-label="Mois suivant"
                className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground transition-colors">
                <ChevronRight size={16} />
              </button>
            </div>

            {/* Day headers + cells — scrollable on mobile */}
            <div className="overflow-x-auto">
              <div className="min-w-[392px]">
            <div className="grid grid-cols-7 border-b border-border">
              {DAYS_SHORT.map(d => (
                <div key={d} className="text-center text-[10px] font-bold text-muted-foreground uppercase py-2">
                  {d}
                </div>
              ))}
            </div>

            {/* Calendar cells */}
            <div className="grid grid-cols-7">
              {calendarDays.map(({ date, day, isCurrentMonth }, idx) => {
                const items = dateMap.get(date) || [];
                const isToday = date === todayStr;
                const isSelected = date === selectedDate;
                const hasSunday = items.some(i => i.type === 'sunday');
                // Les sessions rattachées ne comptent PAS comme cultes : elles
                // s'affichent aux couleurs de leur événement, à côté de lui.
                const sessionItems = items.filter(i => i.type === 'session');
                const specialItems = items.filter(i => i.type === 'special');
                const isLastRow = idx >= 35;
                return (
                  <button
                    key={date}
                    onClick={() => setSelectedDate(date === selectedDate ? null : date)}
                    className={`min-h-[72px] p-1.5 text-left transition-colors border-r border-b border-border/50 hover:bg-muted/40 relative ${
                      !isCurrentMonth ? 'opacity-25' : ''
                    } ${isSelected ? 'bg-primary/8 ring-2 ring-inset ring-primary/40' : ''} ${isLastRow ? 'border-b-0' : ''}`}
                  >
                    <div className={`text-[11px] font-semibold mb-1 w-6 h-6 flex items-center justify-center rounded-full transition-colors ${
                      isToday
                        ? 'bg-primary text-primary-foreground font-bold'
                        : 'text-foreground'
                    }`}>
                      {day}
                    </div>
                    {hasSunday && (
                      <div className="text-[9px] px-1 py-0.5 rounded bg-primary/15 text-primary font-semibold truncate mb-0.5 leading-tight">
                        Culte
                      </div>
                    )}
                    {sessionItems.map((item, si) => {
                      const sess = item.data as Sunday;
                      const ti = getTypeInfo(sess.event_type ?? undefined);
                      return (
                        <div key={`s${si}`} title={sess.label || sess.event_title || 'Session de louange'}
                          className={`text-[9px] px-1 py-0.5 rounded font-medium truncate mb-0.5 leading-tight ${ti.bg} ${ti.text}`}>
                          ♪ {sess.label || 'Louange'}
                        </div>
                      );
                    })}
                    {specialItems.slice(0, 2).map((item, si) => {
                      const e = item.data as SpecialEvent;
                      const ti = getTypeInfo(e.type);
                      return (
                        // Titre COMPLET, tronqué par `truncate` : `split(' ')[0]`
                        // réduisait « Camp de jeunes » et « Camp des familles » au
                        // même « Camp ». L'infobulle donne le titre entier (A3).
                        <div key={si} title={e.title}
                          className={`text-[9px] px-1 py-0.5 rounded font-medium truncate mb-0.5 leading-tight ${ti.bg} ${ti.text}`}>
                          {e.title}
                        </div>
                      );
                    })}
                    {specialItems.length > 2 && (
                      <div className="text-[9px] text-muted-foreground">+{specialItems.length - 2}</div>
                    )}
                  </button>
                );
              })}
            </div>
              </div>{/* /min-w wrapper */}
            </div>{/* /overflow-x-auto */}

            {/* Legend */}
            <div className="flex flex-wrap items-center gap-3 px-5 py-3 border-t border-border bg-muted/20">
              <span className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
                <span className="w-2 h-2 rounded-sm bg-primary/20 inline-block" />Culte
              </span>
              {/* Les CINQ types : la légende s'arrêtait à trois, laissant
                  « Formation » et « Autre » colorés sans explication (A6). */}
              {EVENT_TYPES.map(t => (
                <span key={t.key} className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
                  <span className={`w-2 h-2 rounded-sm ${t.dotColor.replace('bg-', 'bg-')}/30 inline-block`} />
                  {t.label}
                </span>
              ))}
            </div>
          </div>

          {/* Day detail sidebar */}
          <div className="bg-card rounded-xl border border-border shadow-sm p-4">
            <DayDetailPanel
              date={selectedDate}
              items={selectedItems}
              canEdit={canEdit}
              onEdit={openEdit}
              onDelete={handleDelete}
            />
          </div>
        </div>
      ) : (
        // Liste view
        <div className="bg-card rounded-xl border border-border shadow-sm overflow-hidden">
          {upcomingItems.length === 0 ? (
            <div className="px-6 py-12 text-center">
              <Calendar size={32} className="mx-auto mb-3 text-muted-foreground/30" />
              <p className="text-sm text-muted-foreground">Aucun événement à venir</p>
            </div>
          ) : (
            <div className="divide-y divide-border">
              {upcomingItems.map((item, i) => {
                const isCulte = item.typeKey === 'culte' || item.typeKey === 'jeunesse';
                const typeInfo = isCulte ? null : getTypeInfo(item.typeKey);
                const d = new Date(item.date + 'T00:00:00');
                const box = {
                  day: d.toLocaleDateString('fr-FR', { day: '2-digit' }),
                  month: d.toLocaleDateString('fr-FR', { month: 'short' }).replace('.', ''),
                  wday: d.toLocaleDateString('fr-FR', { weekday: 'short' }),
                };
                const isToday = item.date === todayStr;
                return (
                  <div key={i} className="flex items-center gap-4 px-5 py-3.5 hover:bg-muted/30 transition-colors">
                    {/* Date block */}
                    <div className={`shrink-0 w-10 text-center rounded-lg py-0.5 ${isToday ? 'bg-primary/10' : ''}`}>
                      <p className="text-[10px] font-bold text-muted-foreground uppercase leading-none">{box.wday}</p>
                      <p className={`text-lg font-black leading-tight ${isToday ? 'text-primary' : 'text-foreground'}`}>{box.day}</p>
                      <p className="text-[10px] text-muted-foreground uppercase">{box.month}</p>
                    </div>
                    <div className="w-px h-8 bg-border shrink-0" />

                    {/* Color dot */}
                    {typeInfo ? (
                      <div className={`w-2.5 h-2.5 rounded-full shrink-0 ${typeInfo.dotColor}`} />
                    ) : (
                      <ChurchIcon size={14} className="text-primary shrink-0" />
                    )}

                    {/* Label */}
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-foreground truncate">{item.label}</p>
                      {item.location && (
                        <p className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5">
                          <MapPin size={10} />{item.location}
                        </p>
                      )}
                    </div>

                    {/* Badge */}
                    {typeInfo ? (
                      <span className={`text-[10px] font-medium px-2 py-0.5 rounded-full border shrink-0 ${typeInfo.bg} ${typeInfo.text} ${typeInfo.border}`}>
                        {typeInfo.label}
                      </span>
                    ) : item.isJeunesse ? (
                      <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-purple-100 text-purple-700 dark:bg-purple-950/50 dark:text-purple-300 shrink-0">
                        Jeunesse
                      </span>
                    ) : (
                      <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-primary/10 text-primary shrink-0">
                        Culte
                      </span>
                    )}

                    {canEdit && item.id && (
                      <button
                        onClick={() => handleDelete(item.id!)}
                        aria-label={`Supprimer la fiche de l'événement « ${item.label} »`}
                        title="Supprimer la fiche : les sessions de louange rattachées sont détachées, pas supprimées"
                        className="p-1.5 rounded-md text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors shrink-0"
                      >
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Modal */}
      {showModal && (
        <EventModal
          initial={editingEvent ?? undefined}
          onClose={() => { setShowModal(false); setEditingEvent(null); }}
          onSaved={() => {
            invaliderEvenements();
            setShowModal(false);
            setEditingEvent(null);
          }}
        />
      )}
    </div>
  );
}
