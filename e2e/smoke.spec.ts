import { test, expect } from '@playwright/test';
import { HOTES_ASSETS } from './fixtures/hermetic';

test.describe('App smoke', () => {
  test('boots without JS/CSS failures', async ({ page }) => {
    const failedRequests: string[] = [];
    const consoleErrors: string[] = [];

    // Les polices Google ne sont pas un appel de données : l'app rend avec ses
    // polices de repli, et le harnais authentifié les comptabilise déjà à part
    // (`fixtures/hermetic.ts`). Ici elles étaient comptées comme des échecs :
    // le test passait donc en CI, où le réseau est ouvert, et échouait dans
    // tout environnement sans egress — un agent cloud, une image hermétique.
    // Seuls ces hôtes-là sont tolérés ; tout autre échec fait toujours rougir.
    const estPolice = (url: string) => HOTES_ASSETS.some((hote) => url.includes(hote));

    page.on('requestfailed', (req) => {
      if (estPolice(req.url())) return;
      failedRequests.push(`${req.failure()?.errorText} — ${req.url()}`);
    });

    page.on('response', (res) => {
      const url = res.url();
      // flag 4xx/5xx on JS/CSS chunks
      if ((url.endsWith('.js') || url.endsWith('.css')) && res.status() >= 400) {
        failedRequests.push(`HTTP ${res.status()} — ${url}`);
      }
    });

    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });

    await page.goto('/');
    // Wait for any pending network activity to settle
    await page.waitForLoadState('networkidle');

    // The app should render something (login page or dashboard)
    const bodyText = await page.locator('body').innerText();
    expect(bodyText.length).toBeGreaterThan(10);

    // A key element of the login page should be visible when unauthenticated
    await expect(page.locator('h1', { hasText: 'Église AEF' })).toBeVisible();

    expect(failedRequests, `Failed requests: ${failedRequests.join(', ')}`).toHaveLength(0);

    // Filter out known non-fatal console noise (Supabase / React DevTools / etc.)
    //
    // Les échecs réseau y arrivent SANS url — impossible d'y distinguer une
    // police d'un appel de données. Ce n'est pas une perte de couverture : un
    // vrai appel de données qui échoue déclenche aussi `requestfailed`, filtré
    // par hôte plus haut, et fait rougir le test là. C'est cette assertion-ci
    // qui est la moins sensible des deux, pas l'inverse.
    const fatalErrors = consoleErrors.filter(
      (msg) =>
        !msg.includes('Download the React DevTools') &&
        !msg.includes('supabase') &&
        !msg.includes('Failed to load resource: net::ERR_INTERNET_DISCONNECTED') &&
        !msg.includes('Failed to load resource: net::ERR_CONNECTION_RESET') &&
        // Un agent cloud passe par un proxy HTTPS dont l'autorité n'est pas
        // celle du navigateur : les polices y échouent sous CE code-ci, et non
        // sous les deux précédents. Le cas manquait à la liste alors que le
        // commentaire ci-dessus le visait explicitement.
        !msg.includes('Failed to load resource: net::ERR_CERT_AUTHORITY_INVALID'),
    );
    expect(fatalErrors, `Console errors: ${fatalErrors.join('\n')}`).toHaveLength(0);
  });

  test('/video route renders without white screen', async ({ page }) => {
    await page.goto('/video');
    await page.waitForLoadState('networkidle');

    // SPA: should redirect to login or show the video page — either way, body has content
    const bodyText = await page.locator('body').innerText();
    expect(bodyText.length).toBeGreaterThan(10);

    // No JavaScript error should produce a blank page
    const bodyInnerHTML = await page.locator('body').innerHTML();
    expect(bodyInnerHTML).not.toContain('root"></div>');
  });
});
