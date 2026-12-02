import { expect, test } from '@playwright/test';
import { expectNoViolations, stateFile } from './helpers';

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

test.describe('lecture par l’IA (connecté)', () => {
  test.use({ storageState: stateFile('alice') });

  /**
   * Le service IA ne tourne pas dans cet audit : la réponse de l'API est simulée. On vérifie ce que le
   * navigateur envoie (image réduite à 1568 px, réencodée en PNG, donc sans métadonnées) et le parcours.
   */
  test('la capture n’est envoyée qu’à la demande, réduite, et la lecture rejoint le journal', async ({ browser, page }) => {
    const shot = await browser.newPage({ viewport: { width: 2400, height: 300 } });
    await shot.setContent('<div style="font:28px Arial;padding:24px;background:#fff;color:#000">Erreur 0x80070005 : accès refusé.</div>');
    const png = await shot.screenshot();
    await shot.close();

    const uploads: { type: string; body: Buffer }[] = [];
    await page.route('**/diagnostic/screenshot', async (route) => {
      uploads.push({ type: route.request().headers()['content-type'] ?? '', body: route.request().postDataBuffer() ?? Buffer.alloc(0) });
      await route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({
          visibleText: 'Erreur 0x80070005 : accès refusé.',
          description: 'Boîte de dialogue d’erreur Windows.',
          isScreenshot: true,
          masked: {},
          remainingToday: 7,
        }),
      });
    });
    await page.goto('/diagnostic', { waitUntil: 'networkidle' });
    await page.getByLabel("Lire une capture d'écran").setInputFiles({ name: 'capture.png', mimeType: 'image/png', buffer: png });
    await expect(page.getByRole('status').filter({ hasText: 'Texte ajouté' })).toBeVisible({ timeout: 30_000 });
    expect(uploads).toEqual([]); // lecture locale : rien n'est parti

    const ask = page.getByRole('button', { name: "Faire lire la capture par l'IA" });
    await expect(ask).toHaveAccessibleDescription(/Anthropic/);
    await expectNoViolations(page, '/diagnostic avec la proposition de lecture par l’IA');
    await ask.click();
    await expect(page.getByRole('status')).toContainText('Il vous reste 7 demande(s)');
    await expect(page.locator('#evidence')).toHaveValue(/--- Capture lue par l’IA ---\nBoîte de dialogue d’erreur Windows\.\nErreur 0x80070005/);
    await expect(ask).toBeHidden(); // une seule lecture par l'IA pour une même image

    expect(uploads).toHaveLength(1);
    expect(uploads[0].type).toMatch(/^multipart\/form-data/);
    const body = uploads[0].body;
    const at = body.indexOf(Buffer.from([0x89, 0x50, 0x4e, 0x47]));
    expect(at).toBeGreaterThan(0);
    // En-tête IHDR du PNG : largeur puis hauteur, sur 4 octets chacune.
    expect([body.readUInt32BE(at + 16), body.readUInt32BE(at + 20)]).toEqual([1568, 196]);
    expect(body.toString('latin1')).toContain('name="platform"');
  });
});
