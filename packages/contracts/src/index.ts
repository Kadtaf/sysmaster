/**
 * Contrats partagés entre le web et l'API : types de lecture et schémas de validation.
 * Règle : ce paquet ne contient aucune logique métier, seulement des formes de données.
 */
import { z } from 'zod';

export const PLATFORMS = [
  'windows', 'linux', 'macos', 'ios', 'ipados', 'android', 'network', 'cloud',
  'security', 'devops', 'docker', 'kubernetes', 'postgresql', 'mysql', 'software', 'cross_platform',
] as const;
export type Platform = (typeof PLATFORMS)[number];

/** Plateformes couvertes par la base de fiches commandes (filtre de recherche du site et de l'application). */
export const COMMAND_PLATFORMS = ['linux', 'windows', 'docker', 'kubernetes', 'postgresql'] as const satisfies readonly Platform[];
/** Nombre maximal de fiches renvoyées par une recherche (GET /kb/commands). */
export const COMMAND_SEARCH_LIMIT = 50;

export const RISK_LEVELS = ['none', 'low', 'medium', 'high', 'critical'] as const;
export type RiskLevel = (typeof RISK_LEVELS)[number];

export const DIFFICULTIES = ['beginner', 'intermediate', 'advanced', 'expert'] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];

/**
 * Niveaux affichés des certifications. Ils se déduisent de la difficulté, qui reste la donnée en
 * base : débutant → Foundation, intermédiaire et avancé → Professional, expert → Expert. Aucun
 * code, titre ni certificat déjà délivré ne change.
 */
export const CERTIFICATION_TIERS = ['foundation', 'professional', 'expert'] as const;
export type CertificationTier = (typeof CERTIFICATION_TIERS)[number];
const TIER_OF: Readonly<Record<Difficulty, CertificationTier>> = {
  beginner: 'foundation', intermediate: 'professional', advanced: 'professional', expert: 'expert',
};
export const certificationTier = (level: Difficulty): CertificationTier => TIER_OF[level];
/** Langues des certificats PDF (identifiant et signature identiques dans toutes les langues). */
export const CERTIFICATE_LOCALES = ['fr', 'en'] as const;
export type CertificateLocale = (typeof CERTIFICATE_LOCALES)[number];
/** Formats de papier du PDF : A4 (Europe) ou US Letter (États-Unis), en paysage. */
export const CERTIFICATE_PAPERS = ['a4', 'letter'] as const;
export type CertificatePaper = (typeof CERTIFICATE_PAPERS)[number];

// ---------- Knowledge base ----------
export interface RiskItem { level: RiskLevel; text: string }
export interface CommonError { error: string; cause: string; fix: string }
export interface CommandParameter { flag: string; description: string; riskLevel: RiskLevel }
export interface CommandExample { title: string; code: string; explanation: string; isRealCase: boolean }
export interface CommandAlternative { slug: string; name: string; note: string }
export interface SourceRef { title: string; url: string; publisher: string }

export interface CommandSummary {
  slug: string;
  name: string;
  platform: Platform;
  summary: string;
  difficulty: Difficulty;
  riskLevel: RiskLevel;
  /** Langue des textes renvoyés : la fiche française fait foi, la traduction est servie si elle existe. */
  contentLocale: ContentLocale;
}

export type ContentLocale = 'fr' | 'en';

/** Traduction servie : relue ou non par une personne du métier, à reprendre si la fiche française a changé depuis. */
export interface CommandTranslationInfo { locale: 'en'; reviewed: boolean; outdated: boolean }
/** Traduction d'un cours ou d'un parcours : même forme que pour les fiches. */
export type ContentTranslationInfo = CommandTranslationInfo;

export interface CommandDetail extends CommandSummary {
  shell: string | null;
  history: string | null;
  internals: string | null;
  syntax: string;
  why: string;
  whenToUse: string;
  context: string | null;
  bestPractices: string[];
  commonErrors: CommonError[];
  risks: RiskItem[];
  requiresAdmin: boolean;
  /** true si l'interface doit masquer la commande jusqu'à lecture des risques (règle P-2). */
  maskedUntilRisksRead: boolean;
  /** false pour les commandes critiques : pas de bouton copier (règle P-2). */
  copyAllowed: boolean;
  parameters: CommandParameter[];
  examples: CommandExample[];
  alternatives: CommandAlternative[];
  sources: SourceRef[];
  /** null : fiche servie en français (langue demandée française, ou pas encore traduite). */
  translation: CommandTranslationInfo | null;
}

// ---------- Learning ----------
export interface LearningPathSummary {
  slug: string;
  title: string;
  summary: string;
  career: string | null;
  difficulty: Difficulty;
  estHours: number | null;
  courseCount: number;
  /** Langue des textes renvoyés : 'en' quand une traduction existe pour la langue demandée. */
  contentLocale: ContentLocale;
}

// ---------- Diagnostic ----------
export const AnalyzeRequestSchema = z
  .object({
    platform: z.enum(PLATFORMS).default('windows'),
    description: z.string().trim().max(5000).optional(),
    symptoms: z.array(z.string().max(64)).max(30).optional(),
    evidence: z.string().max(100_000).optional(),
    /** Repérage des symptômes par l'IA (connecté, compte dans le quota quotidien) ; sinon par synonymes. */
    useAi: z.boolean().default(false),
  })
  .refine((v) => Boolean(v.description?.length || v.symptoms?.length || v.evidence?.length), {
    message: 'Décrivez le problème, sélectionnez au moins un symptôme ou fournissez un extrait de journal.',
  });
export type AnalyzeRequest = z.infer<typeof AnalyzeRequestSchema>;

export interface ActionStep { step: string; why: string; risk: RiskLevel }

export interface HypothesisDto {
  cause: string;
  label: string;
  probability: number;
  explanation: string;
  reasoning: string[];
  actionPlan: ActionStep[];
}

export interface SymptomExtraction {
  /** « ai » : repérés par le modèle (citation vérifiée) ; « rules » : par synonymes. */
  method: 'ai' | 'rules';
  /** Pourquoi la méthode demandée n'a pas pu servir (IA indisponible…), ou null. */
  note: string | null;
  /** Pour chaque symptôme repéré par l'IA, le passage du texte de l'utilisateur qui le montre. */
  quotes: { code: string; label: string; quote: string; source: 'description' | 'evidence' }[];
  /** Lignes du journal relevées par l'IA, expliquées en une phrase. */
  logFindings: { summary: string; quote: string }[];
  remainingToday: number | null;
}

/** Lecture d'une capture par le modèle de vision (POST /diagnostic/screenshot, multipart, champ `image`). */
export const SCREENSHOT_UPLOAD_MAX_BYTES = 5 * 1024 * 1024;
export const SCREENSHOT_UPLOAD_TYPES = ['image/png', 'image/jpeg', 'image/webp'] as const;
export interface ScreenshotReadingDto {
  /** Texte recopié par le modèle, déjà masqué (e-mails, secrets…). */
  visibleText: string;
  /** Ce que montre la capture, sans cause ni solution. */
  description: string;
  /** Faux si l'image n'est pas une capture d'écran. */
  isScreenshot: boolean;
  /** Données personnelles retirées de la réponse, par nature. */
  masked: Record<string, number>;
  remainingToday: number;
}

/** Outil « deduction.rank » du service IA (POST /ai/deduction, interne). */
export const AiDeductionRequestSchema = z.object({
  platform: z.enum(PLATFORMS).nullable().default(null),
  text: z.string().trim().min(1).max(5000),
  /** Langue de la question : symptômes reconnus aussi par leurs mots anglais, textes du moteur traduits. */
  language: z.enum(['fr', 'en']).default('fr'),
});

export interface AnalyzeResponse {
  sessionId: string | null;
  detectedSymptoms: { code: string; label: string }[];
  extraction: SymptomExtraction;
  matchedEvidence: { name: string; cause: string }[];
  confidence: number;
  hypotheses: HypothesisDto[];
  clarifyingQuestions: { symptom: string; question: string }[];
}

export interface SymptomDto { code: string; label: string; platform: Platform }

/**
 * Retour sur une session (POST /diagnostic/sessions/:id/feedback, propriétaire connecté).
 * `causeCode` : la piste qui a résolu, parmi celles proposées ; null si résolu autrement.
 */
export const DiagnosticFeedbackSchema = z
  .object({
    resolved: z.boolean(),
    causeCode: z.string().trim().min(1).max(80).nullable().default(null),
  })
  .refine((v) => v.resolved || v.causeCode === null, {
    message: 'Une piste ne se désigne que si le problème est résolu.',
    path: ['causeCode'],
  });
export type DiagnosticFeedback = z.infer<typeof DiagnosticFeedbackSchema>;
export interface DiagnosticFeedbackDto {
  sessionId: string;
  resolved: boolean;
  causeCode: string | null;
  recordedAt: string;
}

/** Mes diagnostics récents (GET /diagnostic/sessions), pour revenir dire si une piste a résolu. */
export interface DiagnosticSessionSummaryDto {
  id: string;
  platform: Platform;
  /** Début de la description, tronqué. */
  description: string;
  createdAt: string;
  /** Les trois premières pistes proposées. */
  hypotheses: { cause: string; label: string }[];
  feedback: { resolved: boolean; causeCode: string | null; recordedAt: string } | null;
  /** Faux au-delà du délai de retour. */
  feedbackOpen: boolean;
}

/** Rapport de calibration (GET /diagnostic/calibration, relecteurs) : des propositions, jamais appliquées seules. */
export interface CalibrationSuggestionDto {
  kind: 'prior' | 'likelihood' | 'new_rule';
  symptom: { code: string; label: string } | null;
  current: number | null;
  suggested: number;
  sample: number;
  reason: string;
}
export interface CalibrationCauseDto {
  code: string;
  label: string;
  prior: number;
  /** Retours où la cause était proposée en premier. */
  proposedFirst: number;
  /** Retours où cette cause a résolu, et parmi eux ceux où elle était en tête. */
  confirmed: number;
  confirmedFirst: number;
  /** En tête, mais le problème n'a pas été résolu par elle. */
  rejectedFirst: number;
  suggestions: CalibrationSuggestionDto[];
}
export interface CalibrationReportDto {
  platform: Platform;
  days: number;
  feedbackCount: number;
  resolvedCount: number;
  /** Part des résolutions par une piste proposée où elle était en tête / parmi les trois premières. */
  top1Rate: number | null;
  top3Rate: number | null;
  /** Résolu, mais par aucune des pistes proposées : connaissance manquante. */
  resolvedElsewhere: number;
  minSample: number;
  causes: CalibrationCauseDto[];
}

// ---------- Événements (CloudEvents data) ----------
export interface DiagnosticSessionCompletedV1 {
  sessionId: string;
  userId: string | null;
  platform: Platform;
  topCause: string | null;
  confidence: number;
}

export interface LabSolvedV1 {
  instanceId: string;
  labSlug: string;
  userId: string;
  hintsUsed: number;
  score: number;
}

// ---------- Académie (Phase 2) ----------
export type LessonStatus = 'completed' | 'available' | 'locked';
export type LessonType = 'reading' | 'video' | 'interactive' | 'lab' | 'quiz' | 'case_study';

export interface EnrollmentDto {
  pathSlug: string;
  pathTitle: string;
  progressPct: number;
  startedAt: string;
  completedAt: string | null;
}

export interface PathCourseDto {
  slug: string;
  title: string;
  summary: string;
  platform: Platform;
  difficulty: Difficulty;
  isPremium: boolean;
  lessonCount: number;
  completedCount: number;
  contentLocale: ContentLocale;
}

export interface LearningPathDetail extends LearningPathSummary {
  courses: PathCourseDto[];
  /** null si l'utilisateur n'est pas connecté ou pas inscrit. */
  enrollment: EnrollmentDto | null;
  /** null si le parcours est servi en français. */
  translation: ContentTranslationInfo | null;
}

export interface LessonRef {
  id: string;
  slug: string;
  title: string;
  type: LessonType;
  estMinutes: number | null;
  /** null pour un visiteur anonyme : la progression n'existe que pour un compte. */
  status: LessonStatus | null;
  /** Cours vendu sur la marketplace, sans accès : la leçon ne s'ouvre qu'après achat (la première reste en aperçu). */
  paywalled: boolean;
}

export interface CourseDetail {
  slug: string;
  title: string;
  summary: string;
  platform: Platform;
  difficulty: Difficulty;
  isPremium: boolean;
  modules: { title: string; lessons: LessonRef[] }[];
  /**
   * À connaître avant ce cours, déduit du graphe de compétences (conseil, rien n'est verrouillé).
   * `completed` : cours terminé par l'apprenant connecté, null sans compte.
   */
  prerequisites: { slug: string; title: string; skills: { code: string; name: string }[]; completed: boolean | null }[];
  /** Cours vendu sur la marketplace (null s'il est libre). */
  sale: CourseSaleDto | null;
  /** Langue des textes du cours ; translation est null s'il est servi en français. */
  contentLocale: ContentLocale;
  translation: ContentTranslationInfo | null;
}

/** Cours ou lab vendu sur la marketplace, vu par la personne qui le consulte. */
export interface CourseSaleDto {
  productId: string;
  priceCents: number;
  currency: string;
  /** Faux quand la mise en vente est retirée : l'aperçu reste, l'achat non. */
  onSale: boolean;
  /** Nom abrégé de l'auteur ou de l'autrice. */
  seller: string;
  /** null sans compte. */
  hasAccess: boolean | null;
  /** Le paiement en ligne est ouvert. */
  paymentEnabled: boolean;
}

