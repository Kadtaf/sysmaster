import type { Difficulty, LabCategory, Platform, RiskLevel } from '@sysmaster/contracts';
import { INTL_LOCALE, type Locale } from '@/i18n/config';
import { messages } from '@/i18n/messages';

export const difficultyLabel: Record<Difficulty, string> = {
  beginner: 'Débutant',
  intermediate: 'Intermédiaire',
  advanced: 'Avancé',
  expert: 'Expert',
};

/** Le risque est toujours affiché avec un libellé texte, jamais seulement une couleur (accessibilité). */
export const riskMeta: Record<RiskLevel, { label: string; className: string }> = {
  none: { label: 'Aucun risque', className: 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200' },
  low: { label: 'Risque faible', className: 'bg-sky-100 text-sky-900 dark:bg-sky-950 dark:text-sky-200' },
  medium: { label: 'Risque moyen', className: 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200' },
  high: { label: 'Risque élevé', className: 'bg-orange-100 text-orange-900 dark:bg-orange-950 dark:text-orange-200' },
  critical: { label: 'Risque critique', className: 'bg-red-100 text-red-900 dark:bg-red-950 dark:text-red-200' },
};

export const lessonTypeLabel: Record<string, string> = {
  reading: 'Lecture',
  video: 'Vidéo',
  interactive: 'Interactif',
  lab: 'Pratique',
  quiz: 'Quiz',
  case_study: 'Étude de cas',
};

export const xpReasonLabel: Record<string, string> = {
  'lesson.completed': 'Leçon validée',
  'diagnostic.completed': 'Diagnostic mené à terme',
  'path.completed': 'Parcours terminé',
  'lab.solved': 'Lab résolu',
};

export const labCategoryLabel: Record<LabCategory, string> = {
  windows: 'Windows', linux: 'Linux', macos: 'macOS', docker: 'Docker', network: 'Réseau',
  cyber: 'Cybersécurité', cloud: 'Cloud', database: 'Bases de données',
};

export const rarityLabel: Record<string, string> = {
  common: 'Courant', rare: 'Rare', epic: 'Épique', legendary: 'Légendaire',
};

/** Couleur du badge de statut d'une révision ; le libellé est dans t.editorial.status. */
export const revisionStatusClass: Record<string, string> = {
  draft: 'bg-muted text-foreground',
  in_review: 'bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-100',
  changes_requested: 'bg-orange-100 text-orange-900 dark:bg-orange-900/40 dark:text-orange-100',
  published: 'bg-emerald-100 text-emerald-900 dark:bg-emerald-900/40 dark:text-emerald-100',
  withdrawn: 'bg-muted text-muted-foreground',
};

export const EDITORIAL_ROLES = ['author', 'reviewer', 'admin', 'super_admin'];

/** Exemple d'identifiant et adresse publique de chaque type de contenu ; les libellés sont dans t.editorial.kinds. */
export const contentKindMeta: Record<string, { placeholder: string; href: (key: string) => string }> = {
  command: { placeholder: 'linux-systemctl', href: (k) => `/commandes/${k}` },
  course: { placeholder: 'linux-systemd', href: (k) => `/cours/${k}` },
  path: { placeholder: 'administrateur-linux', href: (k) => `/parcours/${k}` },
  diagnostic_cause: { placeholder: 'psu_failure', href: () => '/diagnostic' },
  quiz: { placeholder: 'quiz-linux-df', href: (k) => `/quiz/${k}` },
  lab: { placeholder: 'linux-disque-plein-nginx', href: (k) => `/labs/${k}` },
  agent_profile: { placeholder: 'network_expert', href: () => '/assistant' },
};

export const MODERATOR_ROLES = ['moderator', 'admin', 'super_admin'];

/** « il y a 3 h », « il y a 2 j » (ou « 3 h ago ») : assez précis pour un fil de discussion. */
export function since(iso: string, locale: Locale = 'fr', now = Date.now()): string {
  const ago = messages[locale].labels.ago;
  const m = Math.max(0, Math.round((now - Date.parse(iso)) / 60_000));
  if (m < 1) return ago.now;
  if (m < 60) return ago.minutes(m);
  const h = Math.round(m / 60);
  if (h < 24) return ago.hours(h);
  const d = Math.round(h / 24);
  if (d < 31) return ago.days(d);
  return new Date(iso).toLocaleDateString(INTL_LOCALE[locale], { dateStyle: 'medium' });
}

export const mentorshipStatusLabel: Record<'requested' | 'active' | 'ended' | 'declined', string> = {
  requested: 'En attente', active: 'En cours', ended: 'Terminé', declined: 'Refusé ou retiré',
};

export const threadKindLabel: Record<'discussion' | 'question' | 'script_share' | 'lab_share', string> = {
  question: 'Question', discussion: 'Discussion', script_share: 'Script', lab_share: 'Démarche de lab',
};

export const scriptLanguageLabel: Record<string, string> = {
  bash: 'Bash', powershell: 'PowerShell', python: 'Python', sql: 'SQL', yaml: 'YAML', other: 'Autre',
};

export const organizationKindLabel: Record<string, string> = {
  company: 'Entreprise',
  training_center: 'Centre de formation',
  school: 'École',
  university: 'Université',
};

export const organizationRoleLabel: Record<string, string> = {
  org_owner: 'Propriétaire',
  org_admin: 'Gestionnaire',
  instructor: 'Formateur',
  member: 'Membre',
};

export const licenceStateLabel: Record<string, string> = {
  active: 'Licence en cours',
  expired: 'Licence terminée',
  not_started: 'Licence pas encore commencée',
};

/** Libellé d'une plateforme de cours ou d'une catégorie de lab (catalogue de la marketplace). */
export function topicLabel(topic: string): string {
  return (platformLabel as Record<string, string>)[topic] ?? (labCategoryLabel as Record<string, string>)[topic] ?? topic;
}

/** Page publique d'un article de la marketplace. */
export const itemHref = (i: { kind: 'course' | 'lab' | 'quiz'; slug: string }) => `/${{ course: 'cours', lab: 'labs', quiz: 'quiz' }[i.kind]}/${i.slug}`;

/** Nom d'un article de la marketplace selon sa nature. */
export const itemKindLabel: Record<'course' | 'lab' | 'quiz', string> = { course: 'Cours', lab: 'Lab', quiz: 'Exercices' };

export const platformLabel: Record<Platform, string> = {
  windows: 'Windows', linux: 'Linux', macos: 'macOS', ios: 'iOS', ipados: 'iPadOS', android: 'Android',
  network: 'Réseau', cloud: 'Cloud', security: 'Cybersécurité', devops: 'DevOps', docker: 'Docker',
  kubernetes: 'Kubernetes', postgresql: 'PostgreSQL', mysql: 'MySQL', software: 'Logiciels', cross_platform: 'Multiplateforme',
};
