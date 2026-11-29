import type { PlacementResultDto } from '@sysmaster/contracts';
import { buildRecommendations } from './dashboard.module';

const placement = (over: Partial<PlacementResultDto>): PlacementResultDto => ({
  id: 't', platform: 'linux', level: 'beginner', target: 'intermediate', byLevel: [],
  paths: [{ slug: 'admin-linux', title: 'Administrateur Linux', difficulty: 'intermediate' }],
  courses: [], certifications: [], submittedAt: '2026-11-29T10:00:00Z', ...over,
});

describe('buildRecommendations', () => {
  it('sans inscription ni test : proposer le test puis les parcours', () => {
    expect(buildRecommendations([], []).map((r) => r.href)).toEqual(['/positionnement', '/parcours']);
  });

  it('sans inscription, après un test : le parcours conseillé de chaque domaine', () => {
    const recs = buildRecommendations([], [], [placement({}), placement({ platform: 'network', level: null, paths: [] })]);
    expect(recs).toEqual([{ kind: 'start', text: 'Parcours conseillé (niveau débutant) : Administrateur Linux', href: '/parcours/admin-linux' }]);
  });

  it('un test sans parcours publié retombe sur l’invitation', () => {
    expect(buildRecommendations([], [], [placement({ paths: [] })])[0]!.href).toBe('/positionnement');
  });
});
