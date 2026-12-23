import 'reflect-metadata';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Pool } from 'pg';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/bootstrap';
import type { CourseTranslationContent } from '../src/modules/learning/domain/translation';

/**
 * Cours, leçons et parcours traduits (seed 020) : chaque traduction suit son cours français
 * (mêmes modules, mêmes leçons, mêmes liens, même nombre de blocs de code et d'intertitres),
 * et l'API sert la version anglaise selon Accept-Language.
 */
const describeDb = process.env.DATABASE_URL ? describe : describe.skip;

interface FrLesson { slug: string; title: string; objectives: string[]; contentMd: string }
interface Row { slug: string; content: CourseTranslationContent; modules: { title: string; lessons: FrLesson[] }[] }

/** Le texte hors code : c'est là qu'une phrase oubliée en français se verrait. */
const prose = (md: string) => md.replace(/```[\s\S]*?```/g, '').replace(/`[^`]*`/g, '');
const count = (md: string, re: RegExp) => (md.match(re) ?? []).length;
const links = (md: string) => (md.match(/\]\((\/[^)]*)\)/g) ?? []).sort();
const FRENCH = /\b(les|des|une|est|pour|avec|dans|qui|sur|pas)\b/i;

describeDb('Cours en anglais (e2e, PostgreSQL)', () => {
  let app: INestApplication;
  let pool: Pool;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = configureApp(moduleRef.createNestApplication());
    await app.init();
    pool = new Pool({ connectionString: process.env.DATABASE_URL });
  });
  afterAll(async () => {
    await pool?.end();
    await app?.close();
  });

  it('chaque traduction suit son cours : modules, leçons, objectifs, liens, code et intertitres', async () => {
    const { rows } = await pool.query<Row>(`
      SELECT co.slug, t.content,
             (SELECT jsonb_agg(jsonb_build_object('title', m.title, 'lessons',
                       coalesce((SELECT jsonb_agg(jsonb_build_object('slug', l.slug, 'title', l.title, 'objectives', l.objectives,
                                                                     'contentMd', coalesce(l.content_md, '')) ORDER BY l.position)
                                   FROM learning.lessons l WHERE l.module_id = m.id), '[]')) ORDER BY m.position)
                FROM learning.modules m WHERE m.course_id = co.id) AS modules
        FROM learning.course_translations t JOIN learning.courses co ON co.id = t.course_id
       WHERE t.locale = 'en' AND co.status = 'published'`);
    expect(rows.length).toBeGreaterThan(0);

    const issues: string[] = [];
    for (const { slug, content: t, modules } of rows) {
      if (t.modules?.length !== modules.length) issues.push(`${slug} : ${t.modules?.length ?? 0} modules au lieu de ${modules.length}`);
      const fr = modules.flatMap((m) => m.lessons);
      const en = t.lessons ?? {};
      const missing = fr.filter((l) => !en[l.slug]).map((l) => l.slug);
      const extra = Object.keys(en).filter((s) => !fr.some((l) => l.slug === s));
      if (missing.length || extra.length) issues.push(`${slug} : leçons manquantes ${missing.join(', ')} ; en trop ${extra.join(', ')}`);
      for (const l of fr) {
        const tl = en[l.slug];
        if (!tl) continue;
        const where = `${slug}/${l.slug}`;
        if (!tl.title || !tl.contentMd) issues.push(`${where} : titre ou contenu manquant`);
        if ((tl.objectives?.length ?? 0) !== l.objectives.length) issues.push(`${where} : ${tl.objectives?.length ?? 0} objectifs au lieu de ${l.objectives.length}`);
        const md = tl.contentMd ?? '';
        if (count(md, /```/g) !== count(l.contentMd, /```/g)) issues.push(`${where} : blocs de code différents`);
        if (count(md, /^#{2,3} /gm) !== count(l.contentMd, /^#{2,3} /gm)) issues.push(`${where} : intertitres différents`);
        if (links(md).join() !== links(l.contentMd).join()) issues.push(`${where} : liens différents`);
        if (FRENCH.test(prose(md)) || FRENCH.test([tl.title, ...(tl.objectives ?? [])].join(' '))) issues.push(`${where} : texte resté en français`);
      }
      if (FRENCH.test([t.title, t.summary, ...(t.modules ?? [])].join(' '))) issues.push(`${slug} : titre, résumé ou module resté en français`);
    }
    expect(issues).toEqual([]);
  });

  it('chaque cours et chaque parcours publiés ont leur traduction anglaise', async () => {
    const { rows } = await pool.query<{ slug: string }>(`
      SELECT co.slug FROM learning.courses co
       WHERE co.status = 'published' AND NOT EXISTS (SELECT 1 FROM learning.course_translations t WHERE t.course_id = co.id AND t.locale = 'en')
      UNION ALL
      SELECT p.slug FROM learning.learning_paths p
       WHERE p.status = 'published' AND NOT EXISTS (SELECT 1 FROM learning.path_translations t WHERE t.path_id = p.id AND t.locale = 'en')
      ORDER BY 1`);
    expect(rows.map((r) => r.slug)).toEqual([]);
  });

  it('sert parcours, cours et leçon en anglais ; identifiants, types et durées inchangés', async () => {
    const get = (url: string, lang: string) => request(app.getHttpServer()).get(`/api/v1${url}`).set('Accept-Language', lang).expect(200);

    const paths = (await get('/learning/paths', 'en')).body as { slug: string; title: string; contentLocale: string }[];
    expect(paths.find((p) => p.slug === 'administrateur-linux')).toMatchObject({ title: 'Become a Linux administrator', contentLocale: 'en' });
    const path = (await get('/learning/paths/administrateur-linux', 'en')).body;
    expect(path).toMatchObject({ contentLocale: 'en', translation: { locale: 'en', reviewed: false, outdated: false } });
    expect(path.courses.find((c: { slug: string }) => c.slug === 'linux-systemd')).toMatchObject({ title: 'Linux: services and systemd', contentLocale: 'en' });

    const fr = (await get('/learning/courses/linux-ligne-de-commande', 'fr')).body;
    const en = (await get('/learning/courses/linux-ligne-de-commande', 'en-US,en;q=0.9')).body;
    expect(fr).toMatchObject({ contentLocale: 'fr', translation: null, title: 'Linux : la ligne de commande sans danger' });
    expect(en).toMatchObject({ contentLocale: 'en', translation: { reviewed: false, outdated: false }, title: 'Linux: the command line, safely' });
    const shape = (c: { modules: { lessons: { id: string; slug: string; type: string; estMinutes: number }[] }[] }) =>
      c.modules.flatMap((m) => m.lessons.map(({ id, slug, type, estMinutes }) => ({ id, slug, type, estMinutes })));
    expect(shape(en)).toEqual(shape(fr));
    expect(en.modules[0].title).toBe('Find your way around');

    const lesson = (await get('/learning/courses/linux-ligne-de-commande/lessons/arborescence', 'en')).body;
    expect(lesson).toMatchObject({ contentLocale: 'en', courseTitle: 'Linux: the command line, safely', moduleTitle: 'Find your way around', title: 'The Linux file tree: what lives where' });
    expect(lesson.contentMd).toMatch(/^## Why it matters/);
    expect(lesson.next).toMatchObject({ slug: 'lire-les-droits', title: 'Read and fix permissions' });
    const lessonFr = (await get('/learning/courses/linux-ligne-de-commande/lessons/arborescence', 'fr')).body;
    expect(lessonFr.contentMd).toMatch(/^## Pourquoi c'est important/);
  });

  it('signale une traduction à reprendre quand le cours français change', async () => {
    const lessonQ = `UPDATE learning.lessons l SET content_md = $1 FROM learning.modules m, learning.courses co
                      WHERE l.module_id = m.id AND m.course_id = co.id AND co.slug = 'linux-stockage' AND l.slug = 'disque-plein-methode'
                      RETURNING (SELECT content_md FROM learning.lessons WHERE id = l.id)`;
    const { rows } = await pool.query<{ content_md: string }>(
      `SELECT l.content_md FROM learning.lessons l JOIN learning.modules m ON m.id = l.module_id JOIN learning.courses co ON co.id = m.course_id
        WHERE co.slug = 'linux-stockage' AND l.slug = 'disque-plein-methode'`);
    const original = rows[0].content_md;
    try {
      await pool.query(lessonQ, [`${original}\n\nAjout de la version française.`]);
      const en = (await request(app.getHttpServer()).get('/api/v1/learning/courses/linux-stockage').set('Accept-Language', 'en').expect(200)).body;
      expect(en.translation).toMatchObject({ outdated: true });
      expect(en.title).toBe('Linux: full disk and storage');
    } finally {
      await pool.query(lessonQ, [original]);
    }
  });
});
