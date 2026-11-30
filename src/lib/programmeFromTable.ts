/**
 * Traduction d'un TABLEAU de déroulé en éléments de programme.
 *
 * Complète `parseProgrammeText`, qui raisonne ligne à ligne : quand le document
 * est mis en tableau, les colonnes portent déjà le sens (le titre est dans
 * « CONTENU », la tonalité dans « TON »). On exploite donc les EN-TÊTES plutôt
 * que de deviner à partir du texte — c'est à la fois plus juste et adaptable aux
 * documents dont les colonnes changent d'ordre.
 *
 * Logique PURE et testée.
 */

import type { ElementType, ParsedElement, ParsedProgramme } from './programmeImport';
import type { DetectedTable } from './pdfTable';

/** Rôle déduit d'un en-tête de colonne. */
type Role = 'moment' | 'contenu' | 'ton' | 'autre';

function roleDeColonne(entete: string): Role {
  const h = entete
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/\s+/g, ' ').trim();
  if (/(moment|etape|section|partie|sequence|ordre)/.test(h)) return 'moment';
  if (/(contenu|element|titre|chant|detail|libelle)/.test(h)) return 'contenu';
  if (/(^| )(ton|tonalite|cle|key)( |$)/.test(h)) return 'ton';
  return 'autre';
}

/**
 * Recolle un titre « espacé » — « O U V E R T U R E » → « OUVERTURE ».
 * Les mises en page de titres insèrent une espace entre chaque lettre ; sans ce
 * recollage, chaque lettre serait prise pour un mot.
 */
export function recollerLettresEspacees(texte: string): string {
  const mots = texte.trim().split(/\s+/);
  let i = 0;
  while (i < mots.length && mots[i].length === 1 && /[A-Za-zÀ-ÿ]/.test(mots[i])) i += 1;
  if (i < 2) return texte.trim();
  return [mots.slice(0, i).join(''), ...mots.slice(i)].join(' ').trim();
}

/** Sépare la SECTION (préfixe espacé) du rôle, dans la colonne « moment ». */
export function separerSectionEtRole(moment: string): { section?: string; role: string } {
  const mots = moment.trim().split(/\s+/);
  let i = 0;
  while (i < mots.length && mots[i].length === 1 && /[A-Za-zÀ-ÿ]/.test(mots[i])) i += 1;
  if (i < 2) return { role: moment.trim() };
  return { section: mots.slice(0, i).join(''), role: mots.slice(i).join(' ').trim() };
}

/** Référence biblique : « Psaume 63,2 », « 1 Thess. 5:18 », « Ésaïe 6,3 ». */
const RE_REF = /(?:[1-3]\s*)?[A-Za-zÀ-ÿ]{2,}\.?\s*\d{1,3}\s*[,.:]\s*\d{1,3}(?:\s*-\s*\d{1,3})?/;

/** Retire les marqueurs vides d'un tableau (« — », « –  », « - », « · »). */
function estVide(cellule: string): boolean {
  return cellule.trim().length === 0 || /^[—–\-·\s(]*\)?$/.test(cellule.trim());
}

interface ContenuDecoupe {
  titre: string;
  person?: string;
  reference?: string;
}

/**
 * Découpe une cellule « contenu » : titre, intervenant, référence biblique.
 * Exemple réel : « QUAND JE REGARDE TA SAINTETÉ Lead : Myriam Psaume 63,2 · Psaume 27,4 ».
 */
export function decouperContenu(cellule: string): ContenuDecoupe {
  let reste = cellule.replace(/\s+/g, ' ').trim();
  let person: string | undefined;
  let reference: string | undefined;

  // 1. Référence(s) biblique(s) : on capture à partir de la PREMIÈRE.
  const mRef = reste.match(RE_REF);
  if (mRef && mRef.index !== undefined) {
    reference = reste.slice(mRef.index).replace(/^[·\s]+/, '').trim();
    reste = reste.slice(0, mRef.index).trim();
  }

  // 2. Intervenant explicite (« Lead : X », « Conduit par X »).
  const mLead = reste.match(/\b(?:lead|conduit(?:e)? par|par)\s*:?\s*(.+)$/i);
  if (mLead) {
    person = mLead[1].replace(/[·\-—\s]+$/, '').trim();
    reste = reste.slice(0, mLead.index).trim();
  }

  return { titre: reste.replace(/[·\-—\s]+$/, '').trim(), person, reference };
}

