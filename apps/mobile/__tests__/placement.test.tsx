import type { PlacementResultDto } from '@sysmaster/contracts';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { PlacementResult } from '../src/components/placement-result';
import { answeredCount, levelText, toggleAnswer } from '../src/lib/placement';

const mockNavigate = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ navigate: mockNavigate }) }));

const result = (over: Partial<PlacementResultDto> = {}): PlacementResultDto => ({
  id: 't1', platform: 'linux', level: 'beginner', target: 'intermediate',
  byLevel: [{ level: 'beginner', correct: 3, total: 3 }, { level: 'intermediate', correct: 1, total: 3 }],
  paths: [{ slug: 'administrateur-linux', title: 'Administrateur Linux', difficulty: 'intermediate' }],
  courses: [
    { slug: 'linux-ligne-de-commande', title: 'Ligne de commande', difficulty: 'beginner', mastered: true },
    { slug: 'linux-systemd', title: 'systemd', difficulty: 'intermediate', mastered: false },
  ],
  certifications: [], submittedAt: '2026-11-29T10:00:00Z', ...over,
});

describe('réponses du test', () => {
  it('une seule réponse pour une question simple, plusieurs sinon', () => {
    let a = toggleAnswer({}, 'q1', 'a', true);
    a = toggleAnswer(a, 'q1', 'b', true);
    expect(a.q1).toEqual(['b']);
    a = toggleAnswer(a, 'q2', 'a', false);
    a = toggleAnswer(a, 'q2', 'c', false);
    a = toggleAnswer(a, 'q2', 'a', false);
    expect(a.q2).toEqual(['c']);
    expect(answeredCount({ ...a, q3: [] })).toBe(2);
  });

  it('niveau acquis ou départ des bases', () => {
    expect(levelText({ level: 'advanced' })).toBe('niveau avancé acquis');
    expect(levelText({ level: null })).toBe('on commence par les bases');
  });
});

describe('PlacementResult', () => {
  it('affiche le niveau, le détail, et mène aux parcours et cours conseillés', async () => {
    await render(<PlacementResult result={result()} />);
    expect(screen.getByText('Linux : niveau débutant acquis')).toBeOnTheScreen();
    expect(screen.getByText('Intermédiaire : 1 / 3 bonnes réponses')).toBeOnTheScreen();
    expect(screen.getByText('Déjà maîtrisé, à survoler')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('link', { name: 'Administrateur Linux, Intermédiaire' }));
    expect(mockNavigate).toHaveBeenCalledWith('/parcours/administrateur-linux');
  });

  it('sans parcours publié, le dit', async () => {
    await render(<PlacementResult result={result({ paths: [], courses: [] })} />);
    expect(screen.getByText('Pas encore de parcours publié dans ce domaine.')).toBeOnTheScreen();
  });
});