export interface LessonDetail extends LessonRef {
  courseSlug: string;
  courseTitle: string;
  moduleTitle: string;
  contentMd: string;
  objectives: string[];
  blockedBy: { slug: string; title: string } | null;
  previous: { slug: string; title: string } | null;
  next: { slug: string; title: string } | null;
  /** Langue du contenu de la leçon ; translation est null s'il est servi en français. */
  contentLocale: ContentLocale;
  translation: ContentTranslationInfo | null;
}

export interface CompleteLessonResult {
  lessonId: string;
  alreadyCompleted: boolean;
  next: { slug: string; title: string } | null;
  enrollments: EnrollmentDto[];
}

// Événement
export interface LessonCompletedV1 {
  userId: string;
  lessonId: string;
  courseId: string;
  completedAt: string;
  /** Durée estimée de la leçon (les consommateurs n'ont pas à lire le schéma learning). */
  estMinutes: number | null;
}

export interface PathCompletedV1 {
  userId: string;
  pathId: string;
}

// --- Gamification et tableau de bord (Phase 2) ---

export interface BadgeDto {
  code: string;
  name: string;
  description: string;
  icon: string;
  rarity: 'common' | 'rare' | 'epic' | 'legendary' | string;
  earnedAt: string | null;
}

export interface GamificationProfileDto {
  totalXp: number;
  level: number;
  levelTitle: string;
  /** Seuil d'XP du niveau actuel. */
  currentLevelXp: number;
  nextLevel: { level: number; title: string; minXp: number } | null;
  streakDays: number;
  longestStreak: number;
  lessonsCompleted: number;
  diagnosticsCompleted: number;
  pathsCompleted: number;
  showInLeaderboard: boolean;
  badges: BadgeDto[];
  recentXp: { amount: number; reason: string; at: string }[];
}

export interface LeaderboardEntryDto {
  position: number;
  /** Nom abrégé (« Alice M. ») : jamais l'e-mail ni le nom complet. */
  name: string;
  totalXp: number;
  level: number;
  isMe: boolean;
}

export interface LeaderboardDto {
  top: LeaderboardEntryDto[];
  me: LeaderboardEntryDto | null;
}

export interface SkillProgressDto {
  code: string;
  name: string;
  platform: Platform;
  totalLessons: number;
  completedLessons: number;
  pct: number;
}

export interface RecommendationDto {
  kind: 'start' | 'continue';
  text: string;
  href: string;
}

export interface DashboardDto {
  gamification: GamificationProfileDto;
  enrollments: EnrollmentDto[];
  skills: SkillProgressDto[];
  strengths: SkillProgressDto[];
  weaknesses: SkillProgressDto[];
  recommendations: RecommendationDto[];
}

// --- Back-office éditorial (Phase 2) ---

const text = (max: number) => z.string().trim().max(max);
const req = (max: number) => text(max).min(1, 'obligatoire');

/** Contenu complet d'une fiche commande, tel qu'un auteur le rédige (brouillon : tout peut être incomplet). */
export const CommandContentSchema = z.object({
  slug: text(80).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$|^$/, 'minuscules, chiffres et tirets'),
  name: text(80),
  platform: z.enum(PLATFORMS),
  shell: text(40).nullable().default(null),
  summary: text(500),
  history: text(4000).nullable().default(null),
  internals: text(8000).nullable().default(null),
  syntax: text(500),
  why: text(4000),
  whenToUse: text(4000),
  context: text(4000).nullable().default(null),
  riskLevel: z.enum(RISK_LEVELS),
  risks: z.array(z.object({ level: z.enum(RISK_LEVELS), text: req(1000) })).max(20).default([]),
  difficulty: z.enum(DIFFICULTIES),
  requiresAdmin: z.boolean().default(false),
  bestPractices: z.array(req(500)).max(30).default([]),
  commonErrors: z.array(z.object({ error: req(300), cause: req(1000), fix: req(1000) })).max(30).default([]),
  parameters: z.array(z.object({ flag: req(60), description: req(1000), riskLevel: z.enum(RISK_LEVELS) })).max(50).default([]),
  examples: z
    .array(z.object({ title: req(200), code: req(2000), explanation: req(2000), isRealCase: z.boolean().default(false) }))
    .max(30)
    .default([]),
  alternatives: z.array(z.object({ slug: req(80), note: req(1000) })).max(20).default([]),
  sources: z.array(z.object({ title: req(300), url: z.string().url().max(500), publisher: req(100) })).max(20).default([]),
});
export type CommandContent = z.infer<typeof CommandContentSchema>;

const slugRe = /^[a-z0-9]+(?:-[a-z0-9]+)*$|^$/;
const LESSON_TYPES_ = ['reading', 'video', 'interactive', 'lab', 'quiz', 'case_study'] as const;

/** Cours : plan complet (modules et leçons). Les leçons sont reconnues par leur identifiant d'URL. */
export const CourseContentSchema = z.object({
  slug: text(80).regex(slugRe, 'minuscules, chiffres et tirets'),
  title: text(200),
  summary: text(1000),
  platform: z.enum(PLATFORMS),
  difficulty: z.enum(DIFFICULTIES),
  isPremium: z.boolean().default(false),
  modules: z
    .array(
      z.object({
        title: text(200),
        lessons: z
          .array(
            z.object({
              slug: text(80).regex(slugRe, 'minuscules, chiffres et tirets'),
              title: text(200),
              type: z.enum(LESSON_TYPES_),
              estMinutes: z.number().int().min(1).max(600).nullable().default(null),
              objectives: z.array(req(300)).max(10).default([]),
              contentMd: text(50000),
              skills: z.array(req(80)).max(10).default([]),
            }),
          )
          .max(50),
      }),
    )
    .max(30)
    .default([]),
});
export type CourseContent = z.infer<typeof CourseContentSchema>;

/** Parcours : présentation et suite ordonnée de cours publiés. */
export const PathContentSchema = z.object({
  slug: text(80).regex(slugRe, 'minuscules, chiffres et tirets'),
  title: text(200),
  summary: text(1000),
  career: text(60).nullable().default(null),
  difficulty: z.enum(DIFFICULTIES),
  estHours: z.number().int().min(1).max(2000).nullable().default(null),
  courses: z.array(req(80)).max(40).default([]),
});
export type PathContent = z.infer<typeof PathContentSchema>;

/** Cause de diagnostic : probabilité a priori, plan d'action, règles P(symptôme | cause) et indices de journaux. */
export const CauseContentSchema = z.object({
  code: text(60).regex(/^[a-z0-9]+(?:_[a-z0-9]+)*$|^$/, 'minuscules, chiffres et soulignés'),
  label: text(200),
  platform: z.enum(PLATFORMS),
  prior: z.number().gt(0).max(1),
  explanation: text(4000),
  actionPlan: z
    .array(z.object({ step: req(500), why: text(1000), risk: z.enum(RISK_LEVELS), commandSlug: text(80).nullable().default(null) }))
    .max(20)
    .default([]),
  rules: z
    .array(z.object({ symptom: req(60), likelihood: z.number().gt(0).lt(1), rationale: text(1000) }))
    .max(50)
    .default([]),
  evidencePatterns: z
    .array(
      z.object({
        name: req(120),
        source: z.enum(['windows_event', 'syslog', 'journald', 'docker', 'postgresql', 'nginx', 'apache', 'macos_log', 'screenshot_ocr']),
        pattern: req(500),
        boost: z.number().gt(0).max(50),
      }),
    )
    .max(20)
    .default([]),
  /** Symptômes à créer à la publication s'ils n'existent pas encore. */
  newSymptoms: z
    .array(z.object({ code: req(60).regex(/^[a-z0-9]+(?:_[a-z0-9]+)*$/, 'minuscules, chiffres et soulignés'), label: req(200), synonyms: z.array(req(100)).max(30).default([]) }))
    .max(20)
    .default([]),
});
export type CauseContent = z.infer<typeof CauseContentSchema>;

/**
 * Outils de l'assistant (docs/01 §8) :
 * - kb.search : fiches commandes SysMaster (pédagogie relue, risques) ;
 * - rag.search : documentation officielle (Microsoft Learn, Ubuntu, Docker…) ;
 * - deduction.rank : moteur de diagnostic, qui classe les causes probables d'une panne décrite.
 */
export const AGENT_TOOLS = ['kb.search', 'rag.search', 'deduction.rank'] as const;
export type AgentTool = (typeof AGENT_TOOLS)[number];
export const AGENT_TOOL_LABELS: Record<AgentTool, string> = {
  'kb.search': 'Fiches commandes SysMaster',
  'rag.search': 'Documentation officielle',
  'deduction.rank': 'Moteur de diagnostic (causes probables classées)',
};
export const AGENT_MODEL_TIERS = ['small', 'standard', 'large'] as const;
export type AgentModelTier = (typeof AGENT_MODEL_TIERS)[number];
/** Sources de documentation officielle indexées par le service IA (services/ai/sources.toml). */
export const OFFICIAL_DOC_SOURCES = [
  { id: 'microsoft-learn-windows-commands', label: 'Microsoft Learn – Commandes Windows' },
  { id: 'ubuntu-server', label: 'Ubuntu Server' },
  { id: 'postgresql', label: 'PostgreSQL' },
  { id: 'kubernetes', label: 'Kubernetes' },
  { id: 'docker', label: 'Docker' },
] as const;

/**
 * Profil d'agent IA : la mission (tuteur, diagnosticien) ou les consignes d'un domaine (Windows, Linux…)
 * ajoutées au socle de sécurité du service IA, qui, lui, ne se modifie pas ici.
 */
export const AgentProfileContentSchema = z.object({
  code: req(40).regex(/^[a-z][a-z0-9]*(?:_[a-z0-9]+)*$/, 'minuscules, chiffres et soulignés'),
  name: req(120),
  /** Ce que fait l'agent, en une phrase (affiché, non envoyé au modèle). */
  mission: z.string().trim().max(400).default(''),
  /** Consignes envoyées au modèle après le socle de sécurité. */
  systemPrompt: z.string().trim().max(4000).default(''),
  enabled: z.boolean().default(true),
  /**
   * Outils que l'agent peut utiliser pour préparer sa réponse. Ceux de la mission et du domaine
   * s'additionnent ; un profil sans outil garde ceux d'origine (voir AGENT_DEFAULT_TOOLS).
   */
  tools: z.array(z.enum(AGENT_TOOLS)).max(AGENT_TOOLS.length).default([]),
  /** Domaine : documentation officielle consultée en priorité (identifiants de OFFICIAL_DOC_SOURCES). Vide : toutes. */
  docSources: z.array(z.string().max(60)).max(10).default([]),
  /** Gamme de modèle : « large » pour un raisonnement plus poussé (plus cher), « small » pour une tâche simple. */
  modelTier: z.enum(AGENT_MODEL_TIERS).default('standard'),
});
export type AgentProfileContent = z.infer<typeof AgentProfileContentSchema>;

/**
 * Quiz d'entraînement, chaque question avec l'explication de la bonne réponse. Types :
 * - single / multiple : choix (`answer` = lettres justes) ;
 * - ordering (exercice) : remettre des étapes dans l'ordre (`answer` = toutes les lettres, dans le bon ordre) ;
 * - command (exercice) : écrire la commande (`choices` vide, `answer` = formes acceptées). Jamais exécutée.
 */
export const QUIZ_QUESTION_TYPES = ['single', 'multiple', 'ordering', 'command'] as const;
export type QuizQuestionType = (typeof QUIZ_QUESTION_TYPES)[number];
/** Longueur maximale d'une commande saisie ou acceptée. */
export const QUIZ_COMMAND_MAX = 300;
const choiceId = z.string().regex(/^[a-f]$/, 'lettre de a à f');
export const QuizQuestionSchema = z.object({
  type: z.enum(QUIZ_QUESTION_TYPES),
  promptMd: req(2000),
  choices: z.array(z.object({ id: choiceId, text: req(500) })).max(6).default([]),
  /** Lettres (choix, ordre) ou formes acceptées (commande) : les règles de publication vérifient selon le type. */
  answer: z.array(z.string().max(QUIZ_COMMAND_MAX)).max(6).default([]),
  /** Pourquoi la bonne réponse est juste, et pourquoi les autres ne le sont pas. */
  explanation: text(3000),
  difficulty: z.enum(DIFFICULTIES),
  /** Proposée par l'IA : la relecture humaine reste obligatoire avant publication. */
  generatedByAi: z.boolean().default(false),
});
export type QuizQuestion = z.infer<typeof QuizQuestionSchema>;
export const QuizContentSchema = z.object({
  slug: text(80).regex(slugRe, 'minuscules, chiffres et tirets'),
  title: text(200),
  platform: z.enum(PLATFORMS),
  /** Fiche dont le quiz vérifie la compréhension (lien affiché sur la fiche). */
  commandSlug: text(80).nullable().default(null),
  /** Quiz de cours : ses questions, dont la correction est montrée, ne servent jamais aux examens. */
  practiceOnly: z.boolean().default(false),
  questions: z.array(QuizQuestionSchema).max(30).default([]),
});
export type QuizContent = z.infer<typeof QuizContentSchema>;

