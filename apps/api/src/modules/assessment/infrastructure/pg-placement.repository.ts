import { Injectable } from '@nestjs/common';
import type { Difficulty, PlacementSessionDto, PlacementTopicDto, Platform } from '@sysmaster/contracts';
import { Database } from '../../../shared/database.module';
import type { PlacementCatalog, PlacementTest } from '../application/placement-ports';
import { PlacementRepository } from '../application/placement-ports';
import type { LevelScore } from '../domain/placement';
import type { KeyedQuestion } from '../domain/scoring';
import { NOT_PRACTICE_ONLY, NOT_SOLD } from './bank.sql';

/** Questions utilisables : relues, à choix (comme les examens), hors packs d'exercices vendus. */
const BANK = `x.reviewed AND x.type IN ('single', 'multiple') AND ${NOT_SOLD} AND ${NOT_PRACTICE_ONLY}`;
const DIFFICULTY_ORDER = `array_position(ARRAY['beginner','intermediate','advanced','expert']::platform.difficulty[], x.difficulty)`;

function toTest(r: Record<string, any>): PlacementTest {
  return {
    id: r.id, userId: r.user_id, platform: r.platform, questionIds: r.question_ids, expiresAt: r.expires_at,
    submittedAt: r.submitted_at, level: r.level, byLevel: r.by_level ?? [],
  };
}

@Injectable()
export class PgPlacementRepository extends PlacementRepository {
  constructor(private readonly db: Database) {
    super();
  }

  async topics(): Promise<PlacementTopicDto[]> {
    const { rows } = await this.db.query<{ platform: Platform; n: number }>(
      `SELECT x.platform, count(*)::int AS n FROM assessment.questions x WHERE ${BANK}
        GROUP BY x.platform HAVING count(DISTINCT x.difficulty) >= 2 AND count(*) >= 4 ORDER BY count(*) DESC`,
    );
    return rows.map((r) => ({ platform: r.platform, questionCount: r.n }));
  }

  async start(userId: string, platform: Platform, perLevel: number, timeLimitS: number): Promise<PlacementTest | null> {
    return this.db.transaction(async (tx) => {
      await tx.query(`DELETE FROM assessment.placement_tests WHERE user_id = $1 AND submitted_at IS NULL`, [userId]);
      const { rows } = await tx.query<Record<string, any>>(
        `INSERT INTO assessment.placement_tests (user_id, platform, question_ids, expires_at)
         SELECT $1, $2, ARRAY(
                  SELECT id FROM (
                    SELECT x.id, ${DIFFICULTY_ORDER} AS d, row_number() OVER (PARTITION BY x.difficulty ORDER BY random()) AS n
                      FROM assessment.questions x WHERE ${BANK} AND x.platform = $2::platform.os_platform
                  ) t WHERE n <= $3 ORDER BY d, random()),
                now() + make_interval(secs => $4)
         RETURNING *`,
        [userId, platform, perLevel, timeLimitS],
      );
      const t = toTest(rows[0]);
      return t.questionIds.length ? t : null;
    });
  }

  async find(id: string): Promise<PlacementTest | null> {
    if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
    const { rows } = await this.db.query<Record<string, any>>(`SELECT * FROM assessment.placement_tests WHERE id = $1`, [id]);
    return rows[0] ? toTest(rows[0]) : null;
  }

  async questions(ids: string[]): Promise<PlacementSessionDto['questions']> {
    const { rows } = await this.db.query<PlacementSessionDto['questions'][number]>(
      `SELECT x.id, x.type, x.difficulty, x.prompt_md AS "promptMd", x.choices
         FROM unnest($1::uuid[]) WITH ORDINALITY s(id, n) JOIN assessment.questions x ON x.id = s.id ORDER BY s.n`,
      [ids],
    );
    return rows;
  }

  async key(ids: string[]): Promise<(KeyedQuestion & { difficulty: Difficulty })[]> {
    const { rows } = await this.db.query<{ id: string; difficulty: Difficulty; answer: string[]; explanation: string }>(
      `SELECT x.id, x.difficulty, CASE jsonb_typeof(x.answer) WHEN 'array' THEN x.answer ELSE jsonb_build_array(x.answer) END AS answer, x.explanation
         FROM unnest($1::uuid[]) WITH ORDINALITY s(id, n) JOIN assessment.questions x ON x.id = s.id ORDER BY s.n`,
      [ids],
    );
    return rows;
  }

  async submit(id: string, answers: Record<string, string[]>, level: Difficulty | null, byLevel: LevelScore[]): Promise<boolean> {
    const { rowCount } = await this.db.query(
      `UPDATE assessment.placement_tests SET submitted_at = now(), answers = $2, level = $3, by_level = $4
        WHERE id = $1 AND submitted_at IS NULL`,
      [id, JSON.stringify(answers), level, JSON.stringify(byLevel)],
    );
    return rowCount === 1;
  }

  async latest(userId: string): Promise<PlacementTest[]> {
    const { rows } = await this.db.query<Record<string, any>>(
      `SELECT DISTINCT ON (platform) * FROM assessment.placement_tests
        WHERE user_id = $1 AND submitted_at IS NOT NULL ORDER BY platform, submitted_at DESC`,
      [userId],
    );
    return rows.map(toTest).sort((a, b) => b.submittedAt!.getTime() - a.submittedAt!.getTime());
  }

  async catalog(platform: Platform): Promise<PlacementCatalog> {
    const [paths, courses, certs] = await Promise.all([
      this.db.query<{ slug: string; title: string; difficulty: Difficulty }>(
        `SELECT p.slug, p.title, p.difficulty FROM learning.learning_paths p
          WHERE p.status = 'published' AND EXISTS (
            SELECT 1 FROM learning.path_courses pc JOIN learning.courses c ON c.id = pc.course_id
             WHERE pc.path_id = p.id AND c.status = 'published' AND c.platform = $1::platform.os_platform)`,
        [platform],
      ),
      this.db.query<{ slug: string; title: string; difficulty: Difficulty }>(
        `SELECT c.slug, c.title, c.difficulty FROM learning.courses c WHERE c.status = 'published' AND c.platform = $1::platform.os_platform`,
        [platform],
      ),
      this.db.query<{ code: string; title: string; level: Difficulty }>(
        `SELECT c.code, c.title, c.level FROM assessment.certifications c WHERE $1::platform.os_platform = ANY(c.exam_platforms)`,
        [platform],
      ),
    ]);
    return { paths: paths.rows, courses: courses.rows, certifications: certs.rows };
  }
}
