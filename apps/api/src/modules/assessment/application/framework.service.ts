import { ConflictException, Injectable, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import type { AdminCertificatePageDto, AdminCertificationDetailDto, AdminCertificationDto, FrameworkContent } from '@sysmaster/contracts';
import { frameworkProblems } from '../domain/framework';
import { FrameworkRepository } from './framework-ports';

const PAGE = 25;
const CHANGED = 'Ce brouillon a changé depuis que vous l’avez ouvert : rechargez la page.';

/**
 * Référentiels de compétences (administrateurs) : un brouillon, relu puis publié par une personne.
 * Les certificats suivants désignent la version publiée ; elle ne change plus, on en publie une autre.
 */
@Injectable()
export class FrameworkService {
  constructor(private readonly repo: FrameworkRepository) {}

  certifications(): Promise<AdminCertificationDto[]> {
    return this.repo.certifications();
  }

  async detail(rawCode: string): Promise<AdminCertificationDetailDto> {
    const code = rawCode.toUpperCase();
    const c = await this.repo.certification(code);
    if (!c) throw new NotFoundException('Certification introuvable');
    const required = c.requiredLabs.map((l) => l.slug);
    return {
      ...c,
      frameworks: (await this.repo.frameworks(code)).map((f) => ({
        ...f,
        problems: f.status === 'draft' ? frameworkProblems(f.content, required) : [],
        updatedAt: f.updatedAt.toISOString(),
        publishedAt: f.publishedAt?.toISOString() ?? null,
      })),
    };
  }

  async createDraft(code: string, by: string): Promise<AdminCertificationDetailDto> {
    const before = await this.detail(code);
    if (before.frameworks.length === 0) throw new NotFoundException('Cette certification n’a aucun référentiel à reprendre.');
    if (!(await this.repo.createDraft(before.code, by))) throw new ConflictException('Un brouillon existe déjà pour cette certification.');
    return this.detail(code);
  }

  async saveDraft(code: string, revision: number, content: FrameworkContent, by: string): Promise<AdminCertificationDetailDto> {
    const before = await this.detail(code);
    if (!(await this.repo.saveDraft(before.code, revision, content, by))) throw new ConflictException(CHANGED);
    return this.detail(code);
  }

  async publish(code: string, revision: number, by: string): Promise<AdminCertificationDetailDto> {
    const before = await this.detail(code);
    const draft = before.frameworks.find((f) => f.status === 'draft');
    if (!draft || draft.revision !== revision) throw new ConflictException(CHANGED);
    if (draft.problems.length > 0) {
      throw new UnprocessableEntityException({ message: 'Ce référentiel ne correspond pas encore à ce qui est évalué.', problems: draft.problems });
    }
    if (!(await this.repo.publish(before.code, revision, by))) throw new ConflictException(CHANGED);
    return this.detail(code);
  }

  async certificates(q: string, page: number): Promise<AdminCertificatePageDto> {
    const rows = await this.repo.certificates(q.trim().slice(0, 100), PAGE + 1, (page - 1) * PAGE);
    return { items: rows.slice(0, PAGE), page, hasMore: rows.length > PAGE };
  }
}
