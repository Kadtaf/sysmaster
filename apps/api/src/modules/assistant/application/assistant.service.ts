import { Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import type { AskAssistantInput, AssistantReplyDto } from '@sysmaster/contracts';
import type { ApiLocale } from '../../../shared/i18n/localize';
import type { AuthenticatedUser } from '../../iam/domain/identity';
import { conversationTitle } from '../domain/quota';
import { AiQuota } from './ai-quota';
import { AiAskRequest, AiAskResponse, AiGateway, AiStreamEvent, AiUnavailableError, ConversationRepository } from './ports';

const HISTORY_TURNS = 4;

@Injectable()
export class AssistantService {
  constructor(
    private readonly ai: AiGateway,
    private readonly conversations: ConversationRepository,
    private readonly quota: AiQuota,
  ) {}

  /** language : langue de l'interface ; la réponse du modèle est rédigée dans cette langue. */
  ask(user: AuthenticatedUser, input: AskAssistantInput, language: ApiLocale = 'fr'): Promise<AssistantReplyDto> {
    return this.run(user, input, language, (req) => this.ai.ask(req));
  }

  /** Même parcours (quota, historique, enregistrement) ; le texte arrive pendant la génération. */
  askStream(user: AuthenticatedUser, input: AskAssistantInput, onEvent: (e: AiStreamEvent) => void, language: ApiLocale = 'fr'): Promise<AssistantReplyDto> {
    return this.run(user, input, language, (req) => this.ai.askStream(req, onEvent));
  }

  private async run(user: AuthenticatedUser, input: AskAssistantInput, language: ApiLocale, call: (req: AiAskRequest) => Promise<AiAskResponse>): Promise<AssistantReplyDto> {
    const remainingToday = await this.quota.reserve(user);

    let conversationId = input.conversationId;
    if (conversationId && !(await this.conversations.ownedBy(conversationId, user.id))) throw new NotFoundException('Conversation introuvable');
    const history = conversationId
      ? (await this.conversations.turns(conversationId))
          .filter((t) => t.reply)
          .slice(-HISTORY_TURNS)
          .map((t) => ({ question: t.question, summary: t.reply!.summary }))
      : [];
    conversationId ??= await this.conversations.create(user.id, conversationTitle(input.question));

    try {
      const res = await call({ question: input.question, platform: input.platform, level: input.level, history, language });
      const messageId = await this.conversations.saveTurn(user.id, conversationId, input.question, res);
      return {
        conversationId, messageId, answer: res.answer, agent: res.agent, domain: res.domain, outcome: res.outcome,
        remainingToday,
      };
    } catch (err) {
      if (!(err instanceof AiUnavailableError)) throw err;
      // La question est gardée (et comptée) : l'utilisateur la retrouve dans son historique.
      await this.conversations.saveTurn(user.id, conversationId, input.question, null, err.message);
      throw new ServiceUnavailableException('L’assistant est momentanément indisponible. Votre question est enregistrée ; réessayez dans un instant.');
    }
  }

  list(user: AuthenticatedUser) {
    return this.conversations.list(user.id);
  }

  async turns(user: AuthenticatedUser, conversationId: string) {
    if (!(await this.conversations.ownedBy(conversationId, user.id))) throw new NotFoundException('Conversation introuvable');
    return this.conversations.turns(conversationId);
  }

  async feedback(user: AuthenticatedUser, messageId: string, rating: 1 | -1, comment?: string) {
    if (!(await this.conversations.feedback(messageId, user.id, rating, comment))) throw new NotFoundException('Réponse introuvable');
  }
}
