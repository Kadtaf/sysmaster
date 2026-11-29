import { closestTo, estimateLevel, mastered, scorePlacement, targetLevel } from './placement';

const q = (id: string, difficulty: 'beginner' | 'intermediate' | 'advanced' | 'expert') => ({ id, difficulty, answer: ['a'], explanation: '' });

describe('Test de positionnement', () => {
  it('compte les bonnes réponses par niveau (choix multiple : l’ensemble exact)', () => {
    const questions = [q('1', 'beginner'), q('2', 'beginner'), { ...q('3', 'advanced'), answer: ['a', 'b'] }];
    expect(scorePlacement(questions, { 1: ['a'], 2: ['b'], 3: ['a'] })).toEqual([
      { level: 'beginner', correct: 1, total: 2 },
      { level: 'advanced', correct: 0, total: 1 },
    ]);
  });

  it('un niveau n’est acquis que si les plus faciles le sont aussi', () => {
    expect(estimateLevel([{ level: 'beginner', correct: 3, total: 3 }, { level: 'intermediate', correct: 2, total: 3 }, { level: 'advanced', correct: 1, total: 3 }])).toBe('intermediate');
    expect(estimateLevel([{ level: 'beginner', correct: 1, total: 3 }, { level: 'advanced', correct: 3, total: 3 }])).toBeNull();
    expect(estimateLevel([])).toBeNull();
    expect(estimateLevel([{ level: 'expert', correct: 2, total: 2 }, { level: 'beginner', correct: 2, total: 3 }])).toBe('expert');
  });

  it('vise le niveau suivant et classe les contenus du plus proche au plus éloigné', () => {
    expect(targetLevel(null)).toBe('beginner');
    expect(targetLevel('intermediate')).toBe('advanced');
    expect(targetLevel('expert')).toBe('expert');
    const items = [{ difficulty: 'beginner' as const }, { difficulty: 'expert' as const }, { difficulty: 'intermediate' as const }];
    expect(closestTo(items, 'advanced').map((i) => i.difficulty)).toEqual(['expert', 'intermediate', 'beginner']);
    expect(mastered('beginner', 'intermediate')).toBe(true);
    expect(mastered('advanced', 'intermediate')).toBe(false);
    expect(mastered('beginner', null)).toBe(false);
  });
});
