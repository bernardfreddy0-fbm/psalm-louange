import { describe, it, expect } from 'vitest';
import { titreEvenement, nomFichierEvenement, lignesDateColonne, momentDuJour } from '../lib/titreExport';

/**
 * L'export du planning raisonnait par MOIS. Une conférence à cheval sur deux
 * mois — celle du 29 octobre au 1er novembre 2026 — en sortait coupée en deux
 * fichiers, chacun titré d'un nom de mois qui mentait sur son contenu.
 */

describe('titreEvenement', () => {
  it('annonce la période complète, par-dessus la frontière des mois', () => {
    expect(titreEvenement('Conférence 2026', '2026-10-29', '2026-11-01'))
      .toBe('Conférence 2026 — du 29 octobre 2026 au 1er novembre 2026');
  });

  it('se contente de la date quand l\'événement tient en un jour', () => {
    expect(titreEvenement('Journée de prière', '2026-10-29')).toBe('Journée de prière — 29 octobre 2026');
    expect(titreEvenement('Journée de prière', '2026-10-29', null)).toBe('Journée de prière — 29 octobre 2026');
    expect(titreEvenement('Journée de prière', '2026-10-29', '2026-10-29')).toBe('Journée de prière — 29 octobre 2026');
  });

  /*
   * Les dates sont lues en LOCAL : passer par une sérialisation UTC ferait
   * reculer le 1er novembre au 31 octobre — le bug déjà corrigé ailleurs.
   */
  it('ne recule pas d\'un jour à cause du fuseau', () => {
    expect(titreEvenement('X', '2026-11-01', '2026-11-02')).toContain('1er novembre 2026');
  });
});

describe('nomFichierEvenement', () => {
  it('produit un nom lisible, sans accent ni espace', () => {
    expect(nomFichierEvenement('Conférence 2026')).toBe('planning-conference-2026.pdf');
    expect(nomFichierEvenement('Camp / Retraite été')).toBe('planning-camp-retraite-ete.pdf');
  });

  it('retombe sur un nom générique plutôt que de produire un fichier sans nom', () => {
    expect(nomFichierEvenement('   ')).toBe('planning-evenement.pdf');
    expect(nomFichierEvenement('!!!')).toBe('planning-evenement.pdf');
  });
});

describe('lignesDateColonne', () => {
  it('donne le jour, le quantième et le mois en toutes lettres', () => {
    expect(lignesDateColonne({ date: '2026-10-29', start_time: '19:30' }, 1))
      .toEqual(['JEUDI', '29', 'OCTOBRE']);
    expect(lignesDateColonne({ date: '2026-11-01', start_time: '10:00' }, 1))
      .toEqual(['DIMANCHE', '1', 'NOVEMBRE']);
  });

  /*
   * Le cas qui a motivé la demande : deux sessions le 1er novembre, l'une le
   * matin, l'autre le soir. Sans le moment, la colonne affichait « 1 » deux
   * fois de suite, sans rien pour les distinguer.
   */
  it('ajoute le moment du jour dès que le jour porte plusieurs sessions', () => {
    expect(lignesDateColonne({ date: '2026-11-01', start_time: '10:00' }, 2))
      .toEqual(['DIMANCHE', '1', 'NOVEMBRE', 'MATIN']);
    expect(lignesDateColonne({ date: '2026-11-01', start_time: '17:00' }, 2))
      .toEqual(['DIMANCHE', '1', 'NOVEMBRE', 'SOIR']);
  });

  it('ne l\'ajoute pas quand le jour ne porte qu\'une session', () => {
    expect(lignesDateColonne({ date: '2026-11-01', start_time: '17:00' }, 1))
      .toHaveLength(3);
  });
});

describe('momentDuJour', () => {
  it('découpe la journée en trois', () => {
    expect(momentDuJour('08:30')).toBe('MATIN');
    expect(momentDuJour('11:59')).toBe('MATIN');
    expect(momentDuJour('12:00')).toBe('APRÈS-MIDI');
    expect(momentDuJour('16:45')).toBe('APRÈS-MIDI');
    expect(momentDuJour('17:00')).toBe('SOIR');
    expect(momentDuJour('19:30')).toBe('SOIR');
  });

  /*
   * `start_time` vaut '10:00' par défaut côté API : un service sans heure
   * explicite est bien du matin. Répondre « SOIR » afficherait une information
   * fausse là où elle n'est qu'implicite.
   */
  it('retombe sur MATIN quand l\'heure manque, comme le défaut de l\'API', () => {
    expect(momentDuJour(null)).toBe('MATIN');
    expect(momentDuJour('')).toBe('MATIN');
    expect(momentDuJour('bof')).toBe('MATIN');
  });
});

describe('Le premier du mois s\'écrit « 1er »', () => {
  it('dans un titre de période, aux deux bornes', () => {
    expect(titreEvenement('X', '2026-11-01', '2026-11-03')).toBe('X — du 1er novembre 2026 au 3 novembre 2026');
    expect(titreEvenement('X', '2026-10-30', '2026-11-01')).toBe('X — du 30 octobre 2026 au 1er novembre 2026');
  });

  it('et sur une date seule', () => {
    expect(titreEvenement('X', '2026-11-01')).toBe('X — 1er novembre 2026');
  });

  it('mais pas pour les autres quantièmes', () => {
    expect(titreEvenement('X', '2026-11-21')).toBe('X — 21 novembre 2026');
  });
});
