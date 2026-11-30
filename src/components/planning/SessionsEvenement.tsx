import { useState } from 'react';
import { useQueries, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  getSundays, attacherService,
  type SundayBasic, type SpecialEvent,
} from '@/lib/api';
import { supprimerServiceAvecConfirmation } from '@/lib/pertesService';
import { useConfirm } from '@/components/ui/ConfirmDialog';
import { toast } from '@/components/ui/toast';
import ServiceFormModal from './ServiceFormModal';
import { partagerDispoEvenementSurWhatsApp, lienDispoEvenement } from './whatsapp';
import { invaliderServices } from '@/lib/invaliderServices';
import {
  CalendarPlus, Link2, Pencil, Unlink, Trash2, Loader2, ChurchIcon, Lock, CheckCircle2, Copy,
} from 'lucide-react';

function formatSessionDate(date: string): string {
  return new Date(date + 'T00:00:00').toLocaleDateString('fr-FR', {
    weekday: 'short', day: 'numeric', month: 'short',
  });
}

function annee(date: string): number {
  return new Date(date + 'T00:00:00').getFullYear();
}

/** Message d'erreur du lien de disponibilité — un 503 dit « pas encore activé ». */
function messageErreurLien(e: unknown): string {
  const msg = (e as Error).message;
  return /503|activé/i.test(msg)
    ? 'Fonctionnalité pas encore activée sur le serveur.'
    : msg;
}

/**
 * Panneau « Sessions de louange » de la fiche d'un événement multi-jours
 * (conférence, camp…). Deux registres d'action, à ne jamais confondre :
 *
 *  - Détacher (`attacherService(id, null)`) : le service quitte l'événement
 *    mais continue d'exister, avec son équipe. C'est le chemin normal pour un
 *    service qui doit survivre à l'événement (le dimanche de clôture, par ex.).
 *  - Supprimer (`deleteService`, via `pertesService`) : destructif, efface le
 *    service et, en cascade, ses affectations et son dirigeant. Passe
 *    obligatoirement par la confirmation de `pertesService` — jamais d'appel
 *    direct à `deleteService` depuis ce panneau.
 *
 * Le panneau interroge TOUTES les années que l'événement traverse, et non la
 * seule année de sa date de début : une conférence à cheval sur le Nouvel An
 * (30 déc. → 2 janv.) rendait sinon ses sessions de janvier invisibles ici,
 * donc ni détachables ni supprimables (revue finale).
 */
