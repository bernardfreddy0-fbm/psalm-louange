import { useState, useMemo, useCallback, useEffect } from 'react';
import { toast } from '@/components/ui/toast';
import { couleurTypeEvenement } from '@/lib/typesEvenement';
import { exportPlanningPDF, sharePlanningPDF } from '@/lib/exportPlanningPDF';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  getPlanningAnnee,
  getMembersForPlanning,
  assignSunday,
  getAllAbsences,
  type Sunday,
  type Member,
  type AbsenceWithMember,
} from '@/lib/api';
import { fetchYoutubeVideos, type YoutubeVideo } from '@/lib/youtube';
import { useAuth } from '@/contexts/AuthContext';
import { filterMembersToScope, isDepartmentScoped } from '@/lib/scope';
import {
  Calendar, CalendarDays, BarChart3, Settings,
  Search, Loader2, ShieldAlert, FileSpreadsheet, RefreshCw, Share2, CalendarPlus, ChurchIcon, Lock,
  ChevronLeft, ChevronRight, CalendarRange,
} from 'lucide-react';
import { PreparerAnneeModal } from '@/components/planning/PreparerAnneeModal';
import { anneesProposees } from '@/lib/preparerAnnee';
import ServiceFormModal from '@/components/planning/ServiceFormModal';
import {
  type MemberOption,
  type EditState,
  type PoleKey,
  MONTHS,
  lockSunday,
} from '@/components/planning/planningTypes';
import { generateMonthAssignments } from '@/components/planning/autoGenerate';
import { EditModal } from '@/components/planning/EditModal';
import { YearView } from '@/components/planning/YearView';
import { StatsView } from '@/components/planning/StatsView';
import { ConfigView } from '@/components/planning/ConfigView';
import { GeneratePreviewModal } from '@/components/planning/GeneratePreviewModal';
import { MonthKanban } from '@/components/planning/MonthKanban';
import { AbsencesAVenir } from '@/components/planning/AbsencesAVenir';
import { cleDate, depuisCle } from '@/lib/calendrierDates';
import { absencesEffectives } from '@/lib/presence';
import { servicesDuMois, evenementsDuMois, filtrerParEvenement, FILTRE_CULTES } from '@/components/planning/filtreServices';
import { invaliderServices } from '@/lib/invaliderServices';
import { exportPlanningEvenementPDF } from '@/lib/exportPlanningPDF';
import { getSpecialEvents, type SpecialEvent } from '@/lib/api';


// ── Types ─────────────────────────────────────────────────────────────────────

type ViewTab = 'month' | 'year' | 'stats' | 'config';

// ── Main page ─────────────────────────────────────────────────────────────────

