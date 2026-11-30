import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarOff, Plus, Trash2, AlertTriangle, Loader2 } from 'lucide-react';
import { toast } from '@/components/ui/toast';
import {
  getMyAbsences, createAbsence, deleteAbsence,
  type Absence, type Assignment,
} from '@/lib/api';
import { ABSENCE_TYPES, absenceType } from '@/lib/absenceTypes';
import { cleDate, depuisCle } from '@/lib/calendrierDates';
import { servicesCouverts, erreurPeriode } from '@/lib/presence';

/**
 * « Mes absences » — le membre déclare lui-même qu'il ne sera pas là.
 *
 * Jusqu'ici, seuls le responsable louange et le pasteur pouvaient saisir une
 * absence ; le membre n'avait que des réponses service par service, que le
 * planning ne lisait pas. Une période déclarée ici est une absence comme les
 * autres : la génération l'écarte, le kanban la barre, et le panneau « Absences
 * à venir » du responsable la signale (voir `docs/passation/11-presence.md`).
 */

const dateLongue = (cle: string) =>
  depuisCle(cle).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' });

function periode(a: Pick<Absence, 'date_start' | 'date_end'>): string {
  return a.date_start === a.date_end
    ? `le ${dateLongue(a.date_start)}`
    : `du ${dateLongue(a.date_start)} au ${dateLongue(a.date_end)}`;
}

