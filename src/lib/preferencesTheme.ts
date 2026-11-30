/**
 * Couleur de la barre latérale : arbitrage entre le thème de l'église et le
 * choix personnel du membre.
 *
 * La règle retenue (décision du 19 septembre 2026) : **le thème pose le
 * défaut**, et un membre qui a explicitement choisi une couleur la garde.
 *
 * Ce qui rend l'arbitrage délicat : jusqu'ici, la valeur par défaut était
 * `#1e3a6e` — exactement la même que la première pastille proposée dans le
 * profil, « Bleu AEF ». Une préférence stockée à cette valeur est donc
 * AMBIGUË : elle peut venir d'un clic délibéré comme d'un défaut jamais touché
 * (`updatePrefs` écrit l'objet complet dès qu'on change le mode sombre ou la
 * disposition, emportant `sidebarColor` avec lui).
 *
 * On tranche pour « jamais choisi », et on l'assume :
 *
 *  - c'est le cas de l'immense majorité des membres, qui n'ont jamais ouvert ce
 *    réglage ;
 *  - se tromper coûte peu : un membre qui avait vraiment cliqué « Bleu AEF »
 *    reçoit la barre de Sanctuaire, un bleu nuit très voisin, et la retrouve en
 *    un clic ;
 *  - ne PAS migrer coûterait cher : le thème d'église resterait invisible sur la
 *    barre latérale pour tout le monde, ce qui vide la fonctionnalité de son
 *    sens.
 *
 * Pour la suite, l'ambiguïté disparaît : le profil propose « Automatique », qui
 * enregistre `null`, et une couleur choisie l'est toujours sciemment.
 */

/** Valeur historique, à la fois ancien défaut et pastille « Bleu AEF ». */
export const ANCIEN_DEFAUT_SIDEBAR = '#1e3a6e';

/**
 * Normalise une couleur de barre latérale lue du stockage local.
 *
 * @returns la couleur choisie, ou `null` pour « suivre le thème de l'église ».
 */
export function normaliserCouleurSidebar(valeur: unknown): string | null {
  if (typeof valeur !== 'string') return null;
  const couleur = valeur.trim().toLowerCase();
  if (!couleur) return null;
  if (couleur === ANCIEN_DEFAUT_SIDEBAR) return null;
  // Une valeur qui n'est pas une couleur hexadécimale ne doit pas partir dans
  // `style.setProperty` : le navigateur l'ignorerait en silence, et la barre
  // n'aurait ni la couleur voulue ni celle du thème.
  return /^#[0-9a-f]{6}$/.test(couleur) ? couleur : null;
}

/** Vrai quand la barre doit suivre le thème plutôt qu'un choix personnel. */
export function suitLeTheme(valeur: unknown): boolean {
  return normaliserCouleurSidebar(valeur) === null;
}