export default function PlanningGestionPage() {
  const { hasPermission, user } = useAuth();
  const scoped = isDepartmentScoped(user);
  const qc = useQueryClient();

  const now = new Date();
  // L'année se choisit : préparer les équipes de l'année suivante en fait partie.
  const [selectedYear, setSelectedYear] = useState(now.getFullYear());
  const annees = anneesProposees(now.getFullYear());
  const [showPreparerAnnee, setShowPreparerAnnee] = useState(false);
  const [selectedMonth, setSelectedMonth] = useState(now.getMonth());
  const [viewTab, setViewTab] = useState<ViewTab>('month');
  const [search, setSearch] = useState('');
  const [editTarget, setEditTarget] = useState<EditState | null>(null);
  const [lockingId, setLockingId] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);
  const [previewVariants, setPreviewVariants] = useState<ReturnType<typeof generateMonthAssignments>[] | null>(null);
  const [activeVariant, setActiveVariant] = useState(0);
  const [skipExisting, setSkipExisting] = useState(false);
  const [showServiceForm, setShowServiceForm] = useState(false);
  /** Filtre par événement (conférence, camp…) sur les services du mois affiché. 'all' = pas de filtre. */
  const [eventFilter, setEventFilter] = useState<string>('all');

  const isAdmin = hasPermission('planning_edit');

  const { data: allSundays = [], isLoading } = useQuery({
    queryKey: ['full-planning', selectedYear],
    queryFn: () => getPlanningAnnee(selectedYear),
    staleTime: 60000,
    enabled: isAdmin,
  });

  const { data: rawMembers = [] } = useQuery({
    queryKey: ['members-planning'],
    queryFn: getMembersForPlanning,
    staleTime: 300000,
    enabled: isAdmin,
  });

  // Le backend filtre déjà is_active=1 et member_visible=1
  // Périmètre : un admin de département ne peut assigner que les membres de son (ses) département(s).
  const scopedRaw = filterMembersToScope(user, rawMembers as Member[]);
  // Dédupliquer par id pour robustesse
  const members: MemberOption[] = [...new Map(
    scopedRaw.map(m => [String(m.id), m])
  ).values()]
    .map(m => ({ id: String(m.id), first_name: m.first_name, last_name: m.last_name, role: m.role || '' }));

  // Toutes les absences (pour filtrage dans EditModal)
  const { data: absencesDeclarees = [] } = useQuery<AbsenceWithMember[]>({
    queryKey: ['all-absences'],
    queryFn: getAllAbsences,
    staleTime: 60000,
    enabled: isAdmin,
  });
  // + une absence d'un jour pour chaque « Je ne peux plus » d'un membre sur un
  // service (`lib/presence.ts`). Sans elle, un refus restait invisible : la
  // génération pouvait reprogrammer le membre, et le kanban ne le barrait pas.
  const allAbsences = useMemo(
    () => absencesEffectives(absencesDeclarees, allSundays as Sunday[]),
    [absencesDeclarees, allSundays],
  );

  const { data: ytVideos = [] } = useQuery<YoutubeVideo[]>({
    queryKey: ['youtube-videos'],
    queryFn: fetchYoutubeVideos,
    staleTime: 30 * 60 * 1000,
    enabled: isAdmin,
  });

  // Year-wide stats
  const yearStats = useMemo(() => {
    const s = allSundays as Sunday[];
    const jeunesseCount = s.filter(x => x.is_jeunesse).length;
    const dirigeants = new Set(s.filter(x => x.dirigeant_id).map(x => x.dirigeant_id));
    const choristes = new Set(s.flatMap(x => (x.assignments?.choriste ?? []).map(p => p.user_id)));
    const musiciens = new Set(s.flatMap(x =>
      (['piano','batterie','guitare_elec','guitare_acou','basse'] as PoleKey[]).flatMap(k =>
        (x.assignments?.[k] ?? []).map(p => p.user_id)
      )
    ));
    return [
      // Un chiffre par case, sans couleur : la couleur ne disait rien. La case
      // « Modifiés » affichait un 0 codé en dur ; elle est retirée.
      { v: s.length,          l: 'Services' },
      { v: jeunesseCount,     l: 'Cultes jeunesse' },
      { v: dirigeants.size,   l: 'Dirigeants' },
      { v: choristes.size,    l: 'Choristes' },
      { v: musiciens.size,    l: 'Musiciens' },
    ];
  }, [allSundays]);

  // Services du mois, AVANT le filtre par événement. Sert uniquement à composer
  // les pastilles de filtre : les calculer sur la liste déjà filtrée effacerait
  // les autres événements du mois dès qu'on en sélectionne un.
  const monthSundaysAvantEvenement = useMemo(
    () => servicesDuMois(allSundays as Sunday[], selectedMonth, search),
    [allSundays, selectedMonth, search],
  );

  // Événements présents parmi les services du mois affiché — alimente le filtre.
  // Les événements complets — `monthEventOptions` ne porte qu'id/titre/type,
  // alors que l'export d'un événement a besoin de ses dates de début et de fin.
  const { data: evenementsComplets = [] } = useQuery({
    queryKey: ['special-events'],
    queryFn: getSpecialEvents,
    staleTime: 300000,
  });

  const monthEventOptions = useMemo(
    () => evenementsDuMois(monthSundaysAvantEvenement),
    [monthSundaysAvantEvenement],
  );

  // Le filtre d'événement ne survit pas à un changement de mois : l'événement
  // sélectionné pourrait ne plus concerner aucun service du nouveau mois.
  useEffect(() => {
    setEventFilter('all');
  }, [selectedMonth]);

  // ⚠️ Liste UNIQUE du mois, TOUS les filtres visibles appliqués (recherche ET
  // événement). Le rendu, la génération, l'export et le partage lisent celle-ci
  // et jamais une autre : une action ne doit pas porter au-delà de ce que
  // l'écran montre. La version d'avant gardait la liste filtrée pour le seul
  // kanban, et `handleGenerate` réécrivait tout le mois — services invisibles
  // compris, `skipExisting` décoché par défaut (revue finale).
  const monthSundays = useMemo(
    () => filtrerParEvenement(monthSundaysAvantEvenement, eventFilter),
    [monthSundaysAvantEvenement, eventFilter],
  );

  const VIEW_TABS: { key: ViewTab; label: string; icon: React.ReactNode }[] = [
    { key: 'month', label: 'Par mois',      icon: <CalendarDays className="w-4 h-4" /> },
    { key: 'year',  label: 'Vue annuelle',  icon: <Calendar className="w-4 h-4" /> },
    { key: 'stats', label: 'Statistiques',  icon: <BarChart3 className="w-4 h-4" /> },
    { key: 'config',label: 'Configuration', icon: <Settings className="w-4 h-4" /> },
  ];

  const handleSaved = () => {
    invaliderServices(qc);
    setEditTarget(null);
  };

  const handleServiceCreated = () => invaliderServices(qc);

  /**
   * L'événement sélectionné, s'il y en a un — avec ses dates.
   *
   * Sa présence change la PORTÉE de l'export : un événement ne se découpe pas
   * par mois. La Conférence 2026 court du 29 octobre au 1er novembre ; exporter
   * « le mois d'octobre filtré sur la conférence » en livrait les trois
   * premières soirées et laissait le dimanche de clôture dans un autre fichier.
   */
  const evenementSelectionne = useMemo(
    () => (evenementsComplets as SpecialEvent[]).find(e => String(e.id) === eventFilter) ?? null,
    [evenementsComplets, eventFilter],
  );

  /** Les services à exporter, et le titre qui les décrit honnêtement. */
  const portee = useCallback((): { services: Sunday[]; evenement: SpecialEvent | null } => {
    if (evenementSelectionne) {
      // Toutes les sessions de l'événement, quel que soit leur mois.
      const sessions = (allSundays as Sunday[])
        .filter(s => String(s.event_id) === eventFilter)
        .sort((a, b) => a.date.localeCompare(b.date)
          || (a.start_time ?? '').localeCompare(b.start_time ?? ''));
      return { services: sessions, evenement: evenementSelectionne };
    }
    return {
      services: (viewTab === 'month' ? monthSundays : allSundays) as Sunday[],
      evenement: null,
    };
  }, [allSundays, monthSundays, viewTab, eventFilter, evenementSelectionne]);

  const handleExport = useCallback(() => {
    const { services, evenement } = portee();
    if (services.length === 0) return;
    if (evenement) {
      exportPlanningEvenementPDF(services, evenement);
      return;
    }
    exportPlanningPDF(services, selectedMonth, selectedYear);
  }, [portee, selectedMonth, selectedYear]);

  const [sharing, setSharing] = useState(false);
  const handleShare = useCallback(async () => {
    const { services, evenement } = portee();
    if (services.length === 0) return;
    // Un événement se partage entier lui aussi : découper par mois ici
    // recréerait l'incohérence que l'export vient de corriger.
    if (evenement) {
      exportPlanningEvenementPDF(services, evenement);
      return;
    }
    setSharing(true);
    const result = await sharePlanningPDF(services, selectedMonth, selectedYear);
    setSharing(false);
    if (result === 'error') toast.error('Erreur de partage');
  }, [portee, selectedMonth, selectedYear]);

  const handleGenerate = () => {
    if (monthSundays.length === 0) return;
    let sundaysToProcess = monthSundays as Sunday[];
    if (skipExisting) {
      sundaysToProcess = sundaysToProcess.filter(s => !s.dirigeant_id);
    }
    if (sundaysToProcess.length === 0) {
      toast.info('Génération impossible', 'Tous les services affichés ont déjà un dirigeant assigné.');
      return;
    }
    // Générer 3 variantes indépendantes avec randomize
    // allAbsences est injecté pour exclure les membres absents de chaque dimanche
    const variants = [
      generateMonthAssignments(sundaysToProcess, members, allAbsences, true),
      generateMonthAssignments(sundaysToProcess, members, allAbsences, true),
      generateMonthAssignments(sundaysToProcess, members, allAbsences, true),
    ];
    setActiveVariant(0);
    setPreviewVariants(variants);
  };

  const handleConfirmGenerate = async () => {
    if (!previewVariants) return;
    const selected = previewVariants[activeVariant];
    setGenerating(true);
    try {
      for (const a of selected) {
        await assignSunday(a.sundayId, { dirigeant_id: a.dirigeant_id || null, poles: a.poles });
      }
      invaliderServices(qc);
      setPreviewVariants(null);
    } catch (e) {
      toast.error('Erreur', (e as Error).message);
    } finally {
      setGenerating(false);
    }
  };

  const handleLock = async (s: Sunday) => {
    setLockingId(s.id);
    try {
      await lockSunday(s.id, !s.is_locked);
      invaliderServices(qc);
    } catch (e) {
      toast.error('Erreur', (e as Error).message);
    } finally {
      setLockingId(null);
    }
  };

  if (!isAdmin) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[50vh] text-center gap-4">
        <ShieldAlert size={40} className="text-muted-foreground" />
        <p className="text-lg font-semibold text-foreground">Accès réservé</p>
        <p className="text-sm text-muted-foreground">Cette page est accessible aux responsables louange uniquement.</p>
      </div>
    );
  }

  return (
    <div>
      {scoped && (
        <p className="mb-4 flex items-center gap-2 text-sm text-muted-foreground">
          <Lock size={16} strokeWidth={1.75} className="shrink-0" aria-hidden />
          Vous ne pouvez assigner que les membres de votre (vos) département(s)
        </p>
      )}
      {/* Header — empile sur mobile */}
      <div className="flex flex-col gap-4 mb-6 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <div className="flex items-center gap-1">
            <h1 className="text-3xl font-semibold leading-tight text-foreground">
              Planning louange {selectedYear}
            </h1>
            <button
              onClick={() => setSelectedYear(y => y - 1)}
              disabled={selectedYear <= annees[0]}
              aria-label="Année précédente"
              className="ml-2 flex h-9 w-9 items-center justify-center rounded-md border border-border bg-card hover:bg-muted disabled:opacity-40 touch-manipulation"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              onClick={() => setSelectedYear(y => y + 1)}
              disabled={selectedYear >= annees[annees.length - 1]}
              aria-label="Année suivante"
              className="flex h-9 w-9 items-center justify-center rounded-md border border-border bg-card hover:bg-muted disabled:opacity-40 touch-manipulation"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
          <p className="mt-1 text-sm text-muted-foreground tabular-nums">
            {(allSundays as Sunday[]).length} services planifiés
          </p>
        </div>
        <div className="flex flex-wrap gap-2 items-center">
          <button
            onClick={() => setShowServiceForm(true)}
            className="flex h-9 items-center gap-1.5 px-3 rounded-md border border-border bg-card text-foreground text-sm font-medium hover:bg-muted active:bg-muted transition-colors touch-manipulation"
          >
            <CalendarPlus className="w-4 h-4" /> Ajouter un service
          </button>
          <button
            onClick={() => setShowPreparerAnnee(true)}
            disabled={isLoading}
            className="flex h-9 items-center gap-1.5 px-3 rounded-md border border-border bg-card text-foreground text-sm font-medium hover:bg-muted active:bg-muted transition-colors disabled:opacity-40 touch-manipulation"
          >
            <CalendarRange className="w-4 h-4" /> Préparer l’année {selectedYear}
          </button>
          {viewTab === 'month' && (
            <>
              <label className="flex items-center gap-1.5 text-xs text-muted-foreground cursor-pointer">
                <input
                  type="checkbox"
                  checked={skipExisting}
                  onChange={e => setSkipExisting(e.target.checked)}
                  className="w-4 h-4 rounded accent-primary"
                />
                <span className="hidden sm:inline">Conserver assignations existantes</span>
                <span className="sm:hidden">Conserver existantes</span>
              </label>
              <button
                onClick={handleGenerate}
                disabled={generating || monthSundays.length === 0 || members.length === 0}
                className="flex h-9 items-center gap-1.5 px-3 rounded-md border border-border bg-card text-foreground text-sm font-medium hover:bg-muted active:bg-muted transition-colors disabled:opacity-40 touch-manipulation"
              >
                {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
                Régénérer
              </button>
            </>
          )}
          <button
            onClick={handleShare}
            disabled={sharing || (viewTab === 'month' ? monthSundays : allSundays).length === 0}
            className="flex h-9 items-center gap-1.5 px-3 rounded-md border border-border bg-card text-foreground text-sm font-medium hover:bg-muted active:bg-muted transition-colors disabled:opacity-40 touch-manipulation"
          >
            {sharing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Share2 className="w-4 h-4" />}
            <span className="hidden sm:inline">Partager</span>
            <span className="sm:hidden">WhatsApp</span>
          </button>
          <button
            onClick={handleExport}
            disabled={(viewTab === 'month' ? monthSundays : allSundays).length === 0}
            className="flex h-9 items-center gap-1.5 px-3 rounded-md border border-border bg-card text-foreground text-sm font-medium hover:bg-muted active:bg-muted transition-colors disabled:opacity-40 touch-manipulation"
          >
            <FileSpreadsheet className="w-4 h-4" /> Export PDF
          </button>
        </div>
      </div>

      {/* Stats bar */}
      <dl className="mb-5 grid grid-cols-2 overflow-hidden rounded-xl border border-border bg-card sm:grid-cols-5">
        {yearStats.map((s, i) => (
          <div key={s.l} className={`-ml-px -mt-px border-l border-t border-border px-4 py-3 ${i === yearStats.length - 1 ? 'col-span-2 sm:col-span-1' : ''}`}>
            <dt className="text-sm text-muted-foreground">{s.l}</dt>
            <dd className="mt-1 text-2xl font-medium leading-none tabular-nums text-foreground">{isLoading ? '—' : s.v}</dd>
          </div>
        ))}
      </dl>

      {/* View tabs */}
      <div className="flex gap-1 mb-4 overflow-x-auto pb-1 -mx-1 px-1">
        {VIEW_TABS.map(t => (
          <button key={t.key} onClick={() => setViewTab(t.key)}
            className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium whitespace-nowrap transition-colors touch-manipulation ${
              viewTab === t.key ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground hover:bg-muted'
            }`}>
            {t.icon} {t.label}
          </button>
        ))}
      </div>

      {/* === MONTH VIEW === */}
      {viewTab === 'month' && (
        <>
          {/* Ce que les membres ont déjà déclaré, mis sous les yeux AVANT de remplir
              le planning — et non découvert dans le kanban, mois par mois. */}
          {!isLoading && (
            <AbsencesAVenir
              services={allSundays as Sunday[]}
              membres={members}
              absences={allAbsences}
              onVoir={date => {
                setSelectedMonth(depuisCle(date).getMonth());
                setEventFilter('all');
                setSearch('');
              }}
              onRemplace={() => invaliderServices(qc)}
            />
          )}

          {/* Month tabs — scrollable horizontalement */}
          <div className="flex gap-1 mb-4 overflow-x-auto pb-1 -mx-1 px-1 scrollbar-none">
            {MONTHS.map((m, i) => {
              const count = (allSundays as Sunday[]).filter(s => new Date(s.date).getMonth() === i).length;
              return (
                <button key={m} onClick={() => setSelectedMonth(i)}
                  className={`px-3 py-2 rounded-lg text-xs font-medium whitespace-nowrap transition-colors touch-manipulation ${
                    selectedMonth === i ? 'bg-foreground text-card' : 'text-muted-foreground hover:text-foreground'
                  }`}>
                  {m} {count > 0 && <span className="ml-1 text-[11px] opacity-60">({count})</span>}
                </button>
              );
            })}
          </div>

          {/* Search bar — pleine largeur sur mobile */}
          <div className="flex items-center gap-3 mb-4">
            <div className="relative flex-1 sm:flex-none">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
              <input
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Rechercher par dirigeant…"
                aria-label="Rechercher par dirigeant"
                className="pl-8 pr-3 py-2 rounded-lg border border-input bg-background text-sm w-full sm:w-52"
              />
            </div>
            <span className="text-xs text-muted-foreground whitespace-nowrap">
              {monthSundays.length} service{monthSundays.length !== 1 ? 's' : ''}
            </span>
          </div>

          {/* Filtre par événement — n'apparaît que si le mois compte un service rattaché */}
          {monthEventOptions.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 mb-4" role="group" aria-label="Filtrer par événement">
              <button
                onClick={() => setEventFilter('all')}
                className={`px-2 py-1 rounded-full border text-[11px] font-medium transition-colors ${
                  eventFilter === 'all'
                    ? 'bg-foreground text-card border-foreground'
                    : 'border-border text-muted-foreground hover:bg-muted'
                }`}
              >
                Tous
              </button>
              {/* « Cultes » : l'inverse des pastilles d'événement. Sans elle, on
                  pouvait isoler une conférence mais pas le planning ordinaire,
                  et l'export du mois mêlait les soirées aux cultes. */}
              <button
                onClick={() => setEventFilter(FILTRE_CULTES)}
                className={`flex items-center gap-1.5 px-2 py-1 rounded-full border text-[11px] font-medium transition-colors ${
                  eventFilter === FILTRE_CULTES
                    ? 'bg-primary/15 text-primary border-primary/30'
                    : 'border-border text-muted-foreground hover:bg-muted'
                }`}
              >
                <ChurchIcon className="w-3 h-3 shrink-0" />
                Cultes
              </button>
              {monthEventOptions.map(ev => {
                const c = couleurTypeEvenement(ev.type);
                const active = eventFilter === ev.id;
                return (
                  <button
                    key={ev.id}
                    onClick={() => setEventFilter(ev.id)}
                    className={`flex items-center gap-1.5 px-2 py-1 rounded-full border text-[11px] font-medium transition-colors ${
                      active ? `${c.fond} ${c.texte} ${c.bordure}` : 'border-border text-muted-foreground hover:bg-muted'
                    }`}
                  >
                    <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${c.dot}`} />
                    {ev.title}
                  </button>
                );
              })}
            </div>
          )}

          {/* Kanban Board */}
          {isLoading ? (
            <div className="flex items-center justify-center py-16">
              <Loader2 size={28} className="animate-spin text-primary" />
            </div>
          ) : monthSundays.length === 0 ? (
            <div className="bg-card rounded-lg border border-border px-6 py-12 text-center">
              <Calendar size={32} className="mx-auto mb-3 text-muted-foreground/30" />
              <p className="text-muted-foreground text-sm">
                {search
                  ? 'Aucun résultat pour cette recherche'
                  : eventFilter !== 'all'
                    ? 'Aucun service pour cet événement ce mois-ci'
                    : `Aucun service planifié pour ${MONTHS[selectedMonth]} ${selectedYear}`}
              </p>
            </div>
          ) : (
            <MonthKanban
              sundays={monthSundays}
              members={members}
              absences={allAbsences}
              videos={ytVideos}
              onLock={handleLock}
              lockingId={lockingId}
              onRefresh={() => qc.invalidateQueries({ queryKey: ['full-planning'] })}
            />
          )}
        </>
      )}

      {/* === YEAR VIEW === */}
      {viewTab === 'year' && (
        isLoading ? (
          <div className="flex items-center justify-center py-16"><Loader2 size={28} className="animate-spin text-primary" /></div>
        ) : (
          <YearView sundays={allSundays as Sunday[]} />
        )
      )}

      {/* === STATS VIEW === */}
      {viewTab === 'stats' && (
        isLoading ? (
          <div className="flex items-center justify-center py-16"><Loader2 size={28} className="animate-spin text-primary" /></div>
        ) : (
          <StatsView sundays={allSundays as Sunday[]} />
        )
      )}

      {/* === CONFIG VIEW === */}
      {viewTab === 'config' && <ConfigView members={members} />}

      {/* Edit modal */}
      {editTarget && (
        <EditModal
          edit={editTarget}
          members={members}
          absences={allAbsences}
          onClose={() => setEditTarget(null)}
          onSaved={handleSaved}
        />
      )}

      {/* Nouveau service */}
      {showServiceForm && (
        <ServiceFormModal
          onClose={() => setShowServiceForm(false)}
          onSaved={handleServiceCreated}
        />
      )}

      {/* Préparer l'année : crée les dimanches manquants de l'année choisie */}
      {showPreparerAnnee && (
        <PreparerAnneeModal
          annee={selectedYear}
          services={allSundays as Sunday[]}
          aujourdhui={cleDate(new Date())}
          onClose={() => setShowPreparerAnnee(false)}
          onDone={() => invaliderServices(qc)}
        />
      )}

      {/* Generate preview modal */}
      {previewVariants && (
        <GeneratePreviewModal
          variants={previewVariants}
          activeVariant={activeVariant}
          onSelectVariant={setActiveVariant}
          sundays={allSundays as Sunday[]}
          members={members}
          onConfirm={handleConfirmGenerate}
          onClose={() => setPreviewVariants(null)}
          generating={generating}
        />
      )}
    </div>
  );
}
