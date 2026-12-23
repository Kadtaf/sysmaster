import { applyCourseTranslation, applyLessonTranslation, contentTranslationInfo } from './translation';

const fr = {
  title: 'Linux : la ligne de commande',
  summary: 'Se déplacer sans casser.',
  modules: [
    { title: 'Se repérer', lessons: [{ slug: 'arborescence', title: 'L’arborescence', type: 'reading' }, { slug: 'droits', title: 'Les droits', type: 'interactive' }] },
    { title: 'Processus', lessons: [{ slug: 'signaux', title: 'Les signaux', type: 'reading' }] },
  ],
};

describe('applyCourseTranslation', () => {
  it('remplace les textes, garde la structure et les champs français', () => {
    const en = applyCourseTranslation(fr, {
      title: 'Linux: the command line',
      summary: 'Move around without breaking anything.',
      modules: ['Find your way', 'Processes'],
      lessons: { arborescence: { title: 'The file tree' }, droits: { title: 'Permissions' }, signaux: { title: 'Signals' } },
    });
    expect(en.title).toBe('Linux: the command line');
    expect(en.modules.map((m) => m.title)).toEqual(['Find your way', 'Processes']);
    expect(en.modules[0].lessons).toEqual([
      { slug: 'arborescence', title: 'The file tree', type: 'reading' },
      { slug: 'droits', title: 'Permissions', type: 'interactive' },
    ]);
  });

  it('garde le français là où la traduction ne correspond plus (module ajouté, leçon nouvelle)', () => {
    const en = applyCourseTranslation(fr, { title: 'Linux', summary: 'Summary', modules: ['Only one'], lessons: { arborescence: { title: 'The file tree' } } });
    expect(en.modules.map((m) => m.title)).toEqual(['Se repérer', 'Processus']);
    expect(en.modules[0].lessons.map((l) => l.title)).toEqual(['The file tree', 'Les droits']);
  });

  it('sans traduction, renvoie le cours français tel quel', () => {
    expect(applyCourseTranslation(fr, null)).toBe(fr);
  });
});

describe('applyLessonTranslation', () => {
  const lesson = { contentMd: '## Pourquoi', objectives: ['Lire', 'Corriger'] };
  it('remplace le contenu et les objectifs de même nombre', () => {
    expect(applyLessonTranslation(lesson, { contentMd: '## Why', objectives: ['Read', 'Fix'] })).toEqual({ contentMd: '## Why', objectives: ['Read', 'Fix'] });
  });
  it('garde les objectifs français si leur nombre a changé', () => {
    expect(applyLessonTranslation(lesson, { contentMd: '## Why', objectives: ['Read'] }).objectives).toEqual(['Lire', 'Corriger']);
  });
});

describe('contentTranslationInfo', () => {
  it('signale une traduction à reprendre quand le texte français a changé', () => {
    expect(contentTranslationInfo(false, 'a', 'a')).toEqual({ locale: 'en', reviewed: false, outdated: false });
    expect(contentTranslationInfo(true, 'a', 'b')).toEqual({ locale: 'en', reviewed: true, outdated: true });
  });
});
