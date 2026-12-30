import type { CertificateDto, CertificateLocale, CertificatePaper, Difficulty, FrameworkContent } from '@sysmaster/contracts';
import type { SignatureFormat } from '../domain/certification';
import type { KeyedQuestion } from '../domain/scoring';

/** Mise en page du certificat en PDF, avec un QR code vers la page de vérification. */
/** Ce que le PDF affiche, déjà dans la langue choisie (intitulé et description de la certification). */
export interface CertificatePdfInput {
  /** Le PDF porte toujours le nom du titulaire. */
  certificate: CertificateDto & { holderName: string };
  /** Description de la certification (compétences évaluées), dans la langue du PDF. */
  description: string;
  /** La certification exige des labs pratiques : la mention de réussite les cite. */
  withLabs: boolean;
  verifyUrl: string;
  locale: CertificateLocale;
  paper: CertificatePaper;
}

export abstract class CertificateRenderer {
  abstract pdf(input: CertificatePdfInput): Promise<Uint8Array>;
}

/** Clé publique connue : celle qui signe aujourd'hui et toutes celles qui ont signé un certificat. */
export interface SigningKeyRecord {
  keyId: string;
  publicKeyPem: string;
  isDev: boolean;
  firstSeenAt: Date;
}

/** Conserve les clés publiques : une rotation ne rend jamais invérifiables les anciens certificats. */
export abstract class SigningKeyStore {
  /** Enregistre la clé si elle est nouvelle (sans effet sinon). */
  abstract register(key: { keyId: string; publicKeyPem: string; isDev: boolean }): Promise<void>;
  abstract all(): Promise<SigningKeyRecord[]>;
}

/**
 * Résultat d'une vérification. `valid` n'est vrai que si la signature correspond au contenu ET
 * provient d'une clé reconnue ; la raison sert au diagnostic, jamais à adoucir un échec.
 */
export interface SignatureCheck {
  valid: boolean;
  /** Clé qui a signé, quand on la connaît. */
  keyId: string | null;
  reason: 'ok' | 'mismatch' | 'unknown_key' | 'dev_key_in_production' | 'no_key';
}

export abstract class CertificateSigner {
  /** false si aucune clé n'est utilisable : on n'ouvre alors aucun examen. */
  abstract readonly ready: boolean;
  /** Identifiant de la clé qui signe les nouveaux certificats. */
  abstract readonly activeKeyId: string | null;
  /** Enregistre la clé active parmi les clés connues ; à attendre avant de signer un certificat. */
  abstract prepare(): Promise<void>;
  abstract sign(payload: string): string;
  /** keyId null (ancien certificat v1) : essaie chaque clé connue. */
  abstract verify(payload: string, signature: string, keyId: string | null): Promise<SignatureCheck>;
  abstract publicKeyPem(): string;
  abstract publicKeys(): Promise<(SigningKeyRecord & { active: boolean })[]>;
}

export interface CertificationRow {
  code: string;
  title: string;
  description: string;
  level: Difficulty;
  validityMonths: number | null;
  priceCents: number;
  questionCount: number;
  timeLimitS: number;
  passScore: number;
  retryAfterHours: number;
  /** Questions relues (choix unique ou multiple) disponibles pour l'examen. */
  bankSize: number;
  /** Référentiel publié, s'il y en a un (jamais un brouillon). */
  framework: PublishedFramework | null;
  labs: { slug: string; title: string }[];
  /** Un lab exigé ne compte que s'il a été réussi sans indice. */
  labsWithoutHints: boolean;
  prerequisites: { code: string; title: string }[];
}

export interface StoredCertificate {
  id: string;
  serial: string;
  code: string;
  /** Intitulé et description dans la langue demandée (sinon en français). */
  title: string;
  description: string;
  level: Difficulty;
  userId: string;
  holderName: string;
  /** Le titulaire accepte que son nom s'affiche publiquement (hors contenu signé). */
  holderNamePublic: boolean;
  issuedAt: Date;
  expiresAt: Date | null;
  revokedAt: Date | null;
  revokeReason: string | null;
  signature: string;
  signatureFormat: SignatureFormat;
  keyId: string | null;
  /** Champs signés en v2 (null pour un certificat v1). */
  examSessionId: string | null;
  score: number | null;
  passScore: number | null;
  validatedLabs: string[] | null;
  frameworkVersion: string | null;
  /** Labs évalués, avec leur intitulé : les labs signés (v2), sinon ceux qu'exige la certification. */
  evaluatedLabs: { slug: string; title: string }[];
  /** Contenu du référentiel que désigne frameworkVersion. */
  framework: PublishedFramework | null;
}

