import { Module } from '@nestjs/common';
import { CqrsModule } from '@nestjs/cqrs';
import { BillingModule } from '../billing/billing.module';
import { CertificateRenderer, CertificateSigner, CertificationRepository, SigningKeyStore } from './application/certification-ports';
import { PgSigningKeyStore } from './infrastructure/pg-signing-key.store';
import { PdfLibCertificateRenderer } from './infrastructure/certificate-pdf';
import { CertificationService } from './application/certification.service';
import { PracticeService } from './application/practice.service';
import { QuizRepository } from './application/ports';
import { Ed25519Signer } from './infrastructure/ed25519-signer';
import { PgCertificationRepository } from './infrastructure/pg-certification.repository';
import { PgQuizRepository } from './infrastructure/pg-quiz.repository';
import { CertificationController } from './interface/certification.controller';
import { QuizController } from './interface/quiz.controller';
import { PlacementRepository } from './application/placement-ports';
import { MyPlacementResultsHandler } from './application/placement.queries';
import { PlacementService } from './application/placement.service';
import { PgPlacementRepository } from './infrastructure/pg-placement.repository';
import { PlacementController } from './interface/placement.controller';

/** Évaluation : quiz d'entraînement, test de positionnement, examens de certification et certificats signés. */
@Module({
  imports: [CqrsModule, BillingModule],
  controllers: [QuizController, CertificationController, PlacementController],
  providers: [
    PracticeService,
    CertificationService,
    PlacementService,
    MyPlacementResultsHandler,
    { provide: PlacementRepository, useClass: PgPlacementRepository },
    { provide: QuizRepository, useClass: PgQuizRepository },
    { provide: CertificationRepository, useClass: PgCertificationRepository },
    { provide: SigningKeyStore, useClass: PgSigningKeyStore },
    { provide: CertificateSigner, useClass: Ed25519Signer },
    { provide: CertificateRenderer, useClass: PdfLibCertificateRenderer },
  ],
})
export class AssessmentModule {}
