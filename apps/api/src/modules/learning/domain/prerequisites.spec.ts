import { coursePrerequisites, findCycle, type CourseSkills, type SkillEdge } from './prerequisites';

const course = (id: string, skills: Record<string, number>): CourseSkills => ({ id, slug: id, title: `Cours ${id}`, skills: new Map(Object.entries(skills)) });

describe('coursePrerequisites', () => {
  const shell = course('shell', { 'linux.shell': 3, 'linux.permissions': 1 });
  const procs = course('procs', { 'linux.processes': 2, 'linux.shell': 1 });
  const systemd = course('systemd', { 'linux.systemd': 2, 'linux.journald': 1 });
  const edges: SkillEdge[] = [
    { skill: 'linux.systemd', requires: 'linux.shell' },
    { skill: 'linux.systemd', requires: 'linux.processes' },
    { skill: 'linux.journald', requires: 'linux.systemd' },
    { skill: 'linux.storage', requires: 'linux.permissions' },
  ];

  it('rattache chaque compétence exigée au cours qui l’enseigne le plus', () => {
    expect(coursePrerequisites(systemd, edges, [shell, procs, systemd])).toEqual([
      { id: 'procs', slug: 'procs', title: 'Cours procs', skills: ['linux.processes'] },
      { id: 'shell', slug: 'shell', title: 'Cours shell', skills: ['linux.shell'] },
    ]);
  });

  it('ignore ce que le cours enseigne lui-même et ce qu’aucun cours n’enseigne', () => {
    expect(coursePrerequisites(shell, edges, [shell, procs, systemd])).toEqual([]);
    const storage = course('storage', { 'linux.storage': 1 });
    expect(coursePrerequisites(storage, [...edges, { skill: 'linux.storage', requires: 'linux.lvm' }], [storage, shell]))
      .toEqual([expect.objectContaining({ slug: 'shell', skills: ['linux.permissions'] })]);
  });
});

describe('findCycle', () => {
  const edges: SkillEdge[] = [{ skill: 'b', requires: 'a' }, { skill: 'c', requires: 'b' }];
  it('accepte un graphe sans boucle', () => {
    expect(findCycle('c', ['a', 'b'], edges)).toBeNull();
  });
  it('signale la boucle créée, même indirecte', () => {
    expect(findCycle('a', ['c'], edges)).toEqual(['a', 'c', 'b', 'a']);
    expect(findCycle('a', ['a'], edges)).toEqual(['a', 'a']);
  });
  it('remplace les prérequis existants de la compétence modifiée', () => {
    expect(findCycle('b', [], [...edges, { skill: 'a', requires: 'b' }])).toBeNull();
  });
});
