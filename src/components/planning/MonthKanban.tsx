import { useState, useEffect, useRef } from 'react';
import { toast } from '@/components/ui/toast';
import { assignSunday, getAbsentMemberIds, type Sunday, type AbsenceWithMember } from '@/lib/api';
import {
  type EditState,
  type MemberOption,
  KANBAN_ROWS,
  ROW_CHIP_COLOR,
  buildEditState,
  getInitials,
  isPast,
} from './planningTypes';
import { shareOnWhatsApp, partagerDispoSurWhatsApp } from './whatsapp';
import { trierParNom, cleAnnuaire } from '@/lib/triNoms';
import { couleurTypeEvenement } from '@/lib/typesEvenement';
import { supprimerServiceAvecConfirmation } from '@/lib/pertesService';
import { useConfirm } from '@/components/ui/ConfirmDialog';
import { Lock, Unlock, X, Loader2, Check, Plus, Search, Moon, Share2, CheckCircle2, PlaySquare, Trash2, AlertTriangle } from 'lucide-react';
import { findVideoForSunday, type YoutubeVideo } from '@/lib/youtube';
import { YoutubeVideoModal } from '@/components/YoutubeVideoModal';

// ── Groupes visuels ───────────────────────────────────────────────────────────

const GROUPS = [
  {
    key:       'chant',
    label:     'Chant',
    rows:      ['dirigeant', 'choriste'],
    banner:    'bg-muted',
    rowBg:     '',
    sectionBg: '',
  },
  {
    key:       'musiciens',
    label:     'Musiciens',
    rows:      ['piano', 'batterie', 'guitare_elec', 'guitare_acou', 'basse'],
    banner:    'bg-muted',
    rowBg:     '',
    sectionBg: '',
  },
  {
    key:       'technique',
    label:     'Technique',
    rows:      ['sonorisation', 'projection', 'video'],
    banner:    'bg-muted',
    rowBg:     '',
    sectionBg: '',
  },
] as const;

// ── Helpers ───────────────────────────────────────────────────────────────────

/** Date lisible dans le nom accessible d'un bouton : « 29 octobre ». */
function fmtDateCourte(date: string): string {
  return new Date(date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });
}

function getConfirmationStats(s: Sunday): { confirmed: number; total: number } {
  const asgmt = s.assignments ?? {};
  let confirmed = 0, total = 0;
  if (s.dirigeant_id) total++;
  for (const people of Object.values(asgmt)) {
    for (const p of people) {
      total++;
      // `unknown` : l'API a pu renvoyer `true` au lieu de '1' — les deux comptent.
      const c: unknown = p.confirmed;
      if (c === '1' || c === true) confirmed++;
    }
  }
  return { confirmed, total };
}

function getCategoryDots(edit: EditState): boolean[] {
  return [
    !!edit.dirigeant_id,
    (edit.poles.choriste ?? []).length > 0,
    ['piano', 'batterie', 'guitare_elec', 'guitare_acou', 'basse'].some(k => (edit.poles[k] ?? []).length > 0),
    ['sonorisation', 'projection', 'video'].some(k => (edit.poles[k] ?? []).length > 0),
  ];
}

function CategoryDots({ dots }: { dots: boolean[] }) {
  return (
    <div className="flex gap-0.5">
      {dots.map((filled, i) => (
        <span key={i} className={`w-1.5 h-1.5 rounded-full ${filled ? 'bg-emerald-500' : 'bg-muted-foreground/30'}`} />
      ))}
    </div>
  );
}

// ── Chip partagé ──────────────────────────────────────────────────────────────

function MemberChip({
  name, absent, rowKey, locked, onRemove,
}: {
  name: string; absent: boolean; rowKey: string; locked: boolean; onRemove: () => void;
}) {
  return (
    <span
      title={absent ? `${name} — absent ce dimanche` : name}
      className={`inline-flex items-center gap-1 text-xs px-2 py-1 rounded-md border font-medium max-w-[170px] leading-tight ${
        absent
          ? 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-700/60 dark:bg-amber-950/40 dark:text-amber-200'
          : (ROW_CHIP_COLOR[rowKey] ?? 'border-border bg-card text-foreground')
      }`}
    >
      {absent && <AlertTriangle size={12} strokeWidth={2} className="shrink-0" aria-label="absent" />}
      {/* Prénom ET nom. Le prénom seul ne distingue pas les homonymes :
          l'équipe compte trois Bernard, deux Nicolas et quatre Marie-.
          Trier une liste de prénoms ambigus ne sert pas à grand-chose.
          Plafond porté à 170 px pour loger « Marie-Michelle Hilaire », le nom
          le plus long ; `truncate` reste le filet et `title` donne le nom
          entier au survol. */}
      <span className="truncate">{name}</span>
      {!locked && (
        <button
          onClick={e => { e.stopPropagation(); onRemove(); }}
          aria-label={`Retirer ${name}`}
          className="-mr-1 ml-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground touch-manipulation"
        >
          <X size={12} strokeWidth={2} aria-hidden />
        </button>
      )}
    </span>
  );
}

