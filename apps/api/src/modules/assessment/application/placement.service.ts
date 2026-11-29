import { BadRequestException, ConflictException, GoneException, Injectable, NotFoundException } from '@nestjs/common';
import {
  PLACEMENT_PER_LEVEL, PLACEMENT_TIME_LIMIT_S,
  type PlacementResultDto, type PlacementSessionDto, type PlacementTopicDto, type Platform,
} from '@sysmaster/contracts';
import type { AuthenticatedUser } from '../../iam/domain/identity';
import { closestTo, estimateLevel, mastered, scorePlacement, targetLevel } from '../domain/placement';
import { PlacementRepository, type PlacementTest } from './placement-ports';

/** Délai de grâce après l'échéance (réseau lent au moment d'envoyer). */
const GRACE_MS = 60_000;

@Injectable()
export class PlacementService {
  constructor(private readonly repo: PlacementRepository) {}

  topics(): Promise<PlacementTopicDto[]> {
    return this.repo.topics();
  }

  async start(user: AuthenticatedUser, platform: Platform): Promise<PlacementSessionDto> {
    if (!(await this.repo.topics()).some((t) => t.platform === platform)) {
      throw new BadRequestException('Pas encore de test de positionnement pour ce domaine.');
    }
    const t = await this.repo.start(user.id, platform, PLACEMENT_PER_LEVEL, PLACEMENT_TIME_LIMIT_S);
    if (!t) throw new BadRequestException('Pas encore de test de positionnement pour ce domaine.');
    // Ni la bonne réponse ni l'explication : seulement l'énoncé et les choix.
    return { id: t.id, platform: t.platform, expiresAt: t.expiresAt.toISOString(), questions: await this.repo.questions(t.questionIds) };
  }

  async submit(user: AuthenticatedUser, id: string, answers: Record<string, string[]>, now = new Date()): Promise<PlacementResultDto> {
    const t = await this.repo.find(id);
    if (!t || t.userId !== user.id) throw new NotFoundException('Test introuvable.');
    if (t.submittedAt) throw new ConflictException('Ce test est déjà rendu.');
    if (now.getTime() > t.expiresAt.getTime() + GRACE_MS) throw new GoneException('Le temps est écoulé : recommencez le test.');
    const asked = new Set(t.questionIds);
    const kept = Object.fromEntries(Object.entries(answers).filter(([q]) => asked.has(q)));
    const byLevel = scorePlacement(await this.repo.key(t.questionIds), kept);
    const level = estimateLevel(byLevel);
    if (!(await this.repo.submit(t.id, kept, level, byLevel))) throw new ConflictException('Ce test est déjà rendu.');
    return this.result({ ...t, submittedAt: now, level, byLevel });
  }

  /** Dernier résultat de chaque domaine, le plus récent d'abord. */
  async mine(userId: string): Promise<PlacementResultDto[]> {
    return Promise.all((await this.repo.latest(userId)).map((t) => this.result(t)));
  }

  private async result(t: PlacementTest): Promise<PlacementResultDto> {
    const target = targetLevel(t.level);
    const catalog = await this.repo.catalog(t.platform);
    return {
      id: t.id,
      platform: t.platform,
      level: t.level,
      target,
      byLevel: t.byLevel,
      paths: closestTo(catalog.paths, target).slice(0, 3),
      courses: closestTo(catalog.courses, target).map((c) => ({ ...c, mastered: mastered(c.difficulty, t.level) })),
      certifications: closestTo(catalog.certifications.map((c) => ({ ...c, difficulty: c.level })), target).slice(0, 2)
        .map(({ difficulty: _d, ...c }) => c),
      submittedAt: (t.submittedAt ?? new Date()).toISOString(),
    };
  }
}