/** Demande de brouillon de quiz rédigé par l'IA à partir d'une fiche publiée. */
export const GenerateQuizDraftSchema = z.object({
  commandSlug: req(80),
  count: z.number().int().min(1).max(10).default(5),
  level: z.enum(DIFFICULTIES).default('beginner'),
});
export type GenerateQuizDraftInput = z.infer<typeof GenerateQuizDraftSchema>;
export interface QuizDraftDto {
  revisionId: string;
  /** Questions ajoutées par l'IA (après vérification de forme). */
  added: number;
  /** Questions écartées par les vérifications, avec la raison. */
  notes: string[];
  remainingToday: number;
}

// ---------- Labs simulés (Phase 4) ----------
export const LAB_CATEGORIES = ['windows', 'linux', 'macos', 'docker', 'network', 'cyber', 'cloud', 'database'] as const;
export type LabCategory = (typeof LAB_CATEGORIES)[number];

export interface LabSummaryDto {
  slug: string;
  title: string;
  category: LabCategory;
  difficulty: Difficulty;
  runtime: 'simulation' | 'container' | 'microvm' | 'windows_vm';
  ttlMinutes: number;
  objectives: string[];
  /** Prix TTC si le lab est en vente sur la marketplace, sinon null. */
  priceCents?: number | null;
}
export interface LabDetailDto extends LabSummaryDto {
  briefMd: string;
  hintCount: number;
  /** Ce que la validation vérifiera : l'objectif est connu, pas le chemin pour y arriver. */
  checks: string[];
  /** Certifications pour lesquelles ce lab ne compte que s'il est réussi sans indice. */
  examFor: { code: string; title: string }[];
  /** Lab vendu sur la marketplace (null s'il est libre) : l'énoncé reste public, la machine demande un accès. */
  sale: CourseSaleDto | null;
}
export interface LabTranscriptEntry {
  command: string;
  output: string;
  exitCode: number;
  /** Explication quand la commande a été refusée par prudence. */
  warning?: string;
}
export type LabInstanceStatus = 'running' | 'solved' | 'expired';
export interface LabInstanceDto {
  id: string;
  labSlug: string;
  status: LabInstanceStatus;
  /** Invite du terminal, ex. « root@web01:/root# ». */
  prompt: string;
  transcript: LabTranscriptEntry[];
  hints: string[];
  hintCount: number;
  expiresAt: string;
  /** Renseignés une fois le lab résolu. */
  score: number | null;
  solutionMd: string | null;
}
export const LabCommandSchema = z.object({ command: z.string().max(500) });
// Contenu éditable d'un lab simulé (back-office). La machine est décrite dans son état de panne.
const absPath = z.string().max(300).regex(/^\/[^\0]*$/, 'chemin absolu (commence par /)');
/** Outils d'observation dont un lab peut décrire les mesures. */
export const LAB_OBSERVED_COMMANDS = ['uptime', 'free', 'vmstat', 'mpstat', 'iostat', 'pidstat', 'iotop', 'top', 'dmesg'] as const;
export const LabMachineSchema = z.object({
  hostname: z.string().min(1).max(40).regex(/^[a-z0-9-]+$/, 'minuscules, chiffres et tirets'),
  cwd: absPath,
  /** Horloge de départ (ISO 8601) : les journaux produits pendant le lab la suivent. */
  clock: z.string().datetime(),
  nextPid: z.number().int().min(2).max(4_000_000),
  dirs: z.array(absPath).max(300),
  files: z.record(absPath, z.object({
    size: z.number().int().min(0).max(2 ** 50),
    content: z.string().max(20_000).optional(),
    /** Droits en octal, ex. « 640 » (644 si absent). */
    mode: z.string().regex(/^[0-7]{3}$/, 'droits en octal, ex. 640').optional(),
    owner: z.string().regex(/^[a-z_][a-z0-9_-]*$/).max(32).optional(),
    group: z.string().regex(/^[a-z_][a-z0-9_-]*$/).max(32).optional(),
  })),
  mounts: z.array(z.object({
    target: absPath,
    device: z.string().min(1).max(60),
    sizeBytes: z.number().int().positive().max(2 ** 50),
    baseUsedBytes: z.number().int().min(0).max(2 ** 50),
  })).min(1).max(10),
  services: z.record(z.string().regex(/^[a-z0-9@._-]+$/).max(60), z.object({
    description: z.string().max(200),
    active: z.enum(['active', 'inactive', 'failed']),
    enabled: z.boolean(),
    process: z.string().min(1).max(60),
    pid: z.number().int().positive().optional(),
    ports: z.array(z.number().int().min(1).max(65535)).max(10),
    writes: absPath.optional(),
    needsFiles: z.array(absPath).max(20).optional(),
    user: z.string().regex(/^[a-z_][a-z0-9_-]*$/).max(32).optional(),
    journal: z.array(z.string().max(500)).max(60),
    /** Fichiers gardés ouverts : effacés, ils occupent encore le disque jusqu'à l'arrêt du service. */
    openFiles: z.array(absPath).max(10).optional(),
    deletedOpen: z.array(z.object({ path: absPath, size: z.number().int().min(0).max(2 ** 50) })).max(10).optional(),
    /** Ressources nécessaires, comparées aux limites de l'unité systemd. */
    needs: z.object({ memoryMb: z.number().int().positive().max(1_000_000).optional(), openFiles: z.number().int().positive().max(10_000_000).optional() }).optional(),
    result: z.enum(['exit-code', 'oom-kill']).optional(),
    http: z.object({ status: z.number().int().min(100).max(599), body: z.string().max(5000) }).optional(),
  })),
  network: z.object({
    interfaces: z.array(z.object({
      name: z.string().regex(/^[a-z0-9]+$/).max(15),
      address: z.string().regex(/^\d{1,3}(\.\d{1,3}){3}\/\d{1,2}$/, 'adresse CIDR, ex. 10.0.0.15/24'),
      up: z.boolean(),
      mac: z.string().max(17).optional(),
    })).max(6),
    routes: z.array(z.object({
      destination: z.string().regex(/^default$|^\d{1,3}(\.\d{1,3}){3}\/\d{1,2}$/, '« default » ou réseau CIDR'),
      via: z.string().regex(/^\d{1,3}(\.\d{1,3}){3}$/).optional(),
      dev: z.string().max(15),
    })).max(20),
    hosts: z.record(z.string().regex(/^\d{1,3}(\.\d{1,3}){3}$/), z.object({
      label: z.string().max(60).optional(),
      respondsToPing: z.boolean(),
      dns: z.record(z.string().max(253), z.string().regex(/^\d{1,3}(\.\d{1,3}){3}$/)).optional(),
      http: z.object({ status: z.number().int().min(100).max(599), body: z.string().max(5000) }).optional(),
      /** Passerelle : réseaux qu'elle atteint (absent : tous). */
      forwards: z.array(z.string().regex(/^\d{1,3}(\.\d{1,3}){3}\/\d{1,2}$/, 'réseau CIDR')).max(20).optional(),
    })),
  }).optional(),
  docker: z.object({
    composeFile: absPath.optional(),
    images: z.record(z.string().max(200), z.object({
      requiredEnv: z.array(z.string().regex(/^[A-Z_][A-Z0-9_]*$/)).max(20).optional(),
      listens: z.number().int().min(1).max(65535).optional(),
      startupLog: z.array(z.string().max(300)).max(20),
      http: z.object({ status: z.number().int().min(100).max(599), body: z.string().max(5000) }).optional(),
    })),
    containers: z.record(z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9_.-]*$/).max(100), z.object({
      service: z.string().max(60).optional(),
      image: z.string().max(200),
      status: z.enum(['running', 'restarting', 'exited', 'created']),
      restart: z.enum(['no', 'always', 'unless-stopped', 'on-failure']),
      restartCount: z.number().int().min(0),
      ports: z.array(z.object({ host: z.number().int().min(1).max(65535), container: z.number().int().min(1).max(65535) })).max(10),
      env: z.record(z.string().max(100), z.string().max(500)),
      logs: z.array(z.string().max(500)).max(60),
      stoppedByUser: z.boolean().optional(),
    })),
  }).optional(),
  firewall: z.object({
    active: z.boolean(),
    defaultIncoming: z.enum(['allow', 'deny']),
    rules: z.array(z.object({
      action: z.enum(['allow', 'deny', 'reject']),
      from: z.string().regex(/^\d{1,3}(\.\d{1,3}){3}(\/\d{1,2})?$/, 'adresse IP ou réseau CIDR').optional(),
      port: z.number().int().min(1).max(65535).optional(),
    })).max(30),
  }).optional(),
  /** Disques et volumes LVM. */
  storage: z.object({
    disks: z.array(z.object({
      device: absPath, sizeBytes: z.number().int().positive().max(2 ** 50), signature: z.string().max(30).optional(),
      label: z.string().max(60).optional(), mount: absPath.optional(),
    })).max(12),
    physicalVolumes: z.record(absPath, z.string().max(60)),
    logicalVolumes: z.array(z.object({
      name: z.string().regex(/^[a-zA-Z0-9_]+$/).max(60), vg: z.string().regex(/^[a-zA-Z0-9_]+$/).max(60),
      sizeBytes: z.number().int().positive().max(2 ** 50), fs: z.enum(['ext4', 'xfs']), mount: absPath.optional(),
    })).max(12),
  }).optional(),
  /**
   * Mesures affichées par les outils d'observation (vmstat, iostat…). Pour une commande, la première
   * dont la condition est remplie s'affiche : la dernière, sans condition, décrit la panne.
   */
  observations: z.array(z.object({
    command: z.enum(LAB_OBSERVED_COMMANDS),
    when: z.lazy(() => LabCheckSchema).optional(),
    output: z.string().min(1).max(5000),
  })).max(40).optional(),
});
export type LabMachine = z.infer<typeof LabMachineSchema>;
const unitSize = z.string().regex(/^\d+[KMGT]?$/, 'taille façon systemd, ex. 900M');
export const LabCheckSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('service_active'), service: z.string().max(60), expected: z.boolean().optional() }),
  z.object({ kind: z.literal('service_enabled'), service: z.string().max(60), expected: z.boolean() }),
  z.object({ kind: z.literal('disk_usage_below'), mount: absPath, percent: z.number().int().min(1).max(100) }),
  z.object({ kind: z.literal('path_exists'), path: absPath, expected: z.boolean() }),
  z.object({ kind: z.literal('host_reachable'), target: z.string().min(1).max(253) }),
  z.object({ kind: z.literal('reachable_after_reboot'), target: z.string().min(1).max(253) }),
  z.object({ kind: z.literal('name_resolves'), name: z.string().min(1).max(253) }),
  z.object({ kind: z.literal('file_has_line'), path: absPath, line: z.string().min(1).max(300), expected: z.boolean() }),
  z.object({ kind: z.literal('container_running'), name: z.string().min(1).max(100), expected: z.boolean() }),
  z.object({ kind: z.literal('container_autostart'), name: z.string().min(1).max(100), expected: z.boolean() }),
  z.object({ kind: z.literal('http_ok'), url: z.string().min(1).max(300), contains: z.string().max(200).optional() }),
  z.object({ kind: z.literal('file_mode_at_most'), path: absPath, mode: z.string().regex(/^[0-7]{3}$/, 'droits en octal, ex. 640') }),
  z.object({ kind: z.literal('file_readable_by'), path: absPath, user: z.string().regex(/^[a-z_][a-z0-9_-]*$/).max(32), expected: z.boolean() }),
  z.object({ kind: z.literal('firewall_allows'), from: z.string().regex(/^\d{1,3}(\.\d{1,3}){3}$/, 'adresse IP'), port: z.number().int().min(1).max(65535), expected: z.boolean() }),
  z.object({
    kind: z.literal('unit_setting'), service: z.string().max(60), key: z.string().regex(/^[A-Za-z]+$/, 'directive systemd, ex. MemoryMax').max(60),
    min: unitSize.optional(), max: unitSize.optional(),
    oneOf: z.array(z.string().min(1).max(60)).max(10).optional(),
  }),
  z.object({ kind: z.literal('ssh_login'), user: z.string().regex(/^[a-z_][a-z0-9_-]*$/).max(32), method: z.enum(['password', 'publickey', 'any']), expected: z.boolean() }),
  z.object({ kind: z.literal('vg_free_at_least'), vg: z.string().min(1).max(60), gib: z.number().positive().max(1_000_000) }),
  z.object({ kind: z.literal('device_has_signature'), device: absPath, signature: z.string().min(1).max(30) }),
]);
export type LabCheck = z.infer<typeof LabCheckSchema>;
/** Images des machines réelles construites par la plateforme (infra/docker/lab-*.Dockerfile). */
export const LAB_IMAGES = ['sysmaster-lab-linux'] as const;
/**
 * Lab sur machine réelle : la panne est créée par des scripts lancés dans une vraie machine au
 * démarrage, et chaque vérification est un script qui sort avec 0 quand l'objectif est atteint.
 */
