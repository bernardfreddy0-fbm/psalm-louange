import { useState, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { CalendarPlus, Pencil } from 'lucide-react';
import { Fenetre } from '@/components/ui/Fenetre';
import { createService, updateService, getSpecialEvents, type SpecialEvent } from '@/lib/api';
import { finEvenement, erreurDateSession, heureParDefaut } from '@/lib/evenementsListe';
import { cleDate, depuisCle } from '@/lib/calendrierDates';

/**
 * Ce dont le formulaire a besoin pour modifier — et rien de plus.
 *
 * Une forme minimale plutôt que `Sunday` : les appelants manipulent tantôt
 * `Sunday`, tantôt `SundayBasic`, et exiger l'un des deux obligerait l'autre à
 * un cast. Les deux satisfont cette interface telle quelle.
 */
export interface ServiceModifiable {
  id: string;
  date: string;
  label?: string;
  start_time?: string | null;
  event_id?: number | null;
}

const champ = 'w-full bg-background border border-input rounded-lg px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring';
const etiquette = 'block text-[11px] font-semibold text-muted-foreground mb-1.5';

/** `YYYY-MM-DD` en « 25 septembre », pour rappeler la fenêtre de l'événement. */
function formatJour(cle: string): string {
  return depuisCle(cle).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });
}

/**
 * Le même modal sert les deux points d'entrée du contrat de conception (§ 5) :
 * la fiche d'un événement — qui passe `eventId` et pré-remplit le champ — et
 * « Ajouter un service » de la Gestion du planning, où l'événement est un choix
 * FACULTATIF de l'utilisateur. Ce second cas manquait : `eventId` n'était qu'une
 * prop, jamais saisissable depuis le planning (revue finale).
 */
