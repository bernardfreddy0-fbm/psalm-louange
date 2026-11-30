import { describe, it, expect } from 'vitest';
import {
  parseSetlist,
  formatCount,
  groupVideosByMonth,
  findVideoForSunday,
  type YoutubeVideo,
} from '../lib/youtube';

/** Fabrique un YoutubeVideo minimal pour les tests. */
function makeVideo(
  videoId: string,
  published: Date,
  titleDate: Date | null = null,
): YoutubeVideo {
  return {
    videoId,
    title: `Culte ${videoId}`,
    published,
    thumbnail: `https://img.youtube.com/vi/${videoId}/hqdefault.jpg`,
    url: `https://www.youtube.com/watch?v=${videoId}`,
    titleDate,
  };
}

describe('parseSetlist', () => {
  it('parse une ligne sans séparateur (timecode + titre)', () => {
    expect(parseSetlist("03:45 À L'Agneau de Dieu")).toEqual([
      { time: '03:45', title: "À L'Agneau de Dieu" },
    ]);
  });

  it('parse une ligne avec séparateur "-"', () => {
    expect(parseSetlist('3:45 - Hosanna')).toEqual([
      { time: '3:45', title: 'Hosanna' },
    ]);
  });

  it('parse une ligne avec séparateur "|"', () => {
    expect(parseSetlist('00:00 | Introduction')).toEqual([
      { time: '00:00', title: 'Introduction' },
    ]);
  });

  it('parse une ligne avec séparateur en-dash "–"', () => {
    expect(parseSetlist('1:23 – Chant')).toEqual([
      { time: '1:23', title: 'Chant' },
    ]);
  });

  it('parse le format hh:mm:ss', () => {
    expect(parseSetlist('1:02:03 - Final')).toEqual([
      { time: '1:02:03', title: 'Final' },
    ]);
  });

  it('parse plusieurs lignes et ignore le texte intercalé', () => {
    const desc = [
      'Setlist du culte :',
      '00:00 - Accueil',
      'Texte libre sans timecode',
      '05:30 - Saint Esprit',
    ].join('\n');
    expect(parseSetlist(desc)).toEqual([
      { time: '00:00', title: 'Accueil' },
      { time: '05:30', title: 'Saint Esprit' },
    ]);
  });

  it('ignore une ligne sans timecode', () => {
    expect(parseSetlist('Juste du texte libre')).toEqual([]);
  });

  it('ignore une ligne dont le titre est vide', () => {
    expect(parseSetlist('03:45 -')).toEqual([]);
  });

  it('ignore une ligne dont le titre fait 1 caractère (≤ 1 char)', () => {
    expect(parseSetlist('03:45 - A')).toEqual([]);
  });

  it('gère les espaces de début/fin (trim)', () => {
    expect(parseSetlist('   12:34 - Adoration   ')).toEqual([
      { time: '12:34', title: 'Adoration' },
    ]);
  });

  it('retourne un tableau vide pour une description vide', () => {
    expect(parseSetlist('')).toEqual([]);
  });

  it("conserve l'em-dash dans le titre (hors classe de séparateurs)", () => {
    // L'em-dash "—" n'est PAS dans la classe [-|–] : il est capturé dans le titre.
    expect(parseSetlist('00:00 — Titre')).toEqual([
      { time: '00:00', title: '— Titre' },
    ]);
  });
});

describe('formatCount', () => {
  it('retourne le nombre brut en dessous de 1000', () => {
    expect(formatCount(999)).toBe('999');
    expect(formatCount(0)).toBe('0');
  });

  it('formate les milliers avec le suffixe "k"', () => {
    // 12345 / 1000 = 12.345 → toFixed(1) = "12.3"
    expect(formatCount(12345)).toBe('12.3k');
  });

  it('retire la décimale ".0" pour un millier rond', () => {
    expect(formatCount(1000)).toBe('1k');
    expect(formatCount(2000)).toBe('2k');
  });

  it('formate les millions avec un POINT (comportement réel, pas la virgule du commentaire)', () => {
    // 1234567 / 1e6 = 1.234567 → toFixed(1) = "1.2" → "1.2M" (point, pas virgule)
    expect(formatCount(1_234_567)).toBe('1.2M');
  });

  it('retire la décimale ".0" pour un million rond', () => {
    expect(formatCount(1_000_000)).toBe('1M');
  });
});

