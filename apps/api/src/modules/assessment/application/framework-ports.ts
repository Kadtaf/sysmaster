import type { AdminCertificationDto, AdminCertificateDto, FrameworkContent, FrameworkStatus } from '@sysmaster/contracts';

export interface FrameworkRow {
  label: string;
  version: number;
  status: FrameworkStatus;
  revision: number;
  content: FrameworkContent;
  updatedAt: Date;
  updatedBy: string | null;
  publishedAt: Date | null;
  publishedBy: string | null;
}

export abstract class FrameworkRepository {
  abstract certifications(): Promise<AdminCertificationDto[]>;
  abstract certification(code: string): Promise<{ code: string; title: string; requiredLabs: { slug: string; title: string }[] } | null>;
  /** De la version la plus récente à la plus ancienne. */
  abstract frameworks(code: string): Promise<FrameworkRow[]>;
  /** Enregistre le brouillon (tracé) ; false si sa révision n'est plus celle qu'on a lue. */
  abstract saveDraft(code: string, revision: number, content: FrameworkContent, by: string): Promise<boolean>;
  /** Nouveau brouillon copié de la dernière version (tracé) ; false s'il y en a déjà un, ou rien à copier. */
  abstract createDraft(code: string, by: string): Promise<boolean>;
  /** Publie le brouillon et retire la version précédente (tracé) ; false si sa révision a changé. */
  abstract publish(code: string, revision: number, by: string): Promise<boolean>;
  /** Certificats, du plus récent au plus ancien ; `q` : début de numéro ou partie du nom. */
  abstract certificates(q: string, limit: number, offset: number): Promise<AdminCertificateDto[]>;
}
