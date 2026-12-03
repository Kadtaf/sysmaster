import { Injectable, NotFoundException } from '@nestjs/common';
import type { PracticeQuizDto, QuizAttemptInput, QuizAttemptResultDto, QuizSummaryDto } from '@sysmaster/contracts';
import { PaymentGateway } from '../../billing/application/ports';
import { quizPreviewOnly } from '../../billing/domain/marketplace';
import { leaderboardName } from '../../gamification/domain/rules';
import { hasAnyRole, type AuthenticatedUser } from '../../iam/domain/identity';
import { score } from '../domain/scoring';
import { QuizRepository, QuizSaleState, QuizViewer } from './ports';

/** Relecteurs et administrateurs voient tous les quiz, vendus compris. */
const viewer = (user: AuthenticatedUser | null): QuizViewer | null => user && { id: user.id, staff: hasAnyRole(user, ['reviewer', 'admin']) };

/** Questions servies : toutes, ou la première seule (aperçu d'un pack vendu, sans accès). */
const PREVIEW_QUESTIONS = 1;
const previewOnly = (sale: QuizSaleState | null) => Boolean(sale) && quizPreviewOnly({ forSale: true, hasAccess: sale!.hasAccess === true });

/** Quiz d'entraînement : illimités, corrigés côté serveur, chaque réponse expliquée (docs/03 §2.7). */
@Injectable()
export class PracticeService {
  constructor(
    private readonly quizzes: QuizRepository,
    private readonly gateway: PaymentGateway,
  ) {}

  forCommand(commandSlug: string): Promise<QuizSummaryDto[]> {
    return this.quizzes.forCommand(commandSlug);
  }

  async get(slug: string, user: AuthenticatedUser | null = null): Promise<PracticeQuizDto> {
    const q = await this.quizzes.find(slug);
    if (!q) throw new NotFoundException('Quiz introuvable');
    const { id, ...dto } = q;
    const sale = await this.quizzes.sale(id, viewer(user));
    const served = previewOnly(sale) ? dto.questions.slice(0, PREVIEW_QUESTIONS) : dto.questions;
    return {
      ...dto,
      questionCount: dto.questions.length,
      // Étapes à remettre dans l'ordre : présentées mélangées, sinon l'ordre de rédaction donnerait la réponse.
      questions: served.map((x) => (x.type === 'ordering' ? { ...x, choices: shuffled(x.choices) } : x)),
      sale: sale && {
        productId: sale.productId, priceCents: sale.priceCents, currency: sale.currency, onSale: sale.onSale,
        seller: leaderboardName(sale.sellerName), hasAccess: sale.hasAccess, paymentEnabled: this.gateway.enabled,
      },
    };
  }

  async attempt(user: AuthenticatedUser | null, slug: string, input: QuizAttemptInput): Promise<QuizAttemptResultDto> {
    const q = await this.quizzes.find(slug);
    if (!q) throw new NotFoundException('Quiz introuvable');
    const key = await this.quizzes.key(q.id);
    // Pack vendu, sans accès : seule la question d'aperçu est corrigée (et sa correction expliquée).
    const preview = previewOnly(await this.quizzes.sale(q.id, viewer(user)));
    const result = score(preview ? key.slice(0, PREVIEW_QUESTIONS) : key, input.answers, q.passScore);
    // Un visiteur peut s'entraîner ; seule une tentative d'utilisateur connecté est conservée.
    if (user && !preview) await this.quizzes.recordAttempt(q.id, user.id, input.answers, result.score, result.passed);
    return { ...result, recorded: !!user && !preview };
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
