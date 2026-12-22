/**
 * Messages de l'atelier éditorial et de la calibration du diagnostic, en anglais (même principe que
 * messages-en.ts, qui les reprend). Les contenus cités (titres, identifiants, descriptions) restent tels quels.
 */

type Pattern = readonly [RegExp, (...groups: string[]) => string];

const RISK_EN: Readonly<Record<string, string>> = { aucun: 'none', faible: 'low', moyen: 'medium', élevé: 'high', critique: 'critical' };
const risk = (fr: string) => RISK_EN[fr] ?? fr;
const KIND_EN: Readonly<Record<string, string>> = {
  fiche: 'command sheet', cours: 'course', parcours: 'path', 'cause de diagnostic': 'diagnostic cause',
  quiz: 'quiz', lab: 'lab', 'profil d’agent': 'agent profile',
};
const kind = (fr: string) => KIND_EN[fr] ?? fr;
/** « module 2 » ou « leçon 3 du module 2 » : nom de repli d'une leçon sans titre. */
const where = (fr: string) =>
  fr.replace(/^leçon (\d+) du module (\d+)$/, 'lesson $1 of module $2').replace(/^module (\d+)$/, 'module $1');

/** Fin de message d'une question de quiz (« Question 3 : … »). */
const QUIZ_EN: Readonly<Record<string, string>> = {
  'expliquez pourquoi la bonne réponse est juste.': 'explain why the right answer is right.',
  'deux choix ont la même lettre.': 'two choices have the same letter.',
  'une bonne réponse ne correspond à aucun choix.': 'a right answer matches no choice.',
  'au moins trois étapes à remettre dans l’ordre.': 'at least three steps to put in order.',
  'l’ordre attendu doit reprendre chaque étape une fois.': 'the expected order must use each step once.',
  'aucune bonne réponse cochée.': 'no right answer ticked.',
  'une seule bonne réponse pour une question à choix unique.': 'only one right answer for a single-choice question.',
  'tous les choix sont justes, la question ne vérifie rien.': 'every choice is right, so the question checks nothing.',
  'une question « écrire la commande » ne propose pas de choix.': 'a “write the command” question offers no choices.',
  'indiquez au moins une forme de commande acceptée.': 'give at least one accepted form of the command.',
  'une commande acceptée tient sur une seule ligne.': 'an accepted command fits on a single line.',
};

