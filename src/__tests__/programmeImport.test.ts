import { describe, it, expect } from 'vitest';
import { parseProgrammeText } from '../lib/programmeImport';

describe('parseProgrammeText — format Psalm (aller-retour WhatsApp)', () => {
  // Format produit par toWhatsAppText() : c'est un format RÉEL, pas supposé.
  const psalm = [
    '*DIMANCHE 19 JUILLET 2026*',
    '🕐 10:00',
    '',
    '🎵 *TU ES FIDÈLE* _(Sol)_',
    '📖 *LECTURE – Psaume 100*',
    '🙏 *PRIÈRE D’OUVERTURE* _(David)_',
    '🎤 *ANNONCES* _(MC)_',
    '',
    '✝️ *PRÉDICATION* _(Pasteur Jean)_',
  ].join('\n');

  it('extrait l’heure du service', () => {
    expect(parseProgrammeText(psalm).heure).toBe('10:00');
  });

  it('reconnaît chaque type d’élément par son émoji', () => {
    const t = parseProgrammeText(psalm).elements.map(e => e.type);
    expect(t).toEqual(['chant', 'lecture', 'priere', 'intervention', 'intervention']);
  });

  it('extrait titre, tonalité et personne', () => {
    const els = parseProgrammeText(psalm).elements;
    expect(els[0]).toMatchObject({ type: 'chant', songTitle: 'TU ES FIDÈLE', songKey: 'Sol' });
    expect(els[1]).toMatchObject({ type: 'lecture', label: 'Psaume 100' });
    expect(els[2]).toMatchObject({ type: 'priere', person: 'David' });
    expect(els[4]).toMatchObject({ person: 'Pasteur Jean' });
  });

  it('ignore la ligne de date et les lignes vides', () => {
    expect(parseProgrammeText(psalm).elements).toHaveLength(5);
  });
});

describe('parseProgrammeText — sections en majuscules (structure réelle AEF)', () => {
  // Sections observées dans la playlist ProPresenter du 19/07.
  const txt = [
    'DÉBUT DU CULTE',
    '🎵 *QUE MA BOUCHE*',
    'ADORATION',
    '🎵 *COMMENT NE PAS TE LOUER* _(La)_',
    '🎵 *JE CHANTERAI*',
    'PREDICATION',
    '🎤 *Prédication*',
  ].join('\n');

  it('rattache chaque élément à sa section', () => {
    const els = parseProgrammeText(txt).elements;
    expect(els.map(e => e.section)).toEqual([
      'DÉBUT DU CULTE', 'ADORATION', 'ADORATION', 'PREDICATION',
    ]);
  });

  it('ne prend pas un titre de chant pour une section', () => {
    // « QUE MA BOUCHE » est en majuscules MAIS porte un émoji → c'est un élément
    expect(parseProgrammeText(txt).elements[0].type).toBe('chant');
  });
});

describe('parseProgrammeText — texte libre (PDF/Word)', () => {
  const libre = [
    '10:30',
    '- Chant : Tu es fidèle (Sol)',
    'Lecture : Psaume 100',
    'Prière d’intercession',
    'Annonces',
  ].join('\n');

  it('déduit les types depuis les mots-clés', () => {
    const els = parseProgrammeText(libre).elements;
    expect(els[0]).toMatchObject({ type: 'chant', songTitle: 'Tu es fidèle', songKey: 'Sol' });
    expect(els[1]).toMatchObject({ type: 'lecture', label: 'Psaume 100' });
    expect(els[2].type).toBe('priere');
    expect(els[3].type).toBe('intervention');
  });

  it('extrait aussi l’heure seule sur sa ligne', () => {
    expect(parseProgrammeText(libre).heure).toBe('10:30');
  });
});

