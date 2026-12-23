import { applyTranslation, translationInfo } from './translation';

const fr = {
  slug: 'linux-df', name: 'df', platform: 'linux' as const, summary: 'Espace libre', difficulty: 'beginner' as const, riskLevel: 'none' as const,
  contentLocale: 'fr' as const, shell: 'bash', history: null, internals: 'Lit statfs', syntax: 'df [-h] [chemin]', why: 'Pourquoi', whenToUse: 'Quand',
  context: 'Aucun droit', bestPractices: ['Ajouter -h', 'Regarder les inodes'], requiresAdmin: false,
  commonErrors: [{ error: 'df: /mnt: Stale file handle', cause: 'Montage NFS perdu', fix: 'Remonter' }],
  risks: [{ level: 'none' as const, text: 'Lecture seule.' }],
  parameters: [{ flag: '-h', description: 'Unités lisibles', riskLevel: 'none' as const }, { flag: '-x type', description: 'Exclut un type', riskLevel: 'none' as const }],
  examples: [{ title: 'Disque plein', code: 'df -h /var', explanation: 'On voit le taux', isRealCase: true }],
  alternatives: [{ slug: 'linux-du', name: 'du', note: 'Pour trouver le dossier' }],
  sources: [{ title: 'man df', url: 'https://man7.org/df', publisher: 'man7' }],
};

describe('applyTranslation', () => {
  const en = {
    summary: 'Free space', internals: 'Reads statfs', syntax: 'df [-h] [path]', why: 'Why', whenToUse: 'When', context: 'No rights',
    bestPractices: ['Add -h', 'Look at inodes'],
    commonErrors: [{ cause: 'Lost NFS mount', fix: 'Remount' }],
    risks: ['Read only.'],
    parameters: ['Human-readable units', ['-x type', 'Excludes a type']] as (string | [string, string])[],
    examples: [{ title: 'Full disk', explanation: 'You see the rate' }],
    alternatives: { 'linux-du': 'To find the folder' },
  };

  it('traduit les textes et garde commande, code, risques, erreurs réelles et sources', () => {
    const out = applyTranslation(fr, en);
    expect(out).toMatchObject({ summary: 'Free space', syntax: 'df [-h] [path]', history: null, bestPractices: ['Add -h', 'Look at inodes'] });
    expect(out.commonErrors).toEqual([{ error: 'df: /mnt: Stale file handle', cause: 'Lost NFS mount', fix: 'Remount' }]);
    expect(out.risks).toEqual([{ level: 'none', text: 'Read only.' }]);
    expect(out.parameters).toEqual([
      { flag: '-h', description: 'Human-readable units', riskLevel: 'none' },
      { flag: '-x type', description: 'Excludes a type', riskLevel: 'none' },
    ]);
    expect(out.examples).toEqual([{ title: 'Full disk', code: 'df -h /var', explanation: 'You see the rate', isRealCase: true }]);
    expect(out.alternatives).toEqual([{ slug: 'linux-du', name: 'du', note: 'To find the folder' }]);
    expect(out.sources).toBe(fr.sources);
    expect(out.name).toBe('df');
  });

  it('garde le français d’une liste qui ne correspond plus (fiche française modifiée depuis)', () => {
    const out = applyTranslation({ ...fr, risks: [...fr.risks, { level: 'high' as const, text: 'Nouveau risque' }] }, en);
    expect(out.risks.map((r) => r.text)).toEqual(['Lecture seule.', 'Nouveau risque']);
    expect(out.summary).toBe('Free space');
  });

  it('dit si la traduction est à reprendre', () => {
    const at = new Date('2026-12-01T00:00:00Z');
    expect(translationInfo(false, at, at)).toEqual({ locale: 'en', reviewed: false, outdated: false });
    expect(translationInfo(true, at, new Date('2026-12-02T00:00:00Z'))).toEqual({ locale: 'en', reviewed: true, outdated: true });
  });
});
