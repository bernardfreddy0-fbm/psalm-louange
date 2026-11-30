/**
 * Import d'un programme du culte depuis du texte.
 *
 * Logique PURE : c'est la partie risquée de l'import, donc elle est isolée et testée.
 * La couche PDF (extraction du texte) viendra par-dessus et alimentera cette fonction —
 * de même que le pont ProPresenter sépare transport natif et interprétation.
 *
 * Deux formats sont reconnus, tous deux ANCRÉS DANS DU RÉEL (pas supposés) :
 *  1. le format que Psalm produit lui-même (`toWhatsAppText`) → aller-retour fiable à 100 % ;
 *  2. du texte libre (PDF/Word) → déduction par mots-clés, forcément faillible ⇒ l'UI
 *     DOIT présenter un aperçu modifiable avant d'importer quoi que ce soit.
 *
 * Les sections en MAJUSCULES correspondent à la structure réelle observée dans la
 * playlist ProPresenter de l'AEF (DÉBUT DU CULTE, ADORATION, PREDICATION, …).
 */

export type ElementType = 'chant' | 'lecture' | 'priere' | 'intervention';

export interface ParsedElement {
  id: string;
  type: ElementType;
  songTitle?: string;
  songKey?: string;
  label?: string;
  person?: string;
  /** Section d'appartenance (alimente `buildRunOfService`). */
  section?: string;
}

export interface ParsedProgramme {
  heure: string | null;
  elements: ParsedElement[];
}

let seq = 0;
function nextId(): string {
  seq += 1;
  return `imp-${Date.now().toString(36)}-${seq}`;
}

/**
 * Retire le gras/italique markdown, SANS toucher aux underscores internes :
 * les noms réels de ProPresenter en contiennent (« AEF_Début du culte »,
 * « Esaïe 40_29-31 »). Seuls les `_` d'emphase sont retirés.
 */
