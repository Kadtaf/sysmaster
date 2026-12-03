import { Module } from '@nestjs/common';
import { CqrsModule } from '@nestjs/cqrs';
import { BillingModule } from '../billing/billing.module';
import { CompleteLessonHandler, EnrollHandler, SetSkillPrerequisitesHandler } from './application/commands';
import { AcademyRepository } from './application/ports';
import {
  GetCourseHandler, GetLessonHandler, GetPathHandler, ListPathsHandler, MyEnrollmentsHandler, NextLessonsHandler, SkillGraphHandler, SkillProgressHandler,
} from './application/queries';
import { ContentPublishedConsumer } from './infrastructure/content-published.consumer';
import { PgAcademyRepository } from './infrastructure/pg-academy.repository';
import { LearningController } from './interface/learning.controller';

/** Académie : parcours, cours, leçons et progression (Phase 2, architecture hexagonale). */
@Module({
  imports: [CqrsModule, BillingModule],
  controllers: [LearningController],
  providers: [
    ListPathsHandler, GetPathHandler, GetCourseHandler, GetLessonHandler, MyEnrollmentsHandler, SkillProgressHandler, NextLessonsHandler,
    SkillGraphHandler, EnrollHandler, CompleteLessonHandler, SetSkillPrerequisitesHandler,
    PgAcademyRepository,
    { provide: AcademyRepository, useExisting: PgAcademyRepository },
    ContentPublishedConsumer,
  ],
})
export class LearningModule {}
