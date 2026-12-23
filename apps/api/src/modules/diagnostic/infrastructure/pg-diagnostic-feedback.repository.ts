import { Injectable } from '@nestjs/common';
import { Database } from '../../../shared/database.module';
import { DiagnosticFeedbackRepository, type OwnSessionRow } from '../application/ports';
import type { FeedbackSample } from '../domain/calibration';

@Injectable()
export class PgDiagnosticFeedbackRepository extends DiagnosticFeedbackRepository {
  constructor(private readonly db: Database) {
    super();
  }

  async findOwned(sessionId: string, userId: string): Promise<{ createdAt: Date; ranked: string[] } | null> {
    const { rows } = await this.db.query<{ created_at: Date; ranked: string[] }>(
      `SELECT s.created_at,
              coalesce((SELECT array_agg(h.cause_code ORDER BY h.rank) FROM diagnostic.hypotheses h WHERE h.session_id = s.id), '{}') AS ranked
         FROM diagnostic.sessions s
        WHERE s.id = $1 AND s.user_id = $2`,
      [sessionId, userId],
    );
    return rows[0] ? { createdAt: rows[0].created_at, ranked: rows[0].ranked } : null;
  }

  async record(sessionId: string, resolved: boolean, causeCode: string | null): Promise<Date> {
    const { rows } = await this.db.query<{ feedback_at: Date }>(
      `UPDATE diagnostic.sessions SET resolved = $2, resolved_cause_code = $3, feedback_at = now()
        WHERE id = $1 RETURNING feedback_at`,
      [sessionId, resolved, causeCode],
    );
    return rows[0].feedback_at;
  }

  async listMine(userId: string, since: Date, limit: number, locale: 'fr' | 'en' = 'fr'): Promise<OwnSessionRow[]> {
    const { rows } = await this.db.query<{
      id: string; platform: string; description: string; created_at: Date;
      hypotheses: { cause: string; label: string }[]; resolved: boolean | null; resolved_cause_code: string | null; feedback_at: Date | null;
    }>(
      `SELECT s.id, s.platform::text, left(s.description, 200) AS description, s.created_at,
              coalesce((SELECT json_agg(json_build_object('cause', h.cause_code, 'label', coalesce(t.content->>'label', c.label)) ORDER BY h.rank)
                          FROM diagnostic.hypotheses h JOIN diagnostic.causes c ON c.code = h.cause_code
                          -- Libellé traduit seulement s'il suit encore la cause française.
                          LEFT JOIN diagnostic.cause_translations t ON t.cause_code = c.code AND t.locale = $4
                                AND t.source_fingerprint = diagnostic.cause_fingerprint(c.code)
                         WHERE h.session_id = s.id AND h.rank <= 3), '[]') AS hypotheses,
              s.resolved, s.resolved_cause_code, s.feedback_at
         FROM diagnostic.sessions s
        WHERE s.user_id = $1 AND s.created_at >= $2
        ORDER BY s.created_at DESC
        LIMIT $3`,
      [userId, since, limit, locale],
    );
    return rows.map((r) => ({
      id: r.id, platform: r.platform, description: r.description, createdAt: r.created_at, hypotheses: r.hypotheses,
      resolved: r.resolved, resolvedCause: r.resolved_cause_code, feedbackAt: r.feedback_at,
    }));
  }

  async samples(platform: string, since: Date): Promise<FeedbackSample[]> {
    // Rien de personnel ici : ni identifiant, ni description, seulement les codes.
    const { rows } = await this.db.query<{ ranked: string[]; symptoms: string[]; resolved: boolean; resolved_cause_code: string | null }>(
      `SELECT coalesce((SELECT array_agg(h.cause_code ORDER BY h.rank) FROM diagnostic.hypotheses h WHERE h.session_id = s.id), '{}') AS ranked,
              coalesce((SELECT array_agg(x.symptom_code ORDER BY x.symptom_code) FROM diagnostic.session_symptoms x WHERE x.session_id = s.id), '{}') AS symptoms,
              s.resolved, s.resolved_cause_code
         FROM diagnostic.sessions s
        WHERE s.platform = $1::platform.os_platform AND s.feedback_at IS NOT NULL AND s.feedback_at >= $2
        ORDER BY s.feedback_at DESC
        LIMIT 20000`,
      [platform, since],
    );
    return rows.map((r) => ({ ranked: r.ranked, symptoms: r.symptoms, resolved: r.resolved, resolvedCause: r.resolved_cause_code }));
  }
}
