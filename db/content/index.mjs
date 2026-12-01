// Contenu éditorial chargé une seule fois par le seed 006 (voir infra/scripts/build-content-seed.mjs).
// Ensuite, on le fait évoluer dans le back-office (/editorial), avec relecture : le seed ne
// réécrit jamais un contenu déjà présent, pour ne pas écraser une modification relue.
import commandsLinux from './commands-linux.mjs';
import commandsLinux2 from './commands-linux-2.mjs';
import commandsLinux3 from './commands-linux-3.mjs';
import commandsLinux4 from './commands-linux-4.mjs';
import commandsLinux5 from './commands-linux-5.mjs';
import commandsLinux6 from './commands-linux-6.mjs';
import commandsWindows from './commands-windows.mjs';
import commandsWindows2 from './commands-windows-2.mjs';
import commandsWindows3 from './commands-windows-3.mjs';
import commandsWindows4 from './commands-windows-4.mjs';
import commandsWindows5 from './commands-windows-5.mjs';
import commandsWindows6 from './commands-windows-6.mjs';
import commandsDocker from './commands-docker.mjs';
import commandsLot7 from './commands-lot-7.mjs';
import commandsLot8 from './commands-lot-8.mjs';
import coursesLinux from './courses-linux.mjs';
import coursesWindows from './courses-windows.mjs';

export const skills = [
  { code: 'linux.shell', name: 'Ligne de commande Linux', platform: 'linux' },
  { code: 'linux.permissions', name: 'Droits et propriétaires Linux', platform: 'linux' },
  { code: 'linux.processes', name: 'Processus et signaux Linux', platform: 'linux' },
  { code: 'linux.network', name: 'Diagnostic réseau sous Linux', platform: 'linux' },
  { code: 'linux.storage', name: 'Stockage et espace disque Linux', platform: 'linux' },
  { code: 'windows.network', name: 'Diagnostic réseau sous Windows', platform: 'windows' },
  { code: 'windows.disk', name: 'Disques et système de fichiers Windows', platform: 'windows' },
];

export const commands = [
  ...commandsLinux,
  ...commandsLinux2,
  ...commandsLinux3,
  ...commandsLinux4,
  ...commandsLinux5,
  ...commandsLinux6,
  ...commandsWindows,
  ...commandsWindows2,
  ...commandsWindows3,
  ...commandsWindows4,
  ...commandsWindows5,
  ...commandsWindows6,
  ...commandsDocker,
  ...commandsLot7,
  ...commandsLot8,
];
export const courses = [...coursesLinux, ...coursesWindows];

/** Ordre complet de chaque parcours (cours existants compris). */
export const paths = [
  { slug: 'administrateur-linux', courses: ['linux-ligne-de-commande', 'linux-systemd', 'linux-reseau', 'linux-stockage'] },
  { slug: 'technicien-informatique', courses: ['windows-fondamentaux', 'windows-reseau', 'windows-disques'] },
];
