import { ConflictException, ForbiddenException, GoneException, Injectable, Logger, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import {
  certificationTier,
  type CertificateDto, type CertificateLocale, type CertificatePaper, type CertificateSigningKeyDto, type CertificationDto,
  type ConfirmHolderDto, type ExamResultDto, type ExamSessionDto, type ExamSubmissionInput, type MySkillPassportDto, type RedirectDto, type SkillPassportDto,
} from '@sysmaster/contracts';
import { randomBytes, randomUUID } from 'node:crypto';
import { BillingService } from '../../billing/application/billing.service';
import type { AuthenticatedUser } from '../../iam/domain/identity';
import {
  canonical, canonicalV2, certificateStatus, eligibility, expiry, FORMAT_V1, isLate, isSerial, missingLabs, sameHolderName, serialFor,
} from '../domain/certification';
import { publicFramework } from '../domain/framework';
import { isPassportToken, publicPassport } from '../domain/passport';
import { score } from '../domain/scoring';
import { certificatePublicUrl, PublicUrl, verifyUrl } from '../../../shared/web/public-url';
import { examPaymentRequired, examPrice } from '../../billing/domain/billing';
import { CertificateRenderer, CertificateSigner, CertificationRepository, CertificationRow, ExamSession, StoredCertificate, UserCertState } from './certification-ports';

const CLOSED = 'Les certifications ne sont pas encore ouvertes sur cette plateforme.';

/**
 * Certifications (docs/03 §2.7) : conditions (prérequis, labs pratiques, délai après un échec),
 * examen chronométré tiré au sort dans la banque relue, correction côté serveur, certificat signé
 * et vérifiable publiquement. Les réponses d'un examen ne sont jamais renvoyées : la banque reste utile.
 *
 * Les examens ne s'ouvrent que si un certificat réussi pourra être signé ET vérifié : clé de
 * signature utilisable et adresse publique de vérification valable (voir public-url.ts).
 */
/** Labs réussis qui comptent pour cette certification. */
const countedLabs = (c: CertificationRow, state: UserCertState) => (c.labsWithoutHints ? state.unaidedLabs : state.solvedLabs);

@Injectable()
export class CertificationService {
  private readonly logger = new Logger(CertificationService.name);
  private readonly publicUrl: PublicUrl;

  constructor(
    private readonly repo: CertificationRepository,
    private readonly signer: CertificateSigner,
    private readonly billing: BillingService,
    private readonly renderer: CertificateRenderer,
  ) {
    this.publicUrl = certificatePublicUrl();
    if (this.publicUrl.problem) {
      this.logger.error(`Adresse publique des certificats refusée (SYSMASTER_PUBLIC_URL) : ${this.publicUrl.problem} Aucun examen ne sera ouvert.`);
    }
  }

  /** Un certificat émis maintenant pourrait-il être signé et vérifié publiquement ? */
  private get open(): boolean {
    return this.signer.ready && !this.publicUrl.problem;
  }

  async list(user: AuthenticatedUser | null, locale: CertificateLocale = 'fr'): Promise<CertificationDto[]> {
    const [rows, state, pay] = await Promise.all([this.repo.list(locale), user ? this.repo.userState(user.id) : null, this.billing.examContext(user?.id ?? null)]);
    return rows.map((c) => this.toDto(c, state, pay));
  }

  async get(code: string, user: AuthenticatedUser | null, locale: CertificateLocale = 'fr'): Promise<CertificationDto> {
    const c = await this.repo.find(code, locale);
    if (!c) throw new NotFoundException('Certification introuvable');
    const [state, pay] = await Promise.all([user ? this.repo.userState(user.id) : null, this.billing.examContext(user?.id ?? null)]);
    return { ...this.toDto(c, state, pay), framework: publicFramework(c.framework, locale, c.labs) };
  }

  /** Paiement d'une tentative : seulement si l'examen pourrait être passé tout de suite (pas de paiement pour rien). */
  async purchase(user: AuthenticatedUser, code: string, couponCode?: string): Promise<RedirectDto> {
    const c = await this.repo.find(code);
    if (!c) throw new NotFoundException('Certification introuvable');
    if (!this.open) throw new ServiceUnavailableException(CLOSED);
    const state = await this.repo.userState(user.id);
    if (state.openSessions.has(code)) throw new ConflictException('Un examen est déjà en cours pour cette certification.');
    const e = this.eligibilityFor(c, state);
    if (!e.eligible) throw new ForbiddenException({ message: 'Vous ne pouvez pas passer cet examen pour le moment.', reasons: e.reasons });
    return this.billing.purchaseExam(user.id, { code: c.code, title: c.title, listPriceCents: c.priceCents }, couponCode);
  }

  /** Ouvre l'examen, ou reprend la session en cours (même tirage, même échéance). */
  async start(user: AuthenticatedUser, code: string): Promise<ExamSessionDto> {
    const c = await this.repo.find(code);
    if (!c) throw new NotFoundException('Certification introuvable');
    const state = await this.repo.userState(user.id);
    const open = state.openSessions.get(code);
    if (open) {
      const s = await this.repo.session(open.id);
      if (s && !isLate(s.deadlineAt, new Date())) return this.sessionDto(s.id, c, s.startedAt, s.deadlineAt, s.questionIds);
      // Session abandonnée au-delà de l'échéance : close comme un échec, puis les règles habituelles s'appliquent.
      if (s) await this.repo.submit(s, { answers: {}, integrity: {}, score: 0, passed: false }, null);
      return this.start(user, code);
    }
    if (!this.open) throw new ServiceUnavailableException(CLOSED);
    const e = this.eligibilityFor(c, state);
    if (!e.eligible) throw new ForbiddenException({ message: 'Vous ne pouvez pas passer cet examen pour le moment.', reasons: e.reasons });
    // Paiement ouvert : une tentative payée est consommée ici (402 s'il n'y en a pas), rendue si l'ouverture échoue.
    const purchase = await this.billing.consumeExam(user.id, code, c.priceCents);
    let s;
    try {
      s = await this.repo.startSession(user.id, c);
    } catch (err) {
      if (purchase) await this.billing.releaseExam(purchase);
      throw err;
    }
    if (!s) {
      if (purchase) await this.billing.releaseExam(purchase);
      throw new ConflictException('Un examen est déjà en cours pour cette certification.');
    }
    if (purchase) await this.billing.linkExamSession(purchase, s.id);
    return this.sessionDto(s.id, c, s.startedAt, s.deadlineAt, s.questionIds);
  }

  async submit(user: AuthenticatedUser, sessionId: string, input: ExamSubmissionInput): Promise<ExamResultDto> {
    const s = await this.repo.session(sessionId);
    // La session appartient à la personne qui remet : jamais le résultat d'un autre.
    if (!s || s.userId !== user.id) throw new NotFoundException('Examen introuvable');
    if (s.submittedAt) throw new GoneException('Cet examen a déjà été remis.');
    const c = (await this.repo.find(s.code))!;
    const now = new Date();
    const late = isLate(s.deadlineAt, now);
    // On ne corrige que les questions servies : une réponse à une autre question est ignorée.
    const served = new Set(s.questionIds);
    const answers = late ? {} : Object.fromEntries(Object.entries(input.answers).filter(([id]) => served.has(id)));
    const r = score(await this.repo.key(s.questionIds), answers, c.passScore);

    let certificate: StoredCertificate | null = null;
    let issued = null;
    if (r.passed) issued = await this.issue(user, s, c, r.score, now);
    const closed = await this.repo.submit(s, { answers, integrity: { ...input.integrity }, score: r.score, passed: r.passed }, issued);
    if (!closed) throw new GoneException('Cet examen a déjà été remis.');
    if (issued) certificate = await this.repo.certificate(issued.serial);
    const nextAttemptAt = r.passed ? null : new Date(now.getTime() + c.retryAfterHours * 3_600_000).toISOString();
    return {
      score: r.score, passed: r.passed, correctCount: r.correctCount, total: r.total, passScore: c.passScore, late,
      certificate: certificate ? { serial: certificate.serial } : null, nextAttemptAt,
    };
  }

  /**
   * Certificat d'un examen réussi, signé en v2. Les conditions sont revérifiées au moment de la
   * délivrance : un lab exigé non réussi, ou un prérequis révoqué entre-temps, et aucun certificat.
   */
  private async issue(user: AuthenticatedUser, session: ExamSession, c: CertificationRow, examScore: number, now: Date) {
    const { id: examSessionId, frameworkVersion } = session;
    const state = await this.repo.userState(user.id);
    const labs = c.labs.map((l) => l.slug);
    const missing = missingLabs(labs, countedLabs(c, state));
    const lapsed = c.prerequisites.filter((p) => {
      const held = state.certificates.get(p.code);
      return !held || certificateStatus(held, now) !== 'valid';
    });
    if (missing.length > 0 || lapsed.length > 0) {
      this.logger.warn(`Examen ${examSessionId} réussi sans certificat : labs manquants [${missing.join(', ')}], prérequis non valides [${lapsed.map((p) => p.code).join(', ')}].`);
      return null;
    }
    // La clé active doit être connue des vérificateurs avant d'émettre ce qu'elle signe.
    await this.signer.prepare();
    const keyId = this.signer.activeKeyId;
    if (!keyId) throw new ServiceUnavailableException(CLOSED);
    const content = {
      keyId, id: randomUUID(), serial: serialFor(c.code, now, randomBytes(6)), code: c.code, frameworkVersion,
      userId: user.id, holderName: user.displayName, issuedAt: now, expiresAt: expiry(now, c.validityMonths),
      examSessionId, score: examScore, passScore: c.passScore, labs,
    };
    return {
      id: content.id, serial: content.serial, holderName: content.holderName, issuedAt: content.issuedAt, expiresAt: content.expiresAt,
      keyId, score: examScore, passScore: c.passScore, validatedLabs: labs, frameworkVersion,
      signature: this.signer.sign(canonicalV2(content)),
    };
  }

  /** Certificat enregistré ; 404 pour un numéro inconnu ou une saisie qui n'est pas un numéro (sans requête en base). */
  private async stored(serial: string, locale: CertificateLocale = 'fr'): Promise<StoredCertificate> {
    const s = serial.trim().toUpperCase();
    const c = isSerial(s) ? await this.repo.certificate(s, locale) : null;
    if (!c) throw new NotFoundException('Aucun certificat ne porte ce numéro.');
    return c;
  }

  /** Vérification publique : le nom n'apparaît que si le titulaire l'accepte ; la signature est vérifiée dans tous les cas. */
  async verify(serial: string, locale: CertificateLocale = 'fr'): Promise<CertificateDto> {
    const c = await this.stored(serial, locale);
    return this.certificateDto(c, c.holderNamePublic, locale);
  }

  /**
   * Certificat en PDF, seulement s'il est valide et que sa signature est bonne : on ne fabrique pas
   * un document propre pour un certificat révoqué, expiré ou falsifié, ni un QR code qui ne mène nulle part.
   * Le PDF porte le nom du titulaire : s'il l'a masqué, seul le titulaire connecté le télécharge.
   */
  async pdf(serial: string, locale: CertificateLocale, paper: CertificatePaper, requester: AuthenticatedUser | null = null): Promise<{ serial: string; bytes: Uint8Array }> {
    const stored = await this.stored(serial, locale);
    if (!stored.holderNamePublic && requester?.id !== stored.userId) {
      throw new ForbiddenException('Le titulaire a choisi de ne pas publier son nom : seul lui peut télécharger ce certificat.');
    }
    const c = await this.certificateDto(stored, true, locale);
    if (!c.signatureValid) throw new ConflictException('La signature de ce certificat est invalide : aucun PDF n’est délivré.');
    if (c.status !== 'valid') {
      throw new ConflictException(c.status === 'revoked' ? 'Ce certificat est révoqué : aucun PDF n’est délivré.' : 'Ce certificat est expiré : aucun PDF n’est délivré.');
    }
    if (this.publicUrl.problem) throw new ServiceUnavailableException('L’adresse publique de vérification n’est pas configurée : aucun PDF n’est délivré.');
    const bytes = await this.renderer.pdf({
      certificate: { ...c, holderName: stored.holderName },
      description: stored.description,
      // Labs validés et signés (v2) ; pour un ancien certificat, ceux qu'exige la certification.
      withLabs: stored.evaluatedLabs.length > 0,
      verifyUrl: verifyUrl(this.publicUrl.base, c.serial),
      locale,
      paper,
    });
    return { serial: c.serial, bytes };
  }

  /** Mes certificats : le titulaire voit toujours son nom, et son choix d'affichage public. */
  async mine(user: AuthenticatedUser, locale: CertificateLocale = 'fr'): Promise<CertificateDto[]> {
    return Promise.all((await this.repo.mine(user.id, locale)).map((c) => this.certificateDto(c, true, locale)));
  }

  /** Le titulaire affiche ou masque son nom sur la page publique ; 404 si le certificat n'est pas le sien. */
  async setHolderNamePublic(user: AuthenticatedUser, serial: string, holderNamePublic: boolean): Promise<void> {
    const s = serial.trim().toUpperCase();
    if (!isSerial(s) || !(await this.repo.setHolderNamePublic(s, user.id, holderNamePublic))) {
      throw new NotFoundException('Aucun certificat à votre nom ne porte ce numéro.');
    }
  }

  /**
   * Un tiers confirme le nom qu'on lui a donné (CV, candidature) : la réponse est oui ou non, le
   * nom enregistré n'est jamais renvoyé. Débit limité : on ne devine pas un nom par essais.
   */
  async confirmHolder(serial: string, name: string): Promise<ConfirmHolderDto> {
    const c = await this.stored(serial);
    return { matches: sameHolderName(name, c.holderName) };
  }

  async myPassport(user: AuthenticatedUser): Promise<MySkillPassportDto> {
    return { token: await this.repo.passportToken(user.id) };
  }

  /** Active ou désactive le passeport public. Désactiver efface l'adresse : la réactivation en donne une nouvelle. */
  async setPassport(user: AuthenticatedUser, enabled: boolean): Promise<MySkillPassportDto> {
    return { token: await this.repo.setPassport(user.id, enabled ? randomBytes(16).toString('base64url') : null) };
  }

  /** Page publique : les certificats sont relus et leur signature vérifiée à chaque visite. */
  async passport(token: string, locale: CertificateLocale = 'fr'): Promise<SkillPassportDto> {
    const owner = isPassportToken(token) ? await this.repo.passportOwner(token) : null;
    if (!owner) throw new NotFoundException('Ce passeport n’existe pas ou n’est plus public.');
    return publicPassport(await Promise.all((await this.repo.mine(owner, locale)).map((c) => this.certificateDto(c, c.holderNamePublic, locale))));
  }

  async revoke(serial: string, by: AuthenticatedUser, reason: string): Promise<CertificateDto> {
    const s = serial.trim().toUpperCase();
    if (!isSerial(s) || !(await this.repo.revoke(s, by.id, reason))) throw new NotFoundException('Certificat introuvable ou déjà révoqué.');
    // Réponse à l'administrateur : le certificat complet, nom compris.
    return this.certificateDto(await this.stored(s), true, 'fr');
  }

  publicKey(): string {
    const pem = this.signer.publicKeyPem();
    if (!pem) throw new ServiceUnavailableException('Aucune clé de signature configurée.');
    return pem;
  }

  /** Toutes les clés publiques reconnues, l'active comprise : de quoi vérifier hors ligne n'importe quel certificat. */
  async publicKeys(): Promise<CertificateSigningKeyDto[]> {
    return (await this.signer.publicKeys()).map((k) => ({
      keyId: k.keyId, algorithm: 'ed25519' as const, publicKeyPem: k.publicKeyPem, active: k.active, dev: k.isDev, firstSeenAt: k.firstSeenAt.toISOString(),
    }));
  }

  private eligibilityFor(c: CertificationRow, state: UserCertState) {
    const now = new Date();
    return eligibility({
      now,
      bankSize: c.bankSize,
      questionCount: c.questionCount,
      labs: c.labs.map((l) => ({ ...l, solved: countedLabs(c, state).has(l.slug) })),
      labsWithoutHints: c.labsWithoutHints,
      prerequisites: c.prerequisites.map((p) => {
        const held = state.certificates.get(p.code);
        return { ...p, held: !!held && certificateStatus(held, now) === 'valid' };
      }),
      current: state.certificates.get(c.code) ?? null,
      lastFailureAt: state.lastFailures.get(c.code) ?? null,
      retryAfterHours: c.retryAfterHours,
    });
  }

  private toDto(c: CertificationRow, state: UserCertState | null, pay: { enabled: boolean; discountPct: number; credits: Set<string> }): CertificationDto {
    const amountCents = examPrice(c.priceCents, pay.discountPct);
    const now = new Date();
    const held = state?.certificates.get(c.code);
    const e = state ? this.eligibilityFor(c, state) : null;
    const open = state?.openSessions.get(c.code);
    return {
      code: c.code, title: c.title, description: c.description, level: c.level, tier: certificationTier(c.level), validityMonths: c.validityMonths, priceCents: c.priceCents,
      exam: { questionCount: c.questionCount, timeLimitS: c.timeLimitS, passScore: c.passScore, retryAfterHours: c.retryAfterHours, available: this.open && c.bankSize >= c.questionCount },
      payment: { required: examPaymentRequired(pay.enabled, amountCents), amountCents, discountPct: pay.discountPct },
      requirements: [
        ...c.prerequisites.map((p) => {
          const h = state?.certificates.get(p.code);
          return { kind: 'prerequisite' as const, ref: p.code, title: p.title, met: state ? !!h && certificateStatus(h, now) === 'valid' : null };
        }),
        ...c.labs.map((l) => ({ kind: 'lab' as const, ref: l.slug, title: l.title, withoutHints: c.labsWithoutHints, met: state ? countedLabs(c, state).has(l.slug) : null })),
      ],
      me: state && e ? {
        eligible: e.eligible && !open,
        reasons: e.reasons,
        nextAttemptAt: e.nextAttemptAt?.toISOString() ?? null,
        certificate: held ? { serial: held.serial, status: certificateStatus(held, now) } : null,
        openSession: open && !isLate(open.deadlineAt, now) ? { id: open.id, deadlineAt: open.deadlineAt.toISOString() } : null,
        paid: pay.credits.has(c.code),
      } : null,
    };
  }

  private async sessionDto(id: string, c: CertificationRow, startedAt: Date, deadlineAt: Date, ids: string[]): Promise<ExamSessionDto> {
    return {
      id, certificationCode: c.code, certificationTitle: c.title, startedAt: startedAt.toISOString(), deadlineAt: deadlineAt.toISOString(),
      passScore: c.passScore, questions: await this.repo.questions(ids),
    };
  }

  /** `revealName` : afficher le nom du titulaire (lui-même, un administrateur, ou s'il l'a rendu public). */
  private async certificateDto(c: StoredCertificate, revealName: boolean, locale: CertificateLocale): Promise<CertificateDto> {
    const check = await this.signer.verify(signedPayload(c), c.signature, c.keyId);
    return {
      serial: c.serial, holderName: revealName ? c.holderName : null, holderNamePublic: c.holderNamePublic,
      certification: { code: c.code, title: c.title, level: c.level, tier: certificationTier(c.level), description: c.description },
      evaluation: { passScore: c.passScore, labs: c.evaluatedLabs, labsSigned: c.validatedLabs !== null },
      framework: publicFramework(c.framework, locale, c.evaluatedLabs),
      issuedAt: c.issuedAt.toISOString(), expiresAt: c.expiresAt?.toISOString() ?? null,
      status: certificateStatus(c, new Date()), revokedAt: c.revokedAt?.toISOString() ?? null, revokeReason: c.revokeReason,
      signatureValid: check.valid, signatureFormat: c.signatureFormat, signatureKeyId: check.keyId ?? c.keyId,
    };
  }
}

/**
 * Contenu signé tel qu'il a été signé, d'après les valeurs en base : une valeur modifiée après la
 * signature (nom, dates, score, labs…) donne un autre contenu, et la signature ne correspond plus.
 */
export function signedPayload(c: StoredCertificate): string {
  if (c.signatureFormat === FORMAT_V1) {
    return canonical({ serial: c.serial, code: c.code, holderName: c.holderName, issuedAt: c.issuedAt, expiresAt: c.expiresAt });
  }
  return canonicalV2({
    keyId: c.keyId ?? '', id: c.id, serial: c.serial, code: c.code, frameworkVersion: c.frameworkVersion, userId: c.userId,
    holderName: c.holderName, issuedAt: c.issuedAt, expiresAt: c.expiresAt, examSessionId: c.examSessionId ?? '',
    score: c.score ?? -1, passScore: c.passScore ?? -1, labs: c.validatedLabs ?? [],
  });
}
