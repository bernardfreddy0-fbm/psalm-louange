import { useMemo, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { CalendarOff, ChevronDown, AlertTriangle, UserPlus, Lock, Loader2 } from 'lucide-react';
import { toast } from '@/components/ui/toast';
import { assignSunday, type Sunday, type AbsenceWithMember } from '@/lib/api';
import { absenceType } from '@/lib/absenceTypes';
import { cleDate, depuisCle } from '@/lib/calendrierDates';
import { libelleService } from '@/lib/libelleService';
import {
  rapprocherAbsences, posteDecouvert, HORIZON_JOURS, type MembreAbsent,
} from '@/lib/rapprochementAbsences';
import { suggererRemplacants, remplacer, type Remplacant } from '@/lib/remplacants';
import { KANBAN_ROWS, buildEditState, type MemberOption } from './planningTypes';

/**
 * Panneau « Absences à venir » de la gestion du planning.
 *
 * Il met sous les yeux du responsable, AVANT qu'il remplisse le planning, ce que
 * les membres ont déjà déclaré : qui est programmé alors qu'il sera absent, et qui
 * manquera pôle par pôle aux services des huit prochaines semaines. La logique
 * vit dans `lib/rapprochementAbsences.ts` ; ce composant ne fait qu'afficher.
 *
 * Le motif d'une absence n'est jamais affiché, seulement son type.
 */
interface Props {
  services: Sunday[];
  /** Membres DÉJÀ restreints au périmètre de l'utilisateur. */
  membres: MemberOption[];
  absences: AbsenceWithMember[];
  /** Amène le kanban sur le mois de cette date. */
  onVoir: (date: string) => void;
  /** Appelé après un remplacement enregistré, pour recharger le planning. */
  onRemplace?: () => void;
}

const dateCourte = (cle: string) =>
  depuisCle(cle).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' });

function TypeAbsence({ slug }: { slug: string }) {
  const t = absenceType(slug);
  return (
    <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
      <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: t.accent }} />
      {t.label}
    </span>
  );
}

function ListeAbsents({ absents }: { absents: MembreAbsent[] }) {
  return (
    <span className="inline-flex flex-wrap gap-x-3 gap-y-0.5">
      {absents.map(a => (
        <span key={a.userId} className="inline-flex items-center gap-1.5">
          <span className="text-foreground">{a.nom}</span>
          <TypeAbsence slug={a.type} />
        </span>
      ))}
    </span>
  );
}

/**
 * Les remplaçants suggérés pour un poste, et l'action « Affecter » — en deux temps :
 * choisir un nom, puis confirmer. Une écriture en production ne part pas d'un clic.
 */
function Remplacants({ service, posteKey, posteLabel, absentId, absentNom, candidats, onRemplace }: {
  service: Sunday; posteKey: string; posteLabel: string; absentId: string; absentNom: string;
  candidats: Remplacant[]; onRemplace?: () => void;
}) {
  const [choisi, setChoisi] = useState<Remplacant | null>(null);
  const enregistrer = useMutation({
    mutationFn: (c: Remplacant) => {
      const e = buildEditState(service);
      const r = remplacer({ dirigeant_id: e.dirigeant_id || null, note: e.note || null, poles: e.poles }, posteKey, absentId, c.userId);
      return assignSunday(service.id, r);
    },
    onSuccess: (_, c) => {
      toast.success('Remplacement enregistré', `${c.nom} remplace ${absentNom} (${posteLabel}, ${dateCourte(service.date)}).`);
      setChoisi(null);
      onRemplace?.();
    },
    onError: (e: Error) => toast.error('Remplacement non enregistré', e.message),
  });

  if (candidats.length === 0) {
    return <p className="text-[11px] text-muted-foreground">Aucun remplaçant disponible pour ce poste ce jour-là.</p>;
  }
  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={`Remplaçants suggérés pour ${absentNom}`}>
        <span className="text-[11px] text-muted-foreground">Remplaçants :</span>
        {candidats.map(c => (
          <button key={c.userId} type="button"
            onClick={() => setChoisi(c)}
            disabled={!!service.is_locked || enregistrer.isPending}
            aria-pressed={choisi?.userId === c.userId}
            className={`inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full border transition-colors disabled:opacity-60 ${
              choisi?.userId === c.userId ? 'bg-primary text-primary-foreground border-primary' : 'border-border bg-card hover:bg-muted'
            }`}>
            {c.nom}
            <span className="opacity-70">· {c.dernierService ? `dernier ${dateCourte(c.dernierService)}` : 'jamais programmé'}</span>
          </button>
        ))}
        {service.is_locked && (
          <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground"><Lock size={10} /> Service verrouillé</span>
        )}
      </div>
      {choisi && (
        <div className="flex flex-wrap items-center gap-2 text-[11px]">
          <span className="text-foreground">Remplacer {absentNom} par <strong>{choisi.nom}</strong> ?</span>
          <button type="button" onClick={() => enregistrer.mutate(choisi)} disabled={enregistrer.isPending}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-primary text-primary-foreground font-medium disabled:opacity-60">
            {enregistrer.isPending ? <Loader2 size={11} className="animate-spin" /> : <UserPlus size={11} />}
            Confirmer le remplacement
          </button>
          <button type="button" onClick={() => setChoisi(null)} className="text-muted-foreground hover:text-foreground">Annuler</button>
        </div>
      )}
    </div>
  );
}