export const LabContainerSchema = z.object({
  imageRef: z.enum(LAB_IMAGES),
  /** Scripts de mise en panne, lancés dans l'ordre, en root, avant que l'apprenant arrive. */
  setup: z.array(z.object({ name: text(100), script: text(4000) })).max(10).default([]),
  checks: z.array(z.object({ description: text(200), script: text(2000) })).max(10).default([]),
});
export type LabContainer = z.infer<typeof LabContainerSchema>;
export const LabContentSchema = z.object({
  /** simulation : machine décrite en JSON et commandes interprétées ; container : vraie machine isolée. */
  runtime: z.enum(['simulation', 'container']).default('simulation'),
  /** Machine réelle (runtime container) ; la machine simulée et ses validateurs sont alors ignorés. */
  container: LabContainerSchema.optional(),
  slug: text(80).regex(slugRe, 'minuscules, chiffres et tirets'),
  title: text(200),
  category: z.enum(LAB_CATEGORIES),
  difficulty: z.enum(DIFFICULTIES),
  ttlMinutes: z.number().int().min(10).max(240).default(60),
  briefMd: text(8000),
  objectives: z.array(text(300)).max(10).default([]),
  /** Indices progressifs : du plus général au plus précis. */
  hints: z.array(text(500)).max(8).default([]),
  /** Explication montrée après la réussite : cause, démarche, prévention. */
  solutionMd: text(10_000),
  machine: LabMachineSchema,
  validators: z.array(z.object({ description: text(200), check: LabCheckSchema })).max(15).default([]),
  /**
   * Démarche de référence : commandes qui doivent réparer la machine. Rejouée à chaque
   * enregistrement (machine simulée) ou à la soumission (machine réelle) : un lab n'est publiable
   * que si elle passe toutes les vérifications.
   */
  walkthrough: z.array(z.string().max(500)).max(40).default([]),
});
export type LabContent = z.infer<typeof LabContentSchema>;

/** Demande de brouillon de lab à l'IA (agent 11) : l'incident à mettre en scène, en quelques phrases. */
export const GenerateLabDraftSchema = z.object({
  topic: z.string().trim().min(10, 'Décrivez l’incident en une ou deux phrases.').max(1000),
  category: z.enum(LAB_CATEGORIES),
  difficulty: z.enum(DIFFICULTIES).default('beginner'),
});
export type GenerateLabDraftInput = z.infer<typeof GenerateLabDraftSchema>;
export interface LabDraftDto {
  revisionId: string;
  /** Appels au modèle : 1, ou 2 quand une passe de correction a suivi la vérification. */
  attempts: number;
  /** Problèmes encore relevés par les règles de publication (démarche rejouée comprise) : à corriger à la main. */
  remainingIssues: string[];
  remainingToday: number;
}

export type LabCommandInput = z.infer<typeof LabCommandSchema>;
export interface LabCommandResultDto extends LabTranscriptEntry {
  prompt: string;
}
export interface LabCheckResultDto {
  solved: boolean;
  checks: { description: string; passed: boolean }[];
  instance: LabInstanceDto;
}

// ---------- Quiz d'entraînement (apprenants) ----------
export interface QuizSummaryDto {
  slug: string;
  title: string;
  questionCount: number;
}
/** Quiz tel que l'apprenant le voit : sans les réponses, qui ne sont révélées qu'après sa tentative. */
export interface PracticeQuizDto {
  slug: string;
  title: string;
  platform: Platform | null;
  commandSlug: string | null;
  passScore: number;
  /** Nombre total de questions : plus que `questions` quand un pack vendu n'en montre que l'aperçu. */
  questionCount: number;
  /** Pack d'exercices vendu sur la marketplace (null s'il est libre). Sans accès, seule la première question est servie. */
  sale: CourseSaleDto | null;
  /** Pour « ordering », les étapes arrivent mélangées ; pour « command », `choices` est vide. */
  questions: { id: string; type: QuizQuestionType; promptMd: string; choices: { id: string; text: string }[]; difficulty: Difficulty }[];
}
export const QuizAttemptSchema = z.object({
  /**
   * Identifiant de question → réponse : lettres cochées (choix), lettres dans l'ordre choisi (ordering),
   * ou la commande saisie en un seul élément (command). Une question sans réponse compte comme fausse.
   */
  answers: z.record(z.string().uuid(), z.array(z.string().max(QUIZ_COMMAND_MAX)).max(6)),
});
export type QuizAttemptInput = z.infer<typeof QuizAttemptSchema>;
export interface QuizAttemptResultDto {
  score: number;
  passed: boolean;
  correctCount: number;
  total: number;
  /** false si la tentative n'est pas enregistrée (visiteur non connecté). */
  recorded: boolean;
  results: { questionId: string; correct: boolean; given: string[]; answer: string[]; explanation: string }[];
}

// ---------- Certifications (Phase 5) ----------
export const CERTIFICATE_STATUSES = ['valid', 'expired', 'revoked'] as const;
export type CertificateStatus = (typeof CERTIFICATE_STATUSES)[number];
/**
 * Statut affiché par la vérification publique : celui du certificat, ou NOT_FOUND quand aucun
 * certificat ne porte le numéro. Une signature invalide n'est jamais VALID (voir signatureValid).
 */
export const VERIFICATION_STATUSES = ['VALID', 'EXPIRED', 'REVOKED', 'NOT_FOUND'] as const;
export type VerificationStatus = (typeof VERIFICATION_STATUSES)[number];
export function verificationStatus(c: { status: CertificateStatus } | null): VerificationStatus {
  if (!c) return 'NOT_FOUND';
  return c.status === 'valid' ? 'VALID' : c.status === 'expired' ? 'EXPIRED' : 'REVOKED';
}

// Référentiels de compétences : brouillon relu puis publié par une personne ; une version publiée ne change plus.
export const FRAMEWORK_STATUSES = ['draft', 'published', 'retired'] as const;
export type FrameworkStatus = (typeof FRAMEWORK_STATUSES)[number];
const frameworkText = z.object({ fr: z.string().trim().min(3).max(300), en: z.string().trim().min(3).max(300) }).strict();
const unique = (codes: string[]) => new Set(codes).size === codes.length;
export const FrameworkContentSchema = z.object({
  domains: z.array(z.object({
    code: z.string().regex(/^[A-Z]{3}$/, 'Code de domaine : trois lettres majuscules.'),
    title: frameworkText,
    skills: z.array(z.object({
      code: z.string().regex(/^[A-Z]{3}-\d{1,2}$/, 'Code de compétence : par exemple SVC-1.'),
      statement: frameworkText,
      /** Évaluée par des questions de l'examen. */
      exam: z.boolean(),
      /** Labs exigés qui l'évaluent (slugs). */
      labs: z.array(z.string().regex(/^[a-z0-9-]{1,80}$/)).max(10),
    }).strict()).min(1).max(20),
  }).strict()).min(1).max(15),
}).strict()
  .refine((c) => unique(c.domains.map((d) => d.code)), 'Deux domaines portent le même code.')
  .refine((c) => unique(c.domains.flatMap((d) => d.skills.map((s) => s.code))), 'Deux compétences portent le même code.');
export type FrameworkContent = z.infer<typeof FrameworkContentSchema>;
/** `revision` : celle qu'on a lue ; refus (409) si quelqu'un a enregistré entre-temps. */
export const SaveFrameworkDraftSchema = z.object({ revision: z.number().int().min(1), content: FrameworkContentSchema }).strict();
export const PublishFrameworkSchema = z.object({
  revision: z.number().int().min(1),
  /** La personne confirme avoir relu le référentiel : publier ne se fait jamais par défaut. */
  reviewed: z.literal(true, 'Confirmez avoir relu le référentiel.'),
}).strict();
/** Ce qui empêche de publier : compétence sans preuve, lab non exigé, lab exigé sans compétence. */
export interface FrameworkProblem { kind: 'no_proof' | 'unknown_lab' | 'uncovered_lab'; ref: string }
export interface CertificationFrameworkDto {
  /** Désignation signée sur les certificats, ex. LINUX-ADMIN@1. */
  label: string;
  version: number;
  status: FrameworkStatus;
  revision: number;
  content: FrameworkContent;
  problems: FrameworkProblem[];
  updatedAt: string;
  /** null : brouillon fourni avec le dépôt, que personne n'a encore modifié. */
  updatedBy: string | null;
  publishedAt: string | null;
  publishedBy: string | null;
}
export interface AdminCertificationDto {
  code: string;
  title: string;
  tier: CertificationTier;
  draftVersion: number | null;
  published: { version: number; publishedAt: string } | null;
  certificates: number;
}
export interface AdminCertificationDetailDto {
  code: string;
  title: string;
  requiredLabs: { slug: string; title: string }[];
  /** De la version la plus récente à la plus ancienne. */
  frameworks: CertificationFrameworkDto[];
}
export interface AdminCertificateDto {
  serial: string;
  holderName: string;
  certification: { code: string; title: string };
  issuedAt: string;
  expiresAt: string | null;
  status: CertificateStatus;
  revokeReason: string | null;
  frameworkVersion: string | null;
}
export interface AdminCertificatePageDto { items: AdminCertificateDto[]; page: number; hasMore: boolean }
/** Référentiel publié, dans la langue demandée. Un brouillon n'est jamais servi ici. */
export interface PublicFrameworkDto {
  label: string;
  version: number;
  domains: { title: string; skills: { statement: string; exam: boolean; labs: string[] }[] }[];
}
export interface AuditEntryDto {
  id: string;
  at: string;
  /** null : action automatique, ou compte supprimé depuis. */
  actor: { id: string; name: string } | null;
  action: string;
  targetType: string;
  targetId: string | null;
  metadata: Record<string, unknown>;
}
export interface AuditPageDto {
  items: AuditEntryDto[];
  nextBefore: string | null;
  /** Domaines présents dans le journal (préfixe des actions), pour le filtre. */
  areas: string[];
}

export interface CertificationRequirementDto {
  kind: 'lab' | 'prerequisite';
  /** Identifiant du lab ou code de la certification exigée. */
  ref: string;
  title: string;
  /** Lab à réussir sans ouvrir d'indice pour qu'il compte. */
  withoutHints?: boolean;
  /** Rempli pour l'utilisateur connecté ; null pour un visiteur. */
  met: boolean | null;
}
export interface CertificationDto {
  code: string;
  title: string;
  description: string;
  level: Difficulty;
  tier: CertificationTier;
  validityMonths: number | null;
  priceCents: number;
  exam: {
    questionCount: number;
    timeLimitS: number;
    passScore: number;
    retryAfterHours: number;
    /** false tant que la banque relue n'a pas assez de questions pour tirer un examen. */
    available: boolean;
  };
  /**
   * Paiement de l'examen. required est faux tant que le paiement en ligne est fermé (examen ouvert
   * sans payer) ; amountCents tient compte de la remise de l'offre de la personne connectée.
   */
  payment: { required: boolean; amountCents: number; discountPct: number };
  requirements: CertificationRequirementDto[];
  /** Référentiel publié ; null s'il n'y en a pas. Absent de la liste des certifications. */
  framework?: PublicFrameworkDto | null;
  /** Situation de l'utilisateur connecté ; null pour un visiteur. */
  me: {
    eligible: boolean;
    /** Ce qui empêche de passer l'examen maintenant, en phrases. */
    reasons: string[];
    nextAttemptAt: string | null;
    certificate: { serial: string; status: CertificateStatus } | null;
    openSession: { id: string; deadlineAt: string } | null;
    /** Une tentative payée attend d'être utilisée. */
    paid: boolean;
  } | null;
}
export interface ExamSessionDto {
  id: string;
  certificationCode: string;
  certificationTitle: string;
  startedAt: string;
  deadlineAt: string;
  passScore: number;
  questions: { id: string; type: 'single' | 'multiple'; promptMd: string; choices: { id: string; text: string }[] }[];
}
export const ExamSubmissionSchema = z.object({
  answers: z.record(z.string().uuid(), z.array(z.string().regex(/^[a-f]$/)).max(6)),
  /** Surveillance légère déclarée par le navigateur : conservée, jamais éliminatoire à elle seule. */
  integrity: z.object({
    tabSwitches: z.number().int().min(0).max(10_000).default(0),
    pastes: z.number().int().min(0).max(10_000).default(0),
  }).prefault({}),
});
export type ExamSubmissionInput = z.infer<typeof ExamSubmissionSchema>;
export interface ExamResultDto {
  score: number;
  passed: boolean;
  correctCount: number;
  total: number;
  passScore: number;
  /** Soumis après l'échéance (délai de grâce compris) : les réponses ne sont pas prises en compte. */
  late: boolean;
  certificate: { serial: string } | null;
  nextAttemptAt: string | null;
}
export interface CertificateDto {
  serial: string;
  /**
   * Nom du titulaire. null sur la vérification publique quand il a choisi de le masquer
   * (voir holderNamePublic) : la signature reste vérifiée côté serveur sur le nom enregistré.
   */
  holderName: string | null;
  /** Le titulaire accepte que son nom s'affiche publiquement (oui par défaut). */
  holderNamePublic: boolean;
  certification: {
    code: string; title: string; level: Difficulty; tier: CertificationTier;
    /** Compétences évaluées, dans la langue demandée (Accept-Language). */
    description: string;
  };
  /** Méthode d'évaluation, sans le score du titulaire (jamais publié). */
  evaluation: {
    /** Seuil de réussite de l'examen théorique, en % ; null si inconnu (ancien certificat). */
    passScore: number | null;
    /** Labs pratiques validés. */
    labs: { slug: string; title: string }[];
    /**
     * true : liste signée avec le certificat (format v2). false : ancien certificat, la liste est
     * celle qu'exige aujourd'hui la certification.
     */
    labsSigned: boolean;
  };
  /** Référentiel en vigueur le jour de l'examen, désigné par la signature ; null s'il n'y en avait pas. */
  framework: PublicFrameworkDto | null;
  issuedAt: string;
  expiresAt: string | null;
  status: CertificateStatus;
  revokedAt: string | null;
  revokeReason: string | null;
  /**
   * La signature Ed25519 correspond au contenu signé, avec une clé reconnue (jamais la clé de
   * développement en production). Seul ce champ dit si la signature est bonne.
   */
  signatureValid: boolean;
  /** Format du contenu signé : SM-CERT-v1 (anciens certificats) ou SM-CERT-v2. */
  signatureFormat: CertificateSignatureFormat;
  /** Clé qui a signé (voir /certificates/public-keys) ; null pour un ancien certificat v1. */
  signatureKeyId: string | null;
}
export const CERTIFICATE_SIGNATURE_FORMATS = ['SM-CERT-v1', 'SM-CERT-v2'] as const;
export type CertificateSignatureFormat = (typeof CERTIFICATE_SIGNATURE_FORMATS)[number];
/** Clé publique de vérification des certificats. Les anciennes restent publiées pour vérifier leurs certificats. */
export interface CertificateSigningKeyDto {
  keyId: string;
  algorithm: 'ed25519';
  publicKeyPem: string;
  /** Clé qui signe les nouveaux certificats. */
  active: boolean;
  /** Clé de développement, publique de fait : jamais reconnue en production. */
  dev: boolean;
  firstSeenAt: string;
}
/** Le titulaire affiche ou masque son nom sur la page publique d'un de ses certificats. */
export const CertificateVisibilitySchema = z.object({ holderNamePublic: z.boolean() }).strict();
export type CertificateVisibilityInput = z.infer<typeof CertificateVisibilitySchema>;
/** Un tiers confirme le nom qu'on lui a donné, sans que la page le publie : la réponse est oui ou non. */
export const ConfirmHolderSchema = z.object({ name: z.string().trim().min(2, 'Saisissez le nom à vérifier.').max(200) }).strict();
export type ConfirmHolderInput = z.infer<typeof ConfirmHolderSchema>;
export interface ConfirmHolderDto { matches: boolean }
/** Mon passeport public de compétences : jeton de son adresse (/passeport/<jeton>), null s'il est désactivé. */
export interface MySkillPassportDto { token: string | null }
export const SetSkillPassportSchema = z.object({ enabled: z.boolean() }).strict();
export type SetSkillPassportInput = z.infer<typeof SetSkillPassportSchema>;
/** Passeport public : seulement des certificats valides, bien signés et au nom public. Ni score, ni échec, ni adresse. */
export interface SkillPassportDto {
  /** Nom porté par le certificat montré le plus récent ; null s'il n'y a aucun certificat à montrer. */
  holderName: string | null;
  certificates: {
    serial: string;
    certification: CertificateDto['certification'];
    /** Intitulés des labs pratiques validés. */
    labs: string[];
    framework: PublicFrameworkDto | null;
    issuedAt: string;
    expiresAt: string | null;
  }[];
}
export const RevokeCertificateSchema = z.object({ reason: z.string().trim().min(5, 'Précisez le motif.').max(500) });
export type RevokeCertificateInput = z.infer<typeof RevokeCertificateSchema>;