function clean(s: string): string {
  return s
    .replace(/\*/g, '')
    .replace(/_\(/g, '(')
    .replace(/\)_/g, ')')
    .replace(/(^|\s)_+/g, '$1')
    .replace(/_+(?=\s|$)/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Dernière parenthèse de la ligne → son contenu (intervenant, tonalité…).
 * ⚠️ Pas seulement en fin : dans les déroulés réels la parenthèse précède la
 * tonalité (« VASE D'ARGILE (SEPHORA) – DO# »).
 */
function extractParen(s: string): { rest: string; paren: string | null } {
  const m = s.match(/\(([^)]+)\)/g);
  if (!m) return { rest: s.trim(), paren: null };
  const dernier = m[m.length - 1];
  const contenu = dernier.slice(1, -1).trim();
  return { rest: s.replace(dernier, ' ').replace(/\s+/g, ' ').trim(), paren: contenu };
}

const RE_HEURE = /^(?:🕐\s*)?(\d{1,2})\s*[:hH]\s*(\d{2})$/;

/**
 * Tonalité musicale en fin de ligne : « – DO# », « - Sib », « – SOL# ».
 * Signal FORT de chant dans les déroulés réels de l'AEF, où rien d'autre ne
 * distingue un cantique d'une intervention.
 */
const RE_TONALITE = /[–—-]\s*(DO|RE|RÉ|MI|FA|SOL|LA|SI)\s*(#|b|♭)?\s*$/i;

/**
 * Vrai si le document est écrit ENTIÈREMENT en capitales.
 * Dans ce cas « ligne en majuscules = section » ne veut plus rien dire : appliquer
 * l'heuristique transformerait des chants en sections. Constaté sur le déroulé réel
 * du 5 juillet, où « UN CHRÉTIEN JE VOUDRAIS ÊTRE » (un cantique) devenait une section.
 */
function documentToutEnMajuscules(lignes: string[]): boolean {
  const candidates = lignes
    .map(l => clean(l))
    .filter(l => l.replace(/[^A-Za-zÀ-ÿ]/g, '').length >= 4);
  if (candidates.length < 4) return false;
  const majuscules = candidates.filter(l => l === l.toUpperCase()).length;
  return majuscules / candidates.length > 0.8;
}

/** Ligne de bruit : numéro de page, séparateur, puce seule. */
function isNoise(line: string): boolean {
  const l = line.trim();
  if (l.length === 0) return true;
  if (/^page\s*\d+(\s*\/\s*\d+)?$/i.test(l)) return true;
  if (/^[-–—_=·•.\s]+$/.test(l)) return true;
  if (/^\d{1,3}$/.test(l)) return true;               // numéro isolé
  if (/^\*?[A-ZÀ-Ÿ]{3,}\s+\d{1,2}\s/.test(l) && /\d{4}\*?$/.test(l)) return true; // ligne de date
  // Titre à LETTRES ESPACÉES (« D I M A N C H E 5 JUILLET ») : un procédé de mise en
  // page fréquent dans les déroulés, qui produit une majorité de jetons d'un caractère.
  const jetons = l.split(/\s+/).filter(Boolean);
  if (jetons.length >= 5 && jetons.filter(t => t.length === 1).length / jetons.length > 0.6) return true;
  return false;
}

/** Une section = ligne courte, tout en majuscules, sans émoji ni ponctuation de phrase. */
function asSection(line: string): string | null {
  const l = clean(line);
  if (l.length === 0 || l.length > 40) return null;
  if (/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(line)) return null; // porte un émoji → élément
  if (/[:.!?()]/.test(l)) return null;
  const letters = l.replace(/[^A-Za-zÀ-ÿ]/g, '');
  if (letters.length < 3) return null;
  return l === l.toUpperCase() ? l : null;
}

/** Type déduit d'un émoji en tête de ligne (format Psalm). */
function typeFromEmoji(line: string): ElementType | null {
  if (line.includes('🎵')) return 'chant';
  if (line.includes('📖')) return 'lecture';
  if (line.includes('🙏')) return 'priere';
  if (line.includes('✝')) return 'intervention';
  if (line.includes('🎤')) return 'intervention';
  return null;
}

/** Type déduit de mots-clés (texte libre). */
function typeFromKeywords(l: string): ElementType | null {
  const s = l.toLowerCase();
  if (/^\s*[-•*]?\s*chant\b/.test(s) || /^cantique\b/.test(s)) return 'chant';
  if (/\blecture\b|\bpsaume\b|\b\d?\s*(corinthiens|jean|matthieu|luc|marc|romains|esa[iï]e)\b/.test(s)) return 'lecture';
  if (/\bpri[eè]re\b|\bintercession\b|\binvocation\b/.test(s)) return 'priere';
  if (/\bannonce|pr[eé]dication|offrande|c[eè]ne|b[eé]n[eé]diction|accueil|t[eé]moignage/.test(s)) return 'intervention';
  return null;
}

/** Retire un préfixe de type (« Chant : », « Lecture – ») du libellé. */
function stripPrefix(s: string): string {
  // Uniquement si un SÉPARATEUR suit : « LECTURE – Éphésiens » → « Éphésiens »,
  // mais « PRIÈRE ET BÉNÉDICTION » reste intact (sinon il devenait « ET BÉNÉDICTION »).
  return s.replace(/^\s*[-•*]?\s*(chant|cantique|lecture|pri[eè]re)\s*[:–—]\s*/i, '').trim();
}

/**
 * Analyse un texte et en déduit un programme du culte.
 * Ne lève jamais : retourne un programme vide si l'entrée est inexploitable.
 */
export function parseProgrammeText(input: unknown): ParsedProgramme {
  if (typeof input !== 'string' || input.trim().length === 0) {
    return { heure: null, elements: [] };
  }

  const lignes = input.split(/\r?\n/);
  // Si TOUT le document est en capitales, « majuscules = section » n'a plus de sens :
  // on désactive la détection de sections plutôt que de transformer des chants en titres.
  const sectionsDetectables = !documentToutEnMajuscules(lignes);

  const out: ParsedElement[] = [];
  let heure: string | null = null;
  let section: string | undefined;

  for (const raw of lignes) {
    const line = raw.trim();
    if (isNoise(line)) continue;

    const h = clean(line).match(RE_HEURE);
    if (h) {
      if (!heure) heure = `${h[1].padStart(2, '0')}:${h[2]}`;
      continue;
    }

    const sec = sectionsDetectables ? asSection(line) : null;
    if (sec) { section = sec; continue; }

    const emojiType = typeFromEmoji(line);
    // U+FE0F (sélecteur de variante) hors de la classe : c'est un caractère combinant,
    // et le placer dans une classe la rend trompeuse (no-misleading-character-class).
    // Chaque caractère reste retiré un à un, exactement comme avant.
    let body = clean(line.replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]|\u{FE0F}/gu, ''));
    if (body.length === 0) continue;

    // Tonalité en fin de ligne (« – DO# », « - Sib ») : on la retire AVANT tout le
    // reste, et elle vaut signal de chant — dans les déroulés réels de l'AEF, c'est
    // souvent le seul indice distinguant un cantique d'une intervention.
    let tonalite: string | null = null;
    const mTon = body.match(RE_TONALITE);
    if (mTon) {
      tonalite = (mTon[1] + (mTon[2] ?? '')).toUpperCase().replace('♭', 'b');
      body = body.slice(0, mTon.index).trim().replace(/[–—-]\s*$/, '').trim();
    }

    // Sans émoji ni mot-clé (« Notre Père », « AEF_Début du culte »…), on retient
    // quand même la ligne en « intervention » plutôt que de l'écarter en silence :
    // l'aperçu permet de rectifier le type ou de décocher, alors qu'une ligne
    // disparue est invisible — donc incorrigeable. Constaté sur un vrai PDF, où
    // 2 éléments sur 7 s'évaporaient sans explication.
    // Une tonalité l'emporte sur la déduction par mots-clés : c'est un chant.
    const type = emojiType ?? (tonalite ? 'chant' : null) ?? typeFromKeywords(body) ?? 'intervention';

    const { rest, paren } = extractParen(body);
    const label = stripPrefix(rest).replace(/^lecture\s*[–—-]\s*/i, '').trim();
    if (label.length === 0) continue;

    const el: ParsedElement = { id: nextId(), type, section };
    if (type === 'chant') {
      el.songTitle = label;
      // La tonalité extraite prime ; sinon une parenthèse courte peut la porter
      // (format Psalm « TITRE (Sol) »), une parenthèse longue étant un intervenant.
      if (tonalite) { el.songKey = tonalite; if (paren) el.person = paren; }
      else if (paren) el.songKey = paren;
    } else {
      el.label = label;
      if (paren) el.person = paren;
      if (tonalite) el.songKey = tonalite;
    }
    out.push(el);
  }

  return { heure, elements: out };
}
