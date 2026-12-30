/**
 * Messages de l'API en anglais. Le français reste la référence : il est écrit dans le code, au plus près
 * de la règle qui le produit ; ce fichier n'en donne que la traduction, appliquée à la réponse quand
 * le client demande l'anglais (Accept-Language). Un message absent d'ici part en français.
 *
 * i18n-messages.spec.ts relit les sources et échoue si un message destiné aux apprenants n'a pas
 * de traduction : en ajoutant un message, ajoutez sa ligne ici.
 */

import { EDITORIAL_EXACT_EN, EDITORIAL_PATTERNS_EN } from './messages-en-editorial';

/** Messages fixes, à l'identique. */
export const EXACT_EN: Readonly<Record<string, string>> = {
  // Génériques, accès et validation
  'Connexion requise': 'Sign-in required',
  'Droits insuffisants': 'Insufficient permissions',
  'Jeton invalide ou expiré': 'Invalid or expired token',
  'Jeton de service invalide': 'Invalid service token',
  "Service d'identité indisponible": 'Identity service unavailable',
  "Cet e-mail est déjà associé à un autre compte ou n'est pas vérifié.": 'This email address is already linked to another account or is not verified.',
  'Votre organisation exige la connexion par son compte d’établissement. Déconnectez-vous, puis choisissez « Connexion entreprise ou école ».':
    'Your organisation requires sign-in with its institutional account. Sign out, then choose “Company or school sign-in”.',
  'Données invalides': 'Invalid data',
  'Corps de requête manquant.': 'Missing request body.',
  'Erreur interne.': 'Internal error.',
  'Rien à modifier': 'Nothing to change',
  'Rien à modifier.': 'Nothing to change.',
  'obligatoire': 'required',
  '3 à 32 lettres, chiffres, - ou _': '3 to 32 letters, digits, - or _',
  'minuscules, chiffres et tirets': 'lowercase letters, digits and hyphens',
  'chemin absolu (commence par /)': 'absolute path (starts with /)',
  'droits en octal, ex. 640': 'octal permissions, e.g. 640',
  'directive systemd, ex. MemoryMax': 'systemd directive, e.g. MemoryMax',
  'taille façon systemd, ex. 900M': 'systemd-style size, e.g. 900M',
  'lettre de a à f': 'letter from a to f',
  'Plateforme inconnue.': 'Unknown platform.',
  'Catégorie inconnue.': 'Unknown category.',
  'Lien de désabonnement invalide.': 'Invalid unsubscribe link.',
  'Aucun compte à cette adresse.': 'No account with this address.',

  // Apprendre : cours, leçons, labs, quiz, positionnement
  'Leçon introuvable': 'Lesson not found',
  'Contenu introuvable': 'Content not found',
  'Quiz introuvable': 'Quiz not found',
  'Test introuvable.': 'Test not found.',
  'Ce test est déjà rendu.': 'This test has already been submitted.',
  'Le temps est écoulé : recommencez le test.': 'Time is up: start the test again.',
  'Pas encore de test de positionnement pour ce domaine.': 'No placement test for this field yet.',
  'Cette leçon fait partie d’un cours vendu sur la marketplace : achetez-le pour la lire.':
    'This lesson belongs to a course sold on the marketplace: buy it to read the lesson.',
  'Lab introuvable': 'Lab not found',
  'Lab inconnu ou non publié.': 'Unknown or unpublished lab.',
  'Session de lab introuvable': 'Lab session not found',
  'Cette session de lab appartient à un autre apprenant': 'This lab session belongs to another learner',
  'Cette session a expiré : redémarrez le lab.': 'This session has expired: restart the lab.',
  'Ce lab est déjà résolu : redémarrez-le pour vous entraîner à nouveau.': 'This lab is already solved: restart it to practise again.',
  'Ce lab demande un environnement réel, pas encore disponible.': 'This lab needs a real environment, which is not available yet.',
  'Ce lab est vendu sur la marketplace : achetez-le pour ouvrir sa machine.': 'This lab is sold on the marketplace: buy it to open its machine.',
  'La machine de ce lab ne répond plus : redémarrez le lab.': 'This lab’s machine is no longer responding: restart the lab.',
  'La machine du lab n’a pas pu démarrer : réessayez dans quelques minutes.': 'The lab machine could not start: try again in a few minutes.',
  'Toutes les machines de lab sont occupées : réessayez dans quelques minutes.': 'All lab machines are busy: try again in a few minutes.',
  'Une autre commande vient d’être exécutée sur ce lab : rechargez la page.': 'Another command has just run on this lab: reload the page.',
  'Une seule ligne de commande à la fois, de 2 000 caractères au plus.': 'One command line at a time, 2,000 characters at most.',

  // Certifications
  'Certification introuvable': 'Certification not found',
  'Examen introuvable': 'Exam not found',
  'Cet examen a déjà été remis.': 'This exam has already been submitted.',
  'Un examen est déjà en cours pour cette certification.': 'An exam is already in progress for this certification.',
  'Vous ne pouvez pas passer cet examen pour le moment.': 'You cannot take this exam right now.',
  'Les certifications ne sont pas encore ouvertes sur cette plateforme.': 'Certifications are not open on this platform yet.',
  'Cet examen est gratuit : aucun paiement nécessaire.': 'This exam is free: no payment needed.',
  'Cet examen se paie avant de commencer.': 'This exam must be paid for before you start.',
  'Vous avez déjà payé une tentative pour cet examen : vous pouvez le commencer.': 'You have already paid for an attempt at this exam: you can start it.',
  'L’examen n’est pas encore ouvert : sa banque de questions relues est en cours de constitution.':
    'This exam is not open yet: its bank of reviewed questions is still being built.',
  'Vous détenez déjà cette certification, toujours valide.': 'You already hold this certification, and it is still valid.',
  'Aucun certificat ne porte ce numéro.': 'No certificate has this number.',
  'Certificat introuvable ou déjà révoqué.': 'Certificate not found or already revoked.',
  'La signature de ce certificat est invalide : aucun PDF n’est délivré.': 'This certificate’s signature is invalid: no PDF is issued.',
  'L’adresse publique de vérification n’est pas configurée : aucun PDF n’est délivré.': 'The public verification address is not configured: no PDF is issued.',
  'Langue du certificat inconnue : fr ou en.': 'Unknown certificate language: fr or en.',
  'Format de papier inconnu : a4 ou letter.': 'Unknown paper size: a4 or letter.',
  'Aucune clé de signature configurée.': 'No signing key configured.',
  'Le titulaire a choisi de ne pas publier son nom : seul lui peut télécharger ce certificat.':
    'The holder has chosen not to publish their name: only they can download this certificate.',
  'Ce passeport n’existe pas ou n’est plus public.': 'This passport does not exist or is no longer public.',
  'Aucun certificat à votre nom ne porte ce numéro.': 'None of your certificates has this number.',
  'Cette certification n’a aucun référentiel à reprendre.': 'This certification has no framework to start from.',
  'Un brouillon existe déjà pour cette certification.': 'This certification already has a draft.',
  'Ce brouillon a changé depuis que vous l’avez ouvert : rechargez la page.': 'This draft has changed since you opened it: reload the page.',
  'Ce référentiel ne correspond pas encore à ce qui est évalué.': 'This framework does not match what is assessed yet.',
  'Confirmez avoir relu le référentiel.': 'Confirm that you have reviewed the framework.',
  'Code de domaine : trois lettres majuscules.': 'Domain code: three capital letters.',
  'Code de compétence : par exemple SVC-1.': 'Skill code: for example SVC-1.',
  'Deux domaines portent le même code.': 'Two domains have the same code.',
  'Deux compétences portent le même code.': 'Two skills have the same code.',
  'Filtre du journal invalide.': 'Invalid audit log filter.',
  'Saisissez le nom à vérifier.': 'Enter the name to check.',

  // Diagnostic et assistant
  'Diagnostic introuvable.': 'Diagnosis not found.',
  'Conversation introuvable': 'Conversation not found',
  'Cette piste ne faisait pas partie de celles proposées.': 'This lead was not one of those suggested.',
  'Une piste ne se désigne que si le problème est résolu.': 'A lead can only be named once the problem is solved.',
  'Décrivez le problème, sélectionnez au moins un symptôme ou fournissez un extrait de journal.':
    'Describe the problem, select at least one symptom or provide a log excerpt.',
  'Posez une question d’au moins 3 caractères.': 'Ask a question of at least 3 characters.',
  'Connectez-vous pour utiliser l’analyse par l’IA.': 'Sign in to use AI analysis.',
  'Ajoutez une image (champ « image »).': 'Add an image (“image” field).',
  'Format non pris en charge : PNG, JPEG ou WebP.': 'Unsupported format: PNG, JPEG or WebP.',
  'Image trop lourde (5 Mo au plus).': 'Image too large (5 MB at most).',
  'La lecture par l’IA est momentanément indisponible. La lecture dans le navigateur reste possible.':
    'AI reading is temporarily unavailable. Reading in the browser is still possible.',
  'L’IA est momentanément indisponible. Réessayez dans un instant.': 'The AI is temporarily unavailable. Try again in a moment.',
  'L’assistant est momentanément indisponible. Votre question est enregistrée ; réessayez dans un instant.':
    'The assistant is temporarily unavailable. Your question has been saved; try again in a moment.',
  'Décrivez l’incident en une ou deux phrases.': 'Describe the incident in one or two sentences.',

  // Communauté
  'Sujet introuvable': 'Topic not found',
  'Réponse introuvable': 'Reply not found',
  'Message introuvable': 'Message not found',
  'Groupe introuvable': 'Group not found',
  'Mentorat introuvable': 'Mentorship not found',
  'Ce contenu est masqué par la modération.': 'This content is hidden by moderation.',
  'Ce sujet est masqué par la modération.': 'This topic is hidden by moderation.',
  'Ce sujet est verrouillé : il n’accepte plus de réponses.': 'This topic is locked: it no longer accepts replies.',
  'Masqué automatiquement après plusieurs signalements, en attente d’un modérateur.': 'Hidden automatically after several reports, awaiting a moderator.',
  'Résolvez ce lab pour lire la démarche et y répondre.': 'Solve this lab to read the walkthrough and reply to it.',
  'Partagez la démarche d’un lab que vous avez résolu : c’est ce qui garantit qu’elle fonctionne.':
    'Share the walkthrough of a lab you have solved: that is what guarantees it works.',
  'Choisissez le lab dont vous partagez la démarche.': 'Choose the lab whose walkthrough you are sharing.',
  'Cette réponse n’appartient pas au sujet ou est masquée.': 'This reply does not belong to the topic or is hidden.',
  'Seul l’auteur de la question choisit la réponse acceptée.': 'Only the person who asked the question chooses the accepted answer.',
  'Seul l’auteur peut modifier ce message.': 'Only the author can edit this message.',
  'Seul l’auteur peut modifier ce sujet.': 'Only the author can edit this topic.',
  'Seuls l’auteur, le responsable du groupe ou un modérateur peuvent masquer ce message.':
    'Only the author, the group lead or a moderator can hide this message.',
  'On ne vote pas pour ses propres messages.': 'You cannot vote for your own messages.',
  'Vous ne pouvez pas signaler votre propre message.': 'You cannot report your own message.',
  'Beaucoup de messages en une heure : réessayez un peu plus tard.': 'Many messages in one hour: try again a little later.',
  'Vous avez beaucoup répondu en une heure : réessayez un peu plus tard.': 'You have replied a lot in one hour: try again a little later.',
  'Vous avez publié beaucoup de sujets en une heure : réessayez un peu plus tard.': 'You have posted many topics in one hour: try again a little later.',
  'Ce sujet ne contient pas de script.': 'This topic does not contain a script.',
  'Seul un partage de script contient un script.': 'Only a script share contains a script.',
  'Un partage de script contient le script, son explication et son niveau de risque.': 'A script share contains the script, its explanation and its risk level.',
  'Expliquez ce que fait le script, quand l’utiliser et ses limites (40 caractères au moins).':
    'Explain what the script does, when to use it and its limits (40 characters at least).',
  'La relecture des scripts est réservée aux relecteurs et aux modérateurs.': 'Script review is reserved for reviewers and moderators.',
  'Un script est relu par une autre personne que son auteur.': 'A script is reviewed by someone other than its author.',
  'Expliquez ce qu’il faut changer : un refus sans explication n’aide pas l’auteur.': 'Explain what needs to change: a rejection without explanation does not help the author.',
  'Un titre de 10 caractères au moins, qui résume le problème.': 'A title of at least 10 characters that sums up the problem.',
  'Développez un peu : 20 caractères au moins.': 'Say a little more: 20 characters at least.',
  'Message vide.': 'Empty message.',
  'Indiquez au moins un sujet.': 'Give at least one topic.',
  'Indiquez un motif.': 'Give a reason.',
  'Précisez le motif.': 'Specify the reason.',
  'Précisez le sujet.': 'Specify the topic.',
  'Dites en quelques mots ce qui pose problème.': 'Say in a few words what the problem is.',
  'Un nom de 3 caractères au moins.': 'A name of at least 3 characters.',
  'Aucun groupe ne correspond à ce code.': 'No group matches this code.',
  'Ce groupe est complet.': 'This group is full.',
  'Ce groupe est privé : il faut un code d’invitation.': 'This group is private: you need an invitation code.',
  'Vous faites déjà partie de ce groupe.': 'You are already a member of this group.',
  'Vous ne faites pas partie de ce groupe.': 'You are not a member of this group.',
  'Code d’invitation invalide.': 'Invalid invitation code.',
  'Le profil de mentor est réservé aux personnes qui ont le rôle « mentor ».': 'The mentor profile is reserved for people with the “mentor” role.',
  'Présentez-vous en 20 caractères au moins.': 'Introduce yourself in 20 characters at least.',
  'Dites en quelques phrases où vous en êtes et ce que vous attendez.': 'Say in a few sentences where you are and what you expect.',
  'Vous ne pouvez pas être votre propre mentor.': 'You cannot be your own mentor.',
  'Ce mentor n’existe pas ou ne propose plus de mentorat.': 'This mentor does not exist or no longer offers mentoring.',
  'Ce mentor ne prend pas de nouvel apprenant pour le moment.': 'This mentor is not taking new learners at the moment.',
  'Ce mentor suit déjà autant d’apprenants qu’il le souhaite.': 'This mentor already has as many learners as they wish.',
  'Une demande ou un mentorat est déjà en cours avec cette personne.': 'A request or mentorship is already in progress with this person.',
  'Seul le mentor accepte une demande.': 'Only the mentor accepts a request.',
  'Cette demande n’est plus en attente.': 'This request is no longer pending.',
  'Ce mentorat n’est pas en cours.': 'This mentorship is not in progress.',
  'Ce mentorat n’est plus actif : les messages restent lisibles, mais on ne peut plus écrire.':
    'This mentorship is no longer active: messages remain readable, but no one can write any more.',
  'Ce mentorat vient de changer : rechargez la page.': 'This mentorship has just changed: reload the page.',
  'Vous suivez déjà le nombre d’apprenants indiqué dans votre profil.': 'You already mentor the number of learners set in your profile.',

  // Paiement, abonnements, codes promo
  'Paiement désactivé.': 'Payment disabled.',
  'Le paiement en ligne n’est pas encore ouvert.': 'Online payment is not open yet.',
  'Le paiement en ligne n’est pas encore ouvert : demandez un devis.': 'Online payment is not open yet: ask for a quote.',
  'Le paiement en ligne n’est pas encore ouvert : les versements aussi.': 'Online payment is not open yet, and neither are payouts.',
  'Le paiement en ligne n’est pas encore ouvert : l’examen est accessible sans paiement.': 'Online payment is not open yet: the exam is available without payment.',
  'Aucun abonnement à gérer.': 'No subscription to manage.',
  'Offre inconnue.': 'Unknown plan.',
  'Offre inconnue : seules Gratuite, Premium et Pro ont des plafonds.': 'Unknown plan: only Free, Premium and Pro have limits.',
  'Offre par siège inconnue.': 'Unknown per-seat plan.',
  'Cette offre ne peut pas encore être souscrite en ligne.': 'This plan cannot be subscribed to online yet.',
  'Vous avez déjà un abonnement : changez d’offre ou résiliez depuis « Gérer mon abonnement ».':
    'You already have a subscription: change plan or cancel from “Manage my subscription”.',
  'Précisez for=subscription ou for=exam.': 'Specify for=subscription or for=exam.',
  'La suppression de votre compte est demandée : annulez-la depuis Mon compte avant de payer.':
    'Deletion of your account has been requested: cancel it from My account before paying.',
  'Stripe n’a pas renvoyé de page de paiement.': 'Stripe did not return a payment page.',
  'Signature invalide.': 'Invalid signature.',
  'Code promo introuvable.': 'Promo code not found.',
  'Ce code existe déjà.': 'This code already exists.',
  'Ce code promo n’existe pas ou n’est plus actif.': 'This promo code does not exist or is no longer active.',
  'Ce code promo a expiré.': 'This promo code has expired.',
  'Ce code promo a atteint son nombre d’utilisations.': 'This promo code has reached its number of uses.',
  'Vous avez déjà utilisé ce code promo.': 'You have already used this promo code.',
  'La période va de 7 à 365 jours.': 'The period ranges from 7 to 365 days.',

  // Marketplace, vente, affiliation, versements
  'Introuvable sur la marketplace.': 'Not found on the marketplace.',
  'Vendeur introuvable ou fermé.': 'Seller not found or closed.',
  'Votre compte vendeur n’est pas actif.': 'Your seller account is not active.',
  'Ce compte vendeur est suspendu.': 'This seller account is suspended.',
  'Aucune mise en vente active à retirer.': 'No active listing to withdraw.',
  'Cette mise en vente n’est pas dans un état qui le permet.': 'This listing is not in a state that allows it.',
  'Seuls les cours, labs et packs d’exercices publiés dont vous êtes l’auteur ou l’autrice peuvent être vendus.':
    'Only published courses, labs and exercise packs that you wrote can be sold.',
  'Ce lab compte pour une certification : il reste ouvert à tous et ne peut pas être vendu.':
    'This lab counts towards a certification: it stays open to everyone and cannot be sold.',
  'Ce quiz accompagne une fiche de commande : il reste ouvert à tous. Retirez le lien vers la fiche pour le vendre.':
    'This quiz goes with a command sheet: it stays open to everyone. Remove the link to the sheet to sell it.',
  'Ce quiz est vendu sur la marketplace : il ne peut pas être relié à une fiche de commande.':
    'This quiz is sold on the marketplace: it cannot be linked to a command sheet.',
  'Le prix doit être compris entre 1 € et 500 €.': 'The price must be between €1 and €500.',
  'Choisissez un cours, un lab ou un pack d’exercices.': 'Choose a course, a lab or an exercise pack.',
  'Acceptez les conditions de vente.': 'Accept the terms of sale.',
  'Acceptez d’abord les conditions de vente.': 'Accept the terms of sale first.',
  'Confirmez l’accès immédiat et le renoncement au droit de rétractation.': 'Confirm immediate access and the waiver of the right of withdrawal.',
  'Cette personne y a déjà accès.': 'This person already has access.',
  'Acceptez les conditions du programme.': 'Accept the programme terms.',
  'Rejoignez d’abord le programme.': 'Join the programme first.',
  'Affilié introuvable ou fermé.': 'Affiliate not found or closed.',
  'Ce compte d’affiliation n’est pas actif.': 'This affiliate account is not active.',
  'Ce compte d’affiliation est fermé.': 'This affiliate account is closed.',
  'Ce compte d’affiliation est suspendu.': 'This affiliate account is suspended.',
  'Ce lien d’invitation n’est plus valable.': 'This invitation link is no longer valid.',
  'L’invitation est réservée aux personnes qui ne se sont jamais abonnées.': 'The invitation is reserved for people who have never subscribed.',
  'Vous ne pouvez pas accepter votre propre invitation.': 'You cannot accept your own invitation.',
  'Vous avez déjà accepté une invitation.': 'You have already accepted an invitation.',
  'Rien à verser.': 'Nothing to pay out.',
  'Un versement est déjà en cours.': 'A payout is already in progress.',
  'Les coordonnées de versement ne sont pas encore complétées chez Stripe.': 'Payout details are not yet completed with Stripe.',
  'Cette commission est déjà versée ou annulée, ou un versement est en cours.': 'This commission has already been paid or cancelled, or a payout is in progress.',
  'Stripe n’a pas répondu : le versement reste en cours, relancez « Verser » pour le reprendre sans risque de double paiement.':
    'Stripe did not respond: the payout is still in progress. Click “Pay out” again to resume it with no risk of double payment.',

  // Organisations et licences
  'Réservé aux gestionnaires de l’organisation.': 'Reserved for the organisation’s managers.',
  'Invitation introuvable.': 'Invitation not found.',
  'Cette invitation a déjà été utilisée.': 'This invitation has already been used.',
  'Cette invitation a expiré : demandez-en une nouvelle.': 'This invitation has expired: ask for a new one.',
  'Cette invitation a été annulée.': 'This invitation has been cancelled.',
  'Cette invitation est destinée à une autre adresse e-mail. Connectez-vous avec l’adresse invitée.':
    'This invitation is for another email address. Sign in with the invited address.',
  'La licence n’est pas en cours : impossible d’inviter.': 'The licence is not active: invitations are not possible.',
  'La licence n’est pas en cours : renouvelez-la plutôt que d’ajouter des sièges.': 'The licence is not active: renew it rather than adding seats.',
  'La licence de cette organisation n’est pas en cours.': 'This organisation’s licence is not active.',
  'La licence doit finir après son début': 'The licence must end after it starts',
  'Il ne reste plus de siège libre : contactez un gestionnaire de votre organisation.': 'There are no free seats left: contact a manager of your organisation.',
  'Ce type de licence se vend sur devis : contactez-nous.': 'This type of licence is sold on quotation: contact us.',
  'Cet identifiant d’organisation est déjà pris.': 'This organisation identifier is already taken.',
  'Ce compte n’est pas membre de l’organisation.': 'This account is not a member of the organisation.',
  'Vous êtes déjà membre de cette organisation.': 'You are already a member of this organisation.',
  'Votre adresse e-mail n’est pas vérifiée : confirmez-la avant de rejoindre une organisation.':
    'Your email address is not verified: confirm it before joining an organisation.',
  'Cette organisation n’accepte que les invitations, ou la connexion par son compte d’établissement.':
    'This organisation only accepts invitations, or sign-in with its institutional account.',
  'Vous ne pouvez pas changer votre propre rôle.': 'You cannot change your own role.',
  'Le rôle d’un propriétaire se change par le support SysMaster.': 'An owner’s role is changed by SysMaster support.',
  'Un propriétaire ne peut pas être retiré par un autre gestionnaire.': 'An owner cannot be removed by another manager.',
  'Vous êtes le seul propriétaire : le support SysMaster doit d’abord en nommer un autre.':
    'You are the only owner: SysMaster support must first appoint another one.',
  'Domaine introuvable.': 'Domain not found.',
  'Ce domaine est déjà déclaré pour l’organisation.': 'This domain is already declared for the organisation.',
  'Ce domaine est déjà vérifié par une autre organisation : contactez le support SysMaster.':
    'This domain is already verified by another organisation: contact SysMaster support.',
  'Messagerie ouverte à tous : elle ne désigne pas votre structure. Déclarez le domaine de vos adresses professionnelles.':
    'This is a public email provider: it does not identify your organisation. Declare the domain of your work addresses.',
  'Le DNS ne répond pas pour l’instant : réessayez dans quelques minutes.': 'DNS is not responding right now: try again in a few minutes.',
  'Indiquez d’abord le fournisseur d’identité de l’organisation.': 'Set the organisation’s identity provider first.',
  'Ce fournisseur d’identité est déjà rattaché à une autre organisation.': 'This identity provider is already linked to another organisation.',

  // Compte et données personnelles
  'Une demande de suppression est déjà en cours.': 'A deletion request is already in progress.',
  'Aucune demande de suppression annulable.': 'No deletion request that can be cancelled.',
  'Ce compte est déjà supprimé.': 'This account has already been deleted.',
  ...EDITORIAL_EXACT_EN,
};

