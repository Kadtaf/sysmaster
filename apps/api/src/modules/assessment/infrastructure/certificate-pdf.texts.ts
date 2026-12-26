import type { CertificateLocale, CertificationTier } from '@sysmaster/contracts';

/**
 * Textes du certificat PDF, par langue. La mise en page (certificate-pdf.ts) n'en contient aucun :
 * pour ajouter une langue, ajouter ici une entrée complète (le type l'impose), puis la déclarer
 * dans CERTIFICATE_LOCALES (contrats) et dans assessment.certification_translations.
 *
 * Le certificat est privé : les mentions disent ce qu'il atteste et ce qu'il n'est pas (ni un
 * diplôme d'État, ni un titre enregistré, ni une certification d'éditeur).
 */
export interface CertificateTexts {
  /** Étiquette de langue du document (métadonnées PDF, lecteurs d'écran). */
  documentLanguage: string;
  /** Locale de formatage des dates. */
  dateLocale: string;
  platform: string;
  kicker: string;
  tier: Readonly<Record<CertificationTier, string>>;
  levelLine: (tier: string, code: string) => string;
  awardedTo: string;
  statementWithLabs: string;
  statementExamOnly: string;
  skillsLabel: string;
  issuedOn: string;
  validUntil: string;
  validity: string;
  noExpiry: string;
  certificateId: string;
  issuer: string;
  issuerName: string;
  signingKey: string;
  verifyLabel: string;
  privateNotice: string;
  copyNotice: string;
  documentTitle: (title: string, holder: string) => string;
  documentSubject: (serial: string) => string;
}

const TIERS: Readonly<Record<CertificationTier, string>> = { foundation: 'Foundation', professional: 'Professional', expert: 'Expert' };

export const CERTIFICATE_TEXTS: Readonly<Record<CertificateLocale, CertificateTexts>> = {
  fr: {
    documentLanguage: 'fr-FR',
    dateLocale: 'fr-FR',
    platform: 'SysMaster',
    kicker: 'CERTIFICAT DE RÉUSSITE',
    tier: TIERS,
    levelLine: (tier, code) => `Niveau ${tier}  ·  ${code}`,
    awardedTo: 'décerné à',
    statementWithLabs: 'pour avoir réussi l’examen théorique de la certification et les labs pratiques exigés, sur des pannes réelles simulées.',
    statementExamOnly: 'pour avoir réussi l’examen théorique de la certification, chronométré et tiré au sort dans une banque de questions relues.',
    skillsLabel: 'Compétences évaluées : ',
    issuedOn: 'Délivré le ',
    validUntil: 'Valable jusqu’au ',
    validity: 'Validité ',
    noExpiry: 'sans date d’expiration',
    certificateId: 'Identifiant ',
    issuer: 'Organisme émetteur ',
    issuerName: 'SysMaster, plateforme de formation aux métiers de l’informatique',
    signingKey: 'Clé de signature ',
    verifyLabel: 'Vérifier ce certificat',
    privateNotice:
      'Certification privée délivrée par SysMaster. Elle atteste des résultats obtenus sur la plateforme ; ce n’est ni un diplôme d’État, ni un titre enregistré, ni une certification d’éditeur.',
    copyNotice: 'Ce document est une copie : seule la page de vérification fait foi. Elle contrôle le statut et la signature Ed25519 du certificat à chaque consultation.',
    documentTitle: (title, holder) => `Certificat ${title} — ${holder}`,
    documentSubject: (serial) => `Certificat ${serial}`,
  },
  en: {
    documentLanguage: 'en-US',
    dateLocale: 'en-US',
    platform: 'SysMaster',
    kicker: 'CERTIFICATE OF ACHIEVEMENT',
    tier: TIERS,
    levelLine: (tier, code) => `${tier} level  ·  ${code}`,
    awardedTo: 'awarded to',
    statementWithLabs: 'for passing the certification’s theory exam and the required hands-on labs, on simulated real-world failures.',
    statementExamOnly: 'for passing the certification’s theory exam, timed and drawn at random from a reviewed question bank.',
    skillsLabel: 'Skills assessed: ',
    issuedOn: 'Issued on ',
    validUntil: 'Valid until ',
    validity: 'Validity ',
    noExpiry: 'no expiry date',
    certificateId: 'Certificate ID ',
    issuer: 'Issued by ',
    issuerName: 'SysMaster, IT skills training platform',
    signingKey: 'Signing key ',
    verifyLabel: 'Verify this certificate',
    privateNotice:
      'Private certification issued by SysMaster. It attests results achieved on the platform; it is not a state diploma, a registered qualification, or a vendor certification.',
    copyNotice: 'This document is a copy: only the verification page is authoritative. It checks the certificate’s status and Ed25519 signature on every visit.',
    documentTitle: (title, holder) => `Certificate ${title} — ${holder}`,
    documentSubject: (serial) => `Certificate ${serial}`,
  },
};

/** Date localisée, en UTC (la même date dans tous les fuseaux, comme sur la page de vérification). */
export function certificateDate(iso: string, texts: CertificateTexts): string {
  return new Date(iso).toLocaleDateString(texts.dateLocale, { dateStyle: 'long', timeZone: 'UTC' });
}
