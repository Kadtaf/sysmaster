import { Injectable } from '@nestjs/common';
import { Database } from '../../../shared/database.module';
import { DiagnosticKnowledgePort } from '../application/ports';
import { Cause, EvidencePattern, KnowledgeSnapshot, Rule, Symptom } from '../domain/model';

/** Adaptateur Postgres du port de connaissances. Lit le schéma `diagnostic`. */
@Injectable()
export class PgDiagnosticKnowledgeAdapter extends DiagnosticKnowledgePort {
  constructor(private readonly db: Database) {
    super();
  }

  async listSymptoms(platform: string): Promise<Symptom[]> {
    const { rows } = await this.db.query<{ code: string; label: string; platform: string; synonyms: string[] }>(
      `SELECT code, label, platform::text, synonyms FROM diagnostic.symptoms
        WHERE platform IN ($1::platform.os_platform, 'cross_platform') ORDER BY label`,
      [platform],
    );
    return rows;
  }

  async load(platform: string): Promise<KnowledgeSnapshot> {
    const [symptoms, causes, rules, patterns] = await Promise.all([
      this.listSymptoms(platform),
      this.db.query<{ code: string; label: string; prior: string; explanation: string; action_plan: Cause['actionPlan'] }>(
        `SELECT code, label, prior, explanation, action_plan FROM diagnostic.causes
          WHERE platform IN ($1::platform.os_platform, 'cross_platform')`,
        [platform],
      ),
      this.db.query<{ symptom_code: string; cause_code: string; likelihood: string; rationale: string }>(
        `SELECT r.symptom_code, r.cause_code, r.likelihood, r.rationale FROM diagnostic.rules r
           JOIN diagnostic.causes c ON c.code = r.cause_code
          WHERE c.platform IN ($1::platform.os_platform, 'cross_platform')`,
        [platform],
      ),
      // Motifs de la plateforme seulement : « No space left on device » existe pour Linux et pour
      // Docker, et un indice d'une autre plateforme ne doit pas apparaître dans les preuves trouvées.
      this.db.query<{ name: string; pattern: string; cause_code: string; boost: string }>(
        `SELECT p.name, p.pattern, p.cause_code, p.boost FROM diagnostic.evidence_patterns p
           JOIN diagnostic.causes c ON c.code = p.cause_code
          WHERE c.platform IN ($1::platform.os_platform, 'cross_platform')`,
        [platform],
      ),
    ]);
    return {
      symptoms,
      causes: causes.rows.map((c) => ({
        code: c.code,
        label: c.label,
        prior: Number(c.prior),
        explanation: c.explanation,
        actionPlan: c.action_plan,
      })),
      rules: rules.rows.map<Rule>((r) => ({
        symptomCode: r.symptom_code,
        causeCode: r.cause_code,
        likelihood: Number(r.likelihood),
        rationale: r.rationale,
      })),
      evidencePatterns: patterns.rows.map<EvidencePattern>((p) => ({
        name: p.name,
        pattern: p.pattern,
        causeCode: p.cause_code,
        boost: Number(p.boost),
      })),
    };
  }
}
