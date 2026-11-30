import { describe, it, expect } from 'vitest';

/**
 * Garde-fou d'architecture, et non test de comportement.
 *
 * Le motif `toISOString().split('T')[0]` extrait un JOUR CIVIL depuis une
 * sérialisation UTC. À l'est de Greenwich, il rend la veille pendant les
 * premières heures de la journée — et toute la journée quand la `Date` a été
 * construite en heure locale.
 *
 * Il a produit deux bugs bien réels dans ce dépôt :
 *   • les cultes du dimanche s'affichaient le lundi dans le calendrier ;
 *   • après minuit, un service déjà passé restait annoncé « à venir ».
 *
 * Les deux sont corrigés par `cleDate` (`src/lib/calendrierDates.ts`), qui lit
 * les composants locaux. Ce test empêche le motif de revenir par copier-coller,
 * ce qu'aucun test de comportement ne ferait : il faudrait deviner à l'avance
 * quel écran en héritera.
 *
 * Ce qui reste permis : `toISOString()` SANS extraction de la date, là où la
 * donnée est bien un instant — un horodatage envoyé à l'API, une comparaison de
 * moments.
 *
 * Les sources sont lues par `import.meta.glob`, fourni par Vite, plutôt que par
 * `node:fs` : le tsconfig de l'application ne déclare pas les types Node, et
 * `tsc -b` — qui type-check aussi les tests — refuserait `process` et
 * `node:path`.
 */

const SOURCES = import.meta.glob('../**/*.{ts,tsx}', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

const MOTIF = /toISOString\(\)\s*\.split\(['"]T['"]\)\s*\[0\]/;

describe('Dates civiles', () => {
  it('lit bien l\'ensemble des sources', () => {
    // Sans ce garde, un glob cassé rendrait le test suivant vert par vacuité.
    expect(Object.keys(SOURCES).length).toBeGreaterThan(100);
  });

  it('aucun fichier n\'extrait un jour civil depuis une sérialisation UTC', () => {
    const fautifs = Object.entries(SOURCES)
      .filter(([chemin]) => !chemin.endsWith('datesLocales.test.ts'))
      .filter(([, contenu]) => MOTIF.test(contenu))
      .map(([chemin]) => chemin.replace('../', 'src/'));

    expect(
      fautifs,
      `Utiliser \`cleDate\` de src/lib/calendrierDates.ts : ${fautifs.join(', ')}`,
    ).toEqual([]);
  });
});
