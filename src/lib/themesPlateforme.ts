/**
 * Thèmes de la plateforme — le choix de l'ADMINISTRATEUR, pas de l'utilisateur.
 *
 * À ne pas confondre avec `ThemeContext`, qui gère les préférences PERSONNELLES
 * (clair/sombre, couleur de la barre latérale, disposition) : celles-là vivent
 * dans `localStorage` et dans les préférences du compte, chacun les siennes.
 *
 * Le thème ci-dessous est l'identité visuelle de l'église : une seule pour tout
 * le monde, posée depuis Configuration → Apparence (route déjà protégée par
 * `config_edit`). Il est rangé dans le magasin de configuration partagé sous
 * `apparence_theme`, via la convention `catégorie_clé` de `saveSettingsBulk` —
 * donc AUCUN changement d'API n'est nécessaire.
 *
 * Le basculement clair/sombre reste personnel et se superpose au thème : chaque
 * thème a sa déclinaison sombre (voir `index.css`). C'est pourquoi le thème
 * « Nuit » de la maquette n'existe pas ici — il ferait doublon avec ce
 * basculement, et deux mécanismes pour un même réglage se contredisent.
 */

/** Catégorie et clé dans le magasin de configuration → `apparence_theme`. */
export const CATEGORIE_THEME = 'apparence';
export const CLE_THEME = 'theme';

/**
 * Copie locale du dernier thème connu.
 *
 * `GET /config` exige une session : la page de connexion et le lien public de
 * disponibilité (`/dispo/:token`) ne peuvent pas le lire. Sans ce cache, elles
 * retomberaient sur le thème par défaut — l'église changerait d'apparence entre
 * sa page de connexion et son espace membre. Le cache est aussi ce qui évite le
 * clignotement au chargement : on peint avant même que la requête parte.
 */
export const CLE_CACHE_THEME = 'aef_theme_plateforme';

export interface ThemePlateforme {
  cle: string;
  nom: string;
  description: string;
  /** Trois couleurs d'aperçu pour la pastille : primaire, accent, fond. */
  apercu: [string, string, string];
  /** Familles Google Fonts du thème, chargées à la demande. */
  polices: string;
  /** Nommées pour l'écran de configuration — le CSS, lui, est dans `index.css`. */
  typographie: string;
}

const GF = 'https://fonts.googleapis.com/css2?display=swap&family=';

export const THEMES_PLATEFORME: ThemePlateforme[] = [
  {
    cle: 'sanctuaire',
    nom: 'Sanctuaire',
    description: 'Bleu nuit et or, titres en serif. Classique et posé — le plus proche de l\'identité actuelle.',
    apercu: ['#1B2A4A', '#8A6E14', '#F7F6F2'],
    polices: `${GF}Cormorant+Garamond:wght@600;700&family=Source+Sans+3:wght@400;500;600;700`,
    typographie: 'Cormorant Garamond · Source Sans 3',
  },
  {
    cle: 'aurore',
    nom: 'Aurore',
    description: 'Ivoire et terre cuite, formes arrondies. Chaleureux et accueillant.',
    apercu: ['#A8481F', '#7E5F26', '#FBF7F0'],
    polices: `${GF}Fraunces:opsz,wght@9..144,600;9..144,700&family=Work+Sans:wght@400;500;600;700`,
    typographie: 'Fraunces · Work Sans',
  },
  {
    cle: 'epure',
    nom: 'Épure',
    description: 'Presque monochrome, angles nets, un seul bleu franc. Sobre et très lisible.',
    apercu: ['#111315', '#1F4FD8', '#FFFFFF'],
    polices: `${GF}Space+Grotesk:wght@500;600;700&family=Work+Sans:wght@400;500;600;700`,
    typographie: 'Space Grotesk · Work Sans',
  },
  {
    cle: 'vitrail',
    nom: 'Vitrail',
    description: 'Violet profond et ambre, inspiré des vitraux. Plus affirmé.',
    apercu: ['#4A2F7A', '#8E5F12', '#F6F2F8'],
    polices: `${GF}Playfair+Display:wght@600;700&family=Manrope:wght@400;500;600;700`,
    typographie: 'Playfair Display · Manrope',
  },
];

/** Le thème retenu par l'AEF (décision du 19 septembre 2026). */
export const THEME_DEFAUT = 'sanctuaire';

/** Le thème nommé, ou celui par défaut — jamais `undefined`. */
export function trouverTheme(cle?: string | null): ThemePlateforme {
  return THEMES_PLATEFORME.find(t => t.cle === cle)
    ?? THEMES_PLATEFORME.find(t => t.cle === THEME_DEFAUT)!;
}

/**
 * Normalise une clé venue du serveur ou du cache.
 *
 * Une valeur inconnue — thème retiré du catalogue, clé saisie à la main dans la
 * table `aef_config`, cache d'une version précédente — ne doit pas laisser
 * l'application sans palette : `data-theme` porterait un nom que le CSS ignore,
 * et l'écran retomberait à moitié sur les jetons par défaut.
 */
export function themeValide(cle?: string | null): string {
  return trouverTheme(cle).cle;
}

/**
 * Le magasin de configuration renvoie des chaînes, parfois encodées en JSON
 * selon le chemin d'écriture (`saveSettingsBulk` fait un `JSON.stringify` sur
 * les valeurs non textuelles). On accepte les deux formes.
 */
export function lireValeurTheme(valeur?: string | null): string {
  if (!valeur) return THEME_DEFAUT;
  const brut = valeur.trim();
  try {
    const parse = JSON.parse(brut);
    return themeValide(typeof parse === 'string' ? parse : brut);
  } catch {
    return themeValide(brut);
  }
}

// ── Application au document ───────────────────────────────────────────────────

/** Identifiant du `<link>` des polices, réutilisé d'un thème à l'autre. */
const ID_LIEN_POLICES = 'polices-theme-plateforme';

/**
 * Pose le thème sur le document : l'attribut que le CSS lit, et le `<link>` des
 * polices.
 *
 * Les polices sont chargées À LA DEMANDE, pas toutes d'avance : sept familles
 * Google Fonts importées en permanence pour n'en afficher que deux, c'est trois
 * requêtes et plusieurs centaines de kilo-octets inutiles à chaque visite — sur
 * un téléphone, en 4G, avant le culte.
 */
export function appliquerThemePlateforme(cle?: string | null): string {
  const theme = trouverTheme(cle);
  if (typeof document === 'undefined') return theme.cle;

  document.documentElement.dataset.theme = theme.cle;

  let lien = document.getElementById(ID_LIEN_POLICES) as HTMLLinkElement | null;
  if (!lien) {
    lien = document.createElement('link');
    lien.id = ID_LIEN_POLICES;
    lien.rel = 'stylesheet';
    document.head.appendChild(lien);
  }
  if (lien.href !== theme.polices) lien.href = theme.polices;

  return theme.cle;
}

/** Thème à peindre avant toute requête : le dernier connu, sinon le défaut. */
export function themeInitial(): string {
  try {
    return themeValide(localStorage.getItem(CLE_CACHE_THEME));
  } catch {
    // localStorage indisponible (navigation privée, stockage bloqué).
    return THEME_DEFAUT;
  }
}

/** Mémorise le thème pour le prochain démarrage — y compris hors session. */
export function memoriserTheme(cle: string): void {
  try {
    localStorage.setItem(CLE_CACHE_THEME, themeValide(cle));
  } catch {
    // Sans cache, on retombera sur le défaut : dégradation acceptable.
  }
}
