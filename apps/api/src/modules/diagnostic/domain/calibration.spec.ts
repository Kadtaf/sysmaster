import { rebootKnowledge } from '../../../../test/fixtures/reboot-knowledge';
import { CALIBRATION, calibrate, type FeedbackSample } from './calibration';

const sample = (resolvedCause: string | null, ranked: string[], symptoms: string[], resolved = resolvedCause !== null): FeedbackSample => ({
  ranked,
  symptoms,
  resolved,
  resolvedCause,
});
const times = (n: number, s: FeedbackSample) => Array.from({ length: n }, () => s);
const cause = (r: ReturnType<typeof calibrate>, code: string) => r.causes.find((c) => c.code === code)!;

describe('calibrate', () => {
  it('compte les retours et le rang de la bonne piste, sans rien proposer sous les seuils', () => {
    const r = calibrate(rebootKnowledge, [
      sample('overheating', ['overheating', 'psu_failure'], ['loud_fans']),
      sample('psu_failure', ['overheating', 'psu_failure'], ['unexpected_reboot']),
      sample(null, ['driver_fault'], ['bsod'], true), // résolu autrement
      sample(null, ['ram_fault'], ['bsod'], false), // pas résolu
    ]);
    expect(r.feedbackCount).toBe(4);
    expect(r.resolvedCount).toBe(3);
    expect(r.top1Rate).toBe(0.5);
    expect(r.top3Rate).toBe(1);
    expect(r.resolvedElsewhere).toBe(1);
    expect(cause(r, 'overheating')).toMatchObject({ proposedFirst: 2, confirmed: 1, confirmedFirst: 1, rejectedFirst: 1 });
    expect(cause(r, 'ram_fault')).toMatchObject({ proposedFirst: 1, rejectedFirst: 1 });
    expect(r.causes.every((c) => c.suggestions.length === 0)).toBe(true);
  });

  it('propose d’ajuster une vraisemblance quand les retours la contredisent nettement', () => {
    const r = calibrate(rebootKnowledge, times(CALIBRATION.minSample + 3, sample('psu_failure', ['psu_failure'], ['unexpected_reboot', 'loud_fans'])));
    const psu = cause(r, 'psu_failure');
    const fans = psu.suggestions.find((s) => s.symptomCode === 'loud_fans');
    expect(fans).toMatchObject({ kind: 'likelihood', current: 0.15, suggested: 0.9, sample: 8 });
    // Jamais signalé alors que la règle l'attend : baisse proposée, prudemment formulée.
    const load = psu.suggestions.find((s) => s.symptomCode === 'reboot_under_load');
    expect(load).toMatchObject({ kind: 'likelihood', current: 0.8, suggested: 0.1 });
    expect(load!.reason).toMatch(/non signalé/);
    // Écart faible : rien.
    expect(psu.suggestions.find((s) => s.symptomCode === 'unexpected_reboot')).toBeUndefined();
    expect(psu.suggestions.find((s) => s.symptomCode === 'bsod')).toBeUndefined();
  });

  it('signale un symptôme souvent présent sans règle', () => {
    const r = calibrate(rebootKnowledge, times(6, sample('driver_fault', ['driver_fault'], ['bsod', 'loud_fans'])));
    expect(cause(r, 'driver_fault').suggestions).toContainEqual(
      expect.objectContaining({ kind: 'new_rule', symptomCode: 'loud_fans', current: null, suggested: 0.88 }),
    );
  });

  it('ne juge les a priori qu’avec assez de résolutions sur la plateforme', () => {
    const few = calibrate(rebootKnowledge, times(CALIBRATION.minPriorSample - 1, sample('psu_failure', ['psu_failure'], [])));
    expect(cause(few, 'psu_failure').suggestions.some((s) => s.kind === 'prior')).toBe(false);

    const many = calibrate(rebootKnowledge, times(CALIBRATION.minPriorSample, sample('psu_failure', ['psu_failure'], [])));
    const up = cause(many, 'psu_failure').suggestions.find((s) => s.kind === 'prior');
    expect(up!.suggested).toBeGreaterThan(0.15);
    const down = cause(many, 'unrelated').suggestions.find((s) => s.kind === 'prior');
    expect(down!.suggested).toBeLessThan(0.9);
    expect(down!.suggested).toBeGreaterThanOrEqual(0.001);
    // Les causes à revoir passent en tête du rapport.
    expect(many.causes[0].suggestions.length).toBeGreaterThan(0);
  });

  it('sans retour, des taux nuls plutôt que des divisions par zéro', () => {
    const r = calibrate(rebootKnowledge, []);
    expect(r).toMatchObject({ feedbackCount: 0, top1Rate: null, top3Rate: null, resolvedElsewhere: 0 });
  });
});