/** Version publiée (ou retirée depuis) d'un référentiel. */
export interface PublishedFramework {
  label: string;
  version: number;
  content: FrameworkContent;
}

export interface UserCertState {
  solvedLabs: Set<string>;
  /** Parmi eux, ceux réussis au moins une fois sans aucun indice. */
  unaidedLabs: Set<string>;
  /** Derniers certificats de l'utilisateur, par code de certification. */
  certificates: Map<string, StoredCertificate>;
  /** Dernier échec, par code de certification. */
  lastFailures: Map<string, Date>;
  openSessions: Map<string, { id: string; deadlineAt: Date }>;
}

export interface ExamSession {
  id: string;
  code: string;
  userId: string;
  questionIds: string[];
  startedAt: Date;
  deadlineAt: Date;
  submittedAt: Date | null;
  /** Référentiel en vigueur à l'ouverture de l'examen. */
  frameworkVersion: string | null;
}

/** Certificat à émettre, toujours au format v2 (voir canonicalV2). */
export interface NewCertificate {
  id: string;
  serial: string;
  holderName: string;
  issuedAt: Date;
  expiresAt: Date | null;
  signature: string;
  keyId: string;
  score: number;
  passScore: number;
  validatedLabs: string[];
  frameworkVersion: string | null;
}

export abstract class CertificationRepository {
  /** Catalogue dans la langue demandée (intitulé et description traduits s'ils existent, sinon en français). */
  abstract list(locale?: CertificateLocale): Promise<CertificationRow[]>;
  abstract find(code: string, locale?: CertificateLocale): Promise<CertificationRow | null>;
  abstract userState(userId: string): Promise<UserCertState>;
  /** Tire les questions au sort et ouvre la session ; null si une session est déjà ouverte (course). */
  abstract startSession(userId: string, c: CertificationRow): Promise<ExamSession | null>;
  abstract session(id: string): Promise<ExamSession | null>;
  /** Questions servies, sans les réponses, dans l'ordre du tirage. */
  abstract questions(ids: string[]): Promise<{ id: string; type: 'single' | 'multiple'; promptMd: string; choices: { id: string; text: string }[] }[]>;
  abstract key(ids: string[]): Promise<KeyedQuestion[]>;
  /**
   * Clôt la session (une seule fois) et, si le certificat est fourni, l'émet avec l'événement
   * assessment.certificate.issued.v1. false si la session était déjà close.
   */
  abstract submit(
    s: ExamSession,
    result: { answers: Record<string, string[]>; integrity: Record<string, number>; score: number; passed: boolean },
    certificate: NewCertificate | null,
  ): Promise<boolean>;
  /** `locale` : langue de l'intitulé et de la description de la certification. */
  abstract certificate(serial: string, locale?: CertificateLocale): Promise<StoredCertificate | null>;
  abstract mine(userId: string, locale?: CertificateLocale): Promise<StoredCertificate[]>;
  /** Le titulaire affiche ou masque son nom (tracé) ; false si le certificat n'est pas le sien. */
  abstract setHolderNamePublic(serial: string, userId: string, holderNamePublic: boolean): Promise<boolean>;
  /** Jeton du passeport public de cette personne, null s'il est désactivé. */
  abstract passportToken(userId: string): Promise<string | null>;
  /** Active le passeport avec ce jeton (sans effet s'il l'est déjà) ou le supprime (null) ; tracé. Rend le jeton en vigueur. */
  abstract setPassport(userId: string, token: string | null): Promise<string | null>;
  /** Titulaire (compte actif) du passeport qui porte ce jeton. */
  abstract passportOwner(token: string): Promise<string | null>;
  /** Révoque et inscrit l'action dans platform.audit_log, dans la même transaction. */
  abstract revoke(serial: string, by: string, reason: string): Promise<boolean>;
}