export const EDITORIAL_EXACT_EN: Readonly<Record<string, string>> = {
  // Accès et circuit
  'Réservé aux auteurs, relecteurs et administrateurs.': 'For authors, reviewers and administrators.',
  'Seuls les auteurs et les administrateurs rédigent des contenus.': 'Only authors and administrators write content.',
  'Une révision de ce contenu est déjà en cours : terminez-la ou retirez-la d’abord.':
    'A revision of this content is already in progress: finish or withdraw it first.',
  'L’identifiant d’un contenu publié ne change pas : les liens et l’historique existants casseraient.':
    'The identifier of published content does not change: existing links and history would break.',
  'Pas de simulation pour ce type de contenu.': 'No simulation for this content type.',
  'Révision introuvable.': 'Revision not found.',
  'Le contenu n’est pas encore publiable.': 'The content cannot be published yet.',
  'Le contenu n’est plus publiable en l’état.': 'The content can no longer be published as it stands.',
  'Statut inconnu': 'Unknown status',
  'Type de contenu inconnu': 'Unknown content type',
  'Vous ne pouvez pas relire votre propre révision : un second regard est la raison d’être de la relecture.':
    'You cannot review your own revision: a second look is the whole point of review.',
  'Action réservée à l’auteur de la révision ou aux relecteurs.': 'Action reserved for the revision’s author or reviewers.',
  'Un brouillon de ce quiz vient d’être créé par quelqu’un d’autre.': 'A draft of this quiz was just created by someone else.',
  'L’IA est momentanément indisponible. Réessayez dans un instant.': 'The AI is temporarily unavailable. Try again in a moment.',
  'Le modèle n’a pas proposé de lab.': 'The model did not suggest a lab.',
  'L’IA a décliné ce sujet. Reformulez-le en incident technique.': 'The AI declined this topic. Rephrase it as a technical incident.',
  'L’IA n’a pas produit de lab exploitable. Réessayez, ou précisez le sujet.': 'The AI did not produce a usable lab. Try again, or make the topic more precise.',
  'Ce quiz est vendu sur la marketplace : il ne peut pas être relié à une fiche de commande.':
    'This quiz is sold on the marketplace: it cannot be linked to a command sheet.',
  'Le type de machine d’un lab publié ne change pas : créez un nouveau lab.': 'The machine type of a published lab does not change: create a new lab.',
  'Un lab sur machine réelle se vérifie sur une vraie machine, et la plateforme n’en lance pas (réglage labs.real). Il peut rester en brouillon.':
    'A lab on a real machine is checked on a real machine, and the platform does not start any (labs.real setting). It can stay as a draft.',
  'Toutes les machines de lab sont occupées : réessayez dans quelques minutes.': 'All lab machines are busy: try again in a few minutes.',
  // Fiches
  'Identifiant d’URL manquant (ex. « linux-systemctl »).': 'URL identifier missing (e.g. “linux-systemctl”).',
  'Nom de la commande manquant.': 'Command name missing.',
  'Utilité manquante : à quoi sert la commande, en une phrase.': 'Purpose missing: what the command is for, in one sentence.',
  'Syntaxe manquante : comment on l’écrit.': 'Syntax missing: how it is written.',
  'Pourquoi manquant : quel problème la commande résout.': 'Why missing: which problem the command solves.',
  'Quand manquant : dans quelles situations l’utiliser (et ne pas l’utiliser).': 'When missing: in which situations to use it (and not to).',
  'Contexte manquant : prérequis, environnement, droits nécessaires.': 'Context missing: prerequisites, environment, required rights.',
  'Aucun risque décrit. Même une commande sans danger en a un mot (« aucun : lecture seule »).':
    'No risk described. Even a harmless command deserves a word (“none: read only”).',
  'Une commande à risque élevé ou critique doit décrire au moins une erreur fréquente et comment la corriger.':
    'A high or critical risk command must describe at least one common error and how to fix it.',
  'Ajoutez au moins un exemple expliqué.': 'Add at least one explained example.',
  'Ajoutez au moins une alternative et quand la préférer.': 'Add at least one alternative and when to prefer it.',
  'Une fiche ne peut pas être sa propre alternative.': 'A sheet cannot be its own alternative.',
  'Citez au moins une source officielle (règle P-4).': 'Cite at least one official source (rule P-4).',
  // Causes
  'Code de la cause manquant (ex. « failing_psu »).': 'Cause code missing (e.g. “failing_psu”).',
  'Libellé manquant.': 'Label missing.',
  'Explication manquante : pourquoi cette cause produit ces symptômes.': 'Explanation missing: why this cause produces these symptoms.',
  'Le plan d’action est vide.': 'The action plan is empty.',
  'La première étape est à risque élevé ou critique : commencez par une vérification sans danger.':
    'The first step is high or critical risk: start with a safe check.',
  'Aucune règle : le moteur ne pourra jamais proposer cette cause.': 'No rules: the engine will never be able to suggest this cause.',
  // Cours et parcours
  'Identifiant d’URL du cours manquant (ex. « linux-systemd »).': 'Course URL identifier missing (e.g. “linux-systemd”).',
  'Titre du cours manquant.': 'Course title missing.',
  'Résumé manquant : ce que l’apprenant saura faire à la fin.': 'Summary missing: what the learner will be able to do at the end.',
  'Le cours n’a aucun module.': 'The course has no modules.',
  'Identifiant d’URL du parcours manquant (ex. « administrateur-linux »).': 'Path URL identifier missing (e.g. “administrateur-linux”).',
  'Titre du parcours manquant.': 'Path title missing.',
  'Résumé manquant : à quel métier mène ce parcours, et pour qui.': 'Summary missing: which career this path leads to, and for whom.',
  'Le parcours ne contient aucun cours.': 'The path contains no courses.',
  // Quiz
  'Identifiant d’URL du quiz manquant (ex. « quiz-linux-df »).': 'Quiz URL identifier missing (e.g. “quiz-linux-df”).',
  'Titre du quiz manquant.': 'Quiz title missing.',
  'Le quiz ne contient aucune question.': 'The quiz contains no questions.',
  // Labs
  'Identifiant d’URL du lab manquant (ex. « linux-disque-plein »).': 'Lab URL identifier missing (e.g. “linux-disque-plein”).',
  'Titre du lab manquant.': 'Lab title missing.',
  'Énoncé manquant : décrivez la situation comme un ticket d’incident.': 'Brief missing: describe the situation like an incident ticket.',
  'Au moins un objectif d’apprentissage.': 'At least one learning objective.',
  'Au moins un indice, du plus général au plus précis.': 'At least one hint, from the most general to the most precise.',
  'Solution trop courte : expliquez la cause, la démarche et comment éviter que ça revienne.':
    'Solution too short: explain the cause, the walkthrough and how to stop it happening again.',
  'Démarche de référence manquante : listez les commandes qui réparent la machine.':
    'Reference walkthrough missing: list the commands that repair the machine.',
  'Machine réelle : choisissez l’image et écrivez les scripts de panne et de vérification.':
    'Real machine: choose the image and write the failure and check scripts.',
  'Au moins un script de mise en panne : sans lui, la machine démarre saine.': 'At least one failure script: without it, the machine starts healthy.',
  'Au moins une vérification : un script qui sort avec 0 quand l’objectif est atteint.':
    'At least one check: a script that exits with 0 when the goal is reached.',
  'La machine passe déjà toutes les vérifications au départ : les scripts de panne ne cassent rien que les vérifications voient.':
    'The machine already passes every check at the start: the failure scripts break nothing the checks can see.',
  'Au moins un validateur est requis.': 'At least one validator is required.',
  'La machine doit avoir un montage racine.': 'The machine must have a root mount.',
  'La machine de départ passe déjà tous les validateurs : il n’y a pas de panne.': 'The starting machine already passes every validator: there is no failure.',
  // Profils d'agent
  'Nom du profil manquant.': 'Profile name missing.',
  'Consignes trop courtes : décrivez la mission ou le domaine en au moins une phrase complète.':
    'Instructions too short: describe the mission or the domain in at least one full sentence.',
  'Les consignes ne doivent pas contenir les balises du contexte (<documents>, <question>…).':
    'The instructions must not contain the context tags (<documents>, <question>…).',
  'Les sources prioritaires se règlent sur un profil de domaine (windows_expert…), pas sur une mission.':
    'Priority sources are set on a domain profile (windows_expert…), not on a mission.',
  'Une mission sans fiches ni documentation répondrait sans source : gardez au moins l’un des deux.':
    'A mission with neither sheets nor documentation would answer without a source: keep at least one of the two.',
};