export function MesAbsences({ mesServices }: { mesServices: Assignment[] }) {
  const qc = useQueryClient();
  const aujourdhui = cleDate(new Date());
  const [ouvert, setOuvert] = useState(false);
  const [debut, setDebut] = useState('');
  const [fin, setFin] = useState('');
  const [type, setType] = useState('vacances');
  const [motif, setMotif] = useState('');
  const [tente, setTente] = useState(false);

  const { data: absences = [], isLoading } = useQuery({
    queryKey: ['my-absences'],
    queryFn: getMyAbsences,
  });

  const aVenir = useMemo(
    () => absences.filter(a => a.date_end >= aujourdhui).sort((a, b) => a.date_start.localeCompare(b.date_start)),
    [absences, aujourdhui],
  );

  const finEffective = fin || debut;
  const erreur = erreurPeriode(debut, finEffective, aujourdhui);
  const touches = servicesCouverts(mesServices, debut, finEffective);

  const invalider = () => {
    qc.invalidateQueries({ queryKey: ['my-absences'] });
    qc.invalidateQueries({ queryKey: ['all-absences'] });
  };

  const creer = useMutation({
    mutationFn: () => createAbsence({
      type,
      reason: motif.trim() || undefined,
      periods: [{ date_start: debut, date_end: finEffective, start_moment: 'am', end_moment: 'pm' }],
    }),
    onSuccess: () => {
      toast.success('Absence enregistrée', touches.length
        ? 'Le responsable verra qu\'il faut vous remplacer.'
        : 'Vous ne serez pas programmé sur cette période.');
      setOuvert(false); setDebut(''); setFin(''); setMotif(''); setType('vacances'); setTente(false);
      invalider();
    },
    onError: (e: Error) => toast.error('Absence non enregistrée', e.message),
  });

  const supprimer = useMutation({
    // Seulement cette période : une déclaration récurrente en compte plusieurs, et
    // le membre n'en voit qu'une à la fois ici.
    mutationFn: (a: Absence) => deleteAbsence(a.id),
    onSuccess: () => { toast.success('Absence retirée'); invalider(); },
    onError: (e: Error) => toast.error('Absence non retirée', e.message),
  });

  function soumettre(e: React.FormEvent) {
    e.preventDefault();
    setTente(true);
    if (!erreur) creer.mutate();
  }

  return (
    <section aria-labelledby="mes-absences-titre" className="bg-card border border-border rounded-xl overflow-hidden">
      <div className="h-14 px-5 border-b border-border flex items-center justify-between gap-3">
        <h2 id="mes-absences-titre" className="font-medium text-sm text-foreground flex items-center gap-2">
          <CalendarOff size={16} strokeWidth={1.75} className="text-muted-foreground" aria-hidden />
          Mes absences
        </h2>
        {!ouvert && (
          <button
            type="button"
            onClick={() => setOuvert(true)}
            className="flex h-9 items-center gap-1.5 px-3 rounded-md bg-primary text-primary-foreground text-sm font-medium transition-opacity hover:opacity-90"
          >
            <Plus size={16} strokeWidth={1.75} aria-hidden />
            Je ne serai pas là
          </button>
        )}
      </div>

      {ouvert && (
        <form onSubmit={soumettre} aria-label="Déclarer une absence" className="px-5 py-4 border-b border-border space-y-3 bg-muted/20">
          <div className="grid grid-cols-2 gap-3">
            <label className="text-xs text-muted-foreground space-y-1">
              <span>Du</span>
              <input type="date" value={debut} min={aujourdhui} required
                onChange={e => setDebut(e.target.value)}
                className="w-full px-2.5 py-2 rounded-lg border border-input bg-background text-sm text-foreground" />
            </label>
            <label className="text-xs text-muted-foreground space-y-1">
              <span>Au (inclus)</span>
              <input type="date" value={fin} min={debut || aujourdhui}
                onChange={e => setFin(e.target.value)}
                className="w-full px-2.5 py-2 rounded-lg border border-input bg-background text-sm text-foreground" />
            </label>
          </div>
          <label className="block text-xs text-muted-foreground space-y-1">
            <span>Type</span>
            <select value={type} onChange={e => setType(e.target.value)}
              className="w-full px-2.5 py-2 rounded-lg border border-input bg-background text-sm text-foreground">
              {ABSENCE_TYPES.map(t => <option key={t.slug} value={t.slug}>{t.label}</option>)}
            </select>
          </label>
          <label className="block text-xs text-muted-foreground space-y-1">
            <span>Précision (facultatif)</span>
            <input type="text" value={motif} maxLength={200}
              onChange={e => setMotif(e.target.value)}
              className="w-full px-2.5 py-2 rounded-lg border border-input bg-background text-sm text-foreground" />
          </label>

          {touches.length > 0 && (
            <div role="status" className="flex items-start gap-2 text-xs rounded-lg bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800/40 px-3 py-2 text-amber-800 dark:text-amber-300">
              <AlertTriangle size={14} className="shrink-0 mt-0.5" />
              <div>
                <p className="font-medium">Vous êtes programmé sur cette période :</p>
                <ul className="mt-0.5">
                  {touches.map(s => <li key={s.sunday_id}>{dateLongue(s.date)} — {s.role}</li>)}
                </ul>
                <p className="mt-1 opacity-80">Le responsable le verra et pourra vous remplacer.</p>
              </div>
            </div>
          )}

          {tente && erreur && <p role="alert" className="text-xs text-destructive">{erreur}</p>}

          <div className="flex items-center gap-2">
            <button type="submit" disabled={creer.isPending}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-medium hover:opacity-90 disabled:opacity-50">
              {creer.isPending && <Loader2 size={13} className="animate-spin" />}
              Enregistrer
            </button>
            <button type="button" onClick={() => { setOuvert(false); setTente(false); }}
              className="px-3 py-2 rounded-lg text-xs text-muted-foreground hover:text-foreground">
              Annuler
            </button>
          </div>
        </form>
      )}

      {isLoading ? (
        <div className="px-5 py-4"><div className="h-4 w-40 bg-muted rounded animate-pulse" /></div>
      ) : aVenir.length === 0 ? (
        <p className="px-5 py-4 text-xs text-muted-foreground">
          Aucune absence à venir. Déclarez-les dès que vous les connaissez : le planning en tiendra compte.
        </p>
      ) : (
        <ul className="divide-y divide-border" aria-label="Absences à venir">
          {aVenir.map(a => {
            const t = absenceType(a.type);
            return (
              <li key={a.id} className="flex items-center gap-3 px-5 py-2.5 text-sm">
                <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: t.accent }} />
                <div className="flex-1 min-w-0">
                  <p className="text-foreground">{periode(a)}</p>
                  <p className="text-[11px] text-muted-foreground truncate">{t.label}{a.reason ? ` · ${a.reason}` : ''}</p>
                </div>
                <button type="button"
                  onClick={() => supprimer.mutate(a)}
                  disabled={supprimer.isPending}
                  aria-label={`Retirer l'absence ${periode(a)}`}
                  className="p-1.5 rounded-md text-muted-foreground hover:text-destructive hover:bg-destructive/10 disabled:opacity-50">
                  <Trash2 size={13} />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