// ---------- Communauté (Phase 5) ----------
export const THREAD_KINDS = ['discussion', 'question', 'script_share', 'lab_share'] as const;
export type ThreadKind = (typeof THREAD_KINDS)[number];
export const VOTE_TARGETS = ['thread', 'post'] as const;
export type VoteTarget = (typeof VOTE_TARGETS)[number];

export interface CommunityCategoryDto {
  slug: string;
  name: string;
  description: string;
  threadCount: number;
}
export interface CommunityAuthorDto {
  displayName: string;
  level: number;
}
/** Contenu masqué par la modération : visible seulement de son auteur et des modérateurs. */
export interface HiddenInfo {
  at: string;
  reason: string | null;
}
export interface ThreadSummaryDto {
  id: string;
  category: { slug: string; name: string };
  kind: ThreadKind;
  title: string;
  excerpt: string;
  tags: string[];
  author: CommunityAuthorDto;
  score: number;
  postCount: number;
  answered: boolean;
  isLocked: boolean;
  hidden: HiddenInfo | null;
  createdAt: string;
  lastActivityAt: string;
  /** Partage de script : langage, risque et relecture. */
  script: { language: ScriptLanguage; riskLevel: RiskLevel; reviewed: boolean } | null;
  /** Partage de lab : le lab concerné. */
  lab: { slug: string; title: string } | null;
}
export interface ThreadListDto {
  items: ThreadSummaryDto[];
  total: number;
  page: number;
  pageSize: number;
}
export interface PostDto {
  id: string;
  author: CommunityAuthorDto;
  /** Vide pour un message masqué qu'on n'a pas le droit de lire. */
  bodyMd: string;
  score: number;
  accepted: boolean;
  hidden: HiddenInfo | null;
  createdAt: string;
  editedAt: string | null;
  /** Pour l'utilisateur connecté. */
  myVote: -1 | 0 | 1;
  mine: boolean;
}
export interface ThreadDto extends ThreadSummaryDto {
  bodyMd: string;
  acceptedPostId: string | null;
  posts: PostDto[];
  myVote: -1 | 0 | 1;
  mine: boolean;
  /** Ce que l'utilisateur connecté peut faire ; tout à false pour un visiteur. */
  can: { reply: boolean; accept: boolean; moderate: boolean; reviewScript: boolean };
  replyBlocker: string | null;
  /** Script partagé (P-5) : toujours avec son explication et son niveau de risque. */
  scriptDetail: SharedScriptDto | null;
  /**
   * Partage de lab : tant que l'utilisateur n'a pas résolu le lab, la démarche et les réponses
   * sont retirées (bodyMd vide, posts vides) pour ne rien lui gâcher.
   */
  spoilerLocked: boolean;
}
export const SCRIPT_LANGUAGES = ['bash', 'powershell', 'python', 'sql', 'yaml', 'other'] as const;
export type ScriptLanguage = (typeof SCRIPT_LANGUAGES)[number];
export interface SharedScriptDto {
  language: ScriptLanguage;
  code: string;
  explanation: string;
  /** Niveau retenu : celui de l'auteur, relevé si le code contient une commande plus risquée. */
  riskLevel: RiskLevel;
  /** Motifs dangereux reconnus dans le code, en phrases. */
  warnings: string[];
  reviewed: boolean;
  reviewedAt: string | null;
}
export const SharedScriptSchema = z.object({
  language: z.enum(SCRIPT_LANGUAGES),
  code: z.string().min(1).max(20_000),
  explanation: z.string().trim().min(40, 'Expliquez ce que fait le script, quand l’utiliser et ses limites (40 caractères au moins).').max(5000),
  riskLevel: z.enum(RISK_LEVELS),
});
export type SharedScriptInput = z.infer<typeof SharedScriptSchema>;
export const ThreadListQuerySchema = z.object({
  category: z.string().max(60).optional(),
  kind: z.enum(THREAD_KINDS).optional(),
  tag: z.string().max(40).optional(),
  q: z.string().trim().max(200).optional(),
  sort: z.enum(['recent', 'top', 'unanswered']).default('recent'),
  page: z.coerce.number().int().min(1).max(500).default(1),
});
export type ThreadListQuery = z.infer<typeof ThreadListQuerySchema>;
const BodySchema = z.string().trim().min(20, 'Développez un peu : 20 caractères au moins.').max(20_000);
export const CreateThreadSchema = z.object({
  categorySlug: z.string().min(1).max(60),
  kind: z.enum(THREAD_KINDS).default('question'),
  title: z.string().trim().min(10, 'Un titre de 10 caractères au moins, qui résume le problème.').max(160),
  bodyMd: BodySchema,
  tags: z.array(z.string().max(30)).max(5).default([]),
  /** Obligatoire pour un partage de script. */
  script: SharedScriptSchema.optional(),
  /** Obligatoire pour un partage de lab. */
  labSlug: z.string().max(100).optional(),
}).superRefine((t, ctx) => {
  if (t.kind === 'script_share' && !t.script) ctx.addIssue({ code: 'custom', path: ['script'], message: 'Un partage de script contient le script, son explication et son niveau de risque.' });
  if (t.kind !== 'script_share' && t.script) ctx.addIssue({ code: 'custom', path: ['script'], message: 'Seul un partage de script contient un script.' });
  if (t.kind === 'lab_share' && !t.labSlug) ctx.addIssue({ code: 'custom', path: ['labSlug'], message: 'Choisissez le lab dont vous partagez la démarche.' });
});
export type CreateThreadInput = z.infer<typeof CreateThreadSchema>;
export const EditThreadSchema = z.object({
  title: z.string().trim().min(10, 'Un titre de 10 caractères au moins, qui résume le problème.').max(160),
  bodyMd: BodySchema,
  tags: z.array(z.string().max(30)).max(5).default([]),
  /** Modifier le script le renvoie en relecture. */
  script: SharedScriptSchema.optional(),
});
export type EditThreadInput = z.infer<typeof EditThreadSchema>;
export const PostBodySchema = z.object({ bodyMd: BodySchema });
export type PostBodyInput = z.infer<typeof PostBodySchema>;
export const VoteSchema = z.object({ value: z.union([z.literal(-1), z.literal(0), z.literal(1)]) });
export type VoteInput = z.infer<typeof VoteSchema>;
export const AcceptSchema = z.object({ postId: z.string().uuid().nullable() });
export type AcceptInput = z.infer<typeof AcceptSchema>;
export const ScriptReviewSchema = z.object({ reviewed: z.boolean() });
export const ReportSchema = z.object({
  targetType: z.enum(VOTE_TARGETS),
  targetId: z.string().uuid(),
  reason: z.string().trim().min(5, 'Dites en quelques mots ce qui pose problème.').max(500),
});
export type ReportInput = z.infer<typeof ReportSchema>;
export interface SimilarThreadDto {
  id: string;
  title: string;
  answered: boolean;
  postCount: number;
}

// Modération
export interface ModerationItemDto {
  targetType: VoteTarget;
  targetId: string;
  threadId: string;
  threadTitle: string;
  author: string;
  bodyMd: string;
  hidden: HiddenInfo | null;
  reports: { reason: string; reporter: string; createdAt: string }[];
  firstReportedAt: string;
}
export const ModerationDecisionSchema = z.object({
  targetType: z.enum(VOTE_TARGETS),
  targetId: z.string().uuid(),
  /** hide : masque et clôt les signalements ; restore : rend visible et les écarte ; dismiss : écarte sans toucher au contenu. */
  action: z.enum(['hide', 'restore', 'dismiss']),
  note: z.string().trim().max(500).optional(),
});
export type ModerationDecisionInput = z.infer<typeof ModerationDecisionSchema>;
export const LockSchema = z.object({ locked: z.boolean() });

// Groupes d'étude et mentorat
export interface CommunityMessageDto {
  id: string;
  author: CommunityAuthorDto;
  mine: boolean;
  /** Vide si le message a été masqué. */
  bodyMd: string;
  hidden: boolean;
  createdAt: string;
}
export const MessageSchema = z.object({ bodyMd: z.string().trim().min(1, 'Message vide.').max(4000) });
export type MessageInput = z.infer<typeof MessageSchema>;

export interface StudyGroupDto {
  id: string;
  name: string;
  description: string;
  goal: string | null;
  isPublic: boolean;
  memberCount: number;
  maxMembers: number;
  owner: string;
  createdAt: string;
  /** Situation de l'utilisateur connecté ; null pour un visiteur. */
  me: { member: boolean; owner: boolean } | null;
}
export interface StudyGroupMemberDto {
  userId: string;
  displayName: string;
  level: number;
  role: 'owner' | 'member';
  joinedAt: string;
}
export interface StudyGroupDetailDto extends StudyGroupDto {
  /** Visibles des seuls membres. */
  members: StudyGroupMemberDto[];
  /** Pour le responsable d'un groupe privé. */
  inviteCode: string | null;
  joinBlocker: string | null;
}
export const CreateGroupSchema = z.object({
  name: z.string().trim().min(3, 'Un nom de 3 caractères au moins.').max(80),
  description: z.string().trim().max(1000).default(''),
  goal: z.string().trim().max(200).optional(),
  isPublic: z.boolean().default(true),
  maxMembers: z.number().int().min(2).max(50).default(20),
});
export type CreateGroupInput = z.infer<typeof CreateGroupSchema>;
export const JoinByCodeSchema = z.object({ code: z.string().trim().toUpperCase().regex(/^[2-9A-Z]{8}$/, 'Code d’invitation invalide.') });

export interface MentorDto {
  userId: string;
  displayName: string;
  level: number;
  bio: string;
  topics: string[];
  accepting: boolean;
  activeMentees: number;
  maxMentees: number;
}
export const MentorProfileSchema = z.object({
  bio: z.string().trim().min(20, 'Présentez-vous en 20 caractères au moins.').max(1000),
  topics: z.array(z.string().trim().min(2).max(40)).min(1, 'Indiquez au moins un sujet.').max(8),
  accepting: z.boolean().default(true),
  maxMentees: z.number().int().min(1).max(10).default(3),
});
export type MentorProfileInput = z.infer<typeof MentorProfileSchema>;
export const MENTORSHIP_STATUSES = ['requested', 'active', 'ended', 'declined'] as const;
export type MentorshipStatusDto = (typeof MENTORSHIP_STATUSES)[number];
export interface MentorshipDto {
  id: string;
  /** Rôle de l'utilisateur connecté dans ce mentorat. */
  role: 'mentor' | 'mentee';
  other: { userId: string; displayName: string; level: number };
  topic: string;
  message: string;
  status: MentorshipStatusDto;
  createdAt: string;
  respondedAt: string | null;
  endedAt: string | null;
}
export const MentorshipRequestSchema = z.object({
  mentorUserId: z.string().uuid(),
  topic: z.string().trim().min(5, 'Précisez le sujet.').max(120),
  message: z.string().trim().min(20, 'Dites en quelques phrases où vous en êtes et ce que vous attendez.').max(1000),
});
export type MentorshipRequestInput = z.infer<typeof MentorshipRequestSchema>;
export const MentorshipActionSchema = z.object({ action: z.enum(['accept', 'decline', 'end']) });

