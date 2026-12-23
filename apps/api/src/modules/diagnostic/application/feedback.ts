import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { CommandHandler, ICommandHandler, IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import type { CalibrationReportDto, DiagnosticFeedback, DiagnosticFeedbackDto, DiagnosticSessionSummaryDto, Platform } from '@sysmaster/contracts';
import { CALIBRATION, calibrate } from '../domain/calibration';
import { DiagnosticFeedbackRepository, DiagnosticKnowledgePort } from './ports';

/** Au-delà, le souvenir de la panne est trop lointain pour un retour fiable. */
export const FEEDBACK_WINDOW_DAYS = 30;
const DAY = 86_400_000;

export class RecordFeedbackCommand {
  constructor(
    readonly sessionId: string,
    readonly userId: string,
    readonly feedback: DiagnosticFeedback,
    readonly now: Date = new Date(),
  ) {}
}

@CommandHandler(RecordFeedbackCommand)
export class RecordFeedbackHandler implements ICommandHandler<RecordFeedbackCommand, DiagnosticFeedbackDto> {
  constructor(private readonly repo: DiagnosticFeedbackRepository) {}

  async execute({ sessionId, userId, feedback, now }: RecordFeedbackCommand): Promise<DiagnosticFeedbackDto> {
    const session = await this.repo.findOwned(sessionId, userId);
    if (!session) throw new NotFoundException('Diagnostic introuvable.');
    if (now.getTime() - session.createdAt.getTime() > FEEDBACK_WINDOW_DAYS * DAY) {
      throw new ConflictException(`Ce diagnostic date de plus de ${FEEDBACK_WINDOW_DAYS} jours : le retour n’est plus possible.`);
    }
    if (feedback.causeCode !== null && !session.ranked.includes(feedback.causeCode)) {
      throw new BadRequestException('Cette piste ne faisait pas partie de celles proposées.');
    }
    const at = await this.repo.record(sessionId, feedback.resolved, feedback.causeCode);
    return { sessionId, resolved: feedback.resolved, causeCode: feedback.causeCode, recordedAt: at.toISOString() };
  }
}

export class ListMySessionsQuery {
  constructor(
    readonly userId: string,
    readonly now: Date = new Date(),
    readonly locale: 'fr' | 'en' = 'fr',
  ) {}
}

/** Les diagnostics encore ouverts au retour (30 derniers jours), du plus récent au plus ancien. */
@QueryHandler(ListMySessionsQuery)
export class ListMySessionsHandler implements IQueryHandler<ListMySessionsQuery, DiagnosticSessionSummaryDto[]> {
  constructor(private readonly repo: DiagnosticFeedbackRepository) {}

  async execute({ userId, now, locale }: ListMySessionsQuery): Promise<DiagnosticSessionSummaryDto[]> {
    const rows = await this.repo.listMine(userId, new Date(now.getTime() - FEEDBACK_WINDOW_DAYS * DAY), 20, locale);
    return rows.map((r) => ({
      id: r.id,
      platform: r.platform as Platform,
      description: r.description,
      createdAt: r.createdAt.toISOString(),
      hypotheses: r.hypotheses,
      feedback: r.resolved === null || !r.feedbackAt ? null : { resolved: r.resolved, causeCode: r.resolvedCause, recordedAt: r.feedbackAt.toISOString() },
      feedbackOpen: now.getTime() - r.createdAt.getTime() <= FEEDBACK_WINDOW_DAYS * DAY,
    }));
  }
}

export class CalibrationReportQuery {
  constructor(
    readonly platform: Platform,
    readonly days: number,
    readonly now: Date = new Date(),
  ) {}
}

@QueryHandler(CalibrationReportQuery)
export class CalibrationReportHandler implements IQueryHandler<CalibrationReportQuery, CalibrationReportDto> {
  constructor(
    private readonly knowledge: DiagnosticKnowledgePort,
    private readonly repo: DiagnosticFeedbackRepository,
  ) {}

  async execute({ platform, days, now }: CalibrationReportQuery): Promise<CalibrationReportDto> {
    const [kb, samples] = await Promise.all([this.knowledge.load(platform), this.repo.samples(platform, new Date(now.getTime() - days * DAY))]);
    // Mêmes connaissances que le moteur pour cette plateforme (causes « cross_platform » comprises).
    const r = calibrate(kb, samples);
    const label = (code: string) => kb.symptoms.find((s) => s.code === code)?.label ?? code;
    return {
      platform,
      days,
      feedbackCount: r.feedbackCount,
      resolvedCount: r.resolvedCount,
      top1Rate: r.top1Rate,
      top3Rate: r.top3Rate,
      resolvedElsewhere: r.resolvedElsewhere,
      minSample: CALIBRATION.minSample,
      causes: r.causes.map(({ suggestions, ...c }) => ({
        ...c,
        suggestions: suggestions.map(({ symptomCode, ...s }) => ({ ...s, symptom: symptomCode ? { code: symptomCode, label: label(symptomCode) } : null })),
      })),
    };
  }
}
