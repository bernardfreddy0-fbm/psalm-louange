import { describe, it, expect } from 'vitest';

/**
 * Garde-fou du redesign (`docs/passation/12-design.md`) : les écrans déjà
 * redessinés ne doivent pas retrouver les défauts qu'on leur a retirés.
 *
 * Il ne couvre QUE ces écrans, listés ci-dessous. Les autres pages gardent leurs
 * défauts tant qu'elles n'ont pas été traitées ; quand un écran est redessiné,
 * on l'ajoute à la liste.
 *
 * Contenu légitime, non visé :
 *  - le message WhatsApp généré par Programme, où un émoji précède un texte en
 *    gras (`🎵 *TITRE*`) ou une valeur (`🕐 ${heure}`) ;
 *  - les signes musicaux ♭ et ♯ ;
 *  - les commentaires.
 */

const SOURCES = import.meta.glob(
  [
    '../pages/{DashboardPage,MonPlanningPage,MembresPage,LoginPage,ResetPasswordPage,PlanningGestionPage,ProgrammePage,ChantsProjectionPage}.tsx',
    '../components/{AppLayout,SelecteurDepartements}.tsx',
    '../components/presence/MesAbsences.tsx',
    '../components/{planning,chants,programme,connexion}/*.tsx',
  ],
  { query: '?raw', import: 'default', eager: true },
) as Record<string, string>;

/** Émojis et pictogrammes, hors ♭ (U+266D) et ♯ (U+266F). */
const EMOJI = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{266C}\u{266E}\u{2670}-\u{27BF}\u{2B50}]/u;
/** Un émoji suivi d'un texte en gras WhatsApp ou d'une valeur interpolée : du contenu de message. */
const EMOJI_DE_MESSAGE = new RegExp(EMOJI.source + '\\uFE0F? (\\*|\\$\\{)', 'u');

const REGLES: { nom: string; motif: RegExp }[] = [
  { nom: 'libellé en capitales espacées', motif: /uppercase[^"'`]*tracking-(?:wide|wider|widest)|tracking-(?:wide|wider|widest)[^"'`]*uppercase/ },
  { nom: 'texte sous 11 px', motif: /text-\[(?:[0-9]|10)px\]/ },
  { nom: 'graisse 800 ou 900', motif: /\bfont-(?:black|extrabold)\b/ },
  { nom: 'transition-all', motif: /\btransition-all\b/ },
  { nom: 'dégradé de surface', motif: /\bbg-gradient-to-|linear-gradient\(|radial-gradient\(/ },
];

function lignesDeCode(source: string): { n: number; texte: string }[] {
  return source.split('\n')
    .map((texte, i) => ({ n: i + 1, texte }))
    .filter(({ texte }) => !/^\s*(\/\/|\*|\/\*)/.test(texte));
}

function infractions(source: string): string[] {
  const trouvees: string[] = [];
  for (const { n, texte } of lignesDeCode(source)) {
    for (const r of REGLES) if (r.motif.test(texte)) trouvees.push(`l.${n} ${r.nom} : ${texte.trim().slice(0, 90)}`);
    if (EMOJI.test(texte) && !EMOJI_DE_MESSAGE.test(texte)) trouvees.push(`l.${n} émoji d'interface : ${texte.trim().slice(0, 90)}`);
  }
  return trouvees;
}

describe('garde-fou du redesign', () => {
  it('couvre bien les écrans redessinés (témoin : la liste n\'est pas vide)', () => {
    const noms = Object.keys(SOURCES);
    expect(noms.length).toBeGreaterThanOrEqual(25);
    expect(noms.some(n => n.endsWith('DashboardPage.tsx'))).toBe(true);
    expect(noms.some(n => n.endsWith('MonthKanban.tsx'))).toBe(true);
  });

  for (const [fichier, source] of Object.entries(SOURCES)) {
    it(`${fichier.replace('../', '')} : aucun défaut retiré n'est revenu`, () => {
      expect(infractions(source)).toEqual([]);
    });
  }

  it('témoin : chaque règle reconnaît bien le défaut qu\'elle vise', () => {
    expect(infractions('<p className="text-[10px] font-bold uppercase tracking-widest">X</p>')).toHaveLength(2);
    expect(infractions('<span className="font-black transition-all bg-gradient-to-r">🎵 Titre</span>')).toHaveLength(4);
    // Contenu de message WhatsApp et bémol : tolérés.
    expect(infractions("lines.push(`🎵 *${t}*`); lines.push(`🕐 ${h}`); placeholder=\"La♭\"")).toEqual([]);
  });
});
