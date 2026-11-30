import { useState } from 'react';
import { CalendarRange, Loader2 } from 'lucide-react';
// Imports RELATIFS : les parties de ce composant sont rendues par un test unitaire (voir filtreServices.ts).
import { createService } from '../../lib/api';
import { HEURE_CULTE, dimanchesAPreparer } from '../../lib/preparerAnnee';
import { Fenetre } from '../ui/Fenetre';

/**
 * Crée d'un coup les dimanches manquants d'une année, pour pouvoir y préparer
 * les équipes à l'avance (génération mois par mois, comme pour l'année en cours).
 *
 * Ne crée que les dimanches sans AUCUN service ce jour-là et pas encore passés ;
 * ne modifie ni ne supprime rien. Création une à une, avec progression : une
 * erreur arrête la suite et dit combien de dimanches ont déjà été créés.
 *
 * Fenêtre commune (`Fenetre`) : focus dans la fenêtre, Échap, retour du focus.
 * Pendant la création, elle ne se ferme pas : on n'interrompt pas une série en cours.
 */

function formatJour(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  return new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', day: 'numeric', month: 'long', year: 'numeric' })
    .format(new Date(Date.UTC(y, m - 1, d, 12)));
}

interface Etat { annee: number; aCreer: string[]; faits: number; enCours: boolean; erreur: string | null; termine: boolean }

/** Contenu de la fenêtre. Exporté pour être testé sans portail. */
export function PreparerAnneeCorps({ annee, aCreer, faits, enCours, erreur, termine }: Etat) {
  return (
    <div className="p-5 space-y-3 text-sm">
      {aCreer.length === 0 ? (
        <p className="text-muted-foreground">
          Tous les dimanches à venir de {annee} ont déjà un service. Il n’y a rien à créer : les équipes se
          préparent mois par mois avec « Régénérer ».
        </p>
      ) : (
        <>
          <p>
            <b className="tabular-nums">{aCreer.length} dimanche{aCreer.length > 1 ? 's' : ''}</b> de {annee} n’ont
            pas encore de service, du {formatJour(aCreer[0])} au {formatJour(aCreer[aCreer.length - 1])}.
          </p>
          <ul className="text-xs text-muted-foreground list-disc pl-5 space-y-0.5">
            <li>Chacun sera créé comme culte à {HEURE_CULTE.replace(':', 'h')}, sans équipe.</li>
            <li>Les services existants ne sont ni modifiés ni dédoublés ; les dimanches passés sont ignorés.</li>
            <li>Les équipes se génèrent ensuite mois par mois avec « Régénérer », comme aujourd’hui.</li>
            <li>Un dimanche en trop se supprime ensuite depuis sa carte, comme tout service.</li>
          </ul>
          {(enCours || faits > 0) && (
            <div>
              <div className="h-2 rounded-full bg-muted overflow-hidden" aria-hidden>
                <div className="h-full bg-primary transition-[width]" style={{ width: `${Math.round((faits / aCreer.length) * 100)}%` }} />
              </div>
              <p className="mt-1 text-xs text-muted-foreground tabular-nums" role="status">
                {faits} / {aCreer.length} créé{faits > 1 ? 's' : ''}{termine ? ' — terminé.' : ''}
              </p>
            </div>
          )}
          {erreur && <p role="alert" className="text-xs text-destructive">{erreur}</p>}
        </>
      )}
    </div>
  );
}

/** Boutons du bas. Exportés pour être testés sans portail. */
export function PreparerAnneePied({ aCreer, faits, enCours, termine, onClose, onCreer }: Etat & { onClose: () => void; onCreer: () => void }) {
  return (
    <>
      <button onClick={onClose} disabled={enCours}
        className="h-9 px-3 rounded-md border border-border text-sm font-medium hover:bg-muted disabled:opacity-40">
        {termine || aCreer.length === 0 ? 'Fermer' : 'Annuler'}
      </button>
      {aCreer.length > 0 && !termine && (
        <button onClick={onCreer} disabled={enCours}
          className="flex h-9 items-center gap-1.5 px-3 rounded-md bg-primary text-primary-foreground text-sm font-medium disabled:opacity-40">
          {enCours && <Loader2 className="w-4 h-4 animate-spin" aria-hidden />}
          {faits > 0 ? 'Reprendre' : `Créer ${aCreer.length} dimanche${aCreer.length > 1 ? 's' : ''}`}
        </button>
      )}
    </>
  );
}

export function PreparerAnneeModal({ annee, services, aujourdhui, onClose, onDone }: {
  annee: number;
  /** Services DÉJÀ planifiés cette année-là. */
  services: ReadonlyArray<{ date: string }>;
  /** Date civile du jour à Paris (`AAAA-MM-JJ`). */
  aujourdhui: string;
  onClose: () => void;
  /** Appelé après une création (même partielle), pour recharger le planning. */
  onDone: () => void;
}) {
  const [aCreer] = useState(() => dimanchesAPreparer(annee, services, aujourdhui));
  const [faits, setFaits] = useState(0);
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const termine = !enCours && faits > 0 && faits === aCreer.length;
  const etat: Etat = { annee, aCreer, faits, enCours, erreur, termine };

  async function creer() {
    setEnCours(true); setErreur(null);
    let n = faits;
    try {
      for (const date of aCreer.slice(faits)) {
        await createService({ date, start_time: HEURE_CULTE });
        n += 1;
        setFaits(n);
      }
    } catch (e) {
      setErreur(`${(e as Error).message}. ${n} dimanche${n > 1 ? 's' : ''} créé${n > 1 ? 's' : ''} avant l’erreur ; relancer reprend à la suite.`);
    } finally {
      setEnCours(false);
      if (n > 0) onDone();
    }
  }

  return (
    <Fenetre
      open
      onClose={onClose}
      icone={<CalendarRange className="w-4 h-4" />}
      titre={`Préparer l’année ${annee}`}
      fermetureBloquee={enCours}
      pied={<PreparerAnneePied {...etat} onClose={onClose} onCreer={() => void creer()} />}
    >
      <PreparerAnneeCorps {...etat} />
    </Fenetre>
  );
}
