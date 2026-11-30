import { describe, it, expect } from 'vitest';
import { detectTable } from '../lib/pdfTable';
import {
  recollerLettresEspacees, separerSectionEtRole, decouperContenu, parseProgrammeTable, estTonalite,
} from '../lib/programmeFromTable';

/**
 * Géométrie calquée sur un déroulé RÉEL (« Culte_Louange_Musiciens.pdf »), relevée
 * dans le navigateur : en-têtes à x = 43,7 / 126,2 / 276,2 / 318,7 / 443,8, et une
 * colonne TON dont les valeurs sont CENTRÉES (donc jamais alignées sur son en-tête).
 */
const enTete = [
  { str: 'MOMENT', x: 43.7, y: 695.3, width: 45 },
  { str: 'CONTENU', x: 126.2, y: 695.3, width: 50 },
  { str: 'TON', x: 276.2, y: 695.3, width: 22 },
  { str: 'CONDUITE', x: 318.7, y: 695.3, width: 55 },
  { str: 'NOTES MUSICALES', x: 443.8, y: 695.3, width: 90 },
];

// Deux lignes logiques, chacune répartie sur plusieurs lignes visuelles.
const corps = [
  { str: 'QUAND JE REGARDE TA', x: 126.2, y: 514, width: 110 },
  { str: 'A D O R A T I O N', x: 43.7, y: 507, width: 70 },
  { str: 'Entrée dans l’adoration —', x: 318.7, y: 507, width: 100 },
  { str: 'SAINTETÉ', x: 126.2, y: 504, width: 50 },
  { str: 'Sol', x: 252.8, y: 499, width: 14 },       // centré : démarre AVANT l'en-tête TON
  { str: 'Chant 1', x: 43.7, y: 497, width: 34 },
  { str: 'Lead : Myriam', x: 126.2, y: 497, width: 60 },
  { str: 'Psaume 63,2 · Psaume 27,4', x: 126.2, y: 487, width: 110 },

  { str: 'À CELUI QUI EST ASSIS', x: 126.2, y: 460, width: 110 },
  { str: 'A D O R A T I O N', x: 43.7, y: 458, width: 70 },
  { str: 'Lead : Freddy', x: 126.2, y: 452, width: 58 },
  { str: 'Ré', x: 281.7, y: 452, width: 12 },
  { str: 'Chant 2', x: 43.7, y: 448, width: 34 },
];

describe('detectTable — colonnes et lignes logiques', () => {
  const table = detectTable([...enTete, ...corps]);

  it('retrouve les cinq colonnes, en-tête centré compris', () => {
    expect(table).not.toBeNull();
    expect(table!.headers).toEqual(['MOMENT', 'CONTENU', 'TON', 'CONDUITE', 'NOTES MUSICALES']);
  });

  it('fusionne les lignes visuelles en DEUX lignes logiques', () => {
    expect(table!.rows).toHaveLength(2);
  });

  it('rattache une valeur CENTRÉE à la bonne colonne', () => {
    // « Sol » commence à x=252,8, avant l'en-tête TON (276,2) : seul un découpage
    // par milieux de colonnes le classe correctement.
    expect(table!.rows[0][2]).toBe('Sol');
    expect(table!.rows[1][2]).toBe('Ré');
  });

  it('recolle une cellule qui déborde sur plusieurs lignes', () => {
    expect(table!.rows[0][1]).toContain('QUAND JE REGARDE TA');
    expect(table!.rows[0][1]).toContain('SAINTETÉ');
    expect(table!.rows[0][0]).toContain('Chant 1');
  });

  it('ne mélange pas deux lignes logiques', () => {
    expect(table!.rows[0][1]).not.toContain('À CELUI');
    expect(table!.rows[1][1]).toContain('À CELUI QUI EST ASSIS');
  });
});

describe('detectTable — refus des documents qui n’en sont pas', () => {
  it('une simple liste alignée à gauche n’est pas un tableau', () => {
    // Protège le déroulé du 5 juillet, qui doit rester lu ligne à ligne.
    const liste = Array.from({ length: 14 }, (_, i) => ({
      str: `Élément ${i}`, x: 40, y: 700 - i * 20, width: 60,
    }));
    expect(detectTable(liste)).toBeNull();
  });

  it('tolère les entrées invalides', () => {
    expect(detectTable(null)).toBeNull();
    expect(detectTable([])).toBeNull();
    expect(detectTable([{ str: 'x', x: 1, y: 1 }])).toBeNull();
  });
});

describe('programmeFromTable — helpers', () => {
  it('recolle les titres espacés lettre à lettre', () => {
    expect(recollerLettresEspacees('O U V E R T U R E')).toBe('OUVERTURE');
    expect(recollerLettresEspacees('A D O R A T I O N')).toBe('ADORATION');
    // Un vrai titre n'est pas altéré.
    expect(recollerLettresEspacees('À CELUI QUI EST ASSIS')).toBe('À CELUI QUI EST ASSIS');
  });

  it('sépare la section du rôle', () => {
    expect(separerSectionEtRole('A D O R A T I O N Chant 1')).toEqual({ section: 'ADORATION', role: 'Chant 1' });
    expect(separerSectionEtRole('E N V O I Prière & Bénédiction')).toEqual({ section: 'ENVOI', role: 'Prière & Bénédiction' });
    expect(separerSectionEtRole('Prélude')).toEqual({ role: 'Prélude' });
  });

  it('découpe titre / intervenant / référence biblique', () => {
    const r = decouperContenu('QUAND JE REGARDE TA SAINTETÉ Lead : Myriam Psaume 63,2 · Psaume 27,4');
    expect(r.titre).toBe('QUAND JE REGARDE TA SAINTETÉ');
    expect(r.person).toBe('Myriam');
    expect(r.reference).toContain('Psaume 63,2');
  });

  it('fonctionne sans intervenant ni référence', () => {
    expect(decouperContenu('TU ES DIGNE DE LOUANGE')).toEqual({ titre: 'TU ES DIGNE DE LOUANGE', person: undefined, reference: undefined });
  });
});

