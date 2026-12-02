import { expect, test } from '@playwright/test';
import { expectNoViolations } from './helpers';

/**
 * Lecture d'une capture d'écran dans le diagnostic (docs/03 §2.4) : le texte est lu dans le navigateur,
 * masqué, puis ajouté au journal. On vérifie aussi que l'image ne part nulle part, et que la page reste
 * accessible une fois le résultat affiché.
 */
test('le texte d’une capture est lu dans le navigateur, masqué, sans envoi de l’image', async ({ browser, page }) => {
  const shot = await browser.newPage({ viewport: { width: 640, height: 200 } });
  await shot.setContent(`<div style="font:20px Arial;padding:24px;background:#fff;color:#000">
    <b>Windows ne peut pas démarrer le service</b><br>Erreur 1053 : le service n'a pas répondu à temps.<br>
    Contact : jean.dupont@example.com</div>`);
  const png = await shot.screenshot();
  await shot.close();

  const sent: string[] = [];
  page.on('request', (r) => {
    // NextAuth journalise ses propres erreurs de session : sans rapport avec la capture.
    if (r.method() !== 'GET' && !r.url().includes('/api/auth/')) sent.push(`${r.method()} ${r.url()}`);
  });
  await page.goto('/diagnostic', { waitUntil: 'networkidle' });
  await page.getByLabel("Lire une capture d'écran").setInputFiles({ name: 'capture.png', mimeType: 'image/png', buffer: png });

  await expect(page.getByRole('status').filter({ hasText: 'Texte ajouté' })).toContainText('Masqué : 1 e-mail', { timeout: 30_000 });
  const evidence = await page.locator('#evidence').inputValue();
  expect(evidence).toContain('Erreur 1053');
  expect(evidence).toContain('[e-mail masqué]');
  expect(evidence).not.toContain('jean.dupont');
  // Aucune requête autre qu'une lecture : l'image n'a pas été envoyée.
  expect(sent).toEqual([]);

  await expectNoViolations(page, '/diagnostic après lecture d’une capture');
});

test('un fichier qui n’est pas une image est refusé avec une explication', async ({ page }) => {
  await page.goto('/diagnostic', { waitUntil: 'networkidle' });
  await page.getByLabel("Lire une capture d'écran").setInputFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('bonjour') });
  await expect(page.getByRole('alert').filter({ hasText: 'Format non pris en charge' })).toBeVisible();
});
