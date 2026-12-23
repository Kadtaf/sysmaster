import { HttpException, HttpStatus, NotFoundException } from '@nestjs/common';
import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import type { ContentLocale, CourseDetail, EnrollmentDto, SkillNodeDto, LearningPathDetail, LearningPathSummary, LessonDetail } from '@sysmaster/contracts';
import { leaderboardName } from '../../gamification/domain/rules';
import { PaymentGateway } from '../../billing/application/ports';
import { lessonLocked } from '../../billing/domain/marketplace';
import { coursePrerequisites } from '../domain/prerequisites';
import { lessonStates } from '../domain/progression';
import { AcademyRepository, CourseSaleState, flattenLessons, NextLesson, SkillProgress } from './ports';

/** Leçon d'un cours vendu, sans accès : 402, avec de quoi proposer l'achat. */
export function paywall(courseSlug: string, sale: CourseSaleState): HttpException {
  return new HttpException(
    { message: 'Cette leçon fait partie d’un cours vendu sur la marketplace : achetez-le pour la lire.', courseSlug, priceCents: sale.priceCents },
    HttpStatus.PAYMENT_REQUIRED,
  );
}

export class ListPathsQuery {
  constructor(readonly locale: ContentLocale = 'fr') {}
}

@QueryHandler(ListPathsQuery)
export class ListPathsHandler implements IQueryHandler<ListPathsQuery, LearningPathSummary[]> {
  constructor(private readonly repo: AcademyRepository) {}
  execute({ locale }: ListPathsQuery) {
    return this.repo.listPaths(locale);
  }
}

export class GetPathQuery {
  constructor(readonly slug: string, readonly userId: string | null, readonly locale: ContentLocale = 'fr') {}
}

@QueryHandler(GetPathQuery)
export class GetPathHandler implements IQueryHandler<GetPathQuery, LearningPathDetail> {
  constructor(private readonly repo: AcademyRepository) {}

  async execute({ slug, userId, locale }: GetPathQuery): Promise<LearningPathDetail> {
    const path = await this.repo.findPath(slug, locale);
    if (!path) throw new NotFoundException(`Parcours « ${slug} » introuvable`);
    const allLessons = path.courses.flatMap((c) => c.lessonIds);
    const done = userId ? await this.repo.completedLessonIds(userId, allLessons) : new Set<string>();
    const enrollment = userId ? (await this.repo.enrollmentsOf(userId, locale)).find((e) => e.pathSlug === slug) ?? null : null;
    const { id: _id, courses, ...summary } = path;
    return {
      ...summary,
      enrollment,
      courses: courses.map(({ id: _cid, lessonIds, ...c }) => ({
        ...c,
        lessonCount: lessonIds.length,
        completedCount: lessonIds.filter((l) => done.has(l)).length,
      })),
    };
  }
}

export class GetCourseQuery {
  constructor(readonly slug: string, readonly userId: string | null, readonly staff = false, readonly locale: ContentLocale = 'fr') {}
}

@QueryHandler(GetCourseQuery)
export class GetCourseHandler implements IQueryHandler<GetCourseQuery, CourseDetail> {
  constructor(
    private readonly repo: AcademyRepository,
    private readonly gateway: PaymentGateway,
  ) {}

  async execute({ slug, userId, staff, locale }: GetCourseQuery): Promise<CourseDetail> {
    const outline = await this.repo.findCourseOutline({ slug }, locale);
    if (!outline) throw new NotFoundException(`Cours « ${slug} » introuvable`);
    const lessons = flattenLessons(outline);
    const sale = await this.repo.courseSale(outline.id, userId ? { id: userId, staff } : null);
    const paywalled = new Set(lessons.filter((_, i) => lessonLocked({ forSale: Boolean(sale), hasAccess: sale?.hasAccess === true, lessonIndex: i })).map((l) => l.id));
    const states = userId
      ? new Map(lessonStates(lessons, await this.repo.completedLessonIds(userId, lessons.map((l) => l.id))).map((s) => [s.id, s.status]))
      : null;
    const { id, modules, ...rest } = outline;
    const [edges, catalog, graph] = await Promise.all([this.repo.skillEdges(), this.repo.courseSkills(locale), this.repo.skillGraph()]);
    const self = catalog.find((c) => c.id === id) ?? { id, slug: rest.slug, title: rest.title, skills: new Map<string, number>() };
    const before = coursePrerequisites(self, edges, catalog);
    const done = userId ? await this.repo.completedCourses(userId, before.map((p) => p.id)) : null;
    const names = new Map(graph.map((s) => [s.code, s.name]));
    return {
      ...rest,
      modules: modules.map((m) => ({
        title: m.title,
        lessons: m.lessons.map((l) => ({ ...l, status: states?.get(l.id) ?? null, paywalled: paywalled.has(l.id) })),
      })),
      prerequisites: before.map((p) => ({
        slug: p.slug,
        title: p.title,
        skills: p.skills.map((code) => ({ code, name: names.get(code) ?? code })),
        completed: done ? done.has(p.id) : null,
      })),
      sale: sale && {
        productId: sale.productId, priceCents: sale.priceCents, currency: sale.currency, onSale: sale.onSale,
        seller: leaderboardName(sale.sellerName), hasAccess: sale.hasAccess, paymentEnabled: this.gateway.enabled,
      },
    };
  }
}

