/**
 * Interprétation des réponses de l'API ProPresenter.
 *
 * Le transport est natif (commande Tauri `propresenter_get`, cf. src-tauri/src/propresenter.rs) ;
 * TOUTE la logique vit ici — pure, testée, et modifiable sans recompiler la coquille.
 *
 * ⚠️ SCHÉMA À CONFIRMER SUR PLACE. Le schéma exact de l'API ProPresenter 7.9+ n'a pas pu être
 * vérifié contre une instance réelle (aucun ProPresenter sur la machine de développement).
 * Le parseur est donc délibérément TOLÉRANT : il accepte plusieurs formes plausibles et
 * retourne `null` plutôt que de deviner. Utiliser la sonde (`propresenter_get` sur le poste
 * de régie) pour capturer le vrai payload, puis resserrer ce parseur si nécessaire.
 * La doc complète de l'API est accessible depuis ProPresenter → Préférences → Réseau.
 */

export interface CurrentPresentation {
  /** Nom de la présentation projetée — c'est lui qu'on apparie au déroulé. */
  name: string;
  /** Index de slide si l'API le fournit, sinon null (facultatif : le résolveur n'en a pas besoin). */
  slideIndex: number | null;
}

function firstString(...candidates: unknown[]): string | null {
  for (const c of candidates) {
    if (typeof c === 'string' && c.trim().length > 0) {
      // ⚠️ ProPresenter émet de l'Unicode DÉCOMPOSÉ (NFD) : « Esaïe » y est un `i`
      // suivi d'un tréma combinant U+0308. Deux chaînes visuellement identiques
      // comparent alors comme différentes. On canonicalise en NFC dès la frontière
      // pour que stockage, affichage et comparaisons en aval soient prévisibles.
      // (Le matcher renormalise de son côté : il était déjà immunisé.)
      return c.trim().normalize('NFC');
    }
  }
  return null;
}

function firstNumber(...candidates: unknown[]): number | null {
  for (const c of candidates) {
    if (typeof c === 'number' && Number.isFinite(c)) return c;
  }
  return null;
}

/**
 * Extrait { name, slideIndex } de la réponse « présentation courante ».
 * Accepte une chaîne JSON ou un objet déjà désérialisé.
 * Retourne `null` si rien n'est projeté ou si la réponse est inexploitable.
 */
export function parseCurrentPresentation(raw: unknown): CurrentPresentation | null {
  let data: unknown = raw;

  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (trimmed.length === 0) return null;
    try {
      data = JSON.parse(trimmed);
    } catch {
      // Corps non-JSON (page d'erreur HTML, API désactivée…) : on n'invente rien.
      return null;
    }
  }

  if (!data || typeof data !== 'object') return null;
  const d = data as Record<string, unknown>;
  const presentation = (d.presentation ?? {}) as Record<string, unknown>;
  const presentationId = (presentation.id ?? {}) as Record<string, unknown>;

  const name = firstString(
    d.name,
    presentation.name,
    presentationId.name,
    (d.id as Record<string, unknown> | undefined)?.name,
  );
  if (!name) return null;

  const slideIndex = firstNumber(
    d.slide_index,
    d.slideIndex,
    d.index,
    presentation.slide_index,
    presentation.slideIndex,
    presentation.index,
  );

  return { name, slideIndex };
}
