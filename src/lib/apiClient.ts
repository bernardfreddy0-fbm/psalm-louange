/**
 * Base de l'API — SEULE source de vérité pour tout le front.
 *
 * Exportée parce que trois fichiers codaient leur propre base en dur
 * (`https://api-psalm.a-e-f.fr`). C'est le même serveur (même IP que
 * api.a-e-f.fr, second nom d'hôte de la même application), mais un hôte
 * DIFFÉRENT du point de vue du navigateur — donc :
 *   • le cookie `httpOnly` posé par api.a-e-f.fr n'y est jamais envoyé (il est
 *     host-only, sans attribut `Domain`) : ces appels partaient sans session ;
 *   • aucune de ces bases ne respectait `VITE_API_URL`, ce qui les envoyait en
 *     PRODUCTION depuis les tests e2e.
 */
export const BASE = (import.meta.env.VITE_API_URL as string) || 'http://localhost:3000';

const TOKEN_KEY   = 'aef_token';
const REFRESH_KEY = 'aef_refresh_token';
/** Clé morte : plus rien ne l'écrit ni ne la lit, mais elle traîne encore dans
 *  les navigateurs qui ont connu l'ancienne synchronisation de documents. */
const CLE_MORTE   = 'aef_user_token';

/**
 * ── Authentification par cookies `httpOnly` ──────────────────────────────────
 *
 * Les jetons vivaient dans `localStorage`, donc lisibles par n'importe quel
 * JavaScript de la page : une seule faille XSS suffisait à les exfiltrer, avec
 * 7 jours de validité. Ils sont désormais posés par l'API en cookies `httpOnly`,
 * STRUCTURELLEMENT inaccessibles au JavaScript.
 *
 * ⚠️ TRANSITION : on ne stocke plus rien, mais on continue de LIRE l'ancien
 * `localStorage` et d'envoyer l'en-tête `Authorization` s'il en reste un. Sans
 * cela, toute session déjà ouverte serait coupée au déploiement — y compris un
 * dimanche matin. Ces lignes disparaîtront une fois le parc renouvelé.
 */

/** Jeton hérité de l'ancien mécanisme, s'il en reste un. */
export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

/**
 * N'écrit plus rien : c'est l'API qui pose les cookies.
 * On PURGE au contraire l'ancien stockage, pour qu'une reconnexion fasse
 * réellement disparaître le jeton exposé.
 */
export function setTokens(_access: string, _refresh: string): void {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(REFRESH_KEY);
}

export function clearTokens(): void {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(REFRESH_KEY);
  localStorage.removeItem(CLE_MORTE);
}

/**
 * Purge les jetons hérités de l'époque `localStorage`.
 *
 * Le point 1 du plan de sécurisation devait les faire disparaître. En pratique
 * ils ne partaient QUE lors d'un renouvellement après 401 ou d'une déconnexion.
 * Un membre dont le cookie reste valide gardait donc indéfiniment un jeton
 * d'accès VALIDE et lisible par n'importe quel JavaScript — constaté le
 * 2026-08-21 dans un navigateur réel : `aef_token` encore présent, expirant
 * six jours plus tard. Une seule faille XSS suffisait à l'exfiltrer, ce qui
 * était exactement le risque que la bascule vers les cookies devait retirer.
 *
 * ⚠️ On ne purge PAS à l'aveugle. Une session ouverte AVANT la bascule peut
 * n'avoir que ces clés pour s'authentifier : les effacer la déconnecterait, et
 * `aef_refresh_token` avec, donc sans possibilité de se rattraper. On sonde
 * donc d'abord `/auth/me` SANS en-tête `Authorization` : si le cookie
 * authentifie seul, les copies locales ne sont plus qu'un risque.
 */
export async function purgerJetonsHerites(): Promise<boolean> {
  // ── 1. Supabase — purge INCONDITIONNELLE ──────────────────────────────────
  // La pile Supabase est abandonnée : plus une seule référence dans le code ni
  // dans les dépendances. Ces jetons ne peuvent donc plus rien authentifier
  // ici, et la sonde ci-dessous ne les concerne pas — elle protège les
  // identifiants dont l'application POURRAIT encore avoir besoin. Les
  // conditionner reviendrait à garder, hors ligne ou en cas d'échec, un jeu
  // complet de jetons devenu inutile.
  //
  // Constaté le 2026-08-21 dans un navigateur réel : 2 Ko contenant
  // `access_token`, `refresh_token` et l'adresse du compte, expirés depuis le
  // 2 juin, oubliés là par l'ancienne version de l'application.
  const supabase: string[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const cle = localStorage.key(i);
    if (cle && /^sb-.+-auth-token$/.test(cle)) supabase.push(cle);
  }
  for (const cle of supabase) localStorage.removeItem(cle);

  // ── 2. Jetons AEF — purge SOUS CONDITION ──────────────────────────────────
  // Ceux-là peuvent encore être le seul moyen d'authentification d'une session
  // ouverte avant la bascule : la sonde reste obligatoire.
  const aPurger = [TOKEN_KEY, REFRESH_KEY, CLE_MORTE].some(k => localStorage.getItem(k) !== null);
  if (!aPurger) return supabase.length > 0;

  try {
    // Volontairement `fetch` brut : passer par `fetchAuthentifie` rajouterait
    // l'en-tête hérité et la sonde ne prouverait plus rien.
    const res = await fetch(`${BASE}/auth/me`, { credentials: 'include' });
    if (!res.ok) return false;
  } catch {
    return false;
  }

  clearTokens();
  return true;
}

/** Récupère un contenu texte authentifié (ex. export CSV). */
export async function apiFetchText(path: string): Promise<string> {
  const res = await fetchAuthentifie(path);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
}

