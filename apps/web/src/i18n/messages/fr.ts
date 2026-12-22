/**
 * Dictionnaire de référence (français). Toute clé ajoutée ici doit l'être dans en.ts : le type
 * `Messages` l'impose à la compilation. Les fonctions servent aux textes avec des valeurs.
 */
export const fr = {
  meta: {
    title: 'SysMaster — apprendre, comprendre, diagnostiquer',
    description: 'Académie, laboratoire, assistant IA, diagnostic et certifications pour les métiers de l’informatique.',
  },
  layout: {
    skipToContent: 'Aller au contenu',
    tagline: 'SysMaster AI Platform. Comprendre avant d’exécuter.',
    marketplace: 'Marketplace',
    privacy: 'Confidentialité et données personnelles',
    contentInFrench: 'Les contenus pédagogiques sont pour l’instant en français.',
  },
  language: {
    label: 'Langue',
    choose: 'Choisir la langue de l’interface',
  },
  nav: {
    label: 'Navigation principale',
    paths: 'Parcours',
    knowledgeBase: 'Base de connaissances',
    diagnostic: 'Diagnostic',
    labs: 'Labs',
    certifications: 'Certifications',
    community: 'Communauté',
    assistant: 'Assistant',
    leaderboard: 'Classement',
    pricing: 'Tarifs',
  },
  auth: {
    signIn: 'Se connecter',
    signOut: 'Se déconnecter',
    editorial: 'Rédaction',
    moderation: 'Modération',
    dashboard: 'Tableau de bord',
    myAccount: 'Mon compte',
  },
  notifications: {
    label: 'Notifications',
    unread: (n: number) => `Notifications (${n} non lue${n > 1 ? 's' : ''})`,
  },
  apiUnavailable: {
    title: 'L’API ne répond pas',
    startStack: 'Démarrez la pile avec',
    or: 'ou',
    thenReload: ', puis rechargez la page.',
  },
  hero: {
    kicker: 'Académie · Laboratoire · Assistant IA · Diagnostic · Certification',
    title: 'Apprendre l’informatique en comprenant chaque geste.',
    lead:
      'De débutant à ingénieur systèmes, cloud, cybersécurité ou DevOps. Chaque commande est expliquée : pourquoi, comment, quand, dans quel contexte, avec quels risques et quelles alternatives.',
    diagnose: 'Diagnostiquer une panne',
    paths: 'Voir les parcours',
  },
  home: {
    pillarsTitle: 'Cinq outils, un seul objectif : l’autonomie',
    pillars: {
      academy: { title: 'Académie', text: 'Parcours progressifs de technicien à ingénieur DevOps, avec quiz et test de positionnement.' },
      diagnostic: { title: 'Diagnostic', text: 'Windows, Linux et Docker : causes probables, score de confiance et plan d’action expliqué.' },
      labs: { title: 'Laboratoires', text: 'Pannes réelles reproduites dans des environnements isolés.' },
      assistant: { title: 'Assistant IA', text: 'Agents spécialisés, réponses sourcées par la base de connaissances.' },
      certifications: { title: 'Certifications', text: 'Examens surveillés, certificats vérifiables par QR code.' },
    },
    philosophyTitle: 'Comprendre avant d’exécuter',
    philosophyText:
      'Aucun copier-coller aveugle. Avant de voir une commande, vous voyez les six réponses qui permettent de décider si elle est la bonne.',
    questions: ['Pourquoi ?', 'Comment ?', 'Quand ?', 'Dans quel contexte ?', 'Quels risques ?', 'Quelles alternatives ?'],
  },
  labCategory: {
    windows: 'Windows', linux: 'Linux', macos: 'macOS', docker: 'Docker', network: 'Réseau',
    cyber: 'Cybersécurité', cloud: 'Cloud', database: 'Bases de données',
  },
  pricing: {
    title: 'Tarifs',
    intro: 'Apprendre, comprendre, diagnostiquer : l’offre gratuite suffit pour commencer. Les offres payées lèvent les plafonds de l’IA et des labs. Sans engagement, résiliable à tout moment depuis',
    mySubscription: 'Mon abonnement',
    cancelled: 'Paiement annulé : rien n’a été débité.',
    comingSoon: 'Le paiement en ligne ouvrira bientôt. En attendant, toutes les fonctions restent accessibles avec les plafonds actuels.',
    mostComplete: 'Le plus complet',
    free: 'Gratuit',
    perYear: 'an',
    perMonth: 'mois',
    taxIncluded: 'TTC',
    includedWithAccount: 'Inclus avec tout compte.',
    trial: (days: number) =>
      `${days} jours d’essai gratuit au premier abonnement, puis prélèvement mensuel : résiliez avant la fin de l’essai et rien n’est débité.`,
    tryPlan: (name: string) => `Essayer ${name}`,
    choosePlan: (name: string) => `Choisir ${name}`,
    soon: 'Bientôt disponible.',
    licencesTitle: 'Entreprises, centres de formation, écoles, universités',
    licencesText: 'Licence annuelle par siège : chaque siège donne l’accès Pro à une personne, que vous invitez par e-mail.',
    licencesOnline: (max: number) => ` Achat en ligne jusqu’à ${max} sièges, ou sur devis.`,
    licencesQuote: ' Sur devis.',
    perSeatPerYear: 'par siège et par an',
    custom: 'sur mesure',
    buySeats: 'Acheter des sièges',
    quote: (max: number) => `Devis, plus de ${max} sièges, SSO ou bon de commande :`,
    stripeNote: 'Le paiement est traité par Stripe : SysMaster ne voit jamais votre numéro de carte. Prix TTC, facture disponible dans Mon abonnement.',
    highlights: {
      aiUnlimited: 'Assistant IA sans plafond (usage raisonnable)',
      aiPerDay: (n: number) => `${n} questions à l’IA par jour`,
      diagUnlimited: 'Diagnostics IA sans plafond',
      diagPerMonth: (n: number | string) => `${n} diagnostics IA par mois`,
      labHours: (n: number) => `${n} h de labs par mois`,
      labCategories: (list: string) => `Labs : ${list}`,
      allLabs: 'Tous les labs (Linux, Docker, réseau, cybersécurité…)',
      certDiscount: (pct: number) => `−${pct} % sur les certifications`,
      probe: (n: number) => `Agent de collecte sur ${n} machines`,
      sso: 'Connexion unique (SSO) et tableau de bord d’équipe',
      cohorts: 'Cohortes et parcours personnalisés',
      lti: 'Intégration LTI',
    },
  },
  checkout: {
    signInToSubscribe: 'Se connecter pour souscrire',
    opening: 'Ouverture du paiement…',
    unavailable: 'Paiement indisponible pour le moment.',
  },
  coupon: {
    have: 'J’ai un code promo',
    label: 'Code promo',
    apply: 'Appliquer',
    checking: 'Vérification…',
    remove: 'Retirer',
    cannotCheck: 'Code impossible à vérifier pour le moment.',
    applied: (code: string, pct: number) => `Code ${code} : −${pct} %`,
    forMonths: (months: number) => ` pendant ${months} mois`,
  },
  salesContact: {
    missing: '[adresse de contact commercial à renseigner]',
    subject: 'Demande de devis SysMaster',
  },
  signIn: {
    title: 'Connexion',
    lead: 'La connexion passe par notre service d’identité sécurisé. SysMaster ne voit jamais votre mot de passe.',
    failed: 'La connexion n’a pas abouti. Réessayez ; si le problème persiste, contactez le support.',
    ssoRequired: 'Votre organisation exige la connexion par le compte de votre établissement. Saisissez votre adresse ci-dessous.',
    continue: 'Continuer vers la connexion sécurisée',
    ssoTitle: 'Connexion entreprise ou école',
    ssoText:
      'Si votre structure a relié SysMaster à son annuaire (Microsoft, Google Workspace, SAML), connectez-vous avec le compte qu’elle vous a donné.',
    ssoEmail: 'Adresse e-mail professionnelle ou scolaire',
    ssoContinue: 'Continuer avec mon établissement',
    ssoNone: 'Aucune connexion d’établissement n’est configurée pour cette adresse : utilisez la connexion habituelle ci-dessus.',
    ssoError: 'Vérification impossible pour l’instant. Réessayez dans un moment.',
    points: {
      passkeys: { title: 'Passkeys', text: 'Connectez-vous avec l’empreinte, le visage ou le code de votre appareil, sans mot de passe.' },
      mfa: { title: 'Double authentification', text: 'Ajoutez un code à usage unique (application TOTP) pour protéger votre compte.' },
      existing: { title: 'Comptes existants', text: 'E-mail, ou Google, Microsoft, GitHub et Apple quand l’administrateur les a activés.' },
    },
  },
};

/** Même forme que le français, valeurs libres : ce que chaque autre langue doit fournir. */
type Widen<T> = T extends string
  ? string
  : T extends (...args: infer A) => string
    ? (...args: A) => string
    : T extends readonly string[]
      ? string[]
      : { [K in keyof T]: Widen<T[K]> };
export type Messages = Widen<typeof fr>;
