import type { Page } from '@playwright/test';

/**
 * Bruit connu et non fatal — la même liste que `smoke.spec.ts`, centralisée
 * pour que les deux suites ne divergent pas.
 */
const IGNORED = [
  'Download the React DevTools',
  'supabase',
  'net::ERR_INTERNET_DISCONNECTED',
  // Le garde-fou d'herméticité coupe les requêtes sortantes : c'est le
  // comportement voulu, pas une erreur de l'application.
  'net::ERR_BLOCKED_BY_CLIENT',
];

export interface PageErrors {
  /** Erreurs console (hors bruit connu). */
  console: string[];
  /** Exceptions JS non rattrapées — un écran blanc en produit toujours une. */
  pageErrors: string[];
  /** Résumé lisible pour le message d'assertion. */
  report(): string;
  /** Tout ce qui doit faire échouer un test. */
  fatal(): string[];
}

/**
 * Branche la collecte AVANT toute navigation.
 *
 * Motivation : sur ce projet, plusieurs régressions (jeu de widgets figé au
 * montage, largeur codée en dur, layout serveur écrasant le preset) sont
 * passées à travers un build vert et des tests unitaires verts. Seule
 * l'exécution réelle de la page les révélait.
 */
export function collectErrors(page: Page): PageErrors {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];

  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => {
    pageErrors.push(err.message);
  });

  const result: PageErrors = {
    console: consoleErrors,
    pageErrors,
    fatal: () => [
      ...pageErrors,
      ...consoleErrors.filter((m) => !IGNORED.some((n) => m.includes(n))),
    ],
    report: () => {
      const lines = result.fatal();
      return lines.length ? `\n  - ${lines.join('\n  - ')}` : '(aucune)';
    },
  };

  return result;
}
