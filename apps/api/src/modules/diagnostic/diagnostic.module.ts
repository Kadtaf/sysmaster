import { Module } from '@nestjs/common';
import { CqrsModule } from '@nestjs/cqrs';
import { AssistantModule } from '../assistant/assistant.module';
import { AnalyzeProblemHandler } from './application/analyze-problem.command';
import { CalibrationReportHandler, ListMySessionsHandler, RecordFeedbackHandler } from './application/feedback';
import { ListSymptomsHandler } from './application/list-symptoms.query';
import { ReadScreenshotHandler } from './application/read-screenshot.command';
import { AssistedSymptomExtractor, DiagnosticFeedbackRepository, DiagnosticKnowledgePort, DiagnosticSessionRepository } from './application/ports';
import { AiSymptomExtractor } from './infrastructure/ai-symptom-extractor';
import { PgDiagnosticFeedbackRepository } from './infrastructure/pg-diagnostic-feedback.repository';
import { PgDiagnosticKnowledgeAdapter } from './infrastructure/pg-diagnostic-knowledge.adapter';
import { PgDiagnosticSessionRepository } from './infrastructure/pg-diagnostic-session.repository';
import { AiDeductionController } from './interface/ai-deduction.controller';
import { DiagnosticController } from './interface/diagnostic.controller';
import { DiagnosticFeedbackController } from './interface/diagnostic-feedback.controller';

@Module({
  imports: [CqrsModule, AssistantModule],
  controllers: [DiagnosticController, DiagnosticFeedbackController, AiDeductionController],
  providers: [
    AnalyzeProblemHandler,
    ListSymptomsHandler,
    ReadScreenshotHandler,
    RecordFeedbackHandler,
    CalibrationReportHandler,
    ListMySessionsHandler,
    // Ports → adaptateurs : c'est ici, et seulement ici, que l'on choisit l'infrastructure.
    { provide: DiagnosticKnowledgePort, useClass: PgDiagnosticKnowledgeAdapter },
    { provide: DiagnosticSessionRepository, useClass: PgDiagnosticSessionRepository },
    { provide: DiagnosticFeedbackRepository, useClass: PgDiagnosticFeedbackRepository },
    { provide: AssistedSymptomExtractor, useClass: AiSymptomExtractor },
  ],
})
export class DiagnosticModule {}