export function SessionsEvenement({ event, canEdit }: { event: SpecialEvent; canEdit: boolean }) {
  const qc = useQueryClient();
  const { confirm, ConfirmModal } = useConfirm();
  const eventId = Number(event.id);
  const debut = event.date;
  const fin = event.end_date || event.date;
  const annees = [...new Set([annee(debut), annee(fin)])].sort();

  const [showAddForm, setShowAddForm] = useState(false);
  // Le service en cours de modification ; `null` = aucun modal d'édition ouvert.
  const [serviceAModifier, setServiceAModifier] = useState<SundayBasic | null>(null);
  const [showAttachPicker, setShowAttachPicker] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [lienEnCours, setLienEnCours] = useState(false);

  const requetes = useQueries({
    queries: annees.map(y => ({
      queryKey: ['sundays', y],
      queryFn: () => getSundays(y),
      staleTime: 60000,
    })),
  });
  const isLoading = requetes.some(r => r.isLoading);
  // Dédoublonnage par id : deux années voisines ne partagent pas de service,
  // mais la fusion doit rester sûre si une même année était demandée deux fois.
  const sundays = [...new Map(
    requetes.flatMap(r => (r.data ?? []) as SundayBasic[]).map(s => [s.id, s]),
  ).values()];

  // Toutes les vues dérivant des services, pas seulement la liste de ce panneau :
  // le calendrier de la même page lit `['full-planning']` et restait périmé.
  const invalidate = () => invaliderServices(qc);

  const sessions = sundays
    .filter(s => s.event_id === eventId)
    .sort((a, b) => a.date.localeCompare(b.date) || (a.start_time ?? '').localeCompare(b.start_time ?? ''));

  // Services non rattachés dont la date tombe dans la fenêtre de l'événement —
  // typiquement le dimanche que le générateur automatique aura déjà créé.
  const rattachables = sundays
    .filter(s => s.event_id == null && s.date >= debut && s.date <= fin)
    .sort((a, b) => a.date.localeCompare(b.date));

  const detachMutation = useMutation({
    mutationFn: (id: string) => attacherService(id, null),
    onMutate: (id: string) => setBusyId(id),
    onSuccess: () => {
      invalidate();
      toast.success('Service détaché', 'Il reste planifié, avec son équipe, hors de la conférence.');
    },
    onError: (e: unknown) => toast.error('Erreur', (e as Error).message),
    onSettled: () => setBusyId(null),
  });

  const attachMutation = useMutation({
    mutationFn: (id: string) => attacherService(id, eventId),
    onMutate: (id: string) => setBusyId(id),
    onSuccess: () => {
      invalidate();
      setShowAttachPicker(false);
      toast.success('Service rattaché à la conférence');
    },
    onError: (e: unknown) => toast.error('Erreur', (e as Error).message),
    onSettled: () => setBusyId(null),
  });

  async function handleDelete(s: SundayBasic) {
    setDeletingId(s.id);
    try {
      const ok = await supprimerServiceAvecConfirmation(s, confirm);
      if (ok) invalidate();
    } finally {
      setDeletingId(null);
    }
  }

  // ── Lien de disponibilité de l'événement ────────────────────────────────────
  // UN SEUL lien pour toutes les sessions (décision 5 du contrat de conception).
  // `GET /planning/event/:id/dispo-link` et le rendu `type:'evenement'` de
  // `DispoPage` existaient déjà, mais aucun écran ne les appelait : la
  // fonctionnalité était morte à l'usage (revue finale). C'est ici son point
  // d'entrée — WhatsApp, comme le chemin par service, ou copie du lien.

  async function partagerLien() {
    setLienEnCours(true);
    try {
      await partagerDispoEvenementSurWhatsApp(event.id, event.title);
    } catch (e) {
      toast.error('Lien de disponibilité', messageErreurLien(e));
    } finally {
      setLienEnCours(false);
    }
  }

  async function copierLien() {
    setLienEnCours(true);
    try {
      const url = await lienDispoEvenement(event.id);
      await navigator.clipboard.writeText(url);
      toast.success('Lien copié', 'Il couvre toutes les sessions de l\'événement.');
    } catch (e) {
      toast.error('Lien de disponibilité', messageErreurLien(e));
    } finally {
      setLienEnCours(false);
    }
  }

  return (
    <div className="rounded-lg border border-border bg-muted/20 p-3 space-y-3" data-testid="sessions-evenement">
      <ConfirmModal />

      <div className="flex items-center justify-between">
        <h3 className="text-xs font-semibold text-muted-foreground">
          Sessions de louange
        </h3>
        {isLoading && <Loader2 size={13} className="animate-spin text-muted-foreground" />}
      </div>

      {sessions.length === 0 ? (
        <p className="text-xs text-muted-foreground">Aucune session rattachée pour l'instant.</p>
      ) : (
        <div className="space-y-1.5">
          {sessions.map(s => {
            const label = formatSessionDate(s.date);
            const dirigeant = [s.dir_first, s.dir_last].filter(Boolean).join(' ') || s.dirigeant;
            const busy = busyId === s.id || deletingId === s.id;
            // Un service verrouillé : l'API refuse sa suppression (403). Le dire
            // AVANT le dialogue destructif plutôt que de laisser l'utilisateur
            // le traverser pour récolter un refus (revue finale).
            const verrouille = !!s.is_locked;
            return (
              <div key={s.id} className="flex items-center justify-between gap-2 bg-card border border-border rounded-lg px-3 py-2">
                <div className="flex items-center gap-2 min-w-0">
                  <ChurchIcon size={13} className="text-primary shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-foreground capitalize truncate flex items-center gap-1">
                      {label}{s.start_time ? ` · ${s.start_time}` : ''}{s.label ? ` — ${s.label}` : ''}
                      {verrouille && <Lock size={10} className="text-amber-500 shrink-0" />}
                    </p>
                    <p className="text-[11px] text-muted-foreground truncate">
                      {dirigeant ? `Dirigeant : ${dirigeant}` : 'Sans dirigeant désigné'}
                    </p>
                  </div>
                </div>
                {canEdit && (
                  <div className="flex items-center justify-between gap-4 shrink-0 min-w-0">
                    <button
                      onClick={() => setServiceAModifier(s)}
                      disabled={busy}
                      aria-label={`Modifier le service du ${label} — date, heure, nom`}
                      title="Modifier : corriger la date, l'heure ou le nom de cette session"
                      className="flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium text-muted-foreground hover:text-foreground hover:bg-muted disabled:opacity-40 transition-colors"
                    >
                      <Pencil size={11} /> Modifier
                    </button>
                    <div className="w-px h-3 bg-border/50"></div>
                    <button
                      onClick={() => detachMutation.mutate(s.id)}
                      disabled={busy}
                      aria-label={`Détacher le service du ${label} de la conférence — il reste planifié`}
                      title="Détacher : le service quitte la conférence mais continue d'exister, avec son équipe"
                      className="flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium text-muted-foreground hover:text-foreground hover:bg-muted disabled:opacity-40 transition-colors"
                    >
                      <Unlink size={11} /> Détacher
                    </button>
                    <div className="w-px h-3 bg-border/50"></div>
                    <button
                      onClick={() => handleDelete(s)}
                      disabled={busy || verrouille}
                      aria-label={verrouille
                        ? `Supprimer le service du ${label} — indisponible, le service est verrouillé`
                        : `Supprimer le service du ${label} — action irréversible`}
                      title={verrouille
                        ? 'Service verrouillé — le déverrouiller depuis la Gestion du planning avant de pouvoir le supprimer'
                        : 'Supprimer : destructif, efface le service, ses affectations et son dirigeant'}
                      className="flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium text-destructive hover:bg-destructive/10 disabled:opacity-40 disabled:hover:bg-transparent disabled:cursor-not-allowed transition-colors"
                    >
                      <Trash2 size={11} /> Supprimer
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {canEdit && (
        <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-border/60">
          <button
            onClick={() => setShowAddForm(true)}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-primary/40 bg-primary/10 text-primary text-[11px] font-medium hover:bg-primary/20 transition-colors"
          >
            <CalendarPlus size={12} /> Ajouter une session
          </button>
          <button
            onClick={() => setShowAttachPicker(v => !v)}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-border bg-card text-[11px] font-medium text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
          >
            <Link2 size={12} /> Rattacher un service existant
          </button>
          {sessions.length > 0 && (
            <>
              <button
                onClick={partagerLien}
                disabled={lienEnCours}
                aria-label="Partager le lien de disponibilité de l'événement sur WhatsApp"
                title="Un seul lien pour toutes les sessions : chacun coche sa présence pour toute la conférence"
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-primary/40 bg-primary/10 text-primary text-[11px] font-medium hover:bg-primary/20 disabled:opacity-40 transition-colors"
              >
                {lienEnCours ? <Loader2 size={12} className="animate-spin" /> : <CheckCircle2 size={12} />}
                Lien de disponibilité
              </button>
              <button
                onClick={copierLien}
                disabled={lienEnCours}
                aria-label="Copier le lien de disponibilité de l'événement"
                title="Copier le lien plutôt que de passer par WhatsApp"
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-border bg-card text-[11px] font-medium text-muted-foreground hover:text-foreground hover:bg-muted disabled:opacity-40 transition-colors"
              >
                <Copy size={12} /> Copier
              </button>
            </>
          )}
        </div>
      )}

      {canEdit && showAttachPicker && (
        <div className="rounded-lg border border-border bg-card p-2 space-y-1">
          {rattachables.length === 0 ? (
            <p className="text-[11px] text-muted-foreground px-1 py-1">
              Aucun service non rattaché entre le {formatSessionDate(debut)} et le {formatSessionDate(fin)}.
            </p>
          ) : (
            rattachables.map(s => (
              <button
                key={s.id}
                onClick={() => attachMutation.mutate(s.id)}
                disabled={busyId === s.id}
                className="w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-md text-left text-xs hover:bg-muted disabled:opacity-40 transition-colors"
              >
                <span className="capitalize">{formatSessionDate(s.date)}{s.label ? ` — ${s.label}` : ''}</span>
                {busyId === s.id && <Loader2 size={12} className="animate-spin" />}
              </button>
            ))
          )}
        </div>
      )}

      {showAddForm && (
        <ServiceFormModal
          eventId={eventId}
          evenementInitial={event}
          onClose={() => setShowAddForm(false)}
          onSaved={() => { invalidate(); setShowAddForm(false); }}
        />
      )}

      {/* Modifier une session existante : date, heure, nom, rattachement.
          Sans ce chemin, corriger une information imposait de supprimer puis
          recréer — et le service détaché repartait sans nom, annoncé « Culte du
          dimanche » un jeudi. */}
      {serviceAModifier && (
        <ServiceFormModal
          service={serviceAModifier}
          onClose={() => setServiceAModifier(null)}
          onSaved={() => { invalidate(); setServiceAModifier(null); }}
        />
      )}
    </div>
  );
}

export default SessionsEvenement;
