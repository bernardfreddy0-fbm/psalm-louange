import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { getMembers, createMember, updateMember, deleteMember, type Member } from '@/lib/api';
import { useConfirm } from '@/components/ui/ConfirmDialog';
import {
  Users, LayoutGrid, List, Search, X, Phone, Mail,
  Plus, Pencil, Trash2, Loader2, AlertCircle,
} from 'lucide-react';
import { useState, useMemo, useEffect, useId, memo, type ReactNode } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { filterMembersToScope, isDepartmentScoped } from '@/lib/scope';
import SelecteurDepartements from '@/components/SelecteurDepartements';
import { invaliderMembres } from '@/lib/invaliderMembres';
import { compterFamilles, filtrerMembres, parseRoles, ORDRE_FAMILLES, type Famille } from '@/lib/annuaireMembres';

/**
 * Membres — redessiné au lot 3 (`docs/passation/12-design.md`).
 *
 * Les rôles se lisent en toutes lettres, pas en couleurs : les avatars en
 * dégradé et les pastilles d'une couleur par rôle ont disparu, au profit
 * d'initiales sur une surface neutre. Fiches et lignes sont de vrais boutons,
 * atteignables au clavier. Les fenêtres sont des dialogues qui se ferment avec
 * Échap. Les actions de la vue liste restent visibles, y compris sur mobile.
 */

// ── Rôles ─────────────────────────────────────────────────────────────────────

const ROLE_LABELS: Record<string, string> = {
  dirigeant: 'Dirigeant', conducteur_louange: 'Conducteur', choriste: 'Choriste',
  pianiste: 'Pianiste', batteur: 'Batteur',
  guitariste_electrique: 'Guit. élec.', guitariste_acoustique: 'Guit. acou.',
  bassiste: 'Bassiste', sonorisateur: 'Sonorisateur', projectionniste: 'Projectionniste',
  videaste: 'Vidéaste', responsable_louange: 'Resp. louange',
  responsable_technique: 'Resp. technique', pasteur: 'Pasteur', dev: 'Dev',
};

const ALL_ROLES = [
  'choriste', 'conducteur_louange', 'responsable_louange', 'pasteur',
  'pianiste', 'batteur', 'guitariste_electrique', 'guitariste_acoustique', 'bassiste',
  'sonorisateur', 'projectionniste', 'videaste',
];

const libelleRole = (r: string) => ROLE_LABELS[r] || r;

const LIBELLE_FAMILLE: Record<Famille, string> = { Tous: 'Tous', Voix: 'Voix', Musique: 'Musique', Technique: 'Technique' };

function getInitials(first: string, last: string) {
  return ((first[0] ?? '') + (last[0] ?? '')).toUpperCase();
}

/** Initiales sur la surface neutre : la même pour tous, le rôle se lit à côté. */
function Initiales({ prenom, nom, taille = 'md' }: { prenom: string; nom: string; taille?: 'sm' | 'md' | 'lg' }) {
  const dim = { sm: 'h-9 w-9 text-xs', md: 'h-12 w-12 text-sm', lg: 'h-14 w-14 text-base' }[taille];
  return (
    <span aria-hidden className={`${dim} flex shrink-0 items-center justify-center rounded-full border border-border bg-muted font-medium text-foreground`}>
      {getInitials(prenom, nom) || '?'}
    </span>
  );
}

/** Fenêtre de dialogue : fond, fermeture par Échap ou clic extérieur, titre relié. */
function Dialogue({ titreId, onClose, children, large = false }: {
  titreId: string; onClose: () => void; children: ReactNode; large?: boolean;
}) {
  useEffect(() => {
    const surTouche = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', surTouche);
    return () => window.removeEventListener('keydown', surTouche);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/50 p-4 sm:items-center" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titreId}
        className={`my-8 w-full ${large ? 'max-w-md' : 'max-w-sm'} rounded-xl border border-border bg-card shadow-[0_8px_24px_rgba(0,0,0,0.12)]`}
        onClick={e => e.stopPropagation()}
      >
        {children}
      </div>
    </div>
  );
}

function BoutonFermer({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} aria-label="Fermer"
      className="flex h-9 w-9 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground">
      <X size={16} strokeWidth={1.75} aria-hidden />
    </button>
  );
}

