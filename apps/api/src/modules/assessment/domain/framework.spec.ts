import { FrameworkContentSchema, type FrameworkContent } from '@sysmaster/contracts';
import { frameworkProblems, publicFramework } from './framework';

const text = (t: string) => ({ fr: `${t} fr`, en: `${t} en` });
const content = (skills: { code: string; exam: boolean; labs: string[] }[]): FrameworkContent => ({
  domains: [{ code: 'SVC', title: text('Services'), skills: skills.map((s) => ({ ...s, statement: text(s.code) })) }],
});

describe('référentiel de compétences', () => {
  it('publiable si chaque compétence a une preuve et chaque lab exigé une compétence', () => {
    expect(frameworkProblems(content([{ code: 'SVC-1', exam: true, labs: [] }, { code: 'SVC-2', exam: false, labs: ['lab-a'] }]), ['lab-a'])).toEqual([]);
  });

  it('signale compétence sans preuve, lab non exigé et lab exigé oublié', () => {
    expect(frameworkProblems(content([{ code: 'SVC-1', exam: false, labs: [] }, { code: 'SVC-2', exam: true, labs: ['lab-x'] }]), ['lab-a'])).toEqual([
      { kind: 'no_proof', ref: 'SVC-1' }, { kind: 'unknown_lab', ref: 'lab-x' }, { kind: 'uncovered_lab', ref: 'lab-a' },
    ]);
  });

  it('version publique : une langue, intitulés des labs, aucun code interne', () => {
    const f = { label: 'LINUX-ADMIN@2', version: 2, content: content([{ code: 'SVC-1', exam: true, labs: ['lab-a', 'lab-b'] }]) };
    expect(publicFramework(f, 'en', [{ slug: 'lab-a', title: 'Lab A' }])).toEqual({
      label: 'LINUX-ADMIN@2', version: 2, domains: [{ title: 'Services en', skills: [{ statement: 'SVC-1 en', exam: true, labs: ['Lab A', 'lab-b'] }] }],
    });
    expect(publicFramework(null, 'fr', [])).toBeNull();
  });

  it('refuse codes en double et langue manquante', () => {
    const one = { code: 'SVC-1', exam: true, labs: [] };
    expect(FrameworkContentSchema.safeParse(content([one])).success).toBe(true);
    expect(FrameworkContentSchema.safeParse(content([one, one])).success).toBe(false);
    const noEnglish = content([one]);
    noEnglish.domains[0].title.en = '';
    expect(FrameworkContentSchema.safeParse(noEnglish).success).toBe(false);
  });
});
