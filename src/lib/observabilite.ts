import * as Sentry from '@sentry/react';

/**
 * Suivi des erreurs du front — inerte tant que `VITE_SENTRY_DSN` est absent.
 *
 * Ce que ça corrige : une exception dans l'application n'allait nulle part.
 * `ErrorBoundary` faisait `console.error` — visible seulement par qui a la
 * console ouverte, c'est-à-dire personne un dimanche matin. Une page blanche
 * chez un membre ne remontait que par message WhatsApp, s'il pensait à le dire.
 *
 * ⚠️ CONFIDENTIALITÉ. L'application affiche des données de membres — noms,
 * e-mails, téléphones, absences. Rien de tout cela ne doit partir chez un
 * tiers. D'où `sendDefaultPii: false`, aucune capture de saisie, et un
 * nettoyage des URL qui pourraient porter un jeton.
 */

/** Paramètres d'URL susceptibles de porter un secret. */
const PARAMS_SENSIBLES = ['token', 'key', 'access_token', 'refresh_token'];

/**
 * Retire d'une URL les paramètres sensibles, en gardant le reste lisible.
 *
 * ⚠️ Ne dépend PAS de `window` : cette fonction doit rester utilisable là où il
 * n'existe pas — service worker, test, rendu hors navigateur. Une première
 * version s'appuyait sur `window.location.origin` et retombait silencieusement
 * dans son `catch` : elle renvoyait alors l'URL INTACTE, jetons compris. Un
 * nettoyage qui échoue en silence est pire que pas de nettoyage du tout.
 */
export function nettoyerUrl(url: string): string {
  try {
    const base = typeof window !== 'undefined' ? window.location.origin : 'https://psalm.a-e-f.fr';
    const u = new URL(url, base);
    let touche = false;
    for (const p of PARAMS_SENSIBLES) {
      if (u.searchParams.has(p)) { u.searchParams.set(p, 'RETIRE'); touche = true; }
    }
    return touche ? u.toString() : url;
  } catch {
    return url;
  }
}

/**
 * Exportée pour que les tests exercent CE code et non une copie — une logique
 * de nettoyage recopiée dans un test finit toujours par diverger.
 */
export function nettoyerEvenement<T extends Sentry.ErrorEvent>(event: T): T {
  if (event.request?.url) event.request.url = nettoyerUrl(event.request.url);
  // Les fils d'Ariane enregistrent les requêtes réseau : mêmes précautions.
  event.breadcrumbs = event.breadcrumbs?.map(b => {
    if (typeof b.data?.url === 'string') b.data.url = nettoyerUrl(b.data.url);
    return b;
  });
  return event;
}

/** Vrai dès qu'un DSN a été chargé — sert aussi à ne rien envoyer sans lui. */
let actif = false;

/**
 * Lit la configuration au DÉMARRAGE, depuis `/config.json` que le conteneur
 * écrit à partir de son environnement.
 *
 * ⚠️ Surtout PAS `import.meta.env.VITE_SENTRY_DSN` : Vite le remplace à la
 * construction. Un DSN posé dans les variables d'exécution de Coolify n'aurait
 * aucun effet — et la condition `if (!dsn) return` devenant statiquement vraie,
 * Rollup éliminait tout le SDK du bundle. Constaté : zéro occurrence de
 * « sentry » dans les fichiers produits.
 *
 * L'initialisation est donc asynchrone. Une exception survenue dans les
 * premières millisecondes échappe au suivi ; c'est le prix d'un DSN modifiable
 * sans reconstruire, et il est modeste.
 */
export async function initObservabilite(): Promise<void> {
  let dsn: string | undefined;
  try {
    const res = await fetch('/config.json', { cache: 'no-store' });
    if (res.ok) dsn = (await res.json() as { sentryDsn?: string }).sentryDsn || undefined;
  } catch {
    return;   // pas de configuration : on reste inerte, sans bruit
  }
  if (!dsn) return;

  const commit = await fetch('/version.json', { cache: 'no-store' })
    .then(r => r.ok ? r.json() as Promise<{ commit?: string }> : null)
    .then(v => v?.commit).catch(() => undefined);

  actif = true;
  Sentry.init({
    dsn,
    environment: import.meta.env.MODE,
    // Rattache l'erreur au commit réellement déployé — ce qui manquait
    // cruellement pour savoir ce qui tournait.
    release: commit,
    // Erreurs seulement : ni traçage de performance, ni rejeu de session.
    // Un rejeu filmerait littéralement les données des membres à l'écran.
    tracesSampleRate: 0,
    replaysSessionSampleRate: 0,
    replaysOnErrorSampleRate: 0,
    sendDefaultPii: false,
    beforeSend: nettoyerEvenement,
  });
}

/** Consigne une erreur attrapée par l'`ErrorBoundary`. */
export function consignerErreur(err: unknown, contexte?: Record<string, unknown>): void {
  console.error(err);
  if (!actif) return;
  Sentry.captureException(err, contexte ? { extra: contexte } : undefined);
}
