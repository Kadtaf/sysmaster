// Éléments communs aux machines simulées de la formation.
export const G = 1024 ** 3;
export const M = 1024 ** 2;

export const file = (content, extra = {}) => ({ size: Buffer.byteLength(content), content, ...extra });

export const DIRS = ['/etc', '/etc/cron.d', '/etc/ssh', '/etc/systemd', '/etc/systemd/system', '/home', '/lib', '/lib/systemd', '/lib/systemd/system', '/root', '/srv', '/tmp',
  '/usr', '/usr/local', '/usr/local/bin', '/var', '/var/lib', '/var/log'];

/** Ligne de journal : « déc. 29 05:58:04 machine message ». */
export const jour = (date, host, hhmmss, line) => `${date} ${hhmmss} ${host} ${line}`;

export const ssh = (host, date) => ({
  description: 'OpenBSD Secure Shell server', active: 'active', enabled: true, process: 'sshd', pid: 702, ports: [22],
  journal: [jour(date, host, '05:58:04', 'systemd[1]: Started ssh.service - OpenBSD Secure Shell server.')],
});

export const SIMULE = '> Machine simulée : tapez `help` pour voir les commandes disponibles. Une commande à la fois.';
