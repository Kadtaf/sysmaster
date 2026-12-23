import type { AuthenticatedUser } from '../../iam/domain/identity';
import { KnowledgeSnapshot, Symptom } from '../domain/model';
import { DeductionResult } from '../domain/model';
import type { FeedbackSample } from '../domain/calibration';

/** Port de lecture des connaissances de diagnostic (règles, causes, symptômes). */
export abstract class DiagnosticKnowledgePort {
  /** `locale` autre que 'fr' : textes traduits quand la traduction suit encore la version française. */
  abstract load(platform: string, locale?: 'fr' | 'en'): Promise<KnowledgeSnapshot>;
  abstract listSymptoms(platform: string, locale?: 'fr' | 'en'): Promise<Symptom[]>;
}

export interface NewDiagnosticSession {
  userId: string | null;
  platform: string;
  description: string;
  symptoms: { code: string; source: 'user_selected' | 'extracted_text' | 'extracted_ai' }[];
  result: DeductionResult;
}

/**
 * Port d'écriture. L'adaptateur DOIT enregistrer la session, ses hypothèses et l'événement
 * `diagnostic.session.completed.v1` dans la même transaction (pattern outbox).
 */
export abstract class DiagnosticSessionRepository {
  abstract saveCompleted(session: NewDiagnosticSession): Promise<string>;
}

export interface AssistedExtraction {
  codes: string[];
  quotes: { code: string; quote: string; source: 'description' | 'evidence' }[];
  logFindings: { summary: string; quote: string }[];
  remainingToday: number;
}

/**
 * Repérage des symptômes par l'IA. Facultatif : sans lui (ou s'il est indisponible), le diagnostic
 * continue avec l'extraction par synonymes. L'adaptateur applique le quota et enregistre l'usage.
 */
export abstract class AssistedSymptomExtractor {
  /** Lève SymptomExtractionUnavailableError si le service IA ne répond pas, SymptomExtractionLimitError si l'offre est épuisée ce mois-ci. */
  abstract extract(user: AuthenticatedUser, platform: string, description: string, evidence: string, catalogue: Symptom[], language: 'fr' | 'en'): Promise<AssistedExtraction>;
}

export class SymptomExtractionUnavailableError extends Error {}
/** Plafond mensuel de l'offre atteint : le diagnostic continue par mots-clés, avec ce message. */
export class SymptomExtractionLimitError extends Error {}

/** Retours « cette piste a-t-elle résolu ? » et lecture de ces retours pour la calibration. */
export abstract class DiagnosticFeedbackRepository {
  /** La session si elle appartient à cet utilisateur, sinon null (pas de distinction, pour ne rien révéler). */
  abstract findOwned(sessionId: string, userId: string): Promise<{ createdAt: Date; ranked: string[] } | null>;
  /** Enregistre (ou remplace) le retour ; renvoie sa date. */
  abstract record(sessionId: string, resolved: boolean, causeCode: string | null): Promise<Date>;
  /** Les derniers diagnostics de cet utilisateur, depuis `since`. */
  abstract listMine(userId: string, since: Date, limit: number, locale?: 'fr' | 'en'): Promise<OwnSessionRow[]>;
  /** Retours donnés depuis `since` sur une plateforme, avec les pistes proposées et les symptômes. */
  abstract samples(platform: string, since: Date): Promise<FeedbackSample[]>;
}

export interface OwnSessionRow {
  id: string;
  platform: string;
  description: string;
  createdAt: Date;
  hypotheses: { cause: string; label: string }[];
  resolved: boolean | null;
  resolvedCause: string | null;
  feedbackAt: Date | null;
}