/**
 * Une tonalité a une FORME très contrainte : « Sol », « Do# », « Sib », « La m »,
 * ou la notation anglaise (« C », « F#m »).
 *
 * Vérifier cette forme n'est pas cosmétique : la colonne « TON » d'une note de bas
 * de page contient de la prose, qui était prise pour une tonalité et transformait
 * la note en chant. Une cellule qui ne ressemble pas à une tonalité est ignorée.
 */
export function estTonalite(valeur: string): boolean {
  const v = valeur.trim();
  if (v.length === 0 || v.length > 6) return false;
  return /^(?:do|r[ée]|mi|fa|sol|la|si|[a-g])\s*[#b♯♭]?\s*m?$/i.test(v);
}

/** Un titre « en capitales » d'au moins deux mots : signal fort de chant. */
function ressembleAUnTitreDeChant(titre: string): boolean {
  const mots = titre.trim().split(/\s+/).filter(m => /[A-Za-zÀ-ÿ]/.test(m));
  if (mots.length < 2) return false;
  const lettres = titre.replace(/[^A-Za-zÀ-ÿ]/g, '');
  if (lettres.length < 4) return false;
  const majuscules = titre.replace(/[^A-ZÀ-Þ]/g, '').length;
  return majuscules / lettres.length > 0.8;
}

function deduireType(role: string, titre: string, aUneTonalite: boolean): ElementType {
  const r = role.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  if (/\bchant\b|\blouange\b|\bcantique\b/.test(r)) return 'chant';
  if (aUneTonalite && titre.length > 0) return 'chant';
  if (/\bpri[eè]re\b|\bbenediction\b|\bintercession\b/.test(r)) return 'priere';
  if (/\blecture\b|\bverset\b|\btexte\b/.test(r)) return 'lecture';
  // Un intitulé neutre (« Offrande ») accompagné d'un titre en capitales reste un chant.
  if (ressembleAUnTitreDeChant(titre)) return 'chant';
  return 'intervention';
}

/**
 * Convertit un tableau détecté en programme. Retourne `null` si le tableau ne
 * porte pas les colonnes attendues — l'appelant retombe alors sur l'analyse
 * ligne à ligne.
 */
export function parseProgrammeTable(table: DetectedTable | null): ParsedProgramme | null {
  if (!table || !Array.isArray(table.headers) || !Array.isArray(table.rows)) return null;

  const roles = table.headers.map(roleDeColonne);
  const iMoment = roles.indexOf('moment');
  const iContenu = roles.indexOf('contenu');
  const iTon = roles.indexOf('ton');
  // Sans « moment » NI « contenu », le tableau n'est pas un déroulé de culte.
  if (iMoment < 0 && iContenu < 0) return null;

  const elements: ParsedElement[] = [];
  let n = 0;

  for (const row of table.rows) {
    const momentBrut = iMoment >= 0 ? (row[iMoment] ?? '') : '';
    const contenuBrut = iContenu >= 0 ? (row[iContenu] ?? '') : '';
    const tonBrut = iTon >= 0 ? (row[iTon] ?? '') : '';
    if (estVide(momentBrut) && estVide(contenuBrut)) continue;

    const { section, role } = separerSectionEtRole(momentBrut);
    const { titre, person, reference } = decouperContenu(contenuBrut);
    const tonCandidat = estVide(tonBrut) ? '' : recollerLettresEspacees(tonBrut).trim();
    const ton = estTonalite(tonCandidat) ? tonCandidat : undefined;

    // Une note de bas de page occupe toute la largeur : texte long, aucune tonalité
    // valide, aucun rôle identifiable. On l'écarte plutôt que d'en faire un élément.
    if (role.length > 90 && !ton) continue;

    const type = deduireType(role, titre, !!ton);
    const libelle = titre || role;
    if (!libelle) continue;

    n += 1;
    const el: ParsedElement = { id: `t${n}`, type };
    if (section) el.section = section;
    if (person) el.person = person;

    if (type === 'chant') {
      el.songTitle = recollerLettresEspacees(libelle);
      if (ton) el.songKey = ton;
    } else {
      el.label = recollerLettresEspacees(role || libelle);
    }
    elements.push(el);

    // Une référence biblique portée par une autre ligne devient une lecture à part
    // entière : c'est ce qu'attend le déroulé, et cela la rend exploitable.
    if (reference && type !== 'lecture') {
      n += 1;
      const lecture: ParsedElement = { id: `t${n}`, type: 'lecture', label: reference };
      if (section) lecture.section = section;
      elements.push(lecture);
    } else if (reference && type === 'lecture') {
      el.label = reference;
    }
  }

  return elements.length > 0 ? { heure: null, elements } : null;
}