export interface CommunityAnswerAcceptedV1 {
  threadId: string;
  postId: string;
  /** Auteur de la réponse acceptée : c'est lui qui reçoit l'XP d'entraide. */
  userId: string;
  acceptedBy: string;
}

export const CONTENT_KINDS = ['command', 'course', 'path', 'diagnostic_cause', 'agent_profile', 'quiz', 'lab'] as const;
export type ContentKind = (typeof CONTENT_KINDS)[number];

export const REVISION_STATUSES = ['draft', 'in_review', 'changes_requested', 'published', 'withdrawn'] as const;
export type RevisionStatus = (typeof REVISION_STATUSES)[number];

/** Écart aux règles de publication : empêche la soumission tant qu'il en reste. */
export interface ContentIssue { field: string; message: string }

export interface RevisionSummaryDto {
  id: string;
  kind: ContentKind;
  /** Identifiant d'URL (fiche, cours, parcours) ou code (cause de diagnostic). */
  key: string;
  title: string;
  /** true : crée un contenu ; false : modifie un contenu publié. */
  isNew: boolean;
  status: RevisionStatus;
  author: string;
  updatedAt: string;
}

export type RevisionContent =
  | { kind: 'command'; content: CommandContent }
  | { kind: 'course'; content: CourseContent }
  | { kind: 'path'; content: PathContent }
  | { kind: 'diagnostic_cause'; content: CauseContent }
  | { kind: 'agent_profile'; content: AgentProfileContent }
  | { kind: 'quiz'; content: QuizContent }
  | { kind: 'lab'; content: LabContent };

export type RevisionDto = RevisionSummaryDto &
  RevisionContent & {
    issues: ContentIssue[];
    reviewer: string | null;
    reviewComment: string | null;
    /** Ce que l'utilisateur courant peut faire : l'interface n'a pas à deviner les règles. */
    can: { edit: boolean; submit: boolean; review: boolean; withdraw: boolean };
    history: { action: string; actor: string; comment: string | null; at: string }[];
  };

export const CreateRevisionSchema = z.object({
  kind: z.enum(CONTENT_KINDS).default('command'),
  /** Contenu publié à modifier (identifiant d'URL ou code) ; absent : nouveau contenu. */
  from: z.string().trim().max(80).optional(),
  /** Ancien nom du champ, accepté pour les fiches. */
  fromSlug: z.string().trim().max(80).optional(),
});
export const ReviewDecisionSchema = z
  .object({ decision: z.enum(['approve', 'request_changes']), comment: z.string().trim().max(4000).default('') })
  .refine((d) => d.decision === 'approve' || d.comment.length > 0, {
    message: 'Expliquez ce qu’il faut changer : un refus sans explication n’aide pas l’auteur.',
    path: ['comment'],
  });

/** Résultat d'une simulation de règles de diagnostic sur les cas de référence. */
export interface SimulationCaseDto {
  name: string;
  expected: { code: string; label: string };
  before: { top: string | null; expectedRank: number | null; expectedProbability: number };
  after: { top: string | null; expectedRank: number | null; expectedProbability: number };
  /** La bonne cause était première et ne l'est plus. */
  regression: boolean;
  /** La bonne cause n'était pas première et le devient. */
  improvement: boolean;
}
export interface SimulationDto {
  cases: SimulationCaseDto[];
  regressions: number;
  improvements: number;
}

export interface ContentPublishedV1 {
  kind: ContentKind;
  /** Identifiant de la cible (uuid, ou code pour une cause). */
  targetId: string;
  key: string;
  revisionId: string;
  authorId: string;
  reviewerId: string;
  isNew: boolean;
}
/** Conservé pour les consommateurs de kb.command.published.v1. */
export interface CommandPublishedV1 {
  commandId: string;
  slug: string;
  revisionId: string;
  authorId: string;
  reviewerId: string;
  isNew: boolean;
}

// ---------- Assistant IA (Phase 3) ----------
// Miroir du contrat du service IA (services/ai/app/schemas.py).
export const ASSISTANT_LEVELS = ['beginner', 'intermediate', 'advanced'] as const;
export const AskAssistantSchema = z.object({
  question: z.string().trim().min(3, 'Posez une question d’au moins 3 caractères.').max(4000),
  platform: z.enum(PLATFORMS).optional(),
  level: z.enum(ASSISTANT_LEVELS).default('beginner'),
  conversationId: z.string().uuid().optional(),
});
export type AskAssistantInput = z.infer<typeof AskAssistantSchema>;

export interface AssistantSource {
  ref: number;
  title: string;
  url: string;
  /** Fiche SysMaster (relue, pédagogique) ou passage de documentation officielle (référence exacte). */
  kind: 'kb_command' | 'official_doc';
  slug: string | null;
  /** Mention de licence à afficher avec un passage de documentation officielle (CC BY…). */
  attribution?: string | null;
}

export interface AssistantStep {
  title: string;
  why: string;
  how: string;
  command: string | null;
  shell: string | null;
  when: string;
  risk: RiskLevel;
  riskNote: string;
  alternatives: string[];
  /** Règle P-2 appliquée par le service : commande masquée tant que les risques ne sont pas lus. */
  maskedUntilRisksRead: boolean;
  copyAllowed: boolean;
  /** Motifs destructifs reconnus par le service (indépendamment du modèle). */
  flaggedBy: string[];
}

export interface AssistantAnswer {
  summary: string;
  explanation: string;
  steps: AssistantStep[];
  sources: AssistantSource[];
  checkQuestions: string[];
  /** Faux si la réponse ne s'appuie sur aucune source fournie : affichée « non vérifiée ». */
  verified: boolean;
  outOfScope: boolean;
  notes: string[];
}

export interface AssistantReplyDto {
  conversationId: string;
  messageId: string;
  answer: AssistantAnswer;
  agent: 'tutor' | 'diagnostician';
  domain: string | null;
  outcome: 'answered' | 'refused';
  remainingToday: number;
}

/**
 * Événements du flux `POST /assistant/ask/stream` (Server-Sent Events, dans cet ordre) :
 * `meta` (routage et documents consultés), `delta`* (résumé et explication au fil de la génération),
 * puis `reply` (réponse validée par les garde-fous, seule à porter les étapes et commandes) ou `error`.
 */
export type AssistantStreamEvent =
  | { event: 'meta'; data: { agent: 'tutor' | 'diagnostician'; domain: string | null; consulted: { ref: number; title: string; kind: 'kb_command' | 'official_doc' }[] } }
  | { event: 'delta'; data: { field: 'summary' | 'explanation'; text: string } }
  | { event: 'reply'; data: AssistantReplyDto }
  | { event: 'error'; data: { message: string; status: number } };

export interface AssistantConversationSummary {
  id: string;
  title: string;
  createdAt: string;
}

export interface AssistantTurnDto {
  messageId: string;
  question: string;
  reply: AssistantAnswer | null;
  agent: string | null;
  createdAt: string;
}

export const AssistantFeedbackSchema = z.object({
  rating: z.union([z.literal(1), z.literal(-1)]),
  comment: z.string().trim().max(2000).optional(),
});

// ---------- RGPD : export et effacement des données ----------

/** Délai pendant lequel une demande d'effacement peut être annulée (la loi impose au plus un mois). */
export const ERASURE_GRACE_DAYS = 7;

/**
 * Durées de conservation, en jours, des données qui n'ont plus d'utilité au-delà ; appliquées
 * chaque heure par l'API. Affichées telles quelles dans la politique de confidentialité.
 */
export const RETENTION_DAYS = {
  /** Conversations avec l'assistant sans nouveau message. */
  assistantConversations: 365,
  /** Sessions de diagnostic (descriptions et journaux collés). */
  diagnosticSessions: 730,
  /** Journal d'audit (publications, révocations…). */
  auditLog: 365,
  /** Notifications lues. */
  readNotifications: 180,
  /** Invitations à une organisation acceptées, annulées ou expirées. */
  organizationInvitations: 90,
  /** Signaux d'intégrité des examens (changements d'onglet, collages). */
  examIntegrity: 365,
  /** Commandes tapées dans les labs, après la fin du lab. */
  labTranscripts: 365,
  /** Trace des e-mails de notification (envoyés ou abandonnés). */
  notificationEmails: 90,
  /** Trace des notifications push (envoyées ou abandonnées). */
  pushNotifications: 30,
  /** Téléphone qui ne s'est plus manifesté (application désinstallée, appareil perdu). */
  pushDevices: 270,
  /** Commandes de licence en ligne jamais payées (abandonnées ou expirées). */
  unpaidSeatOrders: 90,
  /** Factures et achats d'examens : pièces comptables, gardées dix ans (Code de commerce, art. L123-22), même après effacement du compte. */
  billingRecords: 3650,
} as const;

export interface PrivacyStatusDto {
  /** none : aucune demande ; scheduled : suppression prévue à `dueAt`, annulable jusque-là. */
  erasure: { status: 'none' } | { status: 'scheduled'; requestedAt: string; dueAt: string; cancellable: boolean };
  graceDays: number;
  confirmation: string;
  /** Durées de conservation appliquées automatiquement, en jours. */
  retentionDays: Record<string, number>;
}
export const ErasureRequestSchema = z.object({
  confirmation: z.string().max(40),
});
export type ErasureRequestInput = z.infer<typeof ErasureRequestSchema>;

// --- Paiement (docs/03 §2.11) ---------------------------------------------------

/** Offres qu'une personne peut souscrire seule ; les licences (entreprise, écoles) passent par un devis. */
export const SELF_SERVE_PLANS = ['premium', 'pro'] as const;
export type SelfServePlan = (typeof SELF_SERVE_PLANS)[number];

export interface BillingPlanDto {
  code: string;
  name: string;
  /** null : sur devis. */
  priceCents: number | null;
  currency: string;
  interval: 'month' | 'year' | null;
  perSeat: boolean;
  /** Questions à l'IA par jour ; null : illimité (usage raisonnable). */
  aiQuestionsPerDay: number | null;
  certificationDiscountPct: number;
  features: Record<string, unknown>;
  /** Souscriptible en ligne maintenant (paiement ouvert et prix Stripe configuré). */
  purchasable: boolean;
}

export interface BillingCatalogDto {
  /** Faux tant que les clés Stripe ne sont pas configurées : rien ne peut être payé. */
  enabled: boolean;
  plans: BillingPlanDto[];
  /** Licences d'organisation achetables en ligne, par type d'organisation (vide si aucun prix n'est fixé). */
  seatOffers: SeatOfferDto[];
  /** Au-delà, ou pour une facturation sur bon de commande : devis. */
  onlineSeatMax: number;
  /** Jours d'essai gratuit offerts au premier abonnement (0 : pas d'essai, ou paiement fermé). */
  trialDays: number;
}

// --- Licences achetées en ligne (docs/03 §2.11) ---

/** Nombre de sièges qu'une seule commande en ligne peut acheter ; au-delà, devis. */
export const ONLINE_SEAT_MAX = 50;
/** Offre (billing.plans) qui donne le prix du siège pour chaque type d'organisation. */
export const SEAT_PLAN_BY_KIND = {
  company: 'enterprise',
  training_center: 'training_center',
  school: 'school',
  university: 'university',
} as const;

export interface SeatOfferDto {
  kind: 'company' | 'training_center' | 'school' | 'university';
  plan: string;
  name: string;
  /** Prix d'un siège pour un an, TTC, en centimes. */
  unitPriceCents: number;
  currency: string;
}

export const BuySeatsSchema = z.object({
  kind: z.enum(['company', 'training_center', 'school', 'university']),
  name: z.string().trim().min(2).max(120),
  seats: z.number().int().min(1).max(ONLINE_SEAT_MAX),
});
export type BuySeatsInput = z.infer<typeof BuySeatsSchema>;

export const LICENCE_ACTIONS = ['renew', 'add_seats'] as const;
export const ExtendLicenceSchema = z.object({
  action: z.enum(LICENCE_ACTIONS),
  seats: z.number().int().min(1).max(ONLINE_SEAT_MAX),
});
export type ExtendLicenceInput = z.infer<typeof ExtendLicenceSchema>;

/** Ce qu'un gestionnaire peut acheter pour son organisation, et à quel prix. */
export interface LicenceOfferDto {
  /** Faux si le paiement est fermé ou si aucun prix n'est fixé pour ce type d'organisation : devis. */
  purchasable: boolean;
  unitPriceCents: number | null;
  currency: string;
  maxSeats: number;
  /** Renouvellement : 12 mois de plus, à partir de la fin actuelle (ou d'aujourd'hui si elle est passée). */
  renew: { newEndsAt: string; minSeats: number };
  /** Ajout de sièges jusqu'à la fin de la licence en cours, au prorata ; null si la licence n'est pas en cours. */
  addSeats: { remainingDays: number; pricePerSeatCents: number } | null;
}

