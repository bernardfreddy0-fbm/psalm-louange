import { depuisCle } from './calendrierDates';

/**
 * Comment nommer un service à l'écran.
 *
 * Le défaut qui a motivé ce module : le libellé de repli était « Culte du
 * dimanche », appliqué à TOUT service sans nom. Depuis qu'on peut créer un
 * service n'importe quel jour — une soirée de conférence le jeudi — ce repli
 * annonçait « Culte du dimanche » un jeudi, dans le calendrier comme dans le
 * panneau du jour sélectionné.
 *
 * L'ordre ci-dessous suit ce qui décrit le mieux la réalité pour celui qui lit :
 *
 *   1. le nom que le responsable a donné, s'il en a donné un — il sait mieux
 *      que nous ;
 *   2. le titre de l'événement, pour une session rattachée sans nom propre ;
 *   3. « Culte Jeunesse », qui reste un marqueur fort du modèle existant ;
 *   4. « Culte du dimanche » — mais seulement si c'en est un ;
 *   5. « Service », le terme neutre adopté partout ailleurs.
 */

export interface ServiceNommable {
  date: string;
  label?: string | null;
  is_jeunesse?: boolean;
  event_id?: number | null;
  event_title?: string | null;
}

/** Le jour civil tombe-t-il un dimanche ? Lu en LOCAL, comme l'affichage. */
export function estDimanche(cle: string): boolean {
  return depuisCle(cle).getDay() === 0;
}

export function libelleService(s: ServiceNommable): string {
  const nom = s.label?.trim();
  if (nom) return nom;
  if (s.event_id != null) return s.event_title?.trim() || 'Session de louange';
  if (s.is_jeunesse) return 'Culte Jeunesse';
  return estDimanche(s.date) ? 'Culte du dimanche' : 'Service';
}
