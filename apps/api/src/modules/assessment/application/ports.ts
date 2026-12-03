import type { PracticeQuizDto, QuizSummaryDto } from '@sysmaster/contracts';
import type { KeyedQuestion } from '../domain/scoring';

/** Qui consulte : un compte, et s'il fait partie de l'équipe (relecture, administration). */
export interface QuizViewer {
  id: string;
  staff: boolean;
}

/** Pack d'exercices vendu sur la marketplace (mise en vente publiée, ou retirée : les acheteurs gardent l'accès). */
export interface QuizSaleState {
  productId: string;
  priceCents: number;
  currency: string;
  onSale: boolean;
  sellerName: string;
  /** null sans compte. Vrai pour le vendeur, l'équipe, et les personnes qui ont un accès. */
  hasAccess: boolean | null;
}

export abstract class QuizRepository {
  /** Quiz publiés liés à une fiche. */
  abstract forCommand(commandSlug: string): Promise<QuizSummaryDto[]>;
  /** Quiz publié, sans les réponses ; null s'il n'existe pas. */
  abstract find(slug: string): Promise<(Omit<PracticeQuizDto, 'sale' | 'questionCount'> & { id: string }) | null>;
  abstract sale(quizId: string, viewer: QuizViewer | null): Promise<QuizSaleState | null>;
  /** Réponses et explications, lues seulement pour corriger. */
  abstract key(quizId: string): Promise<KeyedQuestion[]>;
  abstract recordAttempt(quizId: string, userId: string, answers: Record<string, string[]>, score: number, passed: boolean): Promise<void>;
}
