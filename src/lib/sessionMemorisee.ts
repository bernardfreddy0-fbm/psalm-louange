import type { User } from './api';

/**
 * Session gardée pour l'onglet, pour réafficher l'application tout de suite au
 * rechargement au lieu d'un écran vide le temps que `/auth/me` et
 * `/permissions` répondent. L'API reste seule juge : la session est confirmée
 * (ou retirée) en arrière-plan dès le démarrage.
 *
 * Choix de sécurité :
 *  - `sessionStorage`, pas `localStorage` : vidé à la fermeture de l'onglet ;
 *  - jamais de jeton (la session vit dans un cookie `httpOnly`) ;
 *  - ni adresse e-mail ni téléphone : seulement ce qu'il faut pour afficher le
 *    menu et décider des accès côté interface — que l'API vérifie de toute façon.
 */

const CLE = 'psalm_session';
const VERSION = 1;

/** Sous-ensemble de `Storage`, pour pouvoir tester sans navigateur. */
export interface StockageSession {
  getItem(cle: string): string | null;
  setItem(cle: string, valeur: string): void;
  removeItem(cle: string): void;
}

export interface SessionMemorisee {
  user: User;
  permissions: Record<string, string[]>;
}

const estTexte = (v: unknown): v is string => typeof v === 'string';
const estListeDeTextes = (v: unknown): v is string[] => Array.isArray(v) && v.every(estTexte);
const estListeDeNombres = (v: unknown): v is number[] =>
  Array.isArray(v) && v.every(n => typeof n === 'number');

function lireUtilisateur(v: unknown): User | null {
  if (typeof v !== 'object' || v === null) return null;
  const u = v as Record<string, unknown>;
  if (!estTexte(u.id) || !estTexte(u.first_name) || !estTexte(u.last_name) || !estTexte(u.role)) return null;
  if (u.effective_permissions !== undefined && !estListeDeTextes(u.effective_permissions)) return null;
  if (u.admin_department_ids !== undefined && !estListeDeNombres(u.admin_department_ids)) return null;
  if (u.member_department_ids !== undefined && !estListeDeNombres(u.member_department_ids)) return null;
  return {
    id: u.id,
    first_name: u.first_name,
    last_name: u.last_name,
    email: '',
    role: u.role,
    photo: estTexte(u.photo) ? u.photo : undefined,
    effective_permissions: u.effective_permissions as string[] | undefined,
    is_admin_general: u.is_admin_general === true,
    admin_department_ids: u.admin_department_ids as number[] | undefined,
    member_department_ids: u.member_department_ids as number[] | undefined,
  };
}

function lirePermissions(v: unknown): Record<string, string[]> | null {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return null;
  const sortie: Record<string, string[]> = {};
  for (const [cle, roles] of Object.entries(v)) {
    if (!estListeDeTextes(roles)) return null;
    sortie[cle] = roles;
  }
  return sortie;
}

export function lireSessionMemorisee(stockage: StockageSession): SessionMemorisee | null {
  try {
    const brut = stockage.getItem(CLE);
    if (!brut) return null;
    const donnees: unknown = JSON.parse(brut);
    if (typeof donnees !== 'object' || donnees === null) return null;
    const d = donnees as Record<string, unknown>;
    if (d.v !== VERSION) return null;
    const user = lireUtilisateur(d.user);
    const permissions = lirePermissions(d.permissions);
    return user && permissions ? { user, permissions } : null;
  } catch {
    return null;
  }
}

export function memoriserSession(
  stockage: StockageSession,
  user: User,
  permissions: Record<string, string[]>,
): void {
  const minimal = {
    id: String(user.id),
    first_name: user.first_name,
    last_name: user.last_name,
    role: user.role,
    photo: user.photo,
    effective_permissions: user.effective_permissions,
    is_admin_general: user.is_admin_general,
    admin_department_ids: user.admin_department_ids,
    member_department_ids: user.member_department_ids,
  };
  try {
    stockage.setItem(CLE, JSON.stringify({ v: VERSION, user: minimal, permissions }));
  } catch {
    // Stockage indisponible (navigation privée, quota) : on se passe du raccourci.
  }
}

export function oublierSession(stockage: StockageSession): void {
  try {
    stockage.removeItem(CLE);
  } catch {
    // Rien à oublier si le stockage est inaccessible.
  }
}

/** `sessionStorage` du navigateur, ou `null` s'il est inaccessible. */
export function stockageOnglet(): StockageSession | null {
  try {
    return typeof window !== 'undefined' ? window.sessionStorage : null;
  } catch {
    return null;
  }
}
