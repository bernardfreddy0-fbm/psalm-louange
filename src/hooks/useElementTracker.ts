import { useEffect, useRef } from 'react';
import { recordElement } from '@/lib/live';

/**
 * Consigne les changements d'élément pendant le service, pour rendre possible le
 * bilan « prévu vs réel ».
 *
 * Pourquoi ici, et pas côté serveur : l'élément courant sort d'un résolveur en
 * cascade (projection → manuel → horloge). Une transition pilotée par l'HORLOGE
 * ne déclenche aucun appel — le serveur ne la verrait jamais passer. Le cockpit,
 * lui, réévalue le résolveur chaque seconde : il les observe toutes.
 *
 * Deux garde-fous :
 *  - on n'émet QUE si le service est réellement en cours et qu'on pilote, pour ne
 *    pas polluer l'historique depuis un écran de simple consultation ;
 *  - un échec réseau est silencieux et sans nouvel essai : le bilan est utile,
 *    mais jamais au point de perturber un culte en direct.
 */
export function useElementTracker(opts: {
  sundayId: number;
  elementId: string | null | undefined;
  label?: string;
  isLive: boolean;
  enabled: boolean;
}): void {
  const { sundayId, elementId, label, isLive, enabled } = opts;
  const dernierEmis = useRef<string | null>(null);

  useEffect(() => {
    if (!enabled || !isLive) return;
    if (!Number.isInteger(sundayId) || sundayId <= 0) return;
    if (!elementId) return;
    if (dernierEmis.current === elementId) return;

    dernierEmis.current = elementId;
    void recordElement(sundayId, elementId, label).catch(() => {
      // Rejoue au prochain changement : on relâche le verrou local.
      if (dernierEmis.current === elementId) dernierEmis.current = null;
    });
  }, [sundayId, elementId, label, isLive, enabled]);

  // Un service relancé doit repartir d'une ardoise vierge.
  useEffect(() => {
    if (!isLive) dernierEmis.current = null;
  }, [isLive]);
}