export function AbsencesAVenir({ services, membres, absences, onVoir, onRemplace }: Props) {
  const [ouvert, setOuvert] = useState(true);
  const serviceParId = useMemo(() => new Map(services.map(s => [s.id, s])), [services]);

  const { aRemplacer, parService } = useMemo(() => rapprocherAbsences({
    services: services.map(s => ({ ...s, label: libelleService(s) })),
    membres,
    absences,
    postes: KANBAN_ROWS,
    aujourdhui: cleDate(new Date()),
  }), [services, membres, absences]);

  const semaines = Math.round(HORIZON_JOURS / 7);
  const rien = aRemplacer.length === 0 && parService.length === 0;

  return (
    <section aria-labelledby="absences-a-venir-titre" className="bg-card rounded-xl border border-border mb-4">
      <button
        type="button"
        onClick={() => setOuvert(o => !o)}
        // Le bloc n'existe que s'il y a des absences : ne pas pointer vers un
        // élément absent (audit a11y du 2026-11-29, WCAG 4.1.2).
        aria-expanded={rien ? undefined : ouvert}
        aria-controls={rien || !ouvert ? undefined : 'absences-a-venir-contenu'}
        className="w-full flex items-center gap-3 px-4 py-3 text-left touch-manipulation"
      >
        <CalendarOff size={16} className="text-muted-foreground shrink-0" />
        <div className="flex-1 min-w-0">
          <h2 id="absences-a-venir-titre" className="text-sm font-semibold text-foreground">Absences à venir</h2>
          <p className="text-[11px] text-muted-foreground">
            {rien
              ? `Aucune absence déclarée sur les ${semaines} prochaines semaines`
              : `${semaines} prochaines semaines · ${parService.length} service${parService.length > 1 ? 's' : ''} concerné${parService.length > 1 ? 's' : ''}`}
          </p>
        </div>
        {aRemplacer.length > 0 && (
          <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-destructive/10 text-destructive shrink-0">
            {aRemplacer.length} à remplacer
          </span>
        )}
        {!rien && (
          <ChevronDown size={16} className={`text-muted-foreground shrink-0 transition-transform ${ouvert ? 'rotate-180' : ''}`} />
        )}
      </button>

      {ouvert && !rien && (
        <div id="absences-a-venir-contenu" className="border-t border-border px-4 py-3 space-y-4">
          {aRemplacer.length > 0 && (
            <div>
              <h3 className="flex items-center gap-1.5 text-xs font-semibold text-destructive mb-2">
                <AlertTriangle size={13} />
                Programmés alors qu'ils seront absents
              </h3>
              <ul className="space-y-1.5" aria-label="Postes à remplacer">
                {aRemplacer.map(p => (
                  <li key={`${p.serviceId}-${p.posteKey}-${p.userId}`}
                    className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs rounded-lg bg-destructive/5 px-3 py-2">
                    <span className="font-medium text-foreground whitespace-nowrap">{dateCourte(p.date)}</span>
                    <span className="text-muted-foreground truncate">{p.label}</span>
                    <span className="text-muted-foreground">{p.posteLabel}</span>
                    <span className="text-foreground font-medium">{p.nom}</span>
                    <TypeAbsence slug={p.type} />
                    <button
                      type="button"
                      onClick={() => onVoir(p.date)}
                      className="ml-auto text-[11px] font-medium text-primary hover:underline"
                    >
                      Voir le service
                    </button>
                    {serviceParId.get(p.serviceId) && (
                      <div className="basis-full">
                        <Remplacants
                          service={serviceParId.get(p.serviceId)!}
                          posteKey={p.posteKey}
                          posteLabel={p.posteLabel}
                          absentId={p.userId}
                          absentNom={p.nom}
                          candidats={suggererRemplacants({
                            serviceId: p.serviceId, posteKey: p.posteKey,
                            services, membres, absences, postes: KANBAN_ROWS,
                          })}
                          onRemplace={onRemplace}
                        />
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {parService.length > 0 && (
            <div>
              <h3 className="text-xs font-semibold text-foreground mb-2">Qui manquera, service par service</h3>
              <ul className="divide-y divide-border" aria-label="Absences par service">
                {parService.map(s => (
                  <li key={s.serviceId} className="py-2 first:pt-0 last:pb-0">
                    <div className="flex items-center gap-2 mb-1">
                      <button
                        type="button"
                        onClick={() => onVoir(s.date)}
                        className="text-xs font-medium text-foreground hover:text-primary whitespace-nowrap"
                      >
                        {dateCourte(s.date)}
                      </button>
                      <span className="text-[11px] text-muted-foreground truncate">{s.label}</span>
                      <span className="ml-auto text-[11px] text-muted-foreground whitespace-nowrap">
                        {s.nbAbsents} absent{s.nbAbsents > 1 ? 's' : ''}
                      </span>
                    </div>
                    <dl className="space-y-0.5">
                      {s.postes.map(p => {
                        const decouvert = posteDecouvert(p);
                        return (
                          <div key={p.posteKey} className="flex gap-2 text-[11px]">
                            <dt className={`w-28 shrink-0 ${decouvert ? 'text-destructive font-medium' : 'text-muted-foreground'}`}>
                              {p.posteLabel} {p.absents.length}/{p.effectif}
                            </dt>
                            <dd className="min-w-0">
                              <ListeAbsents absents={p.absents} />
                              {decouvert && (
                                <span className="block text-destructive">Personne d'autre pour tenir ce poste</span>
                              )}
                            </dd>
                          </div>
                        );
                      })}
                    </dl>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
