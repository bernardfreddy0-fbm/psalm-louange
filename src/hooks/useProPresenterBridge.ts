import { useEffect, useRef, useState } from 'react';
import { parseCurrentPresentation } from '@/lib/propresenter';
import { matchPresentationToSongId } from '@/lib/projectionMatch';
import { setLiveProjection } from '@/lib/live';

/**
 * Pont ProPresenter → Psalm.
 *
 * Chaîne complète : commande Tauri (transport natif, contourne le blocage contenu mixte)
 * → parseur tolérant → matcher nom→songId → `PATCH /live/:id/projection`.
 * Le résolveur fait le reste : la cascade projection→manuel→horloge s'occupe de
 * l'arbitrage et de la péremption (30 s) si ProPresenter se tait.
 *
 * Ne s'active QUE dans la coquille desktop : dans un navigateur, `window.__TAURI__`
 * est absent et le hook reste inerte (aucun appel, aucun coût).
 */

export interface ProPresenterConfig {
  host: string;
  port: number;
  /** Chemin de l'API pour la présentation courante. À confirmer sur l'instance réelle. */
  path?: string;
  /** Intervalle d'interrogation en ms. */
  pollMs?: number;
}

export interface BridgeStatus {
  /** true si on tourne dans la coquille desktop (donc pont possible). */
  available: boolean;
  /** true si ProPresenter a répondu au dernier essai. */
  connected: boolean;
  /** Nom de présentation lu au dernier cycle, si projeté. */
  presentationName: string | null;
  /** songId apparié, ou null si aucune correspondance crédible. */
  matchedSongId: string | null;
  /** Dernière erreur lisible (hôte injoignable, API désactivée, autorisation réseau local…). */
  error: string | null;
}

const IDLE: BridgeStatus = {
  available: false, connected: false, presentationName: null, matchedSongId: null, error: null,
};

/** Détecte la coquille Tauri sans importer le SDK (évite de le charger dans le bundle web). */
function tauriInvoke(): ((cmd: string, args?: unknown) => Promise<unknown>) | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { __TAURI__?: { core?: { invoke?: (c: string, a?: unknown) => Promise<unknown> } } };
  return w.__TAURI__?.core?.invoke ?? null;
}

export function useProPresenterBridge(
  sundayId: number,
  sequences: unknown,
  config: ProPresenterConfig | null,
): BridgeStatus {
  const [status, setStatus] = useState<BridgeStatus>(IDLE);
  // Évite de repousser le même chant en boucle : on n'écrit qu'au changement.
  const lastSentRef = useRef<string | null>(null);

  useEffect(() => {
    const invoke = tauriInvoke();
    if (!invoke || !config || !sundayId) {
      setStatus(IDLE);
      return;
    }

    let cancelled = false;
    const pollMs = config.pollMs ?? 2000;
    // `active` = ce que l'ASSEMBLÉE voit réellement. C'est la bonne source pour un
    // tableau de bord de service.
    // ⚠️ NE PAS revenir à `/v1/presentation/current` : mesuré en régie le 19/07, il
    // renvoie `id: null` et aucun nom exploitable ⇒ le parseur retournerait null en
    // permanence et le pont n'apparierait JAMAIS rien.
    // ⚠️ Ne pas confondre non plus avec `/v1/presentation/focused`, qui suit ce que
    // l'opérateur PRÉPARE (donc en avance sur la diffusion), pas ce qui est projeté.
    const path = config.path ?? '/v1/presentation/active';

    async function tick() {
      try {
        const res = (await invoke!('propresenter_get', {
          host: config!.host, port: config!.port, path,
        })) as { status: number; body: string; error: string | null };

        if (cancelled) return;

        if (res.error || res.status === 0) {
          setStatus(s => ({ ...s, available: true, connected: false, error: res.error ?? 'injoignable' }));
          return;
        }

        const current = parseCurrentPresentation(res.body);
        if (!current) {
          // Rien de projeté : on n'écrit RIEN. Le signal précédent périmera seul (TTL 30 s)
          // et le résolveur retombera sur manuel/horloge.
          setStatus({ available: true, connected: true, presentationName: null, matchedSongId: null, error: null });
          return;
        }

        const songId = matchPresentationToSongId(current.name, sequences);
        setStatus({
          available: true, connected: true,
          presentationName: current.name, matchedSongId: songId, error: null,
        });

        // N'émettre que sur changement réel, et jamais sans correspondance crédible.
        if (songId && songId !== lastSentRef.current) {
          lastSentRef.current = songId;
          await setLiveProjection(sundayId, songId, current.slideIndex ?? undefined);
        }
      } catch (e) {
        if (!cancelled) {
          setStatus(s => ({ ...s, available: true, connected: false, error: String(e) }));
        }
      }
    }

    tick();
    const id = setInterval(tick, pollMs);
    return () => { cancelled = true; clearInterval(id); };
  }, [sundayId, sequences, config]);

  return status;
}