export default function ServiceFormModal({ eventId, evenementInitial, service, onClose, onSaved }: {
  eventId?: number;
  /**
   * L'événement d'où le formulaire est ouvert. La fiche l'a déjà en main : le
   * passer évite d'attendre `['special-events']` pour pré-remplir la date et
   * borner le calendrier — sans lui, le champ restait vide le temps de la
   * requête, et le premier clic pouvait saisir une date hors plage.
   */
  evenementInitial?: SpecialEvent;
  /** Présent = MODIFICATION de ce service ; absent = création. */
  service?: ServiceModifiable;
  onClose: () => void;
  onSaved: () => void;
}) {
  const modification = service != null;
  // En création dans le contexte d'un événement, la date part de son DÉBUT :
  // c'est la session la plus probable, et elle est dans la plage par
  // construction (A2). En modification, c'est la date du service qui prime.
  const dateInitiale = modification ? service!.date : (evenementInitial?.date ?? '');
  const [date, setDate] = useState(dateInitiale);
  const [heure, setHeure] = useState(
    service?.start_time ?? (dateInitiale ? heureParDefaut(dateInitiale) : '10:00'),
  );
  /**
   * `heureTouchee` : tant que l'utilisateur n'a rien saisi, l'heure suit la
   * date — 10:00 le dimanche, 19:00 en semaine (A5). Dès qu'il la corrige, on
   * ne la lui reprend plus.
   *
   * En MODIFICATION, l'heure est déjà un choix de quelqu'un : elle compte comme
   * touchée dès l'ouverture. Sans cela, corriger la date d'une veillée du
   * samedi au dimanche lui réécrirait son horaire en silence.
   */
  const [heureTouchee, setHeureTouchee] = useState(modification);
  const [nom, setNom] = useState(service?.label ?? '');
  const [evenement, setEvenement] = useState<string>(
    service ? (service.event_id != null ? String(service.event_id) : '')
            : (eventId != null ? String(eventId) : ''),
  );
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);

  const { data: evenements = [] } = useQuery({
    queryKey: ['special-events'],
    queryFn: getSpecialEvents,
    staleTime: 300000,
  });

  /**
   * L'événement portant cet id : celui de la liste, ou celui d'où le formulaire
   * a été ouvert tant que la liste n'est pas chargée.
   */
  function resoudreEvenement(id: string): SpecialEvent | undefined {
    if (!id) return undefined;
    return (evenements as SpecialEvent[]).find(e => String(e.id) === id)
      ?? (String(evenementInitial?.id) === id ? evenementInitial : undefined);
  }

  /** L'événement qui borne la saisie — un `find` sur une liste courte. */
  const evenementChoisi = resoudreEvenement(evenement);

  // Un service ordinaire reste libre : pas d'événement, pas de bornes.
  const minDate = evenementChoisi?.date;
  const maxDate = evenementChoisi ? finEvenement(evenementChoisi) : undefined;
  const dansUnEvenement = !!evenementChoisi;

  function changerDate(valeur: string) {
    setDate(valeur);
    if (!heureTouchee) setHeure(heureParDefaut(valeur));
    setErreur(erreurDateSession(valeur, evenementChoisi));
  }

  /** Changer d'événement redéfinit la plage : la date déjà saisie s'y confronte. */
  function changerEvenement(valeur: string) {
    setEvenement(valeur);
    setErreur(erreurDateSession(date, resoudreEvenement(valeur)));
  }

  /**
   * Événements « pertinents » : ceux qui ne sont pas terminés — on ne planifie
   * pas une session dans une conférence passée. L'événement déjà sélectionné est
   * toujours conservé, même échu : sinon, ouvrir le formulaire depuis la fiche
   * d'un événement en cours de clôture viderait silencieusement le champ.
   */
  const options = useMemo(() => {
    // `cleDate` et non `toISOString()` : entre minuit et 2 h du matin, l'heure
    // UTC est encore la veille et un événement du jour même disparaissait de la
    // liste (même règle que le calendrier, cf. `calendrierDates.ts`).
    const aujourdhui = cleDate(new Date());
    const retenus = (evenements as SpecialEvent[]).filter(
      e => finEvenement(e) >= aujourdhui || String(e.id) === evenement,
    );
    return [...retenus].sort((a, b) => a.date.localeCompare(b.date));
  }, [evenements, evenement]);

  async function enregistrer() {
    if (!date) { setErreur('Date requise'); return; }
    // Le `min`/`max` de l'input ne suffit pas : un navigateur laisse saisir une
    // date hors plage au clavier, et l'API ne connaît pas la fenêtre de
    // l'événement. Hors plage, la session serait créée mais invisible du
    // panneau, donc ni détachable ni supprimable depuis là (A2).
    const horsPlage = erreurDateSession(date, evenementChoisi);
    if (horsPlage) { setErreur(horsPlage); return; }
    setEnvoi(true);
    setErreur(null);
    try {
      if (modification) {
        /*
         * En MODIFICATION, `event_id` est toujours envoyé — `null` compris.
         * C'est la différence avec la création : ici, vider le champ veut dire
         * « détache ce service », une intention que l'absence ne saurait
         * exprimer. Le nom suit la même règle : une chaîne vide efface le nom,
         * elle ne le laisse pas en l'état.
         */
        await updateService(service!.id, {
          date,
          start_time: heure,
          label: nom.trim(),
          event_id: evenement ? Number(evenement) : null,
        });
      } else {
        // À la CRÉATION, `event_id` reste ABSENT quand aucun événement n'est
        // choisi — et non présent à `null` : côté API, `null` signifie
        // « détacher », et l'absence « déduis mon périmètre ».
        await createService({
          date,
          start_time: heure,
          label: nom || undefined,
          event_id: evenement ? Number(evenement) : undefined,
        });
      }
      onSaved();
      onClose();
    } catch (e) {
      // Le message porte déjà le champ fautif : apiFetch joint les `details` des 400.
      setErreur((e as Error).message);
    } finally {
      setEnvoi(false);
    }
  }

  return (
    <Fenetre
      open
      onClose={onClose}
      icone={modification ? <Pencil className="w-4 h-4" /> : <CalendarPlus className="w-4 h-4" />}
      // Le NOM suit le contexte (session dans un événement, service sinon), le
      // VERBE suit le mode (modifier ou créer). Les deux dimensions sont
      // indépendantes : les combiner ne perd ni le vocabulaire du Lot A ni la
      // modification de #104.
      titre={modification
        ? (dansUnEvenement ? 'Modifier la session' : 'Modifier le service')
        : (dansUnEvenement ? 'Nouvelle session' : 'Nouveau service')}
    >
        <div className="p-5 space-y-4" data-testid="formulaire-service">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={etiquette} htmlFor="service-date">Date *</label>
              <input
                id="service-date"
                type="date"
                value={date}
                min={minDate}
                max={maxDate}
                onChange={e => changerDate(e.target.value)}
                className={champ}
              />
            </div>
            <div>
              <label className={etiquette} htmlFor="service-heure">Heure</label>
              <input id="service-heure" type="time" value={heure}
                onChange={e => { setHeureTouchee(true); setHeure(e.target.value); }} className={champ} />
            </div>
          </div>
          {dansUnEvenement && (
            <p className="text-[11px] text-muted-foreground -mt-2">
              {minDate === maxDate
                ? `L'événement a lieu le ${formatJour(minDate!)}.`
                : `L'événement court du ${formatJour(minDate!)} au ${formatJour(maxDate!)}.`}
            </p>
          )}
          <div>
            <label className={etiquette} htmlFor="service-nom">Nom de la session</label>
            <input id="service-nom" value={nom} onChange={e => setNom(e.target.value)}
              placeholder="Soirée d'ouverture" className={champ} />
            <p className="text-[11px] text-muted-foreground mt-1">Facultatif — laissez vide pour un culte ordinaire.</p>
          </div>

          <div>
            <label className={etiquette} htmlFor="service-evenement">Événement</label>
            <select
              id="service-evenement"
              value={evenement}
              onChange={e => changerEvenement(e.target.value)}
              className={champ}
            >
              <option value="">Aucun — service ordinaire</option>
              {options.map(e => (
                <option key={e.id} value={String(e.id)}>
                  {e.title} ({new Date(e.date + 'T00:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })})
                </option>
              ))}
            </select>
            <p className="text-[11px] text-muted-foreground mt-1">
              Facultatif — rattache la session à une conférence, un camp, une formation.
            </p>
          </div>

          {erreur && <p className="text-sm text-destructive bg-destructive/10 px-3 py-2.5 rounded-lg">{erreur}</p>}

          <div className="flex gap-2 pt-1">
            <button onClick={enregistrer} disabled={envoi}
              className="flex-1 px-4 py-2.5 rounded-lg bg-primary text-primary-foreground text-sm font-medium disabled:opacity-50">
              {envoi
                ? (modification ? 'Enregistrement…' : 'Création…')
                : modification
                  ? 'Enregistrer'
                  : (dansUnEvenement ? 'Créer la session' : 'Créer le service')}
            </button>
            <button onClick={onClose} className="px-4 py-2.5 rounded-lg border border-border text-sm text-muted-foreground">
              Annuler
            </button>
          </div>
        </div>
    </Fenetre>
  );
}
