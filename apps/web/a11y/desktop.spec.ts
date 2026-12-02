import { expect, test } from '@playwright/test';
import { expectNoViolations } from './helpers';

/**
 * Lecture de l'état de la machine (application de bureau, apps/desktop). Dans un navigateur, le
 * bouton n'apparaît pas. Dans l'application, la page reçoit le rapport déjà masqué par l'application
 * (simulé ici) ; on vérifie le second masquage, le choix des parties et qu'aucune requête ne part.
 */
test('hors de l’application de bureau, pas de lecture de la machine', async ({ page }) => {
  await page.goto('/diagnostic', { waitUntil: 'networkidle' });
  await expect(page.getByRole('button', { name: "Lire l'état de cette machine" })).toHaveCount(0);
});

test('dans l’application : rapport relu, parties choisies, masquage, rien d’envoyé', async ({ page }) => {
  await page.addInitScript(() => {
    const report = {
      platform: 'windows',
      masked: { user: 1, host: 2, mac: 1 },
      sections: [
        { id: 'system_events', title: 'Journal Système : erreurs des dernières 24 h', command: 'PowerShell : Get-WinEvent …', ok: true,
          output: '2026-12-02T08:00:00 | Event ID 41 | Microsoft-Windows-Kernel-Power | Le système a redémarré sans arrêt correct. Contact admin@example.com' },
        { id: 'network', title: 'Réseau', command: 'PowerShell : Get-NetIPConfiguration …', ok: true, output: 'Wi-Fi | IPv4 192.168.1.20 | passerelle 192.168.1.1' },
        { id: 'disk_health', title: 'État des disques', command: 'PowerShell : Get-PhysicalDisk …', ok: false, output: '[délai de 25 s dépassé]' },
      ],
    };
    (window as unknown as { __TAURI_INTERNALS__: unknown }).__TAURI_INTERNALS__ = {
      invoke: async (cmd: string) => (cmd === 'collect_report' ? report : null),
    };
  });
  const sent: string[] = [];
  page.on('request', (r) => {
    if (r.method() !== 'GET' && !r.url().includes('/api/auth/')) sent.push(`${r.method()} ${r.url()}`);
  });
  await page.goto('/diagnostic', { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: "Lire l'état de cette machine" }).click();

  await expect(page.getByText('Masqué : nom de compte, nom de la machine, adresses MAC (1), 1 e-mail.')).toBeVisible();
  // Une lecture incomplète est décochée d'office ; la personne retire aussi le réseau.
  await expect(page.getByRole('checkbox', { name: /État des disques/ })).not.toBeChecked();
  await page.getByRole('checkbox', { name: /Réseau/ }).uncheck();
  await expectNoViolations(page, '/diagnostic avec le rapport de la machine');
  await page.getByRole('button', { name: 'Ajouter au journal' }).click();

  const evidence = await page.locator('#evidence').inputValue();
  expect(evidence).toContain('Event ID 41');
  expect(evidence).toContain('[e-mail masqué]');
  expect(evidence).not.toContain('admin@example.com');
  expect(evidence).not.toContain('192.168.1.20');
  expect(evidence).not.toContain('délai');
  await expect(page.getByRole('status').filter({ hasText: '1 partie(s) ajoutée(s)' })).toBeVisible();
  expect(sent).toEqual([]);
});
