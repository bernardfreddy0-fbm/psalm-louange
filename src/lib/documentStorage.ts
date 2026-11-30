// ── Document storage — localStorage + API serveur ────────────────────────────
// Stratégie :
//   - loadDocument     : charge depuis le serveur en priorité, fallback localStorage
//   - saveDocument     : écrit dans localStorage immédiatement + envoi serveur async
//   - clearDocument    : nettoie localStorage (le serveur garde l'historique)
//
// Clé localStorage : `aef_doc_[sundayId]`
//
// ⚠️ Historique à connaître : la synchronisation serveur de ce module n'a JAMAIS
// fonctionné jusqu'au 2026-08-20. Elle s'authentifiait via
// `localStorage.getItem('aef_user_token')` — une clé que RIEN, nulle part dans
// le front, n'a jamais écrite (celle utilisée partout ailleurs est `aef_token`).
// L'en-tête `Authorization` ne partait donc jamais, l'API répondait 401, et
// l'échec était avalé en silence par le `.catch()` du « tire et oublie ».
// Constat en base : 0 document sur 52 dimanches.
// Depuis, l'authentification passe par le cookie `httpOnly` et le trajet a été
// vérifié de bout en bout.

// Base partagée avec le reste du front. Elle était codée en dur sur
// `https://api-psalm.a-e-f.fr` : le même serveur, mais un autre nom d'hôte, où
// le cookie `httpOnly` d'api.a-e-f.fr n'est jamais envoyé. Ces deux appels
// partaient donc sans session dès qu'un jeton hérité disparaissait.
import { BASE as API_BASE } from './apiClient';

const PREFIX = 'aef_doc_';

// ── localStorage (sync) ───────────────────────────────────────────────────────

export function loadDocumentLocal(sundayId: string): string | null {
  try {
    return localStorage.getItem(PREFIX + sundayId);
  } catch {
    return null;
  }
}

export function saveDocumentLocal(sundayId: string, html: string): void {
  try {
    localStorage.setItem(PREFIX + sundayId, html);
  } catch {
    // quota exceeded — silently ignore
  }
}

export function clearDocument(sundayId: string): void {
  try {
    localStorage.removeItem(PREFIX + sundayId);
  } catch {
    // ignore
  }
}

// ── API serveur (async) ───────────────────────────────────────────────────────

/**
 * Charge le document depuis le serveur.
 * Retourne null si non trouvé ou en cas d'erreur réseau.
 */
export async function loadDocumentFromServer(sundayId: string): Promise<string | null> {
  // La session vit dans le cookie `httpOnly` : `credentials: 'include'` suffit,
  // et c'est la SEULE chose qui authentifie ces deux appels.
  try {
    const res = await fetch(`${API_BASE}/planning/sunday/${sundayId}/document`, {
      credentials: 'include',
    });
    if (!res.ok) return null;
    const data = await res.json() as { html: string | null };
    return data.html ?? null;
  } catch {
    return null;
  }
}

/**
 * Sauvegarde le document sur le serveur.
 *
 * Retourne `true` UNIQUEMENT si le serveur a accepté. C'est ce booléen qui
 * permet à l'éditeur de distinguer « enregistré sur cet appareil » de
 * « synchronisé » — distinction qui n'existait nulle part, alors même que
 * l'interface prévoyait un libellé « Synchronisé » jamais atteignable.
 */
export async function saveDocumentToServer(sundayId: string, html: string): Promise<boolean> {
  try {
    const res = await fetch(`${API_BASE}/planning/sunday/${sundayId}/document`, {
      method: 'PUT',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ html }),
    });
    // Le silence total est ce qui a caché l'échec pendant des mois : l'API
    // répondait 401 et personne ne l'a jamais su. Rien ne bloque toujours la
    // saisie, mais un refus laisse désormais DEUX traces : une ligne en
    // console, et surtout un statut que l'éditeur affiche à l'utilisateur.
    if (!res.ok) {
      console.warn(`[document] sauvegarde serveur refusée (HTTP ${res.status}) — dimanche ${sundayId}`);
    }
    return res.ok;
  } catch {
    // Hors ligne : localStorage conserve les données, c'est le cas nominal.
    return false;
  }
}

/**
 * Charge le document : serveur en priorité, fallback localStorage.
 * Met à jour le cache localStorage avec la version serveur si disponible.
 */
export async function loadDocument(sundayId: string): Promise<string | null> {
  // Tente le serveur d'abord
  const serverHtml = await loadDocumentFromServer(sundayId);
  if (serverHtml !== null) {
    // Met à jour le cache local avec la version serveur
    saveDocumentLocal(sundayId, serverHtml);
    return serverHtml;
  }
  // Fallback localStorage (mode offline ou erreur réseau)
  return loadDocumentLocal(sundayId);
}

/**
 * Sauvegarde le document :
 *   - localStorage immédiatement (sync), donc jamais de perte de frappe
 *   - serveur en arrière-plan
 *
 * La promesse rendue dit si le SERVEUR a accepté. L'appelant n'est pas obligé
 * de l'attendre — rien ne bloque la saisie — mais l'ignorer, c'est revenir à
 * l'état antérieur : un « Sauvegardé » affiché quoi qu'il arrive.
 */
export function saveDocument(sundayId: string, html: string): Promise<boolean> {
  saveDocumentLocal(sundayId, html);
  return saveDocumentToServer(sundayId, html).catch(() => false);
}