describe('parseProgrammeText — robustesse', () => {
  it('tolère vide, null et non-chaîne', () => {
    expect(parseProgrammeText('')).toEqual({ heure: null, elements: [] });
    expect(parseProgrammeText(null as unknown as string).elements).toEqual([]);
    expect(parseProgrammeText(42 as unknown as string).elements).toEqual([]);
  });

  it('ignore les lignes de bruit (numéros de page, séparateurs)', () => {
    const txt = ['Page 1/2', '———', '   ', '🎵 *HOSANNA*', '2'].join('\n');
    const els = parseProgrammeText(txt).elements;
    expect(els).toHaveLength(1);
    expect(els[0].songTitle).toBe('HOSANNA');
  });

  it('préserve les underscores INTERNES des noms réels ProPresenter', () => {
    // Cas réel : « AEF_Début du culte », « Esaïe 40_29-31 » — l'emphase markdown
    // _(…)_ doit partir, mais pas les underscores qui font partie du nom.
    const els = parseProgrammeText('🎤 *AEF_Début du culte*\n📖 *LECTURE – Esaïe 40_29-31* _(LSG)_').elements;
    expect(els[0].label).toBe('AEF_Début du culte');
    expect(els[1].label).toBe('Esaïe 40_29-31');
    expect(els[1].person).toBe('LSG');
  });

  it('retient les lignes SANS mot-clé plutôt que de les écarter en silence', () => {
    // Constaté sur un vrai PDF : « Notre Père » et « AEF_Début du culte » ne
    // portent aucun mot-clé et s'évaporaient. Une ligne disparue est invisible,
    // donc incorrigeable — mieux vaut la remonter et laisser l'aperçu trancher.
    const els = parseProgrammeText('DÉBUT DU CULTE\nAEF_Début du culte\nNotre Père').elements;
    expect(els).toHaveLength(2);
    expect(els.map(e => e.label)).toEqual(['AEF_Début du culte', 'Notre Père']);
    expect(els.every(e => e.type === 'intervention')).toBe(true);
    expect(els.every(e => e.section === 'DÉBUT DU CULTE')).toBe(true);
  });

  it('attribue un id unique et stable à chaque élément', () => {
    const els = parseProgrammeText('🎵 *A*\n🎵 *B*').elements;
    expect(els[0].id).toBeTruthy();
    expect(els[1].id).toBeTruthy();
    expect(els[0].id).not.toBe(els[1].id);
  });
});

describe('parseProgrammeText — déroulé RÉEL AEF du 5 juillet (PDF, tout en majuscules)', () => {
  // Lignes réellement extraites du PDF « 5 Juillet - Déroulement.pdf ».
  // Format : TITRE (INTERVENANTS) – TONALITÉ, aucune section, TOUT en capitales.
  const reel = [
    'D I M A N C H E 5 JUILLET',
    'PRIÈRE D’INTRODUCTION – FRÈRE HANSY',
    'SALUTATIONS ET INTRODUCTION',
    'LECTURE – ÉPHÉSIENS 2.1-9 (SEPHORA)',
    'VASE D’ARGILE (SEPHORA) – DO#',
    'TU ES YAHWÉ (SEPHORA) – SOL#',
    'LA PUISSANCE DE LA CROIX (EILYNE, GUERTHA, YENELSI, SEPHORA) - Sib',
    'VEUX-TU BRISER DU PÉCHÉ LE POUVOIR - MI',
    'PRIÈRE ET BÉNÉDICTION (FRÈRE HANSY)',
  ].join('\n');

  it('n’invente AUCUNE section quand tout le document est en capitales', () => {
    // Sans ce garde-fou, « SALUTATIONS ET INTRODUCTION » et des chants entiers
    // devenaient des sections et contaminaient tout le reste.
    expect(parseProgrammeText(reel).elements.every(e => e.section === undefined)).toBe(true);
  });

  it('écarte le titre à lettres espacées', () => {
    const titres = parseProgrammeText(reel).elements.map(e => e.songTitle ?? e.label);
    expect(titres.some(t => t?.startsWith('D I M A N C H E'))).toBe(false);
  });

  it('reconnaît les chants par leur TONALITÉ finale, avec intervenant', () => {
    const els = parseProgrammeText(reel).elements;
    expect(els.find(e => e.songTitle === 'VASE D’ARGILE')).toMatchObject({
      type: 'chant', songKey: 'DO#', person: 'SEPHORA',
    });
    expect(els.find(e => e.songTitle === 'VEUX-TU BRISER DU PÉCHÉ LE POUVOIR')).toMatchObject({
      type: 'chant', songKey: 'MI',
    });
    expect(els.find(e => e.songTitle === 'LA PUISSANCE DE LA CROIX')?.songKey).toBe('SIB');
  });

  it('ne mutile pas « PRIÈRE ET BÉNÉDICTION » en retirant le mot PRIÈRE', () => {
    const el = parseProgrammeText(reel).elements.find(e => e.type === 'priere' && e.person === 'FRÈRE HANSY');
    expect(el?.label).toBe('PRIÈRE ET BÉNÉDICTION');
  });

  it('extrait la lecture et son intervenant', () => {
    const el = parseProgrammeText(reel).elements.find(e => e.type === 'lecture');
    expect(el).toMatchObject({ label: 'ÉPHÉSIENS 2.1-9', person: 'SEPHORA' });
  });
});
