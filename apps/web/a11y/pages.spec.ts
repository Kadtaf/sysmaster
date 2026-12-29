import { expect, test, type BrowserContext } from '@playwright/test';
import { apiGet, auditPage, DEMO_ORGANIZATION, expectNoViolations, signedInAs } from './helpers';

type Slug = { slug: string };

/** Pages dont l'adresse dépend du contenu de démo : on prend les premières entrées servies par l'API. */
async function contentPages() {
  const [paths, labs, commands, certifications, threads] = await Promise.all([
    apiGet<Slug[]>('/learning/paths'),
    apiGet<Slug[]>('/labs'),
    apiGet<Slug[]>('/kb/commands'),
    apiGet<{ code: string }[]>('/certifications'),
    apiGet<{ items: { id: string }[] }>('/community/threads'),
  ]);
  const path = await apiGet<{ courses: Slug[] }>(`/learning/paths/${paths[0].slug}`);
  const course = await apiGet<{ modules: { lessons: Slug[] }[] }>(`/learning/courses/${path.courses[0].slug}`);
  const pages = [
    `/parcours/${paths[0].slug}`,
    `/cours/${path.courses[0].slug}`,
    `/cours/${path.courses[0].slug}/${course.modules[0].lessons[0].slug}`,
    `/labs/${labs[0].slug}`,
    `/commandes/${commands[0].slug}`,
    `/certifications/${certifications[0].code}`,
  ];
  if (threads.items[0]) pages.push(`/communaute/${threads.items[0].id}`);
  return pages;
}

const PUBLIC = [
  '/',
  '/parcours',
  '/labs',
  '/commandes',
  '/certifications',
  '/communaute',
  '/classement',
  '/diagnostic',
  '/tarifs',
  '/organisation/acheter',
  '/confidentialite',
  '/positionnement',
  '/connexion',
  '/notifications/desabonnement?token=jeton-de-test',
  '/organisation/invitation?token=jeton-de-test-inconnu-0000000000',
  '/invitation/INCONNU2',
  '/marketplace',
  // Cours vendu de démonstration (db/seeds/016) : aperçu, leçon réservée.
  '/cours/scripts-bash-production',
  '/cours/scripts-bash-production/idempotence',
  // Lab vendu de démonstration (même graine) : énoncé public, encadré d'achat à la place de la machine.
  '/labs/linux-identifiants-sauvegarde',
  // Pack d'exercices vendu (même graine) : première question en aperçu.
  '/quiz/exercices-bash-production',
];

test.describe('visiteur', () => {
  for (const url of PUBLIC) test(url, async ({ page }) => auditPage(page, url));

  // Numéro inconnu : la page « introuvable » doit être accessible elle aussi.
  test('/passeport (introuvable ou désactivé)', async ({ page }) => auditPage(page, '/passeport/inconnu', 404));
  test('/verify (certificat introuvable)', async ({ page }) => auditPage(page, '/verify/SM-INCONNU', 404));

  test('pages de contenu', async ({ page }) => {
    for (const url of await contentPages()) await auditPage(page, url);
  });
});

// Interface en anglais : la langue choisie (cookie) change `lang` et les textes, et reste accessible.
test.describe('visiteur, interface en anglais', () => {
  test.beforeEach(async ({ context, baseURL }) => {
    await context.addCookies([{ name: 'sysmaster_locale', value: 'en', url: baseURL! }]);
  });
  for (const url of ['/', '/tarifs', '/connexion', '/diagnostic', '/parcours', '/commandes', '/classement', '/confidentialite', '/notifications/desabonnement?token=jeton-de-test', '/labs', '/certifications', '/communaute', '/communaute/groupes', '/communaute/mentorat', '/marketplace']) test(url, async ({ page }) => auditPage(page, url));

  test('la langue suit le cookie, puis le sélecteur', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Learn IT by understanding every step.');
    await page.getByLabel('Choose the interface language').selectOption('fr');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Apprendre l’informatique en comprenant chaque geste.');
    await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
  });
});

test('sans cookie, la langue du navigateur est suivie', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL, locale: 'en-US' });
  const page = await context.newPage();
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await context.close();
});

test.describe('apprenant connecté, interface en anglais', () => {
  signedInAs('alice');
  test.beforeEach(async ({ context, baseURL }) => {
    await context.addCookies([{ name: 'sysmaster_locale', value: 'en', url: baseURL! }]);
  });
  for (const url of ['/compte', '/mes-certifications', '/abonnement', '/notifications', '/assistant', '/positionnement', '/labs/linux-identifiants-sauvegarde', '/quiz/exercices-bash-production', '/communaute/nouveau', '/vendre', '/organisation', `/organisation/${DEMO_ORGANIZATION}`, '/organisation/acheter']) test(url, async ({ page }) => auditPage(page, url));
});