describe('groupVideosByMonth', () => {
  it('retourne un tableau vide pour une liste vide', () => {
    expect(groupVideosByMonth([])).toEqual([]);
  });

  it('groupe les vidéos par mois/année', () => {
    const v1 = makeVideo('a', new Date(2026, 2, 1));  // mars 2026
    const v2 = makeVideo('b', new Date(2026, 2, 22)); // mars 2026
    const v3 = makeVideo('c', new Date(2026, 1, 8));  // février 2026
    const groups = groupVideosByMonth([v1, v2, v3]);

    expect(groups).toHaveLength(2);
    const mars = groups.find(g => g.month === 2 && g.year === 2026)!;
    const fevrier = groups.find(g => g.month === 1 && g.year === 2026)!;
    expect(mars.videos).toHaveLength(2);
    expect(fevrier.videos).toHaveLength(1);
    expect(fevrier.videos[0].videoId).toBe('c');
  });

  it('utilise un month 0-indexé', () => {
    const [group] = groupVideosByMonth([makeVideo('jan', new Date(2026, 0, 15))]);
    expect(group.month).toBe(0); // janvier = 0
    expect(group.year).toBe(2026);
  });

  it('trie du plus récent au plus ancien (année puis mois)', () => {
    const videos = [
      makeVideo('old',  new Date(2025, 11, 1)), // déc 2025
      makeVideo('new',  new Date(2026, 4, 1)),  // mai 2026
      makeVideo('mid',  new Date(2026, 0, 1)),  // jan 2026
    ];
    const groups = groupVideosByMonth(videos);
    expect(groups.map(g => `${g.year}-${g.month}`)).toEqual([
      '2026-4', // mai 2026
      '2026-0', // jan 2026
      '2025-11', // déc 2025
    ]);
  });

  it('préfère titleDate à published pour le regroupement', () => {
    // published en avril, mais titleDate en février → doit tomber dans février.
    const v = makeVideo('x', new Date(2026, 3, 20), new Date(2026, 1, 9));
    const [group] = groupVideosByMonth([v]);
    expect(group.month).toBe(1); // février (depuis titleDate)
    expect(group.year).toBe(2026);
  });
});

describe('findVideoForSunday', () => {
  // Dimanche de référence : 15 mars 2026.
  const sunday = new Date(2026, 2, 15);

  it('retourne null pour une liste vide', () => {
    expect(findVideoForSunday(sunday, [])).toBeNull();
  });

  it('retourne null quand aucune vidéo n\'est dans la fenêtre de ±3 jours', () => {
    const loin = makeVideo('loin', new Date(2026, 0, 1)); // janvier, très loin
    expect(findVideoForSunday(sunday, [loin])).toBeNull();
  });

  it('retourne null quand la vidéo est juste hors fenêtre (4 jours)', () => {
    const j4 = makeVideo('j4', new Date(2026, 2, 19)); // +4 jours
    expect(findVideoForSunday(sunday, [j4])).toBeNull();
  });

  it('trouve une vidéo le jour exact (diff 0)', () => {
    const exact = makeVideo('exact', new Date(2026, 2, 15));
    expect(findVideoForSunday(sunday, [exact])?.videoId).toBe('exact');
  });

  it('inclut une vidéo à exactement 3 jours (borne incluse)', () => {
    const j3 = makeVideo('j3', new Date(2026, 2, 18)); // +3 jours
    expect(findVideoForSunday(sunday, [j3])?.videoId).toBe('j3');
  });

  it('choisit le meilleur candidat (le plus proche) parmi plusieurs', () => {
    const proche = makeVideo('proche', new Date(2026, 2, 14)); // diff 1
    const loin   = makeVideo('loin',   new Date(2026, 2, 12)); // diff 3
    expect(findVideoForSunday(sunday, [loin, proche])?.videoId).toBe('proche');
  });

  it('préfère titleDate à published pour le matching', () => {
    // published à +10 jours (hors fenêtre) mais titleDate le jour même.
    const v = makeVideo('x', new Date(2026, 2, 25), new Date(2026, 2, 15));
    expect(findVideoForSunday(sunday, [v])?.videoId).toBe('x');
  });

  it('accepte une date au format string', () => {
    const exact = makeVideo('exact', new Date('2026-03-15'));
    expect(findVideoForSunday('2026-03-15', [exact])?.videoId).toBe('exact');
  });
});
