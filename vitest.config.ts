import { defineConfig } from 'vitest/config';

/**
 * Les tests tournent à l'heure de Paris, pas à celle de la machine.
 *
 * Sans ça, les garde-fous de date sont INERTES en intégration continue. Le bug
 * corrigé par #101 — les cultes du dimanche s'affichaient le lundi — venait de
 * `toISOString()`, qui sérialise un instant en UTC : à Paris, minuit local est
 * la veille en UTC. Dans un conteneur en UTC, les deux écritures donnent le
 * MÊME résultat, et les tests qui verrouillent ce bug passent même quand on le
 * réintroduit.
 *
 * Mesuré le 2026-10-19 : en remettant `toISOString()` dans `cleDate`,
 * six tests tombent sous `TZ=Europe/Paris` et AUCUN en UTC. Les runners GitHub
 * étant en UTC, le filet n'avait jamais protégé que la machine de son auteur.
 *
 * Paris n'est pas un choix arbitraire : c'est le fuseau de l'église que cette
 * application sert, donc celui où ses dates doivent être justes.
 */
process.env.TZ = 'Europe/Paris';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