// ── Pastille « tap pour basculer » + grille ────────────────────────────────────
// Surface partagée par la modale desktop et le bottom-sheet mobile.

function PickerPill({
  name, state, onClick,
}: {
  name: string; state: 'on' | 'off' | 'absent'; onClick?: () => void;
}) {
  const initials = getInitials(name);
  const base = 'inline-flex items-center gap-1.5 pl-1 pr-2.5 py-1 rounded-full text-xs border transition-colors touch-manipulation';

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
      <span className={`w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-semibold ${
        on ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground'
      }`}>
        {initials}
      </span>
      {name}
      {on ? <Check size={12} /> : <Plus size={12} className="text-muted-foreground" />}
    </button>
  );
}

function MemberPillGrid({
  assigned, available, absent, onToggle, emptyHint,
}: {
  assigned: MemberOption[];
  available: MemberOption[];
  absent: MemberOption[];
  onToggle: (id: string) => void;
  emptyHint?: string;
}) {
  const isEmpty = assigned.length === 0 && available.length === 0 && absent.length === 0;
  return (
    <div className="flex flex-wrap gap-1.5">
      {assigned.map(m => (
        <PickerPill key={m.id} name={`${m.first_name} ${m.last_name}`} state="on" onClick={() => onToggle(m.id)} />
      ))}
      {available.map(m => (
        <PickerPill key={m.id} name={`${m.first_name} ${m.last_name}`} state="off" onClick={() => onToggle(m.id)} />
      ))}
      {absent.map(m => (
        <PickerPill key={m.id} name={`${m.first_name} ${m.last_name}`} state="absent" />
      ))}
      {isEmpty && (
        <span className="text-xs text-muted-foreground italic">{emptyHint ?? 'Aucun membre'}</span>
      )}
    </div>
  );
}

// ── Bottom sheet mobile ────────────────────────────────────────────────────────
// Composant isolé pour éviter les problèmes de closure dans le composant parent.

interface SheetProps {
  roleLabel: string;
  dateLabel: string;
  assigned: MemberOption[];
  available: MemberOption[];
  absent: MemberOption[];
  onToggle: (id: string) => void;
  onClose: () => void;
}

function MobileBottomSheet({ roleLabel, dateLabel, assigned, available, absent, onToggle, onClose }: SheetProps) {
  const [search, setSearch] = useState('');
  const [dragY, setDragY]   = useState(0);
  const dragStart            = useRef(0);
  const isDragging           = useRef(false);
  const listRef              = useRef<HTMLDivElement>(null);

  const sq = search.toLowerCase();
  const filteredAvail  = available.filter(m => !sq || `${m.first_name} ${m.last_name}`.toLowerCase().includes(sq));
  const filteredAbsent = absent.filter(m => !sq || `${m.first_name} ${m.last_name}`.toLowerCase().includes(sq));

  // Poignée : glisser vers le bas pour fermer
  function onHandleTouchStart(e: React.TouchEvent) {
    dragStart.current = e.touches[0].clientY;
    isDragging.current = true;
  }
  function onHandleTouchMove(e: React.TouchEvent) {
    if (!isDragging.current) return;
    const delta = e.touches[0].clientY - dragStart.current;
    if (delta > 0) setDragY(delta);
  }
  function onHandleTouchEnd() {
    isDragging.current = false;
    if (dragY > 90) {
      onClose();
    } else {
      setDragY(0);
    }
  }

  return (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 z-40"
        style={{ background: 'rgba(0,0,0,0.52)' }}
        onClick={onClose}
      />

      {/* Sheet — animation CSS via classe, PAS via état React */}
      <div
        className="mobile-sheet fixed bottom-0 left-0 right-0 z-50 bg-card rounded-t-2xl shadow-2xl"
        style={{
          /*
           * CRITIQUE : utiliser "height" et non "max-height".
           * Avec max-height, le parent flex n'a pas de hauteur définie → les
           * enfants flex:1 obtiennent 0px → la liste ne peut pas défiler.
           * Avec height, le parent a une hauteur définie → flex:1 fonctionne.
           * dvh = "dynamic viewport height" : ne se redimensionne pas quand
           * le clavier iOS apparaît, contrairement à vh.
           */
          height: 'min(82dvh, 82vh)',
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column',
          transform: dragY > 0 ? `translateY(${dragY}px)` : undefined,
          transition: dragY === 0 ? 'transform 0.2s ease-out' : 'none',
          paddingBottom: 'env(safe-area-inset-bottom, 0px)',
        }}
      >
        {/* ── Poignée (zone de drag) ── */}
        <div
          className="flex justify-center pt-3 pb-1 shrink-0 select-none"
          style={{ touchAction: 'none', cursor: 'grab' }}
          onTouchStart={onHandleTouchStart}
          onTouchMove={onHandleTouchMove}
          onTouchEnd={onHandleTouchEnd}
        >
          <div className="w-10 h-1.5 rounded-full bg-muted-foreground/25" />
        </div>

        {/* ── En-tête ── */}
        <div className="flex items-start justify-between px-5 pb-3 shrink-0">
          <div>
            <p className="text-base font-semibold text-foreground leading-snug">
              {roleLabel}
            </p>
            <p className="text-xs text-muted-foreground mt-0.5 capitalize">{dateLabel}</p>
          </div>
          <button
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-muted flex items-center justify-center shrink-0 touch-manipulation"
          >
            <X size={18} className="text-muted-foreground" />
          </button>
        </div>

        {/* ── Recherche ── */}
        <div className="px-4 pb-3 shrink-0">
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Rechercher un membre…"
            inputMode="search"
            autoComplete="off"
            className="w-full rounded-xl border border-input bg-muted px-4 py-3 text-sm placeholder:text-muted-foreground/50 focus:outline-none focus:ring-2 focus:ring-primary"
          />
        </div>

        {/* ── Séparateur ── */}
        <div className="h-px bg-border shrink-0" />

        {/* ── Liste — zone scrollable ──────────────────────────────────────
            CRITIQUE pour iOS :
            • flex: '1 1 0px'  →  flex-grow + flex-shrink + flex-basis=0
            • minHeight: 0      →  sans ça, le flex child ne peut pas défiler
            • overflow: 'auto'  →  scroll natif
            • WebkitOverflowScrolling: 'touch'  →  momentum scroll iOS
            ─────────────────────────────────────────────────────────────── */}
        <div
          ref={listRef}
          style={{
            flex: '1 1 0px',
            minHeight: 0,
            overflow: 'auto',
            WebkitOverflowScrolling: 'touch',
            overscrollBehavior: 'contain',
          }}
        >
          <div className="px-4 py-4">
            <MemberPillGrid
              assigned={assigned}
              available={filteredAvail}
              absent={filteredAbsent}
              onToggle={onToggle}
              emptyHint="Aucun membre pour ce pôle"
            />
          </div>

          {/* Espace bas pour ne pas que le dernier item colle au bord */}
          <div className="h-4" />
        </div>
      </div>
    </>
  );
}

