import { score } from './scoring';

const qs = [
  { id: 'q1', answer: ['a'], explanation: 'e1' },
  { id: 'q2', answer: ['b', 'c'], explanation: 'e2' },
];

describe('correction d’un quiz', () => {
  it('compte une question multiple juste seulement si l’ensemble coché est exact', () => {
    expect(score(qs, { q1: ['a'], q2: ['c', 'b'] }, 70)).toMatchObject({ score: 100, passed: true, correctCount: 2 });
    expect(score(qs, { q1: ['a'], q2: ['b', 'c', 'd'] }, 70)).toMatchObject({ score: 50, passed: false, correctCount: 1 });
  });

  it('une question sans réponse est fausse, et la correction révèle la bonne réponse', () => {
    const r = score(qs, {}, 70);
    expect(r.score).toBe(0);
    expect(r.results[1]).toEqual({ questionId: 'q2', correct: false, given: [], answer: ['b', 'c'], explanation: 'e2' });
  });

  it('exercice « remettre dans l’ordre » : seule la suite exacte est juste', () => {
    const order = [{ id: 'o', type: 'ordering' as const, answer: ['b', 'a', 'c'], explanation: 'observer avant d’agir' }];
    expect(score(order, { o: ['b', 'a', 'c'] }, 70).correctCount).toBe(1);
    const wrong = score(order, { o: ['a', 'b', 'c'] }, 70);
    expect(wrong.results[0]).toMatchObject({ correct: false, given: ['a', 'b', 'c'], answer: ['b', 'a', 'c'] });
  });

  it('exercice « écrire la commande » : saisie normalisée, casse ignorée sous Windows seulement', () => {
    const linux = [{ id: 'c', type: 'command' as const, platform: 'linux', answer: ['df -h', 'df -h /'], explanation: 'e' }];
    for (const typed of ['df -h', '  df   -h ', 'sudo df -h', 'df -h /;']) expect(score(linux, { c: [typed] }, 70).correctCount).toBe(1);
    for (const typed of ['DF -h', 'df', '', 'rm -rf / ; df -h']) expect(score(linux, { c: [typed] }, 70).correctCount).toBe(0);
    const win = [{ id: 'w', type: 'command' as const, platform: 'windows', answer: ['ipconfig /flushdns'], explanation: 'e' }];
    expect(score(win, { w: ['IPCONFIG /FlushDNS'] }, 70).correctCount).toBe(1);
    const asUser = [{ id: 'u', type: 'command' as const, platform: 'linux', answer: ['sudo -u postgres psql'], explanation: 'e' }];
    expect(score(asUser, { u: ['postgres psql'] }, 70).correctCount).toBe(0);
    expect(score(asUser, { u: ['sudo -u postgres psql'] }, 70).correctCount).toBe(1);
  });
});

describe('mélange des étapes', () => {
  it('ne rend jamais l’ordre d’origine, et garde chaque étape', async () => {
    const { shuffled } = await import('../application/practice.service');
    const steps = ['a', 'b', 'c', 'd'];
    for (let i = 0; i < 50; i++) {
      const s = shuffled(steps);
      expect(s).not.toEqual(steps);
      expect([...s].sort()).toEqual(steps);
    }
    expect(shuffled(steps, () => 0.999)).toEqual(['b', 'c', 'd', 'a']);
  });
});
