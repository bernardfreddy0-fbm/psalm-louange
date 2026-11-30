// ── Bibliothèque de sécurité (frontend) ───────────────────────────────────────
// Extrait minimal porté depuis l'app admin : génération de mots de passe forts.

const CHARSET_STRONG = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789!@#$%&*';

/** Génère un mot de passe fort (caractères sans ambiguïté 0/O/1/l/I). */
export function generateSecurePassword(length = 14): string {
  const array = new Uint32Array(length);
  crypto.getRandomValues(array);
  return Array.from(array, (v) => CHARSET_STRONG[v % CHARSET_STRONG.length]).join('');
}