// ── Composant principal ───────────────────────────────────────────────────────

export function MonthKanban({
  sundays, members, absences, videos, onLock, lockingId, onRefresh,
}: {
  sundays: Sunday[];
  members: MemberOption[];
  absences: AbsenceWithMember[];
  videos?: YoutubeVideo[];
  onLock: (s: Sunday) => void;
  lockingId: string | null;
  onRefresh: () => void;
}) {
  const [edits, setEdits]           = useState<Record<string, EditState>>({});
  const [dirty, setDirty]           = useState<Set<string>>(new Set());
  const [saving, setSaving]         = useState<Set<string>>(new Set());
  const [videoModal, setVideoModal] = useState<{ videoId: string; title: string } | null>(null);
  const [activePopover, setActivePopover] = useState<{ sundayId: string; role: string } | null>(null);
  const [pickerSearch, setPickerSearch] = useState('');
  const [isMobile, setIsMobile]     = useState(() => typeof window !== 'undefined' && window.innerWidth < 768);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const { confirm, ConfirmModal }   = useConfirm();

  // Détecter mobile/desktop
  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);

  // Génère le lien de disponibilité (jeton signé côté serveur) et ouvre
  // WhatsApp pour que le dirigeant le colle dans son groupe.
  async function partagerDispo(s: Sunday) {
    try {
      await partagerDispoSurWhatsApp(s);
    } catch (ex) {
      const msg = (ex as Error).message;
      toast.error('Lien de disponibilité',
        /503|activé/i.test(msg)
          ? 'Fonctionnalité pas encore activée sur le serveur.'
          : msg);
    }
  }

  /**
   * Suppression d'un service ORDINAIRE, depuis la Gestion du planning.
   *
   * Jusqu'à la revue finale, `supprimerServiceAvecConfirmation` n'avait qu'un
   * appelant : le panneau « Sessions de louange » d'un événement. On pouvait
   * donc créer un service depuis « Ajouter un service » — mauvaise date,
   * doublon — sans jamais pouvoir le défaire. Le contrat de conception posait
   * création ET suppression comme la brique manquante ; voici la seconde
   * moitié, avec exactement la même confirmation.
   *
   * Un service verrouillé n'est pas proposé : l'API refuserait (403), autant le
   * dire avant le dialogue destructif plutôt qu'après.
   */
  async function supprimerService(s: Sunday) {
    if (s.is_locked) return;
    setDeletingId(s.id);
    try {
      const ok = await supprimerServiceAvecConfirmation(s, confirm);
      if (ok) {
        toast.success('Service supprimé');
        onRefresh();
      }
    } finally {
      setDeletingId(null);
    }
  }

  // Sync edits
  useEffect(() => {
    setEdits(prev => {
      const next = { ...prev };
      sundays.forEach(s => { if (!dirty.has(s.id)) next[s.id] = buildEditState(s); });
      return next;
    });
  }, [sundays]); // eslint-disable-line react-hooks/exhaustive-deps

  const getEdit = (id: string) => edits[id] ?? null;

  /**
   * Les personnes d'un pôle, TRIÉES par prénom — c'est ce que la puce affiche
   * (`name.split(' ')[0]`), donc c'est sur lui que le tri doit porter pour que
   * l'ordre paraisse juste à l'œil.
   *
   * Tri d'affichage uniquement : l'ordre stocké dans `edit.poles` n'est pas
   * touché, il n'a de toute façon aucune signification.
   */
  function getAssigned(edit: EditState, rowKey: string): string[] {
    if (rowKey === 'dirigeant') return edit.dirigeant_id ? [edit.dirigeant_id] : [];
    return trierParNom(edit.poles[rowKey] ?? [], id => {
      const m = members.find(x => x.id === id);
      return m ? cleAnnuaire(m) : String(id);
    });
  }

  /**
   * Le vivier proposé par le sélecteur, TRIÉ comme les puces : par prénom.
   *
   * `members` arrive rangé par NOM DE FAMILLE — Alcime, Bernard, Dorcius… — donc
   * le sélecteur affichait « Laura, Paul-David, Sephora, Freddy, Ismaelle… »,
   * illisible pour qui cherche un prénom. Et depuis que les puces sont triées
   * par prénom, les deux listes se contredisaient.
   *
   * On trie ici, à la source : `filteredAvail` et `filteredAbsent` en héritent
   * toutes les deux, sur mobile comme sur ordinateur.
   */
  function getPool(roles: string[]): MemberOption[] {
    const vivier = roles.length === 0
      ? members
      : members.filter(m => m.role.split(',').map(r => r.trim()).some(r => roles.includes(r)));
    return trierParNom(vivier, cleAnnuaire);
  }

  function getMemberName(id: string): string {
    const m = members.find(m => m.id === id);
    return m ? `${m.first_name} ${m.last_name}` : String(id);
  }

  function updateEdit(sundayId: string, updater: (prev: EditState) => EditState) {
    setEdits(prev => ({ ...prev, [sundayId]: updater(prev[sundayId]) }));
    setDirty(prev => new Set([...prev, sundayId]));
  }

  function openPopover(sundayId: string, role: string) {
    if (activePopover?.sundayId === sundayId && activePopover?.role === role) {
      closePopover();
      return;
    }
    setActivePopover({ sundayId, role });
    setPickerSearch('');
  }

  function closePopover() {
    setActivePopover(null);
    setPickerSearch('');
  }

  // Bascule un membre dans le pôle actif (ajoute / retire) sans fermer la modale.
  function togglePickerMember(memberId: string) {
    if (!activePopover) return;
    const { sundayId, role } = activePopover;
    if (role === 'dirigeant') {
      updateEdit(sundayId, s => ({ ...s, dirigeant_id: s.dirigeant_id === memberId ? '' : memberId }));
      return;
    }
    updateEdit(sundayId, s => {
      const cur = s.poles[role] ?? [];
      if (cur.includes(memberId)) {
        return { ...s, poles: { ...s.poles, [role]: cur.filter(id => id !== memberId) } };
      }
      const alreadyInOtherPole = Object.entries(s.poles).some(([p, ids]) => p !== role && ids.includes(memberId));
      if (alreadyInOtherPole) {
        toast.error('Déjà assigné', 'Ce membre est déjà dans un autre pôle ce dimanche.');
        return s;
      }
      return { ...s, poles: { ...s.poles, [role]: [...cur, memberId] } };
    });
  }

  function removeMember(sundayId: string, role: string, memberId: string) {
    if (role === 'dirigeant') {
      updateEdit(sundayId, s => ({ ...s, dirigeant_id: '' }));
    } else {
      updateEdit(sundayId, s => ({
        ...s,
        poles: { ...s.poles, [role]: (s.poles[role] ?? []).filter(id => id !== memberId) },
      }));
    }
  }

  async function saveSunday(sundayId: string) {
    const edit = edits[sundayId];
    if (!edit) return;
    setSaving(prev => new Set([...prev, sundayId]));
    try {
      await assignSunday(sundayId, { dirigeant_id: edit.dirigeant_id || null, note: edit.note || null, poles: edit.poles });
      setDirty(prev => { const n = new Set(prev); n.delete(sundayId); return n; });
      onRefresh();
    } catch (ex) {
      toast.error('Erreur', (ex as Error).message);
    } finally {
      setSaving(prev => { const n = new Set(prev); n.delete(sundayId); return n; });
    }
  }

  // ── Données pour le picker ──────────────────────────────────────────────────

  const popoverSunday   = activePopover ? (sundays.find(s => s.id === activePopover.sundayId) ?? null) : null;
  const popoverRow      = activePopover ? (KANBAN_ROWS.find(r => r.key === activePopover.role) ?? null) : null;
  const popoverEdit     = activePopover ? getEdit(activePopover.sundayId) : null;
  const popoverAbsent   = popoverSunday ? getAbsentMemberIds(absences, popoverSunday.date) : new Set<string>();
  const popoverAssigned = popoverEdit && activePopover ? getAssigned(popoverEdit, activePopover.role) : [];
  const popoverPool     = popoverRow ? getPool(popoverRow.roles) : [];
  const notAssigned     = popoverPool.filter(m => !popoverAssigned.includes(m.id));
  const sq              = pickerSearch.toLowerCase();
  const filteredAvail   = notAssigned.filter(m => !popoverAbsent.has(m.id)).filter(m => !sq || `${m.first_name} ${m.last_name}`.toLowerCase().includes(sq));
  const filteredAbsent  = notAssigned.filter(m => popoverAbsent.has(m.id)).filter(m => !sq || `${m.first_name} ${m.last_name}`.toLowerCase().includes(sq));
  const popoverAssignedMembers = popoverAssigned
    .map(id => popoverPool.find(m => m.id === id) ?? members.find(m => m.id === id))
    .filter((m): m is MemberOption => !!m);

  // ── Cellule chips (desktop + mobile) ───────────────────────────────────────

  function ChipsCell({ s, row, locked }: { s: Sunday; row: typeof KANBAN_ROWS[number]; locked: boolean }) {
    const edit = getEdit(s.id);
    if (!edit) return null;
    const absentIds = getAbsentMemberIds(absences, s.date);
    const assigned  = getAssigned(edit, row.key);
    const canAdd    = !locked && (row.key !== 'dirigeant' || assigned.length === 0);
    const isOpen    = activePopover?.sundayId === s.id && activePopover?.role === row.key;
    return (
      <div className="flex flex-wrap gap-1 min-h-[22px]">
        {assigned.map(id => (
          <MemberChip
            key={id}
            name={getMemberName(id)}
            absent={absentIds.has(id)}
            rowKey={row.key}
            locked={locked}
            onRemove={() => removeMember(s.id, row.key, id)}
          />
        ))}
        {canAdd && (
          <button
            onClick={() => openPopover(s.id, row.key)}
            aria-label={`Ajouter : ${row.label}, service du ${fmtDateCourte(s.date)}`}
            aria-expanded={isOpen}
            className={`inline-flex items-center justify-center w-6 h-6 rounded-full transition-colors shrink-0 touch-manipulation ${
              isOpen
                ? 'bg-primary text-primary-foreground scale-110'
                : 'bg-muted text-muted-foreground hover:bg-primary hover:text-primary-foreground active:scale-95'
            }`}
          >
            <Plus size={12} />
          </button>
        )}
      </div>
    );
  }

  // ── En-tête de colonne ──────────────────────────────────────────────────────

  function SundayHeader({ s, compact = false }: { s: Sunday; compact?: boolean }) {
    const locked = !!s.is_locked;
    const past   = isPast(s.date);
    const isDirty   = dirty.has(s.id);
    const isSaving  = saving.has(s.id);
    const isLocking = lockingId === s.id;
    const edit      = getEdit(s.id);
    const dots      = edit ? getCategoryDots(edit) : [false, false, false, false];
    const { confirmed, total } = getConfirmationStats(s);
    const eventColors = s.event_id != null ? couleurTypeEvenement(s.event_type) : null;

    return (
      <div className={`flex flex-col gap-1 ${past ? 'opacity-70' : ''}`}>
        <div className="flex items-center justify-between gap-1">
          <div className="flex items-center gap-1.5 flex-wrap">
            {locked && <Lock size={9} className="text-amber-500 shrink-0" />}
            <span className={`font-semibold text-foreground ${compact ? 'text-[11px]' : 'text-sm'}`}>
              {new Date(s.date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}
            </span>
            {!!s.is_jeunesse && (
              <span className="text-[11px] px-1 py-0.5 rounded bg-purple-100 text-purple-700 dark:bg-purple-950/50 dark:text-purple-300 font-medium leading-none">
                Jss
              </span>
            )}
            {eventColors && (
              <span className={`inline-block max-w-full truncate text-[11px] px-1.5 py-0.5 rounded-full border ${eventColors.fond} ${eventColors.texte} ${eventColors.bordure}`}>
                {s.event_title}
              </span>
            )}
          </div>
          <button
            onClick={() => onLock(s)}
            disabled={isLocking}
            aria-label={`${locked ? 'Déverrouiller' : 'Verrouiller'} le service du ${fmtDateCourte(s.date)}`}
            aria-pressed={locked}
            className={`p-1.5 rounded touch-manipulation ${locked ? 'text-amber-500' : 'text-muted-foreground hover:bg-muted'}`}
          >
            {isLocking ? <Loader2 size={12} className="animate-spin" aria-hidden /> : locked ? <Lock size={12} aria-hidden /> : <Unlock size={12} aria-hidden />}
          </button>
        </div>
        {!isDirty && <CategoryDots dots={dots} />}
        {isDirty && (
          <button
            onClick={() => saveSunday(s.id)}
            disabled={isSaving}
            className="flex items-center justify-center gap-1 w-full min-h-6 px-1 py-0.5 text-[11px] font-semibold rounded bg-primary text-primary-foreground disabled:opacity-60 touch-manipulation"
          >
            {isSaving ? <Loader2 size={8} className="animate-spin" /> : <Check size={8} />}
            Sauvegarder
          </button>
        )}
        {!isDirty && total > 0 && (
          <div className={`flex items-center gap-0.5 text-[11px] font-semibold px-1.5 py-0.5 rounded-full w-fit ${
            confirmed === total ? 'bg-emerald-100 text-emerald-700' : confirmed === 0 ? 'bg-muted text-muted-foreground' : 'bg-amber-100 text-amber-700'
          }`}>
            <CheckCircle2 size={8} /> {confirmed}/{total}
          </div>
        )}
        {!isDirty && s.dir_first && (
          <button
            onClick={() => shareOnWhatsApp(s)}
            className="flex items-center justify-center gap-1 w-full min-h-6 px-1 py-0.5 text-[11px] font-semibold rounded bg-[#25D366]/10 text-[#0B6B34] dark:text-[#25D366] touch-manipulation"
          >
            <Share2 size={8} /> WhatsApp
          </button>
        )}
        {!isDirty && s.dir_first && (
          <button
            onClick={() => partagerDispo(s)}
            className="flex items-center justify-center gap-1 w-full min-h-6 px-1 py-0.5 text-[11px] font-semibold rounded bg-primary/10 text-primary touch-manipulation"
          >
            <CheckCircle2 size={8} /> Dispo
          </button>
        )}
        {(() => {
          const video = videos?.length ? findVideoForSunday(s.date, videos) : null;
          if (!video || isDirty) return null;
          return (
            <button
              onClick={() => setVideoModal({ videoId: video.videoId, title: video.title })}
              className="flex items-center justify-center gap-1 w-full min-h-6 px-1 py-0.5 text-[11px] font-semibold rounded bg-red-600/10 text-red-600 dark:text-red-400 touch-manipulation"
            >
              <PlaySquare size={8} /> Vidéo
            </button>
          );
        })()}
        {/* Action destructive, tenue à l'écart des autres par un filet : la
            correction UX de la Task 6 vaut aussi ici. */}
        {!isDirty && (
          <button
            onClick={() => supprimerService(s)}
            disabled={deletingId === s.id || locked}
            aria-label={locked
              ? `Supprimer le service du ${fmtDateCourte(s.date)} — indisponible, le service est verrouillé`
              : `Supprimer le service du ${fmtDateCourte(s.date)} — action irréversible`}
            title={locked
              ? 'Service verrouillé — le déverrouiller avant de pouvoir le supprimer'
              : 'Supprimer : destructif, efface le service, ses affectations et son dirigeant'}
            className="mt-1 pt-1 border-t border-border/60 flex items-center justify-center gap-1 w-full min-h-6 px-1 py-0.5 text-[11px] font-semibold rounded text-destructive hover:bg-destructive/10 disabled:opacity-40 disabled:hover:bg-transparent disabled:cursor-not-allowed touch-manipulation"
          >
            {deletingId === s.id ? <Loader2 size={8} className="animate-spin" /> : <Trash2 size={8} />}
            Supprimer
          </button>
        )}
      </div>
    );
  }

  // ════════════════════════════════════════════════════════════════════════════
  // DESKTOP TABLE (md+)
  // ════════════════════════════════════════════════════════════════════════════

  const DesktopTable = () => (
    <div className="bg-card rounded-xl border border-border overflow-hidden">
      <div className="overflow-x-auto scrollbar-none">
        <table className="border-collapse text-xs" style={{ minWidth: `${160 + sundays.length * 200}px` }}>
          <thead>
            <tr className="border-b-2 border-border bg-muted/20">
              <th className="sticky left-0 z-20 bg-card bg-muted/30 w-40 min-w-[160px] px-3 py-3 text-left border-r border-border">
                <span className="text-[11px] font-semibold text-muted-foreground ">Rôle</span>
              </th>
              {sundays.map(s => (
                <th key={s.id} className={`min-w-[200px] px-2 py-2 text-left border-r border-border last:border-r-0 align-top font-normal ${isPast(s.date) ? 'opacity-70' : ''} ${s.is_locked ? 'bg-amber-50/40 dark:bg-amber-950/10' : ''}`}>
                  <SundayHeader s={s} compact />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {GROUPS.map(group => (
              <>
                <tr key={`grp-${group.key}`}>
                  <td colSpan={sundays.length + 1} className={`${group.banner} py-1.5 px-3 border-b border-border/20`}>
                    <span className="text-xs font-medium text-foreground">{group.label}</span>
                  </td>
                </tr>
                {KANBAN_ROWS.filter(r => (group.rows as readonly string[]).includes(r.key)).map(row => (
                  <tr key={row.key} className="border-b border-border last:border-b-0">
                    <td className={`sticky left-0 z-10 border-r border-border px-3 py-2.5 min-w-[160px] align-middle bg-card ${group.rowBg}`}>
                      <span className="text-sm text-foreground whitespace-nowrap">{row.label}</span>
                    </td>
                    {sundays.map(s => (
                      <td key={s.id} className={`border-r border-border last:border-r-0 px-2 py-2 align-top ${s.is_locked ? 'bg-amber-50/20 dark:bg-amber-950/5' : 'hover:bg-muted/5'}`}>
                        <ChipsCell s={s} row={row} locked={!!s.is_locked} />
                      </td>
                    ))}
                  </tr>
                ))}
              </>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );

  // ════════════════════════════════════════════════════════════════════════════
  // MOBILE CARDS (< md)
  // ════════════════════════════════════════════════════════════════════════════

  const MobileCards = () => (
    <div className="flex flex-col gap-4">
      {sundays.map(s => {
        const locked  = !!s.is_locked;
        const isDirty = dirty.has(s.id);
        const past    = isPast(s.date);
        const eventColors = s.event_id != null ? couleurTypeEvenement(s.event_type) : null;

        return (
          <div key={s.id} className={`bg-card rounded-xl border border-border overflow-hidden shadow-sm ${past ? 'opacity-80' : ''}`}>

            {/* En-tête carte */}
            <div className={`px-4 py-3 border-b border-border flex items-start justify-between gap-2 ${locked ? 'bg-amber-50/60 dark:bg-amber-950/20' : 'bg-muted/20'}`}>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-sm font-semibold text-foreground capitalize">
                    {new Date(s.date).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}
                  </span>
                  {!!s.is_jeunesse && (
                    <span className="text-[11px] px-1.5 py-0.5 rounded-full bg-purple-100 text-purple-700 font-semibold">Jeunesse</span>
                  )}
                  {eventColors && (
                    <span className={`inline-block max-w-full truncate text-[11px] px-1.5 py-0.5 rounded-full border ${eventColors.fond} ${eventColors.texte} ${eventColors.bordure}`}>
                      {s.event_title}
                    </span>
                  )}
                  {locked && <Lock size={11} className="text-amber-500" />}
                </div>
                {(() => {
                  const edit = getEdit(s.id);
                  const dots = edit ? getCategoryDots(edit) : [false, false, false, false];
                  return <div className="mt-1.5"><CategoryDots dots={dots} /></div>;
                })()}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {isDirty ? (
                  <button
                    onClick={() => saveSunday(s.id)}
                    disabled={saving.has(s.id)}
                    className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-primary text-primary-foreground disabled:opacity-60 touch-manipulation"
                  >
                    {saving.has(s.id) ? <Loader2 size={12} className="animate-spin" /> : <Check size={12} />}
                    Sauvegarder
                  </button>
                ) : s.dir_first ? (
                  <>
                    <button
                      onClick={() => shareOnWhatsApp(s)}
                      className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-[#25D366]/10 text-[#0B6B34] dark:text-[#25D366] touch-manipulation"
                    >
                      <Share2 size={12} /> WhatsApp
                    </button>
                    <button
                      onClick={() => partagerDispo(s)}
                      className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-primary/10 text-primary touch-manipulation"
                    >
                      <CheckCircle2 size={12} /> Dispo
                    </button>
                  </>
                ) : null}
                <button
                  onClick={() => onLock(s)}
                  disabled={lockingId === s.id}
                  aria-label={`${locked ? 'Déverrouiller' : 'Verrouiller'} le service du ${fmtDateCourte(s.date)}`}
                  aria-pressed={locked}
                  className={`p-2.5 rounded-lg touch-manipulation ${locked ? 'text-amber-500 bg-amber-100/60' : 'text-muted-foreground hover:bg-muted'}`}
                >
                  {lockingId === s.id ? <Loader2 size={14} className="animate-spin" /> : locked ? <Lock size={14} /> : <Unlock size={14} />}
                </button>
                {/* Le filet à gauche éloigne l'action destructive des autres. */}
                {!isDirty && (
                  <button
                    onClick={() => supprimerService(s)}
                    disabled={deletingId === s.id || locked}
                    aria-label={locked
                      ? `Supprimer le service du ${fmtDateCourte(s.date)} — indisponible, le service est verrouillé`
                      : `Supprimer le service du ${fmtDateCourte(s.date)} — action irréversible`}
                    title={locked
                      ? 'Service verrouillé — le déverrouiller avant de pouvoir le supprimer'
                      : 'Supprimer : destructif, efface le service, ses affectations et son dirigeant'}
                    className="ml-1 pl-2 border-l border-border/60 p-2.5 rounded-lg text-destructive hover:bg-destructive/10 disabled:opacity-40 disabled:hover:bg-transparent disabled:cursor-not-allowed touch-manipulation"
                  >
                    {deletingId === s.id ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}
                  </button>
                )}
              </div>
            </div>

            {/* Sections groupées */}
            {GROUPS.map(group => {
              const groupRows = KANBAN_ROWS.filter(r => (group.rows as readonly string[]).includes(r.key));
              return (
                <div key={group.key} className="border-b border-border last:border-b-0">
                  <div className={`${group.banner} px-4 py-2`}>
                    <span className="text-xs font-medium text-foreground">{group.label}</span>
                  </div>
                  {groupRows.map((row, i) => (
                    <div
                      key={row.key}
                      className={`flex items-start gap-3 px-4 py-3 ${i < groupRows.length - 1 ? 'border-b border-border/50' : ''} ${group.sectionBg}`}
                    >
                      <span className="text-sm text-foreground whitespace-nowrap w-28 shrink-0 pt-1">
                        {row.label}
                      </span>
                      <div className="flex-1">
                        <ChipsCell s={s} row={row} locked={locked} />
                      </div>
                    </div>
                  ))}
                </div>
              );
            })}

            {/* Pied : badge confirmations */}
            {(() => {
              const { confirmed, total } = getConfirmationStats(s);
              if (total === 0) return null;
              return (
                <div className="px-4 py-2.5 bg-muted/10 border-t border-border">
                  <div className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1.5 rounded-full ${
                    confirmed === total ? 'bg-emerald-100 text-emerald-700' : confirmed === 0 ? 'bg-muted text-muted-foreground' : 'bg-amber-100 text-amber-700'
                  }`}>
                    <CheckCircle2 size={12} /> {confirmed}/{total} confirmés
                  </div>
                </div>
              );
            })()}
          </div>
        );
      })}
    </div>
  );

  // ════════════════════════════════════════════════════════════════════════════
  // RENDER
  // ════════════════════════════════════════════════════════════════════════════

  return (
    <>
      {/* Monté une seule fois : la confirmation de suppression est partagée par
          les deux rendus (table desktop et cartes mobiles). */}
      <ConfirmModal />
      <div className="hidden md:block"><DesktopTable /></div>
      <div className="md:hidden"><MobileCards /></div>

      {/* ── DESKTOP : Modale centrée à pastilles ── */}
      {activePopover && !isMobile && popoverRow && popoverSunday && (
        <div
          className="fixed inset-0 z-[9999] bg-black/50 flex items-start justify-center p-4 overflow-y-auto"
          onClick={closePopover}
        >
          <div
            className="bg-card rounded-xl border border-border w-full max-w-lg my-8 shadow-xl"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-border">
              <div>
                <h2 className="font-semibold text-foreground flex items-center gap-2">
                  {popoverRow.label}
                </h2>
                <p className="text-xs text-muted-foreground capitalize mt-0.5">
                  {new Date(popoverSunday.date).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}
                </p>
              </div>
              <button onClick={closePopover} className="p-1 rounded hover:bg-muted text-muted-foreground">
                <X size={18} />
              </button>
            </div>

            <div className="px-5 py-4 space-y-4">
              <div className="relative">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
                <input
                  autoFocus
                  value={pickerSearch}
                  onChange={e => setPickerSearch(e.target.value)}
                  placeholder="Filtrer un nom…"
                  className="w-full pl-8 pr-3 py-2 rounded-lg border border-input bg-background text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                />
              </div>

              <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
                <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-primary" />Assigné — clic pour retirer</span>
                <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full border border-border" />Disponible — clic pour ajouter</span>
                <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-amber-300" />Absent</span>
              </div>

              <MemberPillGrid
                assigned={popoverAssignedMembers}
                available={filteredAvail}
                absent={filteredAbsent}
                onToggle={togglePickerMember}
                emptyHint={pickerSearch ? 'Aucun membre ne correspond' : 'Aucun membre pour ce pôle'}
              />
            </div>

            <div className="px-5 py-3 border-t border-border flex justify-end">
              <button
                onClick={closePopover}
                className="px-4 py-2 text-sm font-medium bg-primary text-primary-foreground rounded-md hover:opacity-90 transition-opacity"
              >
                Terminé
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── MOBILE : Bottom sheet à pastilles ── */}
      {activePopover && isMobile && popoverRow && popoverSunday && (
        <MobileBottomSheet
          key={`${activePopover.sundayId}-${activePopover.role}`}
          roleLabel={popoverRow.label}
          dateLabel={new Date(popoverSunday.date).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}
          assigned={popoverAssignedMembers}
          available={filteredAvail}
          absent={filteredAbsent}
          onToggle={togglePickerMember}
          onClose={closePopover}
        />
      )}

      {/* ── Modal vidéo YouTube ── */}
      {videoModal && (
        <YoutubeVideoModal
          videoId={videoModal.videoId}
          title={videoModal.title}
          onClose={() => setVideoModal(null)}
        />
      )}
    </>
  );
}