export class GetLessonQuery {
  constructor(
    readonly courseSlug: string,
    readonly lessonSlug: string,
    readonly userId: string | null,
    readonly staff = false,
    readonly locale: ContentLocale = 'fr',
  ) {}
}

@QueryHandler(GetLessonQuery)
export class GetLessonHandler implements IQueryHandler<GetLessonQuery, LessonDetail> {
  constructor(private readonly repo: AcademyRepository) {}

  async execute({ courseSlug, lessonSlug, userId, staff, locale }: GetLessonQuery): Promise<LessonDetail> {
    const outline = await this.repo.findCourseOutline({ slug: courseSlug }, locale);
    const lessons = outline ? flattenLessons(outline) : [];
    const index = lessons.findIndex((l) => l.slug === lessonSlug);
    if (!outline || index < 0) throw new NotFoundException('Leçon introuvable');
    const sale = await this.repo.courseSale(outline.id, userId ? { id: userId, staff } : null);
    if (sale && lessonLocked({ forSale: true, hasAccess: sale.hasAccess === true, lessonIndex: index })) throw paywall(outline.slug, sale);
    const lesson = lessons[index];
    const content = (await this.repo.findLessonContent(lesson.id, locale))!;
    const state = userId
      ? lessonStates(lessons, await this.repo.completedLessonIds(userId, lessons.map((l) => l.id)))[index]
      : null;
    const ref = (l?: { slug: string; title: string }) => (l ? { slug: l.slug, title: l.title } : null);
    return {
      ...lesson,
      status: state?.status ?? null,
      paywalled: false,
      courseSlug: outline.slug,
      courseTitle: outline.title,
      moduleTitle: outline.modules.find((m) => m.lessons.some((l) => l.id === lesson.id))!.title,
      contentMd: content.contentMd,
      objectives: content.objectives,
      blockedBy: ref(state?.blockedBy ? lessons.find((l) => l.id === state.blockedBy!.id) : undefined),
      previous: ref(lessons[index - 1]),
      next: ref(lessons[index + 1]),
      contentLocale: outline.contentLocale,
      translation: outline.translation,
    };
  }
}

export class MyEnrollmentsQuery {
  constructor(readonly userId: string, readonly locale: ContentLocale = 'fr') {}
}

@QueryHandler(MyEnrollmentsQuery)
export class MyEnrollmentsHandler implements IQueryHandler<MyEnrollmentsQuery, EnrollmentDto[]> {
  constructor(private readonly repo: AcademyRepository) {}
  execute({ userId, locale }: MyEnrollmentsQuery) {
    return this.repo.enrollmentsOf(userId, locale);
  }
}

export class SkillProgressQuery {
  constructor(readonly userId: string) {}
}

@QueryHandler(SkillProgressQuery)
export class SkillProgressHandler implements IQueryHandler<SkillProgressQuery, SkillProgress[]> {
  constructor(private readonly repo: AcademyRepository) {}
  execute({ userId }: SkillProgressQuery) {
    return this.repo.skillProgress(userId);
  }
}

export class NextLessonsQuery {
  constructor(readonly userId: string, readonly locale: ContentLocale = 'fr') {}
}

@QueryHandler(NextLessonsQuery)
export class NextLessonsHandler implements IQueryHandler<NextLessonsQuery, NextLesson[]> {
  constructor(private readonly repo: AcademyRepository) {}
  execute({ userId, locale }: NextLessonsQuery) {
    return this.repo.nextLessons(userId, locale);
  }
}

export class SkillGraphQuery {}

@QueryHandler(SkillGraphQuery)
export class SkillGraphHandler implements IQueryHandler<SkillGraphQuery, SkillNodeDto[]> {
  constructor(private readonly repo: AcademyRepository) {}
  execute() {
    return this.repo.skillGraph();
  }
}
