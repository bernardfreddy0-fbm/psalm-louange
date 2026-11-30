/**
 * Appariement « présentation ProPresenter » → « élément du déroulé Psalm ».
 *
 * Pourquoi c'est nécessaire : ProPresenter ne connaît que des NOMS de présentation
 * (« TU ES FIDELE »), alors que le résolveur Psalm raisonne en `songId` / `elementId`.
 * Ce module fait le pont.
 *
 * Logique PURE — aucun réseau, aucun DOM. Le pont ProPresenter (coquille Tauri) se
 * contente du transport natif ; toute la logique d'appariement vit ici, testée.
 */

/** Minuscule, sans accents ni ponctuation, espaces réduits. */
export function normalizeTitle(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')  // accents (marques combinantes U+0300–U+036F)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')           // ponctuation, apostrophes typographiques, tirets…
    .trim()
    .replace(/\s+/g, ' ');
}

/** Mots « vides » ignorés dans la comparaison — trop fréquents pour être discriminants. */
const STOP_WORDS = new Set(['le', 'la', 'les', 'de', 'du', 'des', 'a', 'au', 'aux', 'et', 'en', 'ma', 'mon', 'tu', 'es', 'ta', 'ton']);

function tokens(normalized: string): string[] {
  return normalized.split(' ').filter(t => t.length > 0);
}

function meaningful(ts: string[]): string[] {
  const kept = ts.filter(t => !STOP_WORDS.has(t));
  return kept.length > 0 ? kept : ts; // ne jamais tout vider
}

/**
 * Score de similarité [0..1] entre le nom projeté et un titre de chant.
 * Fondé sur la COUVERTURE : quelle proportion des mots significatifs du titre le
 * plus court retrouve-t-on dans l'autre ? Cela tolère les préfixes/suffixes que
 * ProPresenter ajoute (numéro, tonalité) sans exiger une égalité stricte.
 */
export function similarity(a: string, b: string): number {
  const na = normalizeTitle(a);
  const nb = normalizeTitle(b);
  if (!na || !nb) return 0;
  if (na === nb) return 1;

  // CONTENANCE : le titre court apparaît tel quel dans le long, mots vides compris
  // (« tu es fidele » dans « tu es fidele sol », « beni soit ton nom » dans
  // « beni soit ton nom la ou tu donnes »). C'est le signal le plus fiable dont on
  // dispose : ProPresenter ajoute des préfixes/suffixes, il ne réécrit pas le titre.
  // Exigence de 3 mots minimum : « nom » contenu dans « le nom de jesus » ne prouve rien.
  const [court, long] = na.length <= nb.length ? [na, nb] : [nb, na];
  if (tokens(court).length >= 3 && (long + ' ').includes(court + ' ') && long.includes(court)) {
    return 0.75 + 0.25 * (court.length / long.length);
  }

  const ta = meaningful(tokens(na));
  const tb = meaningful(tokens(nb));
  if (ta.length === 0 || tb.length === 0) return 0;

  const setA = new Set(ta);
  const setB = new Set(tb);
  let common = 0;
  for (const t of setA) if (setB.has(t)) common += 1;
  if (common === 0) return 0;

  // ⚠️ UN SEUL mot commun ne suffit JAMAIS quand un des titres en compte plusieurs.
  // Sans ce garde-fou, un titre court entièrement contenu dans un titre long obtient
  // 100 % de couverture : mesuré sur le déroulé réel du 5 juillet, « TON NOM » était
  // relié à « LE NOM DE JÉSUS EST SI DOUX » (0.89), « À LA CROIX » à « LA PUISSANCE
  // DE LA CROIX », « TU ES FIDELE » à « QUEL AMI FIDÈLE ET TENDRE » — trois faux liens
  // au-dessus du seuil, sur des chants absents de la bibliothèque.
  if (common < 2 && Math.max(setA.size, setB.size) > 1) return 0.5;

  // Couverture du plus court : « Que ma bouche chante » couvre bien
  // « Que ma bouche chante ta louange ».
  const coverage = common / Math.min(setA.size, setB.size);
  // Pénalise légèrement les écarts de longueur pour départager deux candidats
  // dont l'un est un sur-ensemble strict de l'autre.
  const balance = Math.min(setA.size, setB.size) / Math.max(setA.size, setB.size);
  return coverage * (0.85 + 0.15 * balance);
}

/**
 * En dessous de ce score, on préfère ne rien affirmer (le résolveur retombera sur manuel/horloge).
 *
 * 0.75 est MESURÉ, pas choisi : confronté le 2026-07-19 aux 16 chants réels de la
 * playlist ProPresenter « Temps de louange » contre les 171 titres de la
 * bibliothèque Psalm, le seuil initial de 0.6 laissait passer DEUX faux
 * appariements — « Je chanterai de tout cœur » → « JE REVIENS AU CŒUR » (0.73) et
 * « Je le loue avec ma voix » → « JE TE LOUE » (0.64) — alors que les 4 vrais
 * appariements scoraient 0.77 à 1.00. 0.75 sépare exactement les deux populations.
 */
export const MATCH_THRESHOLD = 0.75;

type Element = { id?: unknown; type?: unknown; songTitle?: unknown };

/**
 * Retourne l'`elementId` du chant du déroulé correspondant au nom projeté,
 * ou `null` si aucune correspondance crédible.
 * Ne considère QUE les éléments de type `chant`.
 */
export function matchPresentationToElement(
  presentationName: unknown,
  sequences: unknown,
  threshold: number = MATCH_THRESHOLD,
): string | null {
  const name = normalizeTitle(presentationName);
  if (!name || !Array.isArray(sequences)) return null;

  let bestId: string | null = null;
  let bestScore = 0;

  for (const raw of sequences) {
    if (!raw || typeof raw !== 'object') continue;
    const el = raw as Element;
    if (el.type !== 'chant') continue;
    if (typeof el.id !== 'string' || el.id.length === 0) continue;
    if (typeof el.songTitle !== 'string' || el.songTitle.length === 0) continue;

    const score = similarity(name, el.songTitle);
    if (score > bestScore) {
      bestScore = score;
      bestId = el.id;
    }
  }

  return bestScore >= threshold ? bestId : null;
}

/**
 * Variante renvoyant le `songId` du chant apparié — c'est ce qu'attend
 * `PATCH /live/:sundayId/projection` (le serveur remappe ensuite songId → élément
 * via `buildSongElementMap`). Retourne `null` sous le seuil, comme la variante élément.
 */
export function matchPresentationToSongId(
  presentationName: unknown,
  sequences: unknown,
  threshold: number = MATCH_THRESHOLD,
): string | null {
  const elementId = matchPresentationToElement(presentationName, sequences, threshold);
  if (!elementId || !Array.isArray(sequences)) return null;
  for (const raw of sequences) {
    if (!raw || typeof raw !== 'object') continue;
    const el = raw as { id?: unknown; songId?: unknown };
    if (el.id === elementId && typeof el.songId === 'string' && el.songId.length > 0) {
      return el.songId;
    }
  }
  return null;
}