export const EDITORIAL_PATTERNS_EN: readonly Pattern[] = [
  [/^Réservé aux rôles : (.+)\.$/, (s) => `Reserved for the roles: ${s}.`],
  [/^Aucun\(e\) (.+) publié\(e\) « (.+) »\.$/, (k, s) => `No published ${kind(k)} “${s}”.`],
  [/^Ce (.+) est vendu sur la marketplace : seul son auteur ou son autrice le modifie\.$/, (k) => `This ${kind(k)} is sold on the marketplace: only its author can change it.`],
  [/^« (.+) » est déjà utilisé par un autre contenu\.$/, (s) => `“${s}” is already used by other content.`],
  [/^Type de contenu inconnu : (.+)$/, (s) => `Unknown content type: ${s}`],
  [
    /^Cette modification fait perdre la première place à la bonne cause dans (.+) cas de référence\. Approuver reste possible, mais expliquez pourquoi dans le commentaire\.$/,
    (n) => `This change makes the right cause lose first place in ${n} reference case(s). You can still approve, but explain why in the comment.`,
  ],
  [/^Action impossible : la révision est à l’état « (.+) »\.$/, (s) => `Action not possible: the revision is in the “${s}” state.`],
  [/^Aucune fiche publiée « (.+) »\.$/, (s) => `No published sheet “${s}”.`],
  [/^Un brouillon du quiz « (.+) » est déjà en cours : complétez-le ou retirez-le d’abord\.$/, (s) => `A draft of the quiz “${s}” is already in progress: complete or withdraw it first.`],
  [/^La machine n’a pas pu être préparée : ([\s\S]+)$/, (s) => `The machine could not be prepared: ${s}`],
  [/^Le cours « (.+) » est vendu sur la marketplace : il ne peut pas entrer dans un parcours\.$/, (s) => `The course “${s}” is sold on the marketplace: it cannot be part of a path.`],
  [/^Le nom de motif « (.+) » est déjà utilisé par une autre cause\.$/, (s) => `The pattern name “${s}” is already used by another cause.`],
  // Fiches
  [/^Le niveau de la fiche \((.+)\) est inférieur à son risque le plus grave \((.+)\)\.$/, (a, b) => `The sheet’s level (${risk(a)}) is lower than its most serious risk (${risk(b)}).`],
  [/^Le paramètre « (.+) » est de risque (.+) : la fiche ne peut pas être classée plus bas\.$/, (p, r) => `The parameter “${p}” is ${risk(r)} risk: the sheet cannot be rated lower.`],
  [/^L’alternative « (.+) » n’est pas une fiche publiée\.$/, (s) => `The alternative “${s}” is not a published sheet.`],
  // Causes
  [/^Étape (\d+) : expliquez pourquoi la faire\.$/, (n) => `Step ${n}: explain why to do it.`],
  [/^Étape (\d+) : la fiche « (.+) » n’est pas publiée\.$/, (n, s) => `Step ${n}: the sheet “${s}” is not published.`],
  [/^Le symptôme « (.+) » existe déjà : utilisez-le directement\.$/, (s) => `The symptom “${s}” already exists: use it directly.`],
  [/^Le symptôme « (.+) » a deux règles\.$/, (s) => `The symptom “${s}” has two rules.`],
  [/^Le symptôme « (.+) » n’existe pas \(ajoutez-le dans « nouveaux symptômes »\)\.$/, (s) => `The symptom “${s}” does not exist (add it under “new symptoms”).`],
  [/^Règle « (.+) » : justifiez la probabilité, elle est montrée à l’utilisateur\.$/, (s) => `Rule “${s}”: justify the probability, it is shown to the user.`],
  [/^Le motif « (.+) » n’est pas une expression régulière valide\.$/, (s) => `The pattern “${s}” is not a valid regular expression.`],
  // Cours
  [/^Le module (.+) n’a pas de titre\.$/, (n) => `Module ${n} has no title.`],
  [/^Le module (.+) n’a aucune leçon\.$/, (n) => `Module ${n} has no lessons.`],
  [/^La leçon (.+) du module (.+) n’a pas de titre\.$/, (n, m) => `Lesson ${n} of module ${m} has no title.`],
  [/^« (.+) » n’a pas d’identifiant d’URL\.$/, (s) => `“${where(s)}” has no URL identifier.`],
  [/^L’identifiant « (.+) » est utilisé deux fois dans ce cours\.$/, (s) => `The identifier “${s}” is used twice in this course.`],
  [/^« (.+) » : indiquez au moins un objectif \(ce que l’apprenant saura faire\)\.$/, (s) => `“${where(s)}”: give at least one objective (what the learner will be able to do).`],
  [/^« (.+) » n’a pas de contenu\.$/, (s) => `“${where(s)}” has no content.`],
  [/^« (.+) » : la compétence « (.+) » n’existe pas\.$/, (s, k) => `“${where(s)}”: the skill “${k}” does not exist.`],
  [
    /^La leçon « (.+) » a déjà été validée par (.+) apprenant\(s\) : la supprimer effacerait leur progression\. Gardez-la \(vous pouvez la modifier ou la déplacer\)\.$/,
    (s, n) => `The lesson “${s}” has already been completed by ${n} learner(s): deleting it would erase their progress. Keep it (you can edit or move it).`,
  ],
  // Parcours
  [/^Le métier « (.+) » n’existe pas\.$/, (s) => `The career “${s}” does not exist.`],
  [/^Le cours « (.+) » apparaît deux fois\.$/, (s) => `The course “${s}” appears twice.`],
  [/^Le cours « (.+) » n’est pas un cours publié\.$/, (s) => `The course “${s}” is not a published course.`],
  // Quiz
  [/^La fiche « (.+) » n’est pas publiée\.$/, (s) => `The sheet “${s}” is not published.`],
  [/^Question (\d+) : (.+)$/, (n, rest) => `Question ${n}: ${QUIZ_EN[rest] ?? rest}`],
  // Labs
  [/^Le répertoire de départ (.+) n’existe pas dans la machine\.$/, (s) => `The starting directory ${s} does not exist on the machine.`],
  [/^Le fichier (.+) est dans un répertoire absent de « dirs » \((.+)\)\.$/, (f, d) => `The file ${f} is in a directory missing from “dirs” (${d}).`],
  [/^Le service (.+) est actif mais sans pid\.$/, (s) => `The service ${s} is active but has no pid.`],
  [/^Étape (\d+) \(« (.+) »\) : commande non simulée\.$/, (n, c) => `Step ${n} (“${c}”): command not simulated.`],
  [/^Étape (\d+) \(« (.+) »\) : commande absente de l’image\. ([\s\S]*)$/, (n, c, out) => `Step ${n} (“${c}”): command missing from the image. ${out}`],
  [/^La démarche de référence ne répare pas la machine : (.+) échoue encore\.$/, (s) => `The reference walkthrough does not repair the machine: ${s.replace(/« (.+?) »/g, '“$1”')} still fails.`],
  [
    /^Sur une vraie machine, la démarche de référence ne répare pas tout : (.+?) échoue encore\.([\s\S]*)$/,
    (s, detail) =>
      `On a real machine, the reference walkthrough does not repair everything: ${s.replace(/« (.+?) »/g, '“$1”')} still fails.` +
      detail.replace(/^ Étapes en erreur : /, ' Failing steps: ').replace(/ ; /g, '; ').replace(/\(code (\S+) : /g, '(code $1: '),
  ],
  [/^Script de panne (\d+) : donnez-lui un nom \(ce qu'il casse\)\.$/, (n) => `Failure script ${n}: give it a name (what it breaks).`],
  [/^Script de panne (\d+) vide\.$/, (n) => `Failure script ${n} is empty.`],
  [/^Vérification (\d+) : décrivez ce qu’elle contrôle \(montré à l’apprenant\)\.$/, (n) => `Check ${n}: describe what it checks (shown to the learner).`],
  [/^Vérification (\d+) : script vide\.$/, (n) => `Check ${n}: empty script.`],
  [/^Étape (\d+) vide\.$/, (n) => `Step ${n} is empty.`],
  [/^Validateur « (.+) » : service (.+) inconnu\.$/, (v, s) => `Validator “${v}”: unknown service ${s}.`],
  [/^Validateur « (.+) » : la machine n’a pas de réseau décrit\.$/, (v) => `Validator “${v}”: the machine has no network described.`],
  [/^Validateur « (.+) » : la machine n’a pas de Docker décrit\.$/, (v) => `Validator “${v}”: the machine has no Docker described.`],
  [/^Validateur « (.+) » : fichier (.+) absent de la machine\.$/, (v, f) => `Validator “${v}”: file ${f} missing from the machine.`],
  [/^Validateur « (.+) » : la machine n’a pas de pare-feu décrit\.$/, (v) => `Validator “${v}”: the machine has no firewall described.`],
  [/^Validateur « (.+) » : montage (.+) inconnu\.$/, (v, m) => `Validator “${v}”: unknown mount ${m}.`],
  // Profils d'agent
  [
    /^Le service IA ne sait choisir que ces profils : (.+)\. Un nouveau profil attendra que le routeur sache l’utiliser\.$/,
    (s) => `The AI service can only choose these profiles: ${s}. A new profile will wait until the router can use it.`,
  ],
  // Calibration du diagnostic
  [/^Résout (.+?) des problèmes confirmés, pour (.+?) attendus d’après son a priori\.$/, (a, b) => `Solves ${a.replace(' %', '%')} of confirmed problems, against ${b.replace(' %', '%')} expected from its prior.`],
  [/^Signalé dans (\d+) des (\d+) problèmes résolus par cette cause : plus fréquent que prévu\.$/, (n, k) => `Reported in ${n} of the ${k} problems solved by this cause: more frequent than expected.`],
  [
    /^Signalé dans seulement (\d+) des (\d+) problèmes résolus par cette cause \(un symptôme non signalé peut tout de même être présent\)\.$/,
    (n, k) => `Reported in only ${n} of the ${k} problems solved by this cause (an unreported symptom may still be present).`,
  ],
  [/^Présent dans (\d+) des (\d+) problèmes résolus par cette cause, sans règle qui le relie\.$/, (n, k) => `Present in ${n} of the ${k} problems solved by this cause, with no rule linking it.`],
];