test.describe('apprenant connecté', () => {
  signedInAs('alice');

  for (const url of [
    '/tableau-de-bord',
    '/compte',
    '/mes-certifications',
    '/abonnement',
    '/notifications',
    '/positionnement',
    '/assistant',
    '/diagnostic/historique',
    '/communaute/nouveau',
    '/communaute/groupes',
    '/communaute/mentorat',
    '/organisation',
    `/organisation/${DEMO_ORGANIZATION}`,
    '/vendre',
    '/cours/scripts-bash-production',
    '/labs/linux-identifiants-sauvegarde',
    '/quiz/exercices-bash-production',
  ]) {
    test(url, async ({ page }) => auditPage(page, url));
  }

  test('affiliation : adhésion puis lien, soldes et coordonnées de versement', async ({ page }) => {
    await page.goto('/affiliation', { waitUntil: 'networkidle' });
    const join = page.getByRole('button', { name: 'Rejoindre le programme' });
    if (await join.isVisible()) {
      await expectNoViolations(page, 'affiliation : règles');
      await page.getByRole('checkbox').check();
      await join.click();
    }
    await expect(page.getByLabel('Lien d’invitation')).toHaveValue(/\/invitation\/[A-Z0-9]{8}$/);
    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme });
      await expectNoViolations(page, `affiliation : membre [${colorScheme}]`);
    }
  });

  test('pages de contenu', async ({ page }) => {
    for (const url of await contentPages()) await auditPage(page, url);
  });

  test('quiz corrigé', async ({ page }) => {
    // Quiz du jeu de démo (db/seeds/001_demo.sql) : l'API n'expose pas de liste des quiz.
    await page.goto('/quiz/quiz-reparation-systeme', { waitUntil: 'networkidle' });
    await expectNoViolations(page, 'quiz avant correction');
    // Une réponse par question, puis la correction : couleurs juste / faux et explications.
    for (const group of await page.locator('ol > li').all()) await group.locator('input').first().check();
    await page.getByRole('button', { name: 'Corriger' }).click();
    await expect(page.getByRole('status')).toBeVisible();
    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme });
      await expectNoViolations(page, `quiz corrigé [${colorScheme}]`);
    }
  });

  test('exercices corrigés (remettre dans l’ordre, écrire la commande)', async ({ page }) => {
    await page.goto('/quiz/exercices-disque-plein', { waitUntil: 'networkidle' });
    await expectNoViolations(page, 'exercices avant correction');
    await page.getByRole('button', { name: /^Descendre/ }).first().click();
    await page.getByRole('textbox', { name: /Votre commande/ }).fill('df -h');
    await page.getByRole('button', { name: 'Corriger' }).click();
    await expect(page.getByRole('status')).toBeVisible();
    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme });
      await expectNoViolations(page, `exercices corrigés [${colorScheme}]`);
    }
  });

  test('test de positionnement rendu', async ({ page }) => {
    await page.goto('/positionnement', { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: 'Commencer le test' }).click();
    await expect(page.getByRole('heading', { level: 2, name: /questions/ })).toBeFocused();
    await expectNoViolations(page, 'positionnement : questions');
    for (const group of await page.locator('ol > li').all()) await group.locator('input').first().check();
    await page.getByRole('button', { name: 'Voir mon niveau' }).click();
    await expect(page.locator('#placement-result')).toBeFocused();
    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme });
      await expectNoViolations(page, `positionnement : résultat [${colorScheme}]`);
    }
  });
});

test.describe('mentor, auteur et relecteur', () => {
  signedInAs('mentor');

  for (const url of ['/vendre', '/editorial', '/editorial/competences', '/editorial/calibration', '/communaute/moderation', '/communaute/mentorat', `/organisation/${DEMO_ORGANIZATION}`]) {
    test(url, async ({ page }) => auditPage(page, url));
  }
});

test.describe('administrateur', () => {
  signedInAs('admin');
  test('/admin/organisations', async ({ page }) => auditPage(page, '/admin/organisations'));
  test('/admin/codes-promo', async ({ page }) => auditPage(page, '/admin/codes-promo'));
  test('/admin/offres', async ({ page }) => auditPage(page, '/admin/offres'));
  test('/admin/affiliation', async ({ page }) => auditPage(page, '/admin/affiliation'));
  test('/admin/marketplace', async ({ page }) => auditPage(page, '/admin/marketplace'));
  test('/admin/certifications', async ({ page }) => auditPage(page, '/admin/certifications'));
  test('/admin/certifications/LINUX-ADMIN', async ({ page }) => auditPage(page, '/admin/certifications/LINUX-ADMIN'));
  test('/admin/journal', async ({ page }) => auditPage(page, '/admin/journal'));
});

test.describe('équipe, interface en anglais', () => {
  const english = async (context: BrowserContext, baseURL: string | undefined) =>
    context.addCookies([{ name: 'sysmaster_locale', value: 'en', url: baseURL! }]);

  test.describe('rédaction', () => {
    signedInAs('mentor');
    test.beforeEach(async ({ context, baseURL }) => english(context, baseURL));
    for (const [url, title] of [['/editorial', 'Editorial'], ['/editorial/competences', 'Skill graph'], ['/editorial/calibration', 'Diagnostic calibration']]) {
      test(url, async ({ page }) => {
        await auditPage(page, url);
        await expect(page.getByRole('heading', { level: 1 })).toHaveText(title);
      });
    }
  });

  test.describe('administration', () => {
    signedInAs('admin');
    test.beforeEach(async ({ context, baseURL }) => english(context, baseURL));
    for (const [url, title] of [
      ['/admin/organisations', 'Organisation licences'], ['/admin/codes-promo', 'Promo codes'], ['/admin/offres', 'Plan limits'],
      ['/admin/affiliation', 'Affiliation'], ['/admin/marketplace', 'Marketplace'],
      ['/admin/certifications', 'Certifications and certificates'], ['/admin/certifications/LINUX-ADMIN', 'Framework: Linux Administrator'], ['/admin/journal', 'Audit log'],
    ]) {
      test(url, async ({ page }) => {
        await auditPage(page, url);
        await expect(page.getByRole('heading', { level: 1 })).toHaveText(title);
      });
    }
  });
});