// ── Member Form Modal ─────────────────────────────────────────────────────────

interface MemberFormData {
  first_name: string;
  last_name: string;
  email: string;
  phone: string;
  role: string;
}

// Validation email basique
function isValidEmail(v: string) {
  return !v || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
}
// Validation téléphone : optionnel, mais si rempli doit contenir au moins 8 chiffres
function isValidPhone(v: string) {
  return !v || v.replace(/\D/g, '').length >= 8;
}

interface FormErrors {
  first_name?: string;
  last_name?: string;
  email?: string;
  phone?: string;
  departments?: string;
}

const MemberFormModal = memo(function MemberFormModal({
  initial,
  onClose,
  onSaved,
}: {
  initial?: Member;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [form, setForm] = useState<MemberFormData>(
    initial
      ? { first_name: initial.first_name, last_name: initial.last_name, email: initial.email || '', phone: initial.phone || '', role: initial.role }
      : { first_name: '', last_name: '', email: '', phone: '', role: 'choriste' }
  );
  const isCreation = !initial?.id;
  const { user: utilisateurCourant } = useAuth();
  // Pré-coché sur le périmètre du créateur : c'est ce que l'API déduirait
  // toute seule si le champ n'était pas envoyé. L'admin général, lui, n'a rien
  // à déduire — il part d'une liste vide et choisit.
  const [departmentIds, setDepartmentIds] = useState<number[]>(
    () => isDepartmentScoped(utilisateurCourant) ? [...(utilisateurCourant?.admin_department_ids ?? [])] : []
  );
  const [saving, setSaving] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FormErrors>({});
  const [touched, setTouched] = useState<Partial<Record<keyof MemberFormData, boolean>>>({});

  function validate(f: MemberFormData): FormErrors {
    const errs: FormErrors = {};
    if (!f.first_name.trim()) errs.first_name = 'Prénom requis';
    if (!f.last_name.trim())  errs.last_name  = 'Nom requis';
    // L'API refuse un email vide à la création (400 « Requête invalide ») : le
    // dire ici plutôt que de laisser partir une requête qui échouera.
    if (isCreation && !f.email.trim()) errs.email = 'Email requis';
    else if (!isValidEmail(f.email)) errs.email = 'Email invalide';
    if (!isValidPhone(f.phone)) errs.phone = 'Numéro invalide (min. 8 chiffres)';
    // Un admin de département qui ne rattache rien crée un membre qu'il ne
    // verra pas : sa propre vue est bornée à son périmètre.
    if (isCreation && isDepartmentScoped(utilisateurCourant) && departmentIds.length === 0) {
      errs.departments = 'Choisissez au moins un département, sinon ce membre n\'apparaîtra pas dans votre annuaire';
    }
    return errs;
  }

  function handleBlur(field: keyof MemberFormData) {
    setTouched(t => ({ ...t, [field]: true }));
    setFieldErrors(validate(form));
  }

  async function handleSave() {
    // Marquer tous les champs comme touchés pour afficher toutes les erreurs
    setTouched({ first_name: true, last_name: true, email: true, phone: true });
    const errs = validate(form);
    setFieldErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setSaving(true);
    setServerError(null);
    try {
      if (initial?.id) await updateMember(initial.id, form);
      else await createMember({ ...form, department_ids: departmentIds });
      onSaved();
    } catch (e) {
      setServerError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  // Les champs qui sont à la fois saisis et porteurs d'erreur. `role` n'a pas
  // d'erreur possible (liste fermée) et `departments` n'est pas un champ de
  // saisie : le sélecteur porte son erreur lui-même, `touched` l'ignore.
  function fieldClass(field: keyof MemberFormData & keyof FormErrors) {
    const hasErr = touched[field] && fieldErrors[field];
    return `h-10 w-full rounded-md border bg-card px-3 text-sm text-foreground transition-colors focus:outline-none focus:ring-2 ${
      hasErr ? 'border-destructive focus:ring-destructive/30' : 'border-input focus:border-ring focus:ring-ring/25'
    }`;
  }

  const id = useId();
  const champ = (nom: string) => `${id}-${nom}`;
  const erreur = (field: keyof FormErrors) => touched[field as keyof MemberFormData] && fieldErrors[field]
    ? <p id={champ(`${field}-erreur`)} className="mt-1 text-xs text-destructive">{fieldErrors[field]}</p>
    : null;
  const decrit = (field: keyof FormErrors) => touched[field as keyof MemberFormData] && fieldErrors[field] ? champ(`${field}-erreur`) : undefined;
  const LIBELLE = 'mb-1.5 block text-sm font-medium text-foreground';

  return (
    <Dialogue titreId={champ('titre')} onClose={onClose} large>
      <div className="flex h-14 items-center justify-between border-b border-border pl-6 pr-3">
        <h2 id={champ('titre')} className="text-base font-medium text-foreground">
          {initial ? 'Modifier le membre' : 'Nouveau membre'}
        </h2>
        <BoutonFermer onClick={onClose} />
      </div>

      <div className="space-y-4 px-6 py-5">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor={champ('prenom')} className={LIBELLE}>Prénom <span className="text-destructive" aria-hidden>*</span></label>
            <input
              id={champ('prenom')}
              value={form.first_name}
              onChange={e => { setForm(f => ({ ...f, first_name: e.target.value })); setFieldErrors(validate({ ...form, first_name: e.target.value })); }}
              onBlur={() => handleBlur('first_name')}
              placeholder="Prénom"
              required
              className={fieldClass('first_name')}
              aria-invalid={!!(touched.first_name && fieldErrors.first_name)}
              aria-describedby={decrit('first_name')}
            />
            {erreur('first_name')}
          </div>
          <div>
            <label htmlFor={champ('nom')} className={LIBELLE}>Nom <span className="text-destructive" aria-hidden>*</span></label>
            <input
              id={champ('nom')}
              value={form.last_name}
              onChange={e => { setForm(f => ({ ...f, last_name: e.target.value })); setFieldErrors(validate({ ...form, last_name: e.target.value })); }}
              onBlur={() => handleBlur('last_name')}
              placeholder="Nom"
              required
              className={fieldClass('last_name')}
              aria-invalid={!!(touched.last_name && fieldErrors.last_name)}
              aria-describedby={decrit('last_name')}
            />
            {erreur('last_name')}
          </div>
        </div>
        <div>
          <label htmlFor={champ('email')} className={LIBELLE}>
            Email{isCreation && <span className="text-destructive" aria-hidden> *</span>}
          </label>
          <input
            id={champ('email')}
            type="email"
            value={form.email}
            onChange={e => { setForm(f => ({ ...f, email: e.target.value })); setFieldErrors(validate({ ...form, email: e.target.value })); }}
            onBlur={() => handleBlur('email')}
            placeholder="email@exemple.com"
            required={isCreation}
            className={fieldClass('email')}
            aria-invalid={!!(touched.email && fieldErrors.email)}
            aria-describedby={decrit('email')}
          />
          {erreur('email')}
        </div>
        <div>
          <label htmlFor={champ('tel')} className={LIBELLE}>Téléphone</label>
          <input
            id={champ('tel')}
            type="tel"
            value={form.phone}
            onChange={e => { setForm(f => ({ ...f, phone: e.target.value })); setFieldErrors(validate({ ...form, phone: e.target.value })); }}
            onBlur={() => handleBlur('phone')}
            placeholder="+33 6 00 00 00 00"
            className={fieldClass('phone')}
            aria-invalid={!!(touched.phone && fieldErrors.phone)}
            aria-describedby={decrit('phone')}
          />
          {erreur('phone')}
        </div>
        <div>
          <label htmlFor={champ('role')} className={LIBELLE}>Rôle principal</label>
          <select
            id={champ('role')}
            value={form.role}
            onChange={e => setForm(f => ({ ...f, role: e.target.value }))}
            className="h-10 w-full rounded-md border border-input bg-card px-3 text-sm text-foreground focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/25"
          >
            {ALL_ROLES.map(r => (
              <option key={r} value={r}>{libelleRole(r)}</option>
            ))}
          </select>
        </div>

        {/* Rattachements : à la création seulement — ils s'éditent ensuite
            depuis la fiche d'accès, où le niveau (membre/admin) se règle aussi. */}
        {isCreation && (
          <SelecteurDepartements
            value={departmentIds}
            onChange={ids => {
              setDepartmentIds(ids);
              setFieldErrors(e => ({ ...e, departments: undefined }));
            }}
            erreur={fieldErrors.departments}
          />
        )}

        {serverError && (
          <p role="alert" className="flex items-center gap-2 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2.5 text-sm text-destructive">
            <AlertCircle size={16} strokeWidth={1.75} className="shrink-0" aria-hidden />
            {serverError}
          </p>
        )}
      </div>

      <div className="flex justify-end gap-2 border-t border-border px-6 py-4">
        <button
          type="button"
          onClick={onClose}
          className="h-10 rounded-md px-4 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          Annuler
        </button>
        <button
          type="button"
          onClick={handleSave}
          disabled={saving}
          className="flex h-10 items-center gap-2 rounded-md bg-primary px-5 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-60"
        >
          {saving && <Loader2 size={16} className="animate-spin" aria-hidden />}
          Enregistrer
        </button>
      </div>
    </Dialogue>
  );
});

// ── Fiche d'un membre ─────────────────────────────────────────────────────────

const MemberDetailModal = memo(function MemberDetailModal({
  member,
  canManage,
  onClose,
  onEdit,
  onDelete,
}: {
  member: Member;
  canManage: boolean;
  onClose: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const roles = parseRoles(member.role);
  const titreId = useId();
  const LIGNE = 'flex h-11 items-center gap-3 rounded-md px-2 -mx-2 text-sm text-foreground transition-colors hover:bg-muted';

  return (
    <Dialogue titreId={titreId} onClose={onClose}>
      <div className="flex items-start gap-4 px-6 pb-4 pt-6">
        <Initiales prenom={member.first_name} nom={member.last_name} taille="lg" />
        <div className="min-w-0 flex-1 pt-1">
          <h2 id={titreId} className="text-lg font-medium leading-tight text-foreground">{member.first_name} {member.last_name}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{roles.map(libelleRole).join(' · ') || 'Aucun rôle'}</p>
        </div>
        <div className="-mr-3 -mt-3"><BoutonFermer onClick={onClose} /></div>
      </div>

      <div className="border-t border-border px-6 py-3">
        {member.email && (
          <a href={`mailto:${member.email}`} className={LIGNE}>
            <Mail size={16} strokeWidth={1.75} className="shrink-0 text-muted-foreground" aria-hidden />
            <span className="truncate">{member.email}</span>
          </a>
        )}
        {member.phone && (
          <a href={`tel:${member.phone}`} className={LIGNE}>
            <Phone size={16} strokeWidth={1.75} className="shrink-0 text-muted-foreground" aria-hidden />
            <span className="tabular-nums">{member.phone}</span>
          </a>
        )}
        {!member.email && !member.phone && (
          <p className="py-2 text-sm text-muted-foreground">Aucune information de contact</p>
        )}
      </div>

      {canManage && (
        <div className="flex gap-2 border-t border-border px-6 py-4">
          <button
            type="button"
            onClick={onEdit}
            className="flex h-10 flex-1 items-center justify-center gap-2 rounded-md border border-border text-sm font-medium text-foreground transition-colors hover:bg-muted"
          >
            <Pencil size={16} strokeWidth={1.75} aria-hidden /> Modifier
          </button>
          <button
            type="button"
            onClick={onDelete}
            aria-label={`Supprimer ${member.first_name} ${member.last_name}`}
            className="flex h-10 items-center justify-center gap-2 rounded-md px-4 text-sm font-medium text-destructive transition-colors hover:bg-destructive/10"
          >
            <Trash2 size={16} strokeWidth={1.75} aria-hidden /> Supprimer
          </button>
        </div>
      )}
    </Dialogue>
  );
});

// ── Page ─────────────────────────────────────────────────────────────────

export default function MembresPage() {
  const [search, setSearch] = useState('');
  const [activeFilter, setActiveFilter] = useState<Famille>('Tous');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [viewingMember, setViewingMember] = useState<Member | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [editingMember, setEditingMember] = useState<Member | null>(null);

  const { hasPermission, user } = useAuth();
  const qc = useQueryClient();
  const canManage = hasPermission('members_manage') || hasPermission('planning_edit');
  const scoped = isDepartmentScoped(user);
  const { confirm, ConfirmModal } = useConfirm();

  const deleteMut = useMutation({
    mutationFn: deleteMember,
    onSuccess: () => {
      invaliderMembres(qc);
    },
  });

  async function handleDelete(m: Member) {
    const ok = await confirm({
      title: 'Supprimer le membre',
      message: `Voulez-vous vraiment supprimer ${m.first_name} ${m.last_name} ? Cette action est irréversible.`,
      confirmLabel: 'Supprimer',
      cancelLabel: 'Annuler',
      variant: 'danger',
    });
    if (!ok) return;
    deleteMut.mutate(m.id);
    setViewingMember(null);
  }

  const { data: allMembers = [], isLoading } = useQuery({
    queryKey: ['members'],
    queryFn: getMembers,
    staleTime: 300000,
  });

  // Périmètre : un admin de département ne voit que les membres de son (ses) département(s).
  const members = useMemo(() => filterMembersToScope(user, allMembers), [user, allMembers]);

  const sorted = useMemo(() => filtrerMembres(members, search, activeFilter), [members, search, activeFilter]);
  const effectifs = useMemo(() => compterFamilles(members), [members]);

  return (
    <div className="mx-auto max-w-7xl">
      <ConfirmModal />

      {/* ── En-tête ── */}
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold leading-tight text-foreground">Membres</h1>
          <p className="mt-1 text-sm text-muted-foreground">Annuaire de l'équipe louange</p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={() => { setEditingMember(null); setShowForm(true); }}
            className="flex h-10 items-center gap-2 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90"
          >
            <Plus size={16} strokeWidth={1.75} aria-hidden /> Nouveau membre
          </button>
        )}
      </header>

      {scoped && (
        <p className="mb-5 flex items-center gap-2 text-sm text-muted-foreground">
          <Users size={16} strokeWidth={1.75} className="shrink-0" aria-hidden />
          Vue limitée aux membres de votre (vos) département(s)
        </p>
      )}

      {/* ── Recherche, familles (avec leur effectif) et affichage ── */}
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="relative min-w-[200px] flex-1">
          <Search size={16} strokeWidth={1.75} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <input
            type="search"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Rechercher"
            aria-label="Rechercher un membre"
            className="h-10 w-full rounded-md border border-input bg-card pl-9 pr-9 text-sm text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/25"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              aria-label="Effacer la recherche"
              className="absolute right-1 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground hover:text-foreground"
            >
              <X size={16} strokeWidth={1.75} aria-hidden />
            </button>
          )}
        </div>

        <div className="flex max-w-full overflow-x-auto rounded-md border border-border bg-card p-0.5" role="group" aria-label="Filtrer par famille">
          {ORDRE_FAMILLES.map(f => (
            <button
              key={f}
              type="button"
              onClick={() => setActiveFilter(f)}
              aria-pressed={activeFilter === f}
              className={`flex h-9 shrink-0 items-center gap-1.5 rounded-[5px] px-3 text-sm transition-colors ${
                activeFilter === f ? 'bg-muted font-medium text-foreground' : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {LIBELLE_FAMILLE[f]}
              <span className="tabular-nums text-muted-foreground">{isLoading ? '—' : effectifs[f]}</span>
            </button>
          ))}
        </div>

        <div className="flex rounded-md border border-border bg-card p-0.5" role="group" aria-label="Affichage">
          {([['grid', 'Vue grille', LayoutGrid], ['list', 'Vue liste', List]] as const).map(([mode, label, Icone]) => (
            <button
              key={mode}
              type="button"
              onClick={() => setViewMode(mode)}
              title={label} aria-label={label} aria-pressed={viewMode === mode}
              className={`flex h-9 w-9 items-center justify-center rounded-[5px] transition-colors ${
                viewMode === mode ? 'bg-muted text-foreground' : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <Icone size={16} strokeWidth={1.75} aria-hidden />
            </button>
          ))}
        </div>
      </div>

      {/* Nombre de résultats */}
      {!isLoading && (
        <p className="mb-3 text-sm text-muted-foreground tabular-nums" aria-live="polite">
          {sorted.length} membre{sorted.length !== 1 ? 's' : ''}
          {search || activeFilter !== 'Tous' ? ` sur ${members.length}` : ''}
        </p>
      )}

      {/* ── Chargement ── */}
      {isLoading && (
        <div className={viewMode === 'grid' ? 'grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5' : 'space-y-2'} aria-hidden>
          {Array.from({ length: 10 }).map((_, i) => (
            <div key={i} className={`animate-pulse rounded-xl border border-border bg-card ${viewMode === 'grid' ? 'h-36' : 'h-16'}`} />
          ))}
        </div>
      )}

      {/* ── Aucun résultat ── */}
      {!isLoading && sorted.length === 0 && (
        <div className="rounded-xl border border-border bg-card px-6 py-16 text-center">
          <Users size={24} strokeWidth={1.5} className="mx-auto mb-3 text-muted-foreground" aria-hidden />
          <p className="text-sm font-medium text-foreground">Aucun membre trouvé</p>
          {search && (
            <button type="button" onClick={() => setSearch('')} className="mt-2 text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
              Effacer la recherche
            </button>
          )}
        </div>
      )}

      {/* ── Grille ── */}
      {!isLoading && sorted.length > 0 && viewMode === 'grid' && (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {sorted.map((m: Member) => {
            const roles = parseRoles(m.role);
            return (
              <li key={m.id}>
                <button
                  type="button"
                  onClick={() => setViewingMember(m)}
                  className="flex h-full w-full flex-col items-center rounded-xl border border-border bg-card px-4 py-5 text-center transition-colors hover:border-foreground/20 hover:bg-muted/40"
                >
                  <Initiales prenom={m.first_name} nom={m.last_name} />
                  <span className="mt-3 text-sm font-medium leading-tight text-foreground">
                    {m.first_name}<br />{m.last_name}
                  </span>
                  <span className="mt-1.5 text-xs text-muted-foreground">
                    {roles[0] ? libelleRole(roles[0]) : 'Aucun rôle'}
                    {roles.length > 1 && <span className="tabular-nums"> · +{roles.length - 1}</span>}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {/* ── Liste ── */}
      {!isLoading && sorted.length > 0 && viewMode === 'list' && (
        <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
          {sorted.map((m: Member) => {
            const roles = parseRoles(m.role);
            const nom = `${m.first_name} ${m.last_name}`;
            return (
              <li key={m.id} className="flex items-center gap-2 pr-2">
                <button
                  type="button"
                  onClick={() => setViewingMember(m)}
                  className="flex min-w-0 flex-1 items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/40"
                >
                  <Initiales prenom={m.first_name} nom={m.last_name} taille="sm" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium text-foreground">{nom}</span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {roles.map(libelleRole).join(' · ') || 'Aucun rôle'}
                    </span>
                  </span>
                  {(m.email || m.phone) && (
                    <span className="hidden truncate text-sm text-muted-foreground md:block md:max-w-[16rem]">{m.email || m.phone}</span>
                  )}
                </button>
                {canManage && (
                  <>
                    <button
                      type="button"
                      onClick={() => { setEditingMember(m); setShowForm(true); }}
                      aria-label={`Modifier ${nom}`}
                      title="Modifier"
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                    >
                      <Pencil size={16} strokeWidth={1.75} aria-hidden />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(m)}
                      aria-label={`Supprimer ${nom}`}
                      title="Supprimer"
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
                    >
                      <Trash2 size={16} strokeWidth={1.75} aria-hidden />
                    </button>
                  </>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {/* ── Fiche d'un membre ── */}
      {viewingMember && (
        <MemberDetailModal
          member={viewingMember}
          canManage={canManage}
          onClose={() => setViewingMember(null)}
          onEdit={() => { setEditingMember(viewingMember); setViewingMember(null); setShowForm(true); }}
          onDelete={() => handleDelete(viewingMember)}
        />
      )}

      {/* ── Formulaire ── */}
      {showForm && (
        <MemberFormModal
          initial={editingMember ?? undefined}
          onClose={() => { setShowForm(false); setEditingMember(null); }}
          onSaved={() => {
            invaliderMembres(qc);
            setShowForm(false);
            setEditingMember(null);
          }}
        />
      )}
    </div>
  );
}
