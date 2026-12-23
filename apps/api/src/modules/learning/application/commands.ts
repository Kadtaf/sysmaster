import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import type { CompleteLessonResult, ContentLocale, EnrollmentDto, SkillNodeDto } from '@sysmaster/contracts';
import { lessonLocked } from '../../billing/domain/marketplace';
import { findCycle } from '../domain/prerequisites';
import { assertCanComplete, LessonLockedError } from '../domain/progression';
import { AcademyRepository, flattenLessons } from './ports';
import { paywall } from './queries';

export class EnrollCommand {
  constructor(readonly pathSlug: string, readonly userId: string, readonly locale: ContentLocale = 'fr') {}
}

@CommandHandler(EnrollCommand)
export class EnrollHandler implements ICommandHandler<EnrollCommand, EnrollmentDto> {
  constructor(private readonly repo: AcademyRepository) {}

  async execute({ pathSlug, userId, locale }: EnrollCommand): Promise<EnrollmentDto> {
    const path = await this.repo.findPath(pathSlug);
    if (!path) throw new NotFoundException(`Parcours « ${pathSlug} » introuvable`);
    await this.repo.enroll(userId, path.id);
    return (await this.repo.enrollmentsOf(userId, locale)).find((e) => e.pathSlug === pathSlug)!;
  }
}

export class CompleteLessonCommand {
  constructor(readonly lessonId: string, readonly userId: string, readonly staff = false, readonly locale: ContentLocale = 'fr') {}
}

@CommandHandler(CompleteLessonCommand)
export class CompleteLessonHandler implements ICommandHandler<CompleteLessonCommand, CompleteLessonResult> {
  constructor(private readonly repo: AcademyRepository) {}

  async execute({ lessonId, userId, staff, locale }: CompleteLessonCommand): Promise<CompleteLessonResult> {
    const outline = await this.repo.findCourseOutline({ lessonId }, locale);
    if (!outline) throw new NotFoundException('Leçon introuvable');
    const lessons = flattenLessons(outline);
    const sale = await this.repo.courseSale(outline.id, { id: userId, staff });
    const index = lessons.findIndex((l) => l.id === lessonId);
    if (sale && lessonLocked({ forSale: true, hasAccess: sale.hasAccess === true, lessonIndex: index })) throw paywall(outline.slug, sale);
    const done = await this.repo.completedLessonIds(userId, lessons.map((l) => l.id));
    try {
      assertCanComplete(lessons, done, lessonId);
    } catch (err) {
      if (err instanceof LessonLockedError) {
        const blocker = lessons.find((l) => l.id === err.blockedBy.id)!;
        throw new ConflictException({ message: err.message, blockedBy: { slug: blocker.slug, title: blocker.title } });
      }
      throw err;
    }
    const { alreadyCompleted } = await this.repo.recordCompletion(userId, lessonId, outline.id);
    const next = lessons[lessons.findIndex((l) => l.id === lessonId) + 1];
    return {
      lessonId,
      alreadyCompleted,
      next: next ? { slug: next.slug, title: next.title } : null,
      enrollments: await this.repo.enrollmentsOf(userId, locale),
    };
  }
}

export class SetSkillPrerequisitesCommand {
  constructor(readonly code: string, readonly requires: string[], readonly actorId: string) {}
}

/** Modifier le graphe de compétences : codes connus, pas de boucle (sinon « à faire avant » serait impossible à suivre). */
@CommandHandler(SetSkillPrerequisitesCommand)
export class SetSkillPrerequisitesHandler implements ICommandHandler<SetSkillPrerequisitesCommand, SkillNodeDto> {
  constructor(private readonly repo: AcademyRepository) {}

  async execute({ code, requires, actorId }: SetSkillPrerequisitesCommand): Promise<SkillNodeDto> {
    const graph = await this.repo.skillGraph();
    const known = new Set(graph.map((s) => s.code));
    if (!known.has(code)) throw new NotFoundException(`Compétence « ${code} » introuvable`);
    const wanted = [...new Set(requires)].sort();
    const unknown = wanted.filter((r) => !known.has(r));
    if (unknown.length) throw new BadRequestException(`Compétences inconnues : ${unknown.join(', ')}`);
    const cycle = findCycle(code, wanted, await this.repo.skillEdges());
    if (cycle) throw new ConflictException(`Boucle de prérequis : ${cycle.join(' → ')}`);
    await this.repo.setSkillPrerequisites(code, wanted, actorId);
    return (await this.repo.skillGraph()).find((s) => s.code === code)!;
  }
}
