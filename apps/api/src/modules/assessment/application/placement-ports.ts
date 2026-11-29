import type { Difficulty, PlacementResultDto, PlacementSessionDto, PlacementTopicDto, Platform } from '@sysmaster/contracts';
import type { LevelScore } from '../domain/placement';
import type { KeyedQuestion } from '../domain/scoring';

export interface PlacementTest {
  id: string;
  userId: string;
  platform: Platform;
  questionIds: string[];
  expiresAt: Date;
  submittedAt: Date | null;
  level: Difficulty | null;
  byLevel: LevelScore[];
}

export interface PlacementCatalog {
  paths: { slug: string; title: string; difficulty: Difficulty }[];
  courses: { slug: string; title: string; difficulty: Difficulty }[];
  certifications: { code: string; title: string; level: Difficulty }[];
}

export abstract class PlacementRepository {
  /** Domaines où la banque relue couvre au moins deux niveaux. */
  abstract topics(): Promise<PlacementTopicDto[]>;
  /** Tire jusqu'à `perLevel` questions par niveau ; remplace un test en cours non rendu. */
  abstract start(userId: string, platform: Platform, perLevel: number, timeLimitS: number): Promise<PlacementTest | null>;
  abstract find(id: string): Promise<PlacementTest | null>;
  abstract questions(ids: string[]): Promise<PlacementSessionDto['questions']>;
  abstract key(ids: string[]): Promise<(KeyedQuestion & { difficulty: Difficulty })[]>;
  /** false si le test était déjà rendu (double envoi). */
  abstract submit(id: string, answers: Record<string, string[]>, level: Difficulty | null, byLevel: LevelScore[]): Promise<boolean>;
  abstract latest(userId: string): Promise<PlacementTest[]>;
  /** Parcours, cours et certifications publiés du domaine. */
  abstract catalog(platform: Platform): Promise<PlacementCatalog>;
}

export type { PlacementResultDto };
