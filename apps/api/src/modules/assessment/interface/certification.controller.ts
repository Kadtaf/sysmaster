import { Body, Controller, Get, Header, HttpCode, Param, Post, StreamableFile } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  ExamPurchaseSchema, ExamSubmissionSchema, RevokeCertificateSchema,
  type CertificateDto, type CertificateSigningKeyDto, type CertificationDto, type ExamResultDto, type ExamSessionDto, type RedirectDto,
} from '@sysmaster/contracts';
import { parse } from '../../editorial/application/editorial.service';
import type { AuthenticatedUser } from '../../iam/domain/identity';
import { CurrentUser, OptionalAuth, Public, Roles } from '../../iam/interface/auth.decorators';
import { CertificationService } from '../application/certification.service';
import { LIMITS, RateLimit } from '../../../shared/security/rate-limit';

@ApiTags('certifications')
@Controller()
export class CertificationController {
  constructor(private readonly certs: CertificationService) {}

  @OptionalAuth()
  @Get('certifications')
  @ApiOperation({ summary: 'Certifications : examen, labs exigés, prérequis ; avec la situation de l’utilisateur s’il est connecté' })
  list(@CurrentUser() user: AuthenticatedUser | null): Promise<CertificationDto[]> {
    return this.certs.list(user);
  }

  @OptionalAuth()
  @Get('certifications/:code')
  @ApiOperation({ summary: 'Une certification' })
  get(@CurrentUser() user: AuthenticatedUser | null, @Param('code') code: string): Promise<CertificationDto> {
    return this.certs.get(code, user);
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
  @ApiOperation({ summary: 'Certificat en PDF (A4 paysage, QR code vers la vérification). 409 s’il est révoqué, expiré ou mal signé' })
  async pdf(@Param('serial') serial: string): Promise<StreamableFile> {
    const { serial: s, bytes } = await this.certs.pdf(serial);
    return new StreamableFile(Buffer.from(bytes), {
      type: 'application/pdf',
      disposition: `attachment; filename="certificat-${s.replace(/[^A-Za-z0-9-]/g, '')}.pdf"`,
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