// --- Affiliation (docs/03 §2.11) ---------------------------------------------------

/** Règles du programme, affichées avant l'adhésion. */
export interface AffiliateProgramDto {
  /** Faux tant que le paiement est fermé : on peut adhérer et inviter, mais rien ne se verse. */
  paymentEnabled: boolean;
  commissionPct: number;
  months: number;
  holdDays: number;
  minPayoutCents: number;
  claimWindowDays: number;
}

export type AffiliateCommissionStatus = 'pending' | 'available' | 'paid' | 'void';

export interface AffiliateCommissionDto {
  createdAt: string;
  amountCents: number;
  currency: string;
  status: AffiliateCommissionStatus;
  availableAt: string;
}

export interface AffiliatePayoutDto {
  createdAt: string;
  amountCents: number;
  currency: string;
  status: 'pending' | 'paid' | 'failed';
}

export interface AffiliateStatusDto {
  program: AffiliateProgramDto;
  affiliate: {
    code: string;
    status: 'active' | 'suspended' | 'closed';
    commissionPct: number;
    joinedAt: string;
    /** Personnes qui ont accepté l'invitation, et celles qui ont payé au moins une fois (jamais leur identité). */
    referrals: number;
    converted: number;
    pendingCents: number;
    availableCents: number;
    paidCents: number;
    /** Compte de versement Stripe : créé, et prêt à recevoir des virements. */
    connected: boolean;
    payoutsEnabled: boolean;
    commissions: AffiliateCommissionDto[];
    payouts: AffiliatePayoutDto[];
  } | null;
}

export const AffiliateJoinSchema = z.object({ acceptTerms: z.literal(true, { message: 'Acceptez les conditions du programme.' }) });

/** Page publique d'une invitation : nom abrégé de l'affilié seulement. */
export interface InvitationDto {
  code: string;
  valid: boolean;
  invitedBy: string | null;
}

export const ReferralClaimSchema = z.object({ code: z.string().trim().min(6).max(16) });

export interface AdminAffiliateDto {
  id: string;
  name: string;
  email: string;
  code: string;
  status: 'active' | 'suspended' | 'closed';
  commissionPct: number;
  joinedAt: string;
  referrals: number;
  converted: number;
  pendingCents: number;
  availableCents: number;
  paidCents: number;
  payoutsEnabled: boolean;
  payoutInProgress: boolean;
}

export interface AdminAffiliateCommissionDto extends AffiliateCommissionDto {
  id: string;
  baseCents: number;
  voidReason: string | null;
}

export const AdminAffiliateUpdateSchema = z
  .object({ status: z.enum(['active', 'suspended']).optional(), commissionPct: z.number().min(0).max(50).optional() })
  .refine((v) => v.status !== undefined || v.commissionPct !== undefined, { message: 'Rien à modifier.' });
export type AdminAffiliateUpdateInput = z.infer<typeof AdminAffiliateUpdateSchema>;

export const VoidCommissionSchema = z.object({ reason: z.string().trim().min(3).max(300) });

// --- Marketplace (docs/03 §2.11) ---------------------------------------------------

export type MarketplaceProductStatus = 'pending' | 'published' | 'rejected' | 'retired';
export type SellerEarningStatus = 'pending' | 'available' | 'paid' | 'void';
/** Ce qui se vend : un cours (page /cours/<slug>), un lab simulé (/labs/<slug>) ou un pack d'exercices (quiz, /quiz/<slug>). */
export type MarketplaceItemKind = 'course' | 'lab' | 'quiz';

/** Cours ou lab en vente, dans le catalogue public. */
export interface MarketplaceItemDto {
  productId: string;
  kind: MarketplaceItemKind;
  slug: string;
  title: string;
  /** Résumé du cours, premier objectif du lab, ou rien pour un pack d'exercices. */
  summary: string;
  /** Plateforme du cours ou du pack, ou catégorie du lab. */
  topic: Platform | LabCategory;
  difficulty: Difficulty;
  /** Nombre de leçons (cours) ; null pour un lab. */
  lessons: number | null;
  /** Durée d'une session (lab) ; null sinon. */
  ttlMinutes: number | null;
  /** Nombre de questions (pack d'exercices) ; null sinon. */
  questions: number | null;
  priceCents: number;
  currency: string;
  seller: string;
}

export interface MarketplaceProgramDto {
  paymentEnabled: boolean;
  sellerSharePct: number;
  holdDays: number;
  minPayoutCents: number;
  minPriceCents: number;
  maxPriceCents: number;
}

/** Cours ou lab que la personne a écrit et peut vendre, avec sa mise en vente. */
export interface SellerCourseDto {
  kind: MarketplaceItemKind;
  /** Identifiant du cours ou du lab. */
  id: string;
  slug: string;
  title: string;
  product: {
    id: string;
    priceCents: number;
    currency: string;
    status: MarketplaceProductStatus;
    reviewNote: string | null;
    sales: number;
  } | null;
}

export interface SellerSaleDto {
  date: string;
  kind: MarketplaceItemKind;
  /** Titre du cours ou du lab vendu. */
  title: string;
  amountCents: number;
  sellerCents: number;
  currency: string;
  status: SellerEarningStatus;
  availableAt: string | null;
  refunded: boolean;
}

export interface SellerStatusDto {
  program: MarketplaceProgramDto;
  seller: {
    status: 'active' | 'suspended' | 'closed';
    sharePct: number;
    joinedAt: string;
    sales: number;
    pendingCents: number;
    availableCents: number;
    paidCents: number;
    connected: boolean;
    payoutsEnabled: boolean;
    /** Cours et labs vendables. */
    items: SellerCourseDto[];
    recentSales: SellerSaleDto[];
    payouts: { createdAt: string; amountCents: number; currency: string; status: 'pending' | 'paid' | 'failed' }[];
  } | null;
}

export const SellerJoinSchema = z.object({ acceptTerms: z.literal(true, { message: 'Acceptez les conditions de vente.' }) });
export const ListingSchema = z
  .object({
    courseId: z.string().uuid().optional(),
    labId: z.string().uuid().optional(),
    quizId: z.string().uuid().optional(),
    priceCents: z.number().int().min(100).max(50000),
  })
  .refine((v) => [v.courseId, v.labId, v.quizId].filter((x) => x !== undefined).length === 1, { message: 'Choisissez un cours, un lab ou un pack d’exercices.' });
export const CoursePurchaseSchema = z.object({
  withdrawalWaiver: z.literal(true, { message: 'Confirmez l’accès immédiat et le renoncement au droit de rétractation.' }),
});

export interface AdminProductDto {
  id: string;
  kind: MarketplaceItemKind;
  slug: string;
  title: string;
  seller: string;
  sellerEmail: string;
  priceCents: number;
  currency: string;
  status: MarketplaceProductStatus;
  reviewNote: string | null;
  createdAt: string;
  sales: number;
}

export interface AdminSellerDto {
  userId: string;
  name: string;
  email: string;
  status: 'active' | 'suspended' | 'closed';
  sharePct: number;
  joinedAt: string;
  sales: number;
  pendingCents: number;
  availableCents: number;
  paidCents: number;
  payoutsEnabled: boolean;
  payoutInProgress: boolean;
}

export const ListingReviewSchema = z
  .object({ decision: z.enum(['publish', 'reject', 'retire']), note: z.string().trim().max(500).optional() })
  .refine((v) => v.decision === 'publish' || (v.note?.length ?? 0) >= 3, { message: 'Indiquez un motif.' });
export const AdminSellerUpdateSchema = z
  .object({ status: z.enum(['active', 'suspended']).optional(), sharePct: z.number().min(0).max(100).optional() })
  .refine((v) => v.status !== undefined || v.sharePct !== undefined, { message: 'Rien à modifier.' });
export type AdminSellerUpdateInput = z.infer<typeof AdminSellerUpdateSchema>;
export const CourseGiftSchema = z.object({ email: z.string().trim().email() });

/** Ventes d'une année par vendeur, pour la déclaration DAC7 (directive 2021/514). */
export interface SalesReportRowDto {
  sellerId: string;
  name: string;
  email: string;
  sales: number;
  /** Montants TTC encaissés par trimestre, remboursements déduits. */
  quarterCents: [number, number, number, number];
  /** Commission retenue par la plateforme (montant hors taxes moins la part du vendeur). */
  feesCents: number;
  /** Versé au vendeur dans l'année. */
  paidOutCents: number;
}

/** Offres individuelles dont les plafonds se règlent dans /admin/offres. */
export const LIMITED_PLANS = ['free', 'premium', 'pro'] as const;
const planCap = z.union([z.number().int().min(0).max(100_000), z.literal('unlimited')]);
/** Plafonds d'une offre (clés de billing.plans.features), réglés par un administrateur. */
export const PlanLimitsSchema = z.object({
  'ai.questions_per_day': planCap,
  'ai.diagnostics_per_month': planCap,
  'labs.hours_per_month': planCap,
  'labs.categories': z.union([z.literal('all'), z.array(z.enum(LAB_CATEGORIES)).min(1).max(LAB_CATEGORIES.length)]),
});
export type PlanLimitsInput = z.infer<typeof PlanLimitsSchema>;

export const SeatPriceSchema = z.object({ priceCents: z.number().int().min(100).max(1_000_000).nullable() });

export type SubscriptionStatus = 'trialing' | 'active' | 'past_due' | 'canceled' | 'incomplete' | 'incomplete_expired' | 'unpaid' | 'paused';

export interface BillingInvoiceDto {
  amountCents: number;
  currency: string;
  status: string;
  issuedAt: string;
  url: string | null;
}

export interface BillingStatusDto {
  enabled: boolean;
  /** Offre qui s'applique aujourd'hui : free sans abonnement en règle. */
  plan: string;
  subscription: {
    plan: string;
    status: SubscriptionStatus;
    currentPeriodEnd: string | null;
    cancelAtPeriodEnd: boolean;
  } | null;
  /** Un compte de paiement existe : le portail Stripe (carte, factures, résiliation) est accessible. */
  canManage: boolean;
  invoices: BillingInvoiceDto[];
  /** Siège d'une licence d'organisation en cours, qui donne `plan` sans abonnement personnel. */
  licence: { organization: string; plan: string; endsAt: string | null } | null;
  /** Consommation du mois civil face aux plafonds de l'offre ; null tant que le paiement est fermé (aucun plafond). */
  usage: PlanUsageDto | null;
  /** Jours d'essai que cette personne aurait en s'abonnant (0 : déjà abonnée une fois, ou pas d'essai). */
  trialDays: number;
}

/** Usage du mois civil (UTC) ; `limit` null : sans plafond. */
export interface PlanUsageDto {
  periodStart: string;
  aiDiagnostics: { used: number; limit: number | null };
  /** Heures arrondies au dixième. */
  labHours: { used: number; limit: number | null };
  /** Catégories de labs ouvertes ; null : toutes. */
  labCategories: string[] | null;
}

const couponCode = z.string().trim().max(40).optional();
export const CheckoutSchema = z.object({ plan: z.enum(SELF_SERVE_PLANS), couponCode });
/** Achat d'une tentative d'examen : code promo facultatif. */
export const ExamPurchaseSchema = z.object({ couponCode });

// --- Codes promo -------------------------------------------------------------------

export const COUPON_USES = ['subscription', 'exam'] as const;
export type CouponUse = (typeof COUPON_USES)[number];

/** Ce qu'une personne voit d'un code valable (vérifié pour un usage). */
export interface CouponCheckDto {
  code: string;
  percentOff: number;
  appliesTo: CouponUse[];
  /** Abonnement : nombre de mois remisés. */
  subscriptionMonths: number;
}

export const CouponCreateSchema = z.object({
  code: z.string().trim().toUpperCase().regex(/^[A-Z0-9][A-Z0-9_-]{2,31}$/, '3 à 32 lettres, chiffres, - ou _'),
  percentOff: z.number().int().min(1).max(100),
  appliesTo: z.array(z.enum(COUPON_USES)).min(1).max(2),
  subscriptionMonths: z.number().int().min(1).max(36).default(1),
  expiresAt: z.string().datetime().nullable().default(null),
  maxRedemptions: z.number().int().min(1).max(1_000_000).nullable().default(null),
});
export type CouponCreateInput = z.infer<typeof CouponCreateSchema>;

/** Seuls l'état, la fin et le plafond se modifient : la remise Stripe d'un code ne change plus. */
export const CouponUpdateSchema = z.object({
  active: z.boolean().optional(),
  expiresAt: z.string().datetime().nullable().optional(),
  maxRedemptions: z.number().int().min(1).max(1_000_000).nullable().optional(),
});
export type CouponUpdateInput = z.infer<typeof CouponUpdateSchema>;

export interface AdminCouponDto extends CouponCheckDto {
  id: string;
  active: boolean;
  expiresAt: string | null;
  maxRedemptions: number | null;
  redemptions: number;
  createdAt: string;
}
export type CheckoutInput = z.infer<typeof CheckoutSchema>;

export interface RedirectDto {
  url: string;
}

// --- Graphe de compétences (docs/03 §2.2) -----------------------------------------

export interface SkillNodeDto {
  code: string;
  name: string;
  platform: Platform;
  /** Codes des compétences à connaître avant. */
  requires: string[];
  /** Nombre de leçons publiées qui l'enseignent. */
  lessonCount: number;
}

