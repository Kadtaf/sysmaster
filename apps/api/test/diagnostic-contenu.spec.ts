import { CauseContentSchema, type CauseContent } from '@sysmaster/contracts';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DeductionEngine } from '../src/modules/diagnostic/domain/deduction-engine';
import type { KnowledgeSnapshot, Symptom } from '../src/modules/diagnostic/domain/model';
import { extractSymptoms } from '../src/modules/diagnostic/domain/symptom-extractor';
import { causeIssues } from '../src/modules/editorial/domain/cause-rules';

/**
 * Le diagnostic Linux et Docker chargé par le seed 018 doit passer les mêmes règles que le
 * back-office, et chaque cas de référence doit placer la cause attendue en tête.
 * (Sans base : on lit les blocs JSON du fichier généré.)
 */
const seeds = join(__dirname, '../../../db/seeds');
const blocks = (file: string) =>
  [...readFileSync(join(seeds, file), 'utf8').matchAll(/\$json\$(.*?)\$json\$/gs)].map((m) => JSON.parse(m[1]) as unknown);

const diag = blocks('018_diagnostic_linux_docker.sql');
const symptoms = diag[0] as Symptom[];
const causes = diag.slice(1, -1).map((b) => CauseContentSchema.parse(b) as CauseContent);
const cases = diag[diag.length - 1] as { name: string; platform: string; description: string; symptoms: string[]; evidence: string; expectedCause: string }[];

// Fiches publiées : seed 006 et fiches du seed de démo 001.
const commandSlugs = new Set([
  ...blocks('006_contenu_parcours.sql')
    .filter((b): b is { slug: string; syntax: string } => typeof b === 'object' && b !== null && 'syntax' in b)
    .map((b) => b.slug),
  'docker-logs', 'linux-journalctl', 'linux-rm-rf', 'linux-systemctl', 'linux-trash-put', 'windows-dism-restorehealth', 'windows-sfc',
]);

function snapshot(platform: string): KnowledgeSnapshot {
  const mine = causes.filter((c) => c.platform === platform);
  return {
    symptoms: symptoms.filter((s) => s.platform === platform),
    causes: mine.map((c) => ({ code: c.code, label: c.label, prior: c.prior, explanation: c.explanation, actionPlan: c.actionPlan })),
    rules: mine.flatMap((c) => c.rules.map((r) => ({ symptomCode: r.symptom, causeCode: c.code, likelihood: r.likelihood, rationale: r.rationale }))),
    evidencePatterns: mine.flatMap((c) => c.evidencePatterns.map((p) => ({ name: p.name, pattern: p.pattern, causeCode: c.code, boost: p.boost }))),
  };
}

describe('Diagnostic Linux et Docker (seed 018)', () => {
  it('contient les deux plateformes, chacune avec ses cas de référence', () => {
    for (const platform of ['linux', 'docker']) {
      expect(causes.filter((c) => c.platform === platform).length).toBeGreaterThanOrEqual(8);
      expect(cases.filter((c) => c.platform === platform).length).toBeGreaterThanOrEqual(8);
    }
    expect(new Set(causes.map((c) => c.code)).size).toBe(causes.length);
    expect(new Set(symptoms.map((s) => s.code)).size).toBe(symptoms.length);
  });

  it('chaque cause respecte les règles de publication du back-office', () => {
    const knownSymptoms = new Set(symptoms.map((s) => s.code));
    for (const c of causes) {
      expect({ cause: c.code, issues: causeIssues(c, { knownSymptoms, knownCommands: commandSlugs }) }).toEqual({ cause: c.code, issues: [] });
    }
  });

  it('chaque cause a au moins un cas de référence qui la place en tête', () => {
    const covered = new Set(cases.map((c) => c.expectedCause));
    expect(causes.map((c) => c.code).filter((code) => !covered.has(code))).toEqual([]);
  });

  it.each(cases.map((c) => [c.name, c] as const))('%s', (_name, rc) => {
    const kb = snapshot(rc.platform);
    const observed = [...new Set([...rc.symptoms, ...extractSymptoms(rc.description, kb.symptoms)])];
    const { hypotheses } = new DeductionEngine(kb).rank(observed, rc.evidence);
    expect({ first: hypotheses[0]?.cause.code, observed }).toEqual({ first: rc.expectedCause, observed });
  });
});