/**
 * Renouvelle la session. Le cookie `httpOnly` de rafraîchissement suffit — on
 * n'envoie le corps que pour les sessions héritées, pas encore migrées.
 *
 * Retourne le jeton d'accès quand l'API en renvoie un (transition), sinon une
 * chaîne vide : le cookie a été reposé, ce qui suffit pour réessayer.
 */
let renouvellementEnCours: Promise<string | null> | null = null;

/**
 * Un seul renouvellement à la fois, partagé par tous les appelants.
 *
 * Sans ça, six requêtes parties en parallèle et expirées ensemble déclenchent
 * six `POST /auth/refresh` — un par appelant. C'était sans conséquence tant que
 * le jeton d'accès vivait 7 jours : la coïncidence était rare. Avec un jeton de
 * quinze minutes (`aef-api#33`), elle devient la situation ordinaire, à chaque
 * chargement de page.
 *
 * La promesse est remise à `null` une fois résolue : l'expiration suivante en
 * relance donc bien une neuve, au lieu de rejouer un résultat périmé.
 */
async function tryRefresh(): Promise<string | null> {
  if (renouvellementEnCours) return renouvellementEnCours;
  renouvellementEnCours = renouvelerSession()
    .finally(() => { renouvellementEnCours = null; });
  return renouvellementEnCours;
}

async function renouvelerSession(): Promise<string | null> {
  const rt = localStorage.getItem(REFRESH_KEY);
  try {
    const res = await fetch(`${BASE}/auth/refresh`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(rt ? { refresh_token: rt } : {}),
    });
    if (!res.ok) { clearTokens(); return null; }
    const { access_token } = await res.json() as { access_token?: string };
    // On NE stocke plus le jeton : la session vit dans le cookie.
    clearTokens();
    return access_token ?? '';
  } catch {
    clearTokens();
    return null;
  }
}

/**
 * LE chemin authentifié — le seul. Tout appel à l'API doit passer par ici.
 *
 * Pourquoi c'est important : le rejeu après 401 (renouvellement puis nouvelle
 * tentative) n'existait QUE dans `doFetch`. `apiFetchText`, `apiUpload` et les
 * neuf appels d'`archivesMeta.ts` — qui avait sa propre couche complète, avec
 * sa base codée en dur et ses propres en-têtes — échouaient sur un jeton
 * expiré au lieu de le renouveler.
 *
 * Tant que le jeton d'accès vit 7 jours, ça ne se voyait presque jamais. Le
 * jour où on le raccourcit à quelques minutes, ces chemins-là tombent en
 * permanence. D'où cette convergence, prérequis du raccourcissement.
 *
 * `credentials: 'include'` est indispensable : sans lui le navigateur n'envoie
 * pas les cookies vers api.a-e-f.fr, qui est une AUTRE origine que
 * psalm.a-e-f.fr.
 */
export async function fetchAuthentifie(
  path: string,
  init: RequestInit = {},
  dejaRejoue = false,
): Promise<Response> {
  // Jeton hérité : envoyé s'il en reste un, le temps de la transition.
  const token = getToken();
  const headers = new Headers(init.headers);
  if (token && !headers.has('Authorization')) headers.set('Authorization', `Bearer ${token}`);

  const res = await fetch(path.startsWith('http') ? path : `${BASE}${path}`, {
    ...init,
    headers,
    credentials: 'include',
  });

  if (res.status === 401 && !dejaRejoue) {
    // `null` = échec ; une chaîne vide reste un succès (cookie reposé).
    const renouvele = await tryRefresh();
    if (renouvele !== null) return fetchAuthentifie(path, init, true);
    window.dispatchEvent(new Event('aef:unauthorized'));
  }

  return res;
}

async function doFetch(method: string, path: string, options: {
  body?: unknown;
}): Promise<Response> {
  const headers: Record<string, string> = {};
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  return fetchAuthentifie(path, {
    method,
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
}

export async function apiFetch<T>(path: string, options: { method?: string; json?: unknown } = {}): Promise<T> {
  const method = (options.method ?? 'GET').toUpperCase();
  const res    = await doFetch(method, path, { body: options.json });

  if (!res.ok) {
    let msg = `Erreur ${res.status}`;
    try {
      const b = await res.json();
      msg = b.error || b.message || msg;
      // Les 400 de validation portent le champ fautif dans `details` : sans lui,
      // l'utilisateur ne voit qu'un « Requête invalide » qui ne dit rien.
      if (Array.isArray(b.details) && b.details.length > 0) {
        const champs = b.details
          .map((d: { champ?: string; message?: string }) => [d.champ, d.message].filter(Boolean).join(' : '))
          .filter(Boolean);
        if (champs.length > 0) msg = `${msg} — ${champs.join(' ; ')}`;
      }
    } catch { /* ignore */ }
    throw new Error(msg);
  }
  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

export async function apiUpload<T>(path: string, file: File): Promise<T> {
  const form = new FormData();
  form.append('file', file);

  // Aucun `Content-Type` fixé ici : le navigateur doit poser lui-même la
  // frontière multipart. Le chemin commun se garde d'en ajouter un.
  const res = await fetchAuthentifie(path, { method: 'POST', body: form });

  if (res.status === 401) {
    clearTokens();
    window.dispatchEvent(new Event('aef:unauthorized'));
    throw new Error('Session expirée');
  }
  if (!res.ok) {
    let msg = `Erreur ${res.status}`;
    try { const b = await res.json(); msg = b.error || msg; } catch { /* ignore */ }
    throw new Error(msg);
  }
  return res.json() as Promise<T>;
}