export const SkillPrerequisitesSchema = z.object({
  requires: z.array(z.string().trim().regex(/^[a-z0-9_]+(\.[a-z0-9_]+)+$/, 'code de compétence attendu')).max(20),
});

// --- Test de positionnement (docs/03 §2.2) ---------------------------------------

/** Questions tirées par niveau de difficulté (du plus facile au plus difficile). */
export const PLACEMENT_PER_LEVEL = 3;
/** Taux de bonnes réponses à partir duquel un niveau est considéré comme acquis. */
export const PLACEMENT_MASTERY = 0.6;
/** Durée pour répondre, après quoi le test est à recommencer. */
export const PLACEMENT_TIME_LIMIT_S = 30 * 60;

export interface PlacementTopicDto {
  platform: Platform;
  questionCount: number;
}

export const PlacementStartSchema = z.object({ platform: z.enum(PLATFORMS) });

export interface PlacementSessionDto {
  id: string;
  platform: Platform;
  expiresAt: string;
  questions: { id: string; type: 'single' | 'multiple'; difficulty: Difficulty; promptMd: string; choices: { id: string; text: string }[] }[];
}

export const PlacementSubmissionSchema = z.object({
  answers: z.record(z.string().uuid(), z.array(z.string().regex(/^[a-f]$/)).max(6)),
});

export interface PlacementResultDto {
  id: string;
  platform: Platform;
  /** Plus haut niveau acquis (tous les niveaux en dessous aussi), ou null : on part du début. */
  level: Difficulty | null;
  /** Niveau à travailler maintenant. */
  target: Difficulty;
  byLevel: { level: Difficulty; correct: number; total: number }[];
  /** Les bonnes réponses ne sont pas montrées : les questions servent aussi aux examens de certification. */
  paths: { slug: string; title: string; difficulty: Difficulty }[];
  courses: { slug: string; title: string; difficulty: Difficulty; mastered: boolean }[];
  certifications: { code: string; title: string; level: Difficulty }[];
  submittedAt: string;
}

// --- Notifications (docs/03 §2.9) ----------------------------------------------

/** Ce qui peut déclencher une notification ; chacun se coupe dans Mon compte → Notifications. */
export const NOTIFICATION_TYPES = ['community_reply', 'answer_accepted', 'mentorship', 'certificate_issued', 'editorial_review'] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];
/**
 * Canaux livrés. L'e-mail ne part que si un serveur d'envoi est configuré (docs/08 §3), la notification
 * push que si l'envoi est ouvert (PUSH_ENABLED) et que la personne l'a activée sur un téléphone.
 */
export const NOTIFICATION_CHANNELS = ['in_app', 'email', 'push'] as const;
export type NotificationChannel = (typeof NOTIFICATION_CHANNELS)[number];

export interface NotificationDto {
  id: string;
  type: NotificationType;
  title: string;
  body: string | null;
  /** Lien interne vers ce dont parle la notification (chemin, jamais d'adresse externe). */
  href: string | null;
  read: boolean;
  createdAt: string;
}

export interface NotificationListDto {
  items: NotificationDto[];
  unread: number;
  /** L'envoi par e-mail est configuré sur cette plateforme. */
  emailEnabled: boolean;
  /** L'envoi de notifications push est ouvert sur cette plateforme. */
  pushEnabled: boolean;
}

/**
 * Téléphone qui reçoit les notifications push : jeton du service Expo (il désigne l'application sur
 * cet appareil, pas la personne). Enregistré quand la personne active les notifications dans l'application.
 */
export const PUSH_PLATFORMS = ['ios', 'android'] as const;
export const PushDeviceSchema = z.object({
  token: z.string().max(200).regex(/^Expo(nent)?PushToken\[[A-Za-z0-9_-]{10,}\]$/, 'Jeton de notification invalide.'),
  platform: z.enum(PUSH_PLATFORMS),
});
export type PushDeviceInput = z.infer<typeof PushDeviceSchema>;
export const PushDeviceRemoveSchema = PushDeviceSchema.pick({ token: true });

export interface NotificationPreferenceDto {
  type: NotificationType;
  channel: NotificationChannel;
  enabled: boolean;
}

export const NotificationPreferencesSchema = z.object({
  preferences: z
    .array(z.object({ type: z.enum(NOTIFICATION_TYPES), channel: z.enum(NOTIFICATION_CHANNELS), enabled: z.boolean() }))
    .max(NOTIFICATION_TYPES.length * NOTIFICATION_CHANNELS.length),
});
export type NotificationPreferencesInput = z.infer<typeof NotificationPreferencesSchema>;

/** Désabonnement d'un type d'e-mail depuis le lien du message, sans connexion. */
export const EmailUnsubscribeSchema = z.object({ token: z.string().min(20).max(300) });

/** Une réponse est publiée dans un sujet. */
export interface CommunityReplyPostedV1 {
  threadId: string;
  postId: string;
  authorId: string;
  threadAuthorId: string;
  threadTitle: string;
}

/** Une demande de mentorat est créée ou change d'état. */
export interface CommunityMentorshipChangedV1 {
  mentorshipId: string;
  mentorId: string;
  menteeId: string;
  status: 'requested' | 'active' | 'ended' | 'declined';
  /** Qui a fait le changement : la personne notifiée est l'autre. */
  actorId: string;
  topic: string;
}

/** Une contribution éditoriale a été relue. */
export interface EditorialRevisionReviewedV1 {
  revisionId: string;
  kind: string;
  authorId: string;
  reviewerId: string;
  decision: 'approved' | 'changes_requested';
}

export interface CertificateIssuedV1 {
  certificateId: string;
  serial: string;
  certificationCode: string;
  userId: string;
  score: number;
}

// ---------------------------------------------------------------------------
// Organisations et licences par siège (docs/03 §2.1, §2.10, §2.11)
// ---------------------------------------------------------------------------

export const ORGANIZATION_KINDS = ['company', 'training_center', 'school', 'university'] as const;
export type OrganizationKind = (typeof ORGANIZATION_KINDS)[number];

/**
 * Rôles dans une organisation. owner et admin gèrent les membres ; instructor (formateur) voit la
 * progression ; member apprend. Chaque membre, quel que soit son rôle, occupe un siège.
 */
export const ORGANIZATION_ROLES = ['org_owner', 'org_admin', 'instructor', 'member'] as const;
export type OrganizationRole = (typeof ORGANIZATION_ROLES)[number];
/** Rôles qu'un gestionnaire peut attribuer : seul un administrateur SysMaster nomme un propriétaire. */
export const INVITABLE_ROLES = ['org_admin', 'instructor', 'member'] as const;

export type LicenceState = 'active' | 'expired' | 'not_started';

export interface OrganizationSummaryDto {
  id: string;
  name: string;
  kind: OrganizationKind;
  role: OrganizationRole;
  licence: { state: LicenceState; endsAt: string | null };
}

export interface OrganizationMemberDto {
  userId: string;
  displayName: string;
  email: string;
  role: OrganizationRole;
  joinedAt: string;
}

export interface OrganizationInvitationDto {
  id: string;
  email: string;
  role: OrganizationRole;
  createdAt: string;
  expiresAt: string;
  /** Présent une seule fois, à la création : le lien n'est pas conservé en clair. */
  link?: string;
  /** L'e-mail est parti (false : le lien est à transmettre soi-même). */
  emailed?: boolean;
}

export interface OrganizationDetailDto {
  id: string;
  name: string;
  slug: string;
  kind: OrganizationKind;
  role: OrganizationRole;
  seats: number;
  /** Membres plus invitations en attente : une invitation réserve un siège. */
  seatsUsed: number;
  licence: { state: LicenceState; startsAt: string | null; endsAt: string | null; seatPlan: string };
  members: OrganizationMemberDto[];
  invitations: OrganizationInvitationDto[];
  canManage: boolean;
  /** Domaines déclarés (gestionnaires seulement ; vide pour les autres). */
  domains: OrganizationDomainDto[];
  sso: OrganizationSsoDto;
}

/**
 * Progression d'un membre vue par les gestionnaires et formateurs. Jamais : conversations avec
 * l'assistant, diagnostics, messages privés, réponses détaillées aux examens.
 */
export interface MemberProgressDto {
  userId: string;
  displayName: string;
  role: OrganizationRole;
  level: number;
  totalXp: number;
  lessonsCompleted: number;
  labsSolved: number;
  paths: { slug: string; title: string; progressPct: number; completedAt: string | null }[];
  certificates: { code: string; title: string; issuedAt: string; expiresAt: string | null }[];
  lastActivity: string | null;
}

export interface OrganizationProgressDto {
  organizationId: string;
  generatedAt: string;
  members: MemberProgressDto[];
}

export interface InvitationPreviewDto {
  organization: string;
  kind: OrganizationKind;
  role: OrganizationRole;
  /** E-mail invité, masqué (a•••@exemple.fr) : la page est publique. */
  emailHint: string;
  expiresAt: string;
  state: 'pending' | 'accepted' | 'revoked' | 'expired';
}

const emailField = z.string().trim().toLowerCase().email().max(254);

export const InviteMembersSchema = z.object({
  emails: z.array(emailField).min(1).max(200),
  role: z.enum(INVITABLE_ROLES).default('member'),
});
export type InviteMembersInput = z.infer<typeof InviteMembersSchema>;

export const ChangeMemberRoleSchema = z.object({ role: z.enum(INVITABLE_ROLES) });

export const AcceptInvitationSchema = z.object({ token: z.string().min(20).max(200) });

const licenceDate = z.iso.datetime({ offset: true });

export const CreateOrganizationSchema = z
  .object({
    name: z.string().trim().min(2).max(120),
    slug: z.string().trim().toLowerCase().regex(/^[a-z0-9](?:[a-z0-9-]{0,58}[a-z0-9])?$/),
    kind: z.enum(ORGANIZATION_KINDS),
    country: z.string().length(2).toUpperCase().optional(),
    seats: z.number().int().min(1).max(100_000),
    licenceStartsAt: licenceDate.optional(),
    licenceEndsAt: licenceDate,
    ownerEmail: emailField,
  })
  .refine((o) => !o.licenceStartsAt || Date.parse(o.licenceStartsAt) < Date.parse(o.licenceEndsAt), { message: 'La licence doit finir après son début', path: ['licenceEndsAt'] });
export type CreateOrganizationInput = z.infer<typeof CreateOrganizationSchema>;

export const SSO_ALIAS_PATTERN = /^[a-z0-9][a-z0-9_-]{1,62}$/;

export const UpdateOrganizationSchema = z
  .object({
    name: z.string().trim().min(2).max(120),
    seats: z.number().int().min(1).max(100_000),
    licenceEndsAt: licenceDate,
    /** Alias du fournisseur d'identité de l'organisation dans Keycloak ; null le retire. */
    ssoIdpAlias: z.string().trim().toLowerCase().regex(SSO_ALIAS_PATTERN).nullable(),
    /** Connexion par ce fournisseur obligatoire pour les adresses des domaines vérifiés. */
    ssoEnforced: z.boolean(),
  })
  .partial()
  .refine((o) => Object.keys(o).length > 0, { message: 'Rien à modifier' });
export type UpdateOrganizationInput = z.infer<typeof UpdateOrganizationSchema>;

export interface AdminOrganizationDto {
  id: string;
  name: string;
  slug: string;
  kind: OrganizationKind;
  seats: number;
  seatsUsed: number;
  licence: { state: LicenceState; startsAt: string | null; endsAt: string | null };
  owners: string[];
  createdAt: string;
  /** Domaines vérifiés de l'organisation. */
  domains: string[];
  sso: OrganizationSsoDto;
}

// --- Domaines vérifiés et SSO par organisation -------------------------------------------------

export interface OrganizationSsoDto {
  /** Alias du fournisseur d'identité dans Keycloak, ou null : pas de SSO. */
  idpAlias: string | null;
  enforced: boolean;
}

/** Nom et valeur de l'enregistrement DNS TXT qui prouve le contrôle d'un domaine. */
export const DOMAIN_TXT_PREFIX = '_sysmaster-verification';

export interface OrganizationDomainDto {
  id: string;
  domain: string;
  verifiedAt: string | null;
  lastCheckedAt: string | null;
  autoJoin: boolean;
  /** Enregistrement à créer chez l'hébergeur DNS du domaine. */
  txtName: string;
  txtValue: string;
}

const domainField = z
  .string()
  .trim()
  .toLowerCase()
  .transform((d) => d.replace(/^@/, '').replace(/\.$/, ''))
  .pipe(z.string().max(253).regex(/^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/, 'Domaine invalide (ex. ecole.fr)'));

export const AddOrganizationDomainSchema = z.object({ domain: domainField });
export const UpdateOrganizationDomainSchema = z.object({ autoJoin: z.boolean() });

/** Organisation qu'une personne peut rejoindre par le domaine de son adresse vérifiée. */
export interface JoinableOrganizationDto {
  id: string;
  name: string;
  kind: OrganizationKind;
  domain: string;
  /** « sso » : connectée par le fournisseur de l'organisation ; « domain » : adhésion libre du domaine. */
  via: 'domain' | 'sso';
  /** false : plus de siège libre, la personne doit attendre ou contacter son gestionnaire. */
  seatAvailable: boolean;
}

export const SsoDiscoverSchema = z.object({ email: emailField });
export interface SsoDiscoverDto {
  /** Fournisseur à proposer à Keycloak (kc_idp_hint), ou null : connexion habituelle. */
  idpHint: string | null;
  organization: string | null;
}
export * from './pii';
