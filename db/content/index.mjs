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
import coursesWindowsServer from './courses-windows-server.mjs';
import coursesDevops from './courses-devops.mjs';
import coursesNetwork from './courses-network.mjs';

export const skills = [
  { code: 'linux.shell', name: 'Ligne de commande Linux', platform: 'linux' },
  { code: 'linux.permissions', name: 'Droits et propriétaires Linux', platform: 'linux' },
  { code: 'linux.processes', name: 'Processus et signaux Linux', platform: 'linux' },
  { code: 'linux.network', name: 'Diagnostic réseau sous Linux', platform: 'linux' },
  { code: 'linux.storage', name: 'Stockage et espace disque Linux', platform: 'linux' },
  { code: 'windows.network', name: 'Diagnostic réseau sous Windows', platform: 'windows' },
  { code: 'windows.disk', name: 'Disques et système de fichiers Windows', platform: 'windows' },
  { code: 'windows.ad', name: 'Administration d’Active Directory', platform: 'windows' },
  { code: 'windows.gpo', name: 'Stratégies de groupe', platform: 'windows' },
  { code: 'windows.shares', name: 'Partages et droits NTFS', platform: 'windows' },
  { code: 'windows.backup', name: 'Sauvegarde et restauration Windows Server', platform: 'windows' },
  { code: 'docker.images', name: 'Construction d’images Docker', platform: 'docker' },
  { code: 'docker.compose', name: 'Piles Docker Compose', platform: 'docker' },
  { code: 'kubernetes.workloads', name: 'Déploiements Kubernetes', platform: 'kubernetes' },
  { code: 'kubernetes.troubleshooting', name: 'Dépannage Kubernetes', platform: 'kubernetes' },
  { code: 'network.addressing', name: 'Adressage IP et routage', platform: 'network' },
  { code: 'network.switching', name: 'Commutation et VLAN', platform: 'network' },
  { code: 'network.services', name: 'Services réseau DHCP et DNS', platform: 'network' },
  { code: 'network.firewall', name: 'Filtrage et analyse du trafic', platform: 'network' },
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
export const courses = [...coursesLinux, ...coursesWindows, ...coursesWindowsServer, ...coursesDevops, ...coursesNetwork];

/** Métiers ajoutés par ce contenu (les autres viennent du seed de démo 001). */
export const careers = [
  { code: 'network_tech', name: 'Technicien réseau', description: 'Adressage, commutateurs, VLAN, services DHCP et DNS, pare-feu et diagnostic du trafic.' },
];

/**
 * Ordre complet de chaque parcours (cours existants compris). Un parcours qui porte un titre est
 * créé s'il n'existe pas encore ; les autres viennent du seed de démo 001.
 */
export const paths = [
  { slug: 'administrateur-linux', courses: ['linux-ligne-de-commande', 'linux-systemd', 'linux-reseau', 'linux-stockage'] },
  { slug: 'technicien-informatique', courses: ['windows-fondamentaux', 'windows-reseau', 'windows-disques'] },
  { slug: 'ingenieur-devops', courses: ['linux-systemd', 'docker-essentiels', 'docker-production', 'kubernetes-exploitation'] },
  {
    slug: 'administrateur-windows-server', title: 'Devenir administrateur Windows Server',
    summary: 'Active Directory, stratégies de groupe, partages et droits NTFS, sauvegarde et restauration d’un domaine Windows.',
    career: 'sysadmin', difficulty: 'intermediate', estHours: 80,
    courses: ['windows-server-active-directory', 'windows-server-gpo', 'windows-server-fichiers'],
  },
  {
    slug: 'technicien-reseau', title: 'Devenir technicien réseau',
    summary: 'Adressage et routage, VLAN et Spanning Tree, DHCP, DNS et pare-feu, avec une méthode de diagnostic sous Windows et Linux.',
    career: 'network_tech', difficulty: 'beginner', estHours: 90,
    courses: ['windows-reseau', 'reseau-adressage', 'reseau-services', 'linux-reseau'],
  },
];
