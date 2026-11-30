import { deleteService, type Sunday } from './api';
import { toast } from '@/components/ui/toast';

/**
 * Ce que la suppression emportera, formulé pour l'utilisateur.
 *
 * Composé côté front à partir des données DÉJÀ chargées : `GET /planning/:year`
 * renvoie les affectations (c'est ce que lit `equityEngine`). Pas d'aller-retour
 * supplémentaire pour poser la question.
 *
 * La règle d'autorisation, elle, n'est PAS dupliquée ici : le refus d'un service
 * verrouillé appartient au serveur (`evaluerSuppression`, côté API), seul juge.
 * Ce message informe ; il n'autorise rien.
 *
 * ⚠️ Cette liste n'est PAS exhaustive, et ne peut pas l'être. Elle ne lit que
 * deux signaux (`assignments`, `dirigeant`) ; le conducteur de culte, la feuille
 * de chants, les disponibilités, les pointages, les checklists et l'état du mode
 * Live disparaissent aussi en cascade sans apparaître ici. Le verdict faisant
 * autorité (`evaluerSuppression`, côté API) n'est renvoyé qu'AVEC la réponse de
 * suppression — donc trop tard pour la question posée.
 *
 * Conséquence, tenue par `supprimerServiceAvecConfirmation` : la confirmation se
 * formule toujours de façon OUVERTE (« notamment »), jamais comme une
 * énumération complète — et surtout jamais comme un « ce service ne porte rien »
 * quand la liste est vide : un service peut porter un conducteur de douze
 * éléments sans une seule affectation.
 */
export function pertesVisibles(service: Sunday): string[] {
  const pertes: string[] = [];
  const n = Object.values(service.assignments ?? {}).reduce((t, l) => t + (l?.length ?? 0), 0);
  if (n > 0) pertes.push(`${n} personne${n > 1 ? 's' : ''} affectée${n > 1 ? 's' : ''}`);
  if (service.dirigeant || service.dirigeant_id) pertes.push('le dirigeant désigné');
  return pertes;
}

/** Ce que `confirm` (depuis `useConfirm`, `@/components/ui/ConfirmDialog`) accepte. */
type ConfirmFn = (options: {
  title?: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'danger' | 'warning';
}) => Promise<boolean>;

/**
 * Enchaîne confirmation (pertes énumérées, sans jamais prétendre à
 * l'exhaustivité) puis suppression. À appeler partout où un service se
 * supprime — planning, panneau de la Task 7.
 *
 * Retourne `true` si le service a bien été supprimé, `false` si
 * l'utilisateur a annulé ou si l'API a refusé (403 sur un service verrouillé,
 * par exemple) — un toast d'erreur est alors déjà affiché, l'appelant n'a
 * rien de plus à faire.
 */
export async function supprimerServiceAvecConfirmation(
  service: Sunday,
  confirm: ConfirmFn,
): Promise<boolean> {
  const pertes = pertesVisibles(service);
  // Les deux formulations sont OUVERTES. L'ancienne branche « sans pertes »
  // rassurait — « ce service ne porte aucune affectation visible » — alors que
  // le service pouvait porter un conducteur de douze éléments et une feuille de
  // chants, que cet écran ne lit pas. On ne dit plus ce qu'on ne sait pas.
  const message = pertes.length
    ? `Cette suppression effacera notamment : ${pertes.join(', ')}. D'autres données liées (conducteur de culte, feuille de chants, disponibilités, pointages, checklists…) peuvent aussi disparaître. Cette action est irréversible.`
    : `Cette suppression effacera le service et les données qui en dépendent — conducteur de culte, feuille de chants, disponibilités, pointages, checklists. Cet écran ne peut pas en dresser la liste complète. Cette action est irréversible.`;

  const ok = await confirm({
    title: 'Supprimer ce service',
    message,
    confirmLabel: 'Supprimer',
    cancelLabel: 'Annuler',
    variant: 'danger',
  });
  if (!ok) return false;

  try {
    await deleteService(service.id);
    return true;
  } catch (e) {
    // 403 si le service est verrouillé : le message du serveur dit quoi faire.
    toast.error('Suppression refusée', (e as Error).message);
    return false;
  }
}