describe('parseProgrammeTable — cas réel', () => {
  const table = {
    headers: ['MOMENT', 'CONTENU', 'TON', 'CONDUITE', 'NOTES MUSICALES'],
    rows: [
      ['O U V E R T U R E Prélude', 'Instrumental d’accueil', '—', '', ''],
      ['A D O R A T I O N Chant 1', 'QUAND JE REGARDE TA SAINTETÉ Lead : Myriam Psaume 63,2', 'Sol', '', ''],
      ['A D O R A T I O N Chant 4', 'À JAMAIS TU ES SAINT Lead : Freddy', 'Do#', '', ''],
      ['O F F R A N D E Offrande', 'QUI EST COMME TOI Ô ÉTERNEL Lead : Sephora', '—', '', ''],
      ['P A R O L E Prédication', 'Pasteur Robert Massillon', '—', '', ''],
      ['E N V O I Prière & Bénédiction', 'Frère Lamour', '—', '', ''],
    ],
  };
  const r = parseProgrammeTable(table)!;

  it('produit un programme', () => {
    expect(r).not.toBeNull();
    expect(r.elements.length).toBeGreaterThanOrEqual(6);
  });

  it('lit le TITRE et la TONALITÉ du chant depuis leurs colonnes', () => {
    const c1 = r.elements.find(e => e.songTitle === 'QUAND JE REGARDE TA SAINTETÉ');
    expect(c1).toBeDefined();
    expect(c1!.type).toBe('chant');
    expect(c1!.songKey).toBe('Sol');
    expect(c1!.person).toBe('Myriam');
    expect(c1!.section).toBe('ADORATION');
  });

  it('conserve les dièses de tonalité', () => {
    expect(r.elements.find(e => e.songTitle === 'À JAMAIS TU ES SAINT')!.songKey).toBe('Do#');
  });

  it('reconnaît un chant même quand le rôle ne dit pas « Chant »', () => {
    // Ligne « Offrande » : c'est le titre en capitales qui trahit le chant.
    const o = r.elements.find(e => e.songTitle === 'QUI EST COMME TOI Ô ÉTERNEL');
    expect(o).toBeDefined();
    expect(o!.type).toBe('chant');
  });

  it('classe la prière et la prédication', () => {
    expect(r.elements.find(e => e.label === 'Prière & Bénédiction')!.type).toBe('priere');
    expect(r.elements.find(e => e.label === 'Prédication')!.type).toBe('intervention');
  });

  it('extrait la référence biblique en LECTURE distincte', () => {
    expect(r.elements.some(e => e.type === 'lecture' && (e.label ?? '').includes('Psaume 63,2'))).toBe(true);
  });

  it('ignore une « tonalité » qui n’en est pas et écarte la note de bas de page', () => {
    // Cas réel : la note finale du document déborde sur toute la largeur ; sa
    // cellule TON contenait de la prose, ce qui en faisait un chant fantôme.
    const avecNote = {
      headers: ['MOMENT', 'CONTENU', 'TON', 'CONDUITE', 'NOTES MUSICALES'],
      rows: [
        ['A D O R A T I O N Chant 1', 'QUAND JE REGARDE TA SAINTETÉ', 'Sol', '', ''],
        ['A D O R A T I O N Chant 2', 'À CELUI QUI EST ASSIS', 'Ré', '', ''],
        [
          'Chant 4 « À jamais tu es saint » : contempler → voir le Roi → déclarer digne → proclamer la sainteté.',
          'point d’orgue puis SILENCE',
          '— couper net, ne pas meubler, laisser respirer avant l’offrande.',
          '', '',
        ],
      ],
    };
    const out = parseProgrammeTable(avecNote)!;
    expect(out.elements).toHaveLength(2);
    expect(out.elements.every(e => (e.songTitle ?? '').length > 0)).toBe(true);
  });

  it('reconnaît les formes de tonalité, et rejette la prose', () => {
    for (const bonne of ['Sol', 'Do#', 'Sib', 'La m', 'Ré', 'C', 'F#m']) {
      expect(estTonalite(bonne)).toBe(true);
    }
    for (const mauvaise of ['', '—', 'couper net, ne pas meubler', 'Instrumental']) {
      expect(estTonalite(mauvaise)).toBe(false);
    }
  });

  it('refuse un tableau sans colonnes exploitables', () => {
    expect(parseProgrammeTable({ headers: ['A', 'B'], rows: [['1', '2']] })).toBeNull();
    expect(parseProgrammeTable(null)).toBeNull();
  });
});
