import { Injectable, NotFoundException } from '@nestjs/common';
import type { PracticeQuizDto, QuizAttemptInput, QuizAttemptResultDto, QuizSummaryDto } from '@sysmaster/contracts';
import type { AuthenticatedUser } from '../../iam/domain/identity';
import { score } from '../domain/scoring';
import { QuizRepository } from './ports';

/** Quiz d'entraînement : illimités, corrigés côté serveur, chaque réponse expliquée (docs/03 §2.7). */
@Injectable()
export class PracticeService {
  constructor(private readonly quizzes: QuizRepository) {}

  forCommand(commandSlug: string): Promise<QuizSummaryDto[]> {
    return this.quizzes.forCommand(commandSlug);
  }

  async get(slug: string): Promise<PracticeQuizDto> {
    const q = await this.quizzes.find(slug);
    if (!q) throw new NotFoundException('Quiz introuvable');
    const { id: _id, ...dto } = q;
    // Étapes à remettre dans l'ordre : présentées mélangées, sinon l'ordre de rédaction donnerait la réponse.
    return { ...dto, questions: dto.questions.map((x) => (x.type === 'ordering' ? { ...x, choices: shuffled(x.choices) } : x)) };
  }

  async attempt(user: AuthenticatedUser | null, slug: string, input: QuizAttemptInput): Promise<QuizAttemptResultDto> {
    const q = await this.quizzes.find(slug);
    if (!q) throw new NotFoundException('Quiz introuvable');
    const result = score(await this.quizzes.key(q.id), input.answers, q.passScore);
    // Un visiteur peut s'entraîner ; seule une tentative d'utilisateur connecté est conservée.
    if (user) await this.quizzes.recordAttempt(q.id, user.id, input.answers, result.score, result.passed);
    return { ...result, recorded: !!user };
  }
}

/** Mélange de Fisher-Yates ; refait tant que le résultat est l'ordre d'origine (qui peut être la réponse). */
export function shuffled<T>(items: readonly T[], random: () => number = Math.random): T[] {
  if (items.length < 2) return [...items];
  for (let attempt = 0; attempt < 10; attempt++) {
    const out = [...items];
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    if (out.some((x, i) => x !== items[i])) return out;
  }
  // Hasard défavorable (ou générateur figé en test) : un décalage d'un cran suffit.
  return [...items.slice(1), items[0]];
}
