/**
 * Dates du calendrier, sans dérive de fuseau horaire.
 *
 * Le bug qui a motivé ce module : le calendrier des Événements construisait ses
 * cellules avec `new Date(year, month, i)` — minuit HEURE LOCALE — puis les
 * indexait avec `toISOString()`, qui sérialise en UTC.
 *
 * À Paris (UTC+1 l'hiver, +2 l'été), minuit local est la veille en UTC :
 *
 *     new Date(2026, 10, 1).toISOString()   →  '2026-10-31T23:00:00.000Z'
 *
 * Chaque cellule portait donc la clé du jour précédent. La case affichant
 * « lundi 2 » portait la date du dimanche 1er, et les cultes du dimanche
 * s'affichaient le lundi.
 *
 * La règle qui en sort : **une date affichée à l'utilisateur ne passe jamais par
 * `toISOString()`**. Cette fonction sérialise un INSTANT en UTC ; une date de
 * calendrier n'est pas un instant, c'est un jour civil. On lit donc les
 * composants locaux, qui sont ceux que la cellule montre.
 *
 * `toISOString()` reste correct là où la donnée EST un instant — un horodatage,
 * un nom de fichier d'export — et sur une chaîne déjà ISO, que `new Date()`
 * parse en UTC (`new Date('2026-11-01')` ressort bien `'2026-11-01'`).
 */

function deuxChiffres(n: number): string {
  return String(n).padStart(2, '0');
}

/** `YYYY-MM-DD` d'une date, lu sur ses composants LOCAUX — jamais via UTC. */
export function cleDate(d: Date): string {
  return `${d.getFullYear()}-${deuxChiffres(d.getMonth() + 1)}-${deuxChiffres(d.getDate())}`;
}

export interface CelluleCalendrier {
  /** `YYYY-MM-DD` du jour que la cellule affiche. */
  date: string;
  /** Quantième affiché. */
  day: number;
  /** `false` pour les jours de débord, avant ou après le mois courant. */
  isCurrentMonth: boolean;
}

/**
 * Les 42 cellules du mois, grille commençant le LUNDI.
 *
 * Six semaines pleines quel que soit le mois : la hauteur de la grille ne bouge
 * pas d'un mois à l'autre. `mois` est indexé à partir de 0, comme `getMonth()`.
 */
export function grilleDuMois(annee: number, mois: number): CelluleCalendrier[] {
  const premier = new Date(annee, mois, 1);
  const dernier = new Date(annee, mois + 1, 0);
  // `getDay()` compte à partir du dimanche (0) ; la grille part du lundi.
  const decalage = (premier.getDay() + 6) % 7;

  const cellules: CelluleCalendrier[] = [];
  const ajouter = (d: Date, isCurrentMonth: boolean) =>
    cellules.push({ date: cleDate(d), day: d.getDate(), isCurrentMonth });

  // Fin du mois précédent, pour combler la première ligne.
  for (let i = decalage - 1; i >= 0; i--) ajouter(new Date(annee, mois, -i), false);
  for (let i = 1; i <= dernier.getDate(); i++) ajouter(new Date(annee, mois, i), true);
  // Début du mois suivant, jusqu'à remplir les six semaines.
  for (let i = 1; cellules.length < 42; i++) ajouter(new Date(annee, mois + 1, i), false);

  return cellules;
}

/** Une date `YYYY-MM-DD` en Date LOCALE — sans le détour UTC de `new Date(str)`. */
export function depuisCle(cle: string): Date {
  const [a, m, j] = cle.split('-').map(Number);
  return new Date(a, m - 1, j);
}

/**
 * Tous les jours de `debut` à `fin` inclus, `fin` omise ou antérieure donnant le
 * seul `debut`. Sert à étaler un événement multi-jours sur le calendrier.
 *
 * Tout est construit et relu en LOCAL. La version précédente parsait la chaîne
 * avec `new Date(str)` — donc en UTC — puis avançait avec `setDate()`, qui est
 * local : deux référentiels dans la même boucle. Le résultat était juste, mais
 * par compensation, et rien ne garantissait qu'il le reste.
 */
export function datesDeLaPeriode(debut: string, fin?: string): string[] {
  if (!fin || fin <= debut) return [debut];
  const dates: string[] = [];
  const curseur = depuisCle(debut);
  const dernier = depuisCle(fin);
  while (curseur <= dernier) {
    dates.push(cleDate(curseur));
    curseur.setDate(curseur.getDate() + 1);
  }
  return dates;
}
