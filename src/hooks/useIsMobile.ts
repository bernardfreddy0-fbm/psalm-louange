import { useEffect, useState } from 'react';

/**
 * Détection d'écran étroit RÉACTIVE.
 * ⚠️ Ne pas figer la valeur au montage : la fenêtre change de taille (rotation, régie
 * branchée sur un grand écran, redimensionnement) et le cockpit doit suivre.
 */
export function useIsMobile(query = '(max-width: 768px)'): boolean {
  const [isMobile, setIsMobile] = useState<boolean>(
    () => typeof window !== 'undefined' && window.matchMedia(query).matches
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia(query);
    const onChange = () => setIsMobile(mq.matches);
    onChange(); // resynchronise si la taille a changé avant l'abonnement
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [query]);

  return isMobile;
}