type Pattern = readonly [RegExp, (...groups: string[]) => string];

const NOUNS: Readonly<Record<string, string>> = { cours: 'course', lab: 'lab', 'pack d’exercices': 'exercise pack' };
const noun = (fr: string) => NOUNS[fr] ?? fr;

/** Messages qui contiennent une valeur : la partie variable est reprise telle quelle. */
export const PATTERNS_EN: readonly Pattern[] = [
  [/^Trop de requêtes\. Réessayez dans (.+) s\.$/, (s) => `Too many requests. Try again in ${s} s.`],
  [/^Cours « (.+) » introuvable$/, (s) => `Course “${s}” not found`],
  [/^Parcours « (.+) » introuvable$/, (s) => `Path “${s}” not found`],
  [/^Fiche « (.+) » introuvable$/, (s) => `Command sheet “${s}” not found`],
  [/^Compétence « (.+) » introuvable$/, (s) => `Skill “${s}” not found`],
  [/^Compétences inconnues : (.+)$/, (s) => `Unknown skills: ${s}`],
  [/^Boucle de prérequis : (.+)$/, (s) => `Prerequisite loop: ${s}`],
  [/^Prérequis : obtenez d’abord la certification « (.+) »\.$/, (s) => `Prerequisite: first earn the “${s}” certification.`],
  [/^Lab pratique à réussir sans indice : « (.+) »\.$/, (s) => `Hands-on lab to pass without hints: “${s}”.`],
  [/^Lab pratique à réussir : « (.+) »\.$/, (s) => `Hands-on lab to pass: “${s}”.`],
  [
    /^Après un échec, une nouvelle tentative est possible à partir du (.+) \(UTC\) : prenez le temps de réviser\.$/,
    (s) => `After a failed attempt, you can try again from ${s.replace(' à ', ' at ')} (UTC): take time to revise.`,
  ],
  [/^Ce diagnostic date de plus de (.+) jours : le retour n’est plus possible\.$/, (s) => `This diagnosis is more than ${s} days old: feedback is no longer possible.`],
  [
    /^Vous avez fait (.+) demandes à l’IA en 24 heures, le maximum de votre offre\. Réessayez plus tard(.*)\.$/,
    (n, rest) => `You have made ${n} AI requests in 24 hours, the maximum for your plan. Try again later${rest ? ' or upgrade your plan' : ''}.`,
  ],
  [
    /^Vous avez utilisé vos (.+) diagnostics par l’IA de ce mois-ci : le compteur repart le 1er du mois, ou passez à une offre supérieure\.$/,
    (n) => `You have used your ${n} AI diagnoses this month: the counter resets on the 1st, or upgrade your plan.`,
  ],
  [
    /^Vous avez utilisé vos (.+) h de labs ce mois-ci : le compteur repart le 1er du mois, ou passez à une offre supérieure\.$/,
    (n) => `You have used your ${n} hours of labs this month: the counter resets on the 1st, or upgrade your plan.`,
  ],
  [
    /^Les labs « (.+) » ne sont pas inclus dans votre offre : passez à une offre supérieure pour y accéder\.$/,
    (s) => `“${s}” labs are not included in your plan: upgrade your plan to access them.`,
  ],
  [/^Ce (.+) n’est pas en vente\.$/, (s) => `This ${noun(s)} is not for sale.`],
  [/^C’est votre propre (.+)\.$/, (s) => `This is your own ${noun(s)}.`],
  [/^Vous avez déjà accès à ce (.+)\.$/, (s) => `You already have access to this ${noun(s)}.`],
  [
    /^Confirmez l’accès immédiat au (.+) et le renoncement au droit de rétractation\.$/,
    (s) => `Confirm immediate access to the ${noun(s)} and the waiver of the right of withdrawal.`,
  ],
  [/^Stripe a refusé le virement : (.+)$/, (s) => `Stripe refused the transfer: ${s}`],
  [/^Le solde versable n’atteint pas le minimum \((.+) €\)\.$/, (s) => `The payable balance has not reached the minimum (€${s.replace(',', '.')}).`],
  [
    /^L’invitation s’accepte dans les (.+) jours qui suivent la création du compte\.$/,
    (n) => `The invitation must be accepted within ${n} days of creating the account.`,
  ],
  [/^Au plus (.+) domaines par organisation\.$/, (n) => `At most ${n} domains per organisation.`],
  [
    /^(.+) sièges sont pris \(membres et invitations en attente\) : retirez-en avant de réduire\.$/,
    (n) => `${n} seats are taken (members and pending invitations): remove some before reducing.`,
  ],
  [
    /^(.+) sièges sont pris \(membres et invitations en attente\) : renouvelez au moins (.+) sièges, ou retirez des membres\.$/,
    (n, m) => `${n} seats are taken (members and pending invitations): renew at least ${m} seats, or remove members.`,
  ],
  [
    /^Une commande en ligne compte de 1 à (.+) sièges : au-delà, demandez un devis\.$/,
    (n) => `An online order covers 1 to ${n} seats: beyond that, ask for a quote.`,
  ],
  [/^Il reste (.+) siège\(s\) libre\(s\) pour (.+) invitation\(s\)\.$/, (n, m) => `${n} free seat(s) left for ${m} invitation(s).`],
  [
    /^Vous animez déjà (.+) groupes : confiez-en un ou fermez-le avant d’en créer un autre\.$/,
    (n) => `You already lead ${n} groups: hand one over or close it before creating another.`,
  ],
  [
    /^Vous avez déjà (.+) demandes en attente : attendez une réponse avant d’en envoyer d’autres\.$/,
    (n) => `You already have ${n} pending requests: wait for a reply before sending more.`,
  ],
  [/^Pour confirmer, saisissez « (.+) »\.$/, (s) => `To confirm, type “${s}”.`],
  ...EDITORIAL_PATTERNS_EN,
];
