import { useEffect, useRef, useState } from 'react';

/** Décalage horloge serveur↔client : à ajouter à Date.now() pour obtenir l'heure serveur. */
export function computeOffset(serverNow: number, clientNow: number): number {
  return serverNow - clientNow;
}

/** Horloge qui tick chaque `intervalMs`, corrigée du décalage serveur. */
export function useNow(offsetMs = 0, intervalMs = 1000): number {
  const offsetRef = useRef(offsetMs);
  offsetRef.current = offsetMs;
  const [now, setNow] = useState(() => Date.now() + offsetMs);
  useEffect(() => {
    const tick = () => setNow(Date.now() + offsetRef.current);
    tick();
    const id = setInterval(tick, intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}
