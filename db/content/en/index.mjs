// Fiches commandes traduites en anglais, chargées par le seed 019
// (infra/scripts/build-translation-seed.mjs). La fiche française fait foi.
//
// Une entrée par fiche (clé : identifiant d'URL), avec les seuls textes, dans l'ordre de la fiche
// française : bestPractices, commonErrors, risks, parameters et examples ont la même longueur
// qu'en français. Restent tels quels : la commande, le code des exemples, les niveaux de risque,
// les messages d'erreur réels du système (error n'est donné que si le libellé français n'en est
// pas un) et les sources. apps/api/test/fiches-anglais.e2e-spec.ts vérifie cet alignement.
//
// Traduction non relue par une personne du métier : le site et le mobile le signalent.
import docker from './commands-docker.mjs';
import kubernetes from './commands-kubernetes.mjs';
import postgresql from './commands-postgresql.mjs';
import linux01 from './commands-linux-01.mjs';
import linux02 from './commands-linux-02.mjs';
import linux03 from './commands-linux-03.mjs';
import linux04 from './commands-linux-04.mjs';
import linux05 from './commands-linux-05.mjs';
import linux06 from './commands-linux-06.mjs';
import linux07 from './commands-linux-07.mjs';
import linux08 from './commands-linux-08.mjs';
import windows01 from './commands-windows-01.mjs';
import windows02 from './commands-windows-02.mjs';
import windows03 from './commands-windows-03.mjs';
import windows04 from './commands-windows-04.mjs';
import windows05 from './commands-windows-05.mjs';
import windows06 from './commands-windows-06.mjs';

export const commandTranslations = {
  ...docker,
  ...kubernetes,
  ...postgresql,
  ...linux01,
  ...linux02,
  ...linux03,
  ...linux04,
  ...linux05,
  ...linux06,
  ...linux07,
  ...linux08,
  ...windows01,
  ...windows02,
  ...windows03,
  ...windows04,
  ...windows05,
  ...windows06,
};

// Cours, leçons et parcours traduits, chargés par le seed 020. Le cours français fait foi.
// Une entrée par cours (clé : identifiant d'URL) : title, summary, modules (titres, dans l'ordre
// et en même nombre qu'en français) et lessons (clé : identifiant de la leçon ; title, objectives
// en même nombre, contentMd). Slugs, ordre, type, durée, compétences, labs et quiz restent ceux
// du cours français. Les blocs de code gardent leurs commandes ; seuls les commentaires sont
// traduits. apps/api/test/cours-anglais.e2e-spec.ts vérifie cet alignement.
import coursesLinux from './courses-linux.mjs';
import coursesWindows from './courses-windows.mjs';
import coursesWindowsServer from './courses-windows-server.mjs';
import coursesNetwork from './courses-network.mjs';
import coursesDevops from './courses-devops.mjs';
import paths from './paths.mjs';

export const courseTranslations = {
  ...coursesLinux,
  ...coursesWindows,
  ...coursesWindowsServer,
  ...coursesNetwork,
  ...coursesDevops,
};

export const pathTranslations = paths;

// Connaissances du moteur de diagnostic (seed 021) : symptoms (clé : code ; label, synonyms
// anglais) et causes (clé : code ; label, explanation, actionPlan[{step, why}] dans l'ordre et en
// même nombre qu'en français, rules{symptôme: justification} pour chaque règle, evidence{nom
// français: nom anglais} pour chaque indice). Codes, probabilités, risques et motifs restent ceux
// de la cause française. apps/api/test/diagnostic-anglais.e2e-spec.ts vérifie cet alignement.
import * as diagnostic from './diagnostic.mjs';

export const diagnosticTranslations = { symptoms: diagnostic.symptoms, causes: diagnostic.causes };
