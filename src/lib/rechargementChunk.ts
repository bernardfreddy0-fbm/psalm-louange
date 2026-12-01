/**
 * Garde-fou « morceau de l'application introuvable » (après un déploiement,
 * un onglet resté ouvert réclame un fichier qui n'existe plus) : on recharge
 * pour récupérer la nouvelle version.
 *
 * Au plus UN rechargement par fenêtre de temps. L'ancienne version effaçait sa
 * marque à chaque chargement de page : si le fichier restait introuvable, la
 * page se rechargeait en boucle sans fin.
 */
export const DELAI_ENTRE_RECHARGEMENTS_MS = 30_000;

/** `marque` : horodatage (ms) du dernier rechargement de ce type, ou `null`. */
export function doitRechargerApresErreurChunk(marque: string | null, maintenant: number): boolean {
  const dernier = Number(marque);
  // Une marque absente, illisible ou trop ancienne pour être un horodatage
  // (l'ancienne marque valait « 1 ») ne bloque rien.
  if (!marque || !Number.isFinite(dernier) || dernier < 1e12) return true;
  return maintenant - dernier >= DELAI_ENTRE_RECHARGEMENTS_MS;
}
