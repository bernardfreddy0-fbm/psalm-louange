import { expect, test, type Page } from '@playwright/test';
import { setupAuthenticatedPage } from './fixtures/mockApi';

/**
 * Le mode sombre doit assombrir les SURFACES, sous chacun des quatre thèmes.
 *
 * Défaut corrigé : chaque thème pose ses neutres clairs sur `:root[data-theme="x"]`,
 * qui pèse (0,2,0) — `:root` est une pseudo-classe. Le bloc `.dark` (0,1,0) qui
 * porte les neutres sombres perdait donc toujours : en mode sombre, le fond et les
 * cartes restaient clairs, les textes passaient clairs, et « Dans 6 jours » ou
 * l'alerte des services sans réponse devenaient illisibles.
 *
 * Le témoin (mode clair) vérifie que la mesure distingue bien les deux modes.
 */

const THEMES = ['sanctuaire', 'aurore', 'epure', 'vitrail'] as const;

/** Luminance relative WCAG d'une couleur CSS calculée (`rgb(…)`), entre 0 et 1. */
function luminance(css: string): number {
  const [r, g, b] = (css.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number).map(v => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Couleur de fond calculée d'un jeton, résolue par le navigateur. */
async function couleurDuJeton(page: Page, jeton: string): Promise<string> {
  return page.evaluate(nom => {
    const sonde = document.createElement('div');
    sonde.style.backgroundColor = `var(${nom})`;
    document.body.appendChild(sonde);
    const c = getComputedStyle(sonde).backgroundColor;
    sonde.remove();
    return c;
  }, jeton);
}

async function ouvrir(page: Page, theme: string, mode: 'light' | 'dark') {
  await page.addInitScript(([t, m]) => {
    localStorage.setItem('aef_theme_plateforme', t);
    localStorage.setItem('aef_theme_prefs', JSON.stringify({ mode: m, sidebarColor: null, navLayout: 'expanded' }));
  }, [theme, mode]);
  await setupAuthenticatedPage(page, { 'GET /planning/my': [], 'GET /absences/me': [] });
  await page.goto('/mon-planning');
  await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
}

for (const theme of THEMES) {
  test(`${theme} — en mode sombre, le fond et les cartes sont sombres et le texte clair`, async ({ page }) => {
    await ouvrir(page, theme, 'dark');
    await expect(page.locator('html')).toHaveClass(/\bdark\b/);
    for (const jeton of ['--color-background', '--color-card', '--color-muted']) {
      expect(luminance(await couleurDuJeton(page, jeton)), `${jeton} en sombre`).toBeLessThan(0.05);
    }
    expect(luminance(await couleurDuJeton(page, '--color-foreground')), 'texte en sombre').toBeGreaterThan(0.7);
    // Le texte posé sur l'accent doit rester lisible : l'accent sombre est clair.
    const accent = luminance(await couleurDuJeton(page, '--color-accent'));
    const surAccent = luminance(await couleurDuJeton(page, '--color-accent-foreground'));
    const contraste = (Math.max(accent, surAccent) + 0.05) / (Math.min(accent, surAccent) + 0.05);
    expect(contraste, 'texte sur l\'accent en sombre').toBeGreaterThanOrEqual(4.5);
  });

  test(`${theme} — témoin : en mode clair, le fond est clair`, async ({ page }) => {
    await ouvrir(page, theme, 'light');
    expect(luminance(await couleurDuJeton(page, '--color-background'))).toBeGreaterThan(0.8);
    expect(luminance(await couleurDuJeton(page, '--color-foreground'))).toBeLessThan(0.05);
  });
}
