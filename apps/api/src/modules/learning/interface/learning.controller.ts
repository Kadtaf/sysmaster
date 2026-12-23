import { Body, Controller, Get, Headers, HttpCode, Param, ParseUUIDPipe, Post, Put } from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type {
  CompleteLessonResult, CourseDetail, EnrollmentDto, LearningPathDetail, LearningPathSummary, LessonDetail, SkillNodeDto,
} from '@sysmaster/contracts';
import { SkillPrerequisitesSchema } from '@sysmaster/contracts';
import { hasAnyRole, type AuthenticatedUser } from '../../iam/domain/identity';
import { CurrentUser, OptionalAuth, Public, Roles } from '../../iam/interface/auth.decorators';
import { parse } from '../../editorial/application/editorial.service';
import { requestLocale } from '../../../shared/i18n/localize';
import { CompleteLessonCommand, EnrollCommand, SetSkillPrerequisitesCommand } from '../application/commands';
import { GetCourseQuery, GetLessonQuery, GetPathQuery, ListPathsQuery, MyEnrollmentsQuery, SkillGraphQuery } from '../application/queries';

/** Relecteurs et administrateurs lisent tous les cours, vendus compris. */
const isStaff = (user: AuthenticatedUser) => hasAnyRole(user, ['reviewer', 'admin']);

@ApiTags('learning')
@ApiBearerAuth()
@Controller()
export class LearningController {
  constructor(
    private readonly commands: CommandBus,
    private readonly queries: QueryBus,
  ) {}

  @Get('learning/paths')
  @Public()
  paths(@Headers('accept-language') lang?: string): Promise<LearningPathSummary[]> {
    return this.queries.execute(new ListPathsQuery(requestLocale(lang)));
  }

  @Get('learning/paths/:slug')
  @OptionalAuth()
  @ApiOperation({ summary: 'Parcours, ses cours et, si connecté, la progression' })
  path(
    @Param('slug') slug: string,
    @CurrentUser() user: AuthenticatedUser | null,
    @Headers('accept-language') lang?: string,
  ): Promise<LearningPathDetail> {
    return this.queries.execute(new GetPathQuery(slug, user?.id ?? null, requestLocale(lang)));
  }

  @Post('learning/paths/:slug/enroll')
  @HttpCode(200)
  @ApiOperation({ summary: 'S\'inscrire à un parcours (idempotent)' })
  enroll(@Param('slug') slug: string, @CurrentUser() user: AuthenticatedUser, @Headers('accept-language') lang?: string): Promise<EnrollmentDto> {
    return this.commands.execute(new EnrollCommand(slug, user.id, requestLocale(lang)));
  }

  @Get('learning/courses/:slug')
  @OptionalAuth()
  @ApiOperation({ summary: 'Plan du cours ; avec un compte, état de chaque leçon (validée, disponible, verrouillée)' })
  course(
    @Param('slug') slug: string,
    @CurrentUser() user: AuthenticatedUser | null,
    @Headers('accept-language') lang?: string,
  ): Promise<CourseDetail> {
    return this.queries.execute(new GetCourseQuery(slug, user?.id ?? null, user ? isStaff(user) : false, requestLocale(lang)));
  }

  @Get('learning/courses/:course/lessons/:lesson')
  @OptionalAuth()
  @ApiOperation({ summary: 'Contenu d\'une leçon (lisible par tous)' })
  lesson(
    @Param('course') course: string,
    @Param('lesson') lesson: string,
    @CurrentUser() user: AuthenticatedUser | null,
    @Headers('accept-language') lang?: string,
  ): Promise<LessonDetail> {
    return this.queries.execute(new GetLessonQuery(course, lesson, user?.id ?? null, user ? isStaff(user) : false, requestLocale(lang)));
  }

  @Post('learning/lessons/:id/complete')
  @HttpCode(200)
  @ApiOperation({ summary: 'Valider une leçon ; 409 si la leçon précédente n\'est pas validée' })
  complete(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Headers('accept-language') lang?: string,
  ): Promise<CompleteLessonResult> {
    return this.commands.execute(new CompleteLessonCommand(id, user.id, isStaff(user), requestLocale(lang)));
  }

  @Get('me/learning')
  @ApiOperation({ summary: 'Parcours suivis par l\'utilisateur connecté' })
  mine(@CurrentUser() user: AuthenticatedUser, @Headers('accept-language') lang?: string): Promise<EnrollmentDto[]> {
    return this.queries.execute(new MyEnrollmentsQuery(user.id, requestLocale(lang)));
  }

  @Get('learning/skills')
  @Public()
  @ApiOperation({ summary: 'Graphe de compétences : prérequis de chaque compétence et leçons qui l\'enseignent' })
  skills(): Promise<SkillNodeDto[]> {
    return this.queries.execute(new SkillGraphQuery());
  }

  @Put('learning/skills/:code/prerequisites')
  @Roles('reviewer', 'admin')
  @ApiOperation({ summary: 'Remplacer les prérequis d\'une compétence (relecteurs) ; 409 si cela crée une boucle' })
  setPrerequisites(@Param('code') code: string, @Body() body: unknown, @CurrentUser() user: AuthenticatedUser): Promise<SkillNodeDto> {
    return this.commands.execute(new SetSkillPrerequisitesCommand(code, parse(SkillPrerequisitesSchema, body).requires, user.id));
  }
}
