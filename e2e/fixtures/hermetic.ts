import type { Page, Route } from '@playwright/test';

/**
 * Garde-fou d'herméticité : aucune requête ne doit sortir vers un hôte réel.
 *
 * Découvert en exécutant ce harnais pour la première fois : deux services de
 * PRODUCTION étaient contactés à chaque run.
 *
 *  - `https://api-push.a-e-f.fr` (usePushNotifications) — a fini par répondre
 *    HTTP 429, la suite complète se rate-limitait elle-même ;
 *  - `https://www.googleapis.com/youtube/v3/…` avec la VRAIE clé d'API compilée
 *    dans le bundle — chaque exécution consommait du quota Google.
 *
 * Les variables d'environnement du build neutralisent déjà les deux (voir
 * `playwright.config.ts`). Ce blocage est la seconde barrière : si un futur
 * appel externe apparaît, il est coupé net ET enregistré, au lieu de partir
 * discrètement vers la production depuis un poste de dev ou depuis le CI.
 */

/** Hôtes autorisés : uniquement le serveur de preview local. */
const HOTES_AUTORISES = ['localhost', '127.0.0.1', '[::1]'];

/**
 * Hôtes d'ASSETS statiques (polices) importés par la CSS. Ils sont bloqués eux
 * aussi — le harnais ne doit dépendre d'aucun réseau — mais comptabilisés à
 * part : ce ne sont pas des appels de données, et l'app rend correctement avec
 * les polices de repli. Les distinguer permet à l'assertion d'herméticité de
 * rester sensible à toute NOUVELLE sortie applicative.
 */
export const HOTES_ASSETS = ['fonts.googleapis.com', 'fonts.gstatic.com'];

export interface HermeticGuard {
  /** Appels de données sortants bloqués — doit rester vide. */
  blocked: string[];
  /** Assets statiques externes bloqués (polices) — toléré. */
  blockedAssets: string[];
}

export async function blockExternalRequests(page: Page): Promise<HermeticGuard> {
  const blocked: string[] = [];
  const blockedAssets: string[] = [];

  await page.route('**/*', async (route: Route) => {
    const url = new URL(route.request().url());

    if (HOTES_AUTORISES.includes(url.hostname) || url.protocol === 'data:' || url.protocol === 'blob:') {
      // `fallback` (et non `continue`) : la requête doit rester éligible aux
      // autres handlers — c'est ainsi que le mock d'API garde la main.
      await route.fallback();
      return;
    }

    if (HOTES_ASSETS.includes(url.hostname)) {
      blockedAssets.push(url.toString());
    } else {
      blocked.push(url.toString());
    }
    await route.abort('blockedbyclient');
  });

  return { blocked, blockedAssets };
}
