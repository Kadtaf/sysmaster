import { BadRequestException, Body, Controller, Get, Header, Headers, HttpCode, Param, Post, Query, StreamableFile } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  CERTIFICATE_LOCALES, CERTIFICATE_PAPERS, ExamPurchaseSchema, ExamSubmissionSchema, RevokeCertificateSchema,
  type CertificateDto, type CertificateLocale, type CertificatePaper, type CertificateSigningKeyDto, type CertificationDto, type ExamResultDto, type ExamSessionDto, type RedirectDto,
} from '@sysmaster/contracts';
import { parse } from '../../editorial/application/editorial.service';
import type { AuthenticatedUser } from '../../iam/domain/identity';
import { CurrentUser, OptionalAuth, Public, Roles } from '../../iam/interface/auth.decorators';
import { CertificationService } from '../application/certification.service';
import { LIMITS, RateLimit } from '../../../shared/security/rate-limit';
import { requestLocale } from '../../../shared/i18n/localize';

/** Langue du PDF : ?lang=fr|en, sinon celle du navigateur (Accept-Language). */
function pdfLocale(lang: string | undefined, acceptLanguage: string | undefined): CertificateLocale {
  if (lang === undefined || lang === '') return requestLocale(acceptLanguage);
  const l = lang.toLowerCase().split('-')[0];
  if (!(CERTIFICATE_LOCALES as readonly string[]).includes(l)) throw new BadRequestException('Langue du certificat inconnue : fr ou en.');
  return l as CertificateLocale;
}

/** Papier du PDF : ?paper=a4|letter, A4 par défaut. */
function pdfPaper(paper: string | undefined): CertificatePaper {
  if (paper === undefined || paper === '') return 'a4';
  const p = paper.toLowerCase();
  if (!(CERTIFICATE_PAPERS as readonly string[]).includes(p)) throw new BadRequestException('Format de papier inconnu : a4 ou letter.');
  return p as CertificatePaper;
}

@ApiTags('certifications')
@Controller()
export class CertificationController {
  constructor(private readonly certs: CertificationService) {}

  @OptionalAuth()
  @Get('certifications')
  @ApiOperation({ summary: 'Certifications : examen, labs exigés, prérequis ; avec la situation de l’utilisateur s’il est connecté' })
  list(@CurrentUser() user: AuthenticatedUser | null, @Headers('accept-language') lang?: string): Promise<CertificationDto[]> {
    return this.certs.list(user, requestLocale(lang));
  }

  @OptionalAuth()
  @Get('certifications/:code')
  @ApiOperation({ summary: 'Une certification' })
  get(@CurrentUser() user: AuthenticatedUser | null, @Param('code') code: string, @Headers('accept-language') lang?: string): Promise<CertificationDto> {
    return this.certs.get(code, user, requestLocale(lang));
  }

  @ApiBearerAuth()
  @Post('certifications/:code/exam')
  @RateLimit(LIMITS.examStart)
  @ApiOperation({
    summary: 'Ouvre l’examen (questions tirées au sort dans la banque relue, sans les réponses) ou reprend celui en cours. 403 avec les raisons si les conditions ne sont pas remplies',
  })
  start(@CurrentUser() user: AuthenticatedUser, @Param('code') code: string): Promise<ExamSessionDto> {
    return this.certs.start(user, code);
  }

  @ApiBearerAuth()
  @Post('certifications/:code/purchase')
  @HttpCode(200)
  @RateLimit(LIMITS.billing)
  @ApiOperation({
    summary: 'Page de paiement Stripe pour une tentative d’examen (remise de l’offre et code promo { couponCode } compris ; à 100 % l’examen est offert sans paiement). 403 si l’examen ne peut pas être passé maintenant, 409 si une tentative payée attend déjà, 503 si le paiement est fermé',
  })
  purchase(@CurrentUser() user: AuthenticatedUser, @Param('code') code: string, @Body() body: unknown): Promise<RedirectDto> {
    return this.certs.purchase(user, code, parse(ExamPurchaseSchema, body ?? {}).couponCode);
  }

  @ApiBearerAuth()
  @Post('exam-sessions/:id/submit')
  @HttpCode(200)
  @ApiOperation({ summary: 'Remet l’examen : score et, s’il est réussi, numéro du certificat émis. Les bonnes réponses ne sont pas révélées. 410 si déjà remis' })
  submit(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string, @Body() body: unknown): Promise<ExamResultDto> {
    return this.certs.submit(user, id, parse(ExamSubmissionSchema, body ?? {}));
  }

  @ApiBearerAuth()
  @Get('certificates/mine')
  @ApiOperation({ summary: 'Mes certificats' })
  mine(@CurrentUser() user: AuthenticatedUser): Promise<CertificateDto[]> {
    return this.certs.mine(user);
  }

  @Public()
  @Get('certificates/public-key')
  @Header('content-type', 'text/plain; charset=utf-8')
  @ApiOperation({ summary: 'Clé publique Ed25519 (PEM) qui vérifie la signature des certificats' })
  publicKey(): string {
    return this.certs.publicKey();
  }

  @Public()
  @Get('certificates/public-keys')
  @ApiOperation({
    summary: 'Clés publiques Ed25519 reconnues (identifiant, PEM, active ou non) : les anciennes restent publiées pour vérifier les certificats qu’elles ont signés',
  })
  publicKeys(): Promise<CertificateSigningKeyDto[]> {
    return this.certs.publicKeys();
  }

  @Public()
  @Get('certificates/:serial')
  @RateLimit(LIMITS.certificateLookup)
  @ApiOperation({ summary: 'Vérification publique d’un certificat : titulaire, certification, dates, statut (valide, expiré, révoqué), signature' })
  verify(@Param('serial') serial: string): Promise<CertificateDto> {
    return this.certs.verify(serial);
  }

  @Public()
  @Get('certificates/:serial/pdf')
  @RateLimit(LIMITS.certificateLookup)
  @ApiOperation({
    summary: 'Certificat en PDF, paysage, QR code vers la vérification : ?lang=fr|en (sinon Accept-Language), ?paper=a4|letter (A4 par défaut). 409 s’il est révoqué, expiré ou mal signé',
  })
  async pdf(
    @Param('serial') serial: string,
    @Query('lang') lang?: string,
    @Query('paper') paper?: string,
    @Headers('accept-language') acceptLanguage?: string,
  ): Promise<StreamableFile> {
    const locale = pdfLocale(lang, acceptLanguage);
    const format = pdfPaper(paper);
    const { serial: s, bytes } = await this.certs.pdf(serial, locale, format);
    const name = `${locale === 'en' ? 'certificate' : 'certificat'}-${s.replace(/[^A-Za-z0-9-]/g, '')}${format === 'letter' ? '-letter' : ''}.pdf`;
    return new StreamableFile(Buffer.from(bytes), {
      type: 'application/pdf',
      disposition: `attachment; filename="${name}"`,
      length: bytes.length,
    });
  }

  @ApiBearerAuth()
  @Roles('admin')
  @Post('certificates/:serial/revoke')
  @HttpCode(200)
  @ApiOperation({ summary: 'Révoque un certificat (administrateurs) : { reason }. La page de vérification affiche le motif' })
  revoke(@CurrentUser() user: AuthenticatedUser, @Param('serial') serial: string, @Body() body: unknown): Promise<CertificateDto> {
    return this.certs.revoke(serial, user, parse(RevokeCertificateSchema, body ?? {}).reason);
  }
}
