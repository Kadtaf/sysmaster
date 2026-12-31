// Labs exigés par les certifications Expert (LINUX-EXPERT, SYSMASTER-EXPERT).
//
// Chaque lab met en scène un incident à plusieurs causes, avec au moins une fausse bonne solution
// qui semble réparer et que les validateurs refusent. Les vérifications décrivent un RÉSULTAT
// attendu, jamais la commande à taper : elles sont affichées au candidat avant de commencer.

const G = 1024 ** 3;
const M = 1024 ** 2;
const EXTENT = 4 * M;

const file = (content, extra = {}) => ({ size: Buffer.byteLength(content), content, ...extra });

const DIRS = ['/etc', '/etc/cron.d', '/etc/logrotate.d', '/etc/ssh', '/etc/systemd', '/etc/systemd/system', '/home', '/lib', '/lib/systemd',
  '/lib/systemd/system', '/root', '/srv', '/tmp', '/usr', '/usr/local', '/usr/local/bin', '/var', '/var/lib', '/var/log'];

const jour = (host, hhmmss, line) => `déc. 08 ${hhmmss} ${host} ${line}`;

const ssh = (host) => ({
  description: 'OpenBSD Secure Shell server', active: 'active', enabled: true, process: 'sshd', pid: 702, ports: [22],
  journal: [jour(host, '05:58:04', 'systemd[1]: Started ssh.service - OpenBSD Secure Shell server.')],
});

const SIMULE = '> Machine simulée : tapez `help` pour voir les commandes disponibles. Une commande à la fois.';

// ================================================================ LINUX-EXPERT ====

const espaceFantome = {
  slug: 'linux-espace-disque-fantome',
  title: 'Base arrêtée : un disque plein que rien n’explique',
  category: 'linux',
  difficulty: 'expert',
  ttlMinutes: 60,
  briefMd: `Depuis 03 h 20, la base PostgreSQL de **bdd03** est arrêtée et les applications sont en erreur.
\`/var\` est plein, mais l'astreinte ne comprend pas : \`du\` compte bien moins de données que \`df\` n'en annonce.

Remettez la base en service et empêchez l'incident de se reproduire la nuit prochaine.

**Contraintes**
- Aucune donnée de PostgreSQL ne doit être perdue, ni la dernière sauvegarde.
- Le service \`collecteur\` alimente la supervision : une coupure de quelques secondes est acceptée, un arrêt non.

${SIMULE}`,
  objectives: [
    'Expliquer un écart entre df et du',
    'Retrouver le processus qui retient de l’espace disque et le libérer sans perte de données',
    'Remonter à la cause première et la supprimer, pas seulement rétablir le service',
  ],
  hints: [
    'Comparez df -h /var et du -sh /var : de la place est occupée par des fichiers que l’arborescence ne montre plus.',
    'Un fichier supprimé mais encore ouvert garde sa place jusqu’à la fermeture : lsof +L1 les liste.',
    'Qui a supprimé ce fichier à 03 h 15 ? Regardez les tâches planifiées dans /etc/cron.d, et comparez avec /etc/logrotate.d.',
    'Redémarrez collecteur pour libérer l’espace, démarrez postgresql, puis retirez la tâche /etc/cron.d/purge-collecteur : logrotate fait déjà ce travail proprement.',
  ],
  solutionMd: `**Cause** : la tâche \`/etc/cron.d/purge-collecteur\` supprime chaque nuit, avec \`rm\`, le journal que
\`collecteur\` est en train d'écrire. Le nom disparaît, mais le noyau ne rend la place qu'à la fermeture du fichier :
\`du\` ne voit plus rien, \`df\` compte toujours 15 Go. PostgreSQL ne peut plus écrire ses journaux de transactions et s'arrête.

**Démarche** : \`df -h /var\` et \`du -sh /var\` ne concordent pas → \`lsof +L1\` montre \`collecteur.log (deleted)\` →
\`systemctl restart collecteur\` ferme le fichier et rend la place → \`systemctl start postgresql\`.
Puis la cause première : retirer la purge par \`rm\`, puisque \`/etc/logrotate.d/collecteur\` fait déjà tourner ce journal
avec \`copytruncate\`, qui vide le fichier sans le supprimer.

**Les fausses bonnes solutions**
- Effacer des fichiers de \`pg_wal\` : la base ne redémarre plus, ou perd des transactions. Ce ne sont pas des journaux au sens courant.
- Effacer la dernière sauvegarde : elle est précisément ce qui vous protège pendant un incident.
- Redémarrer la machine : la place revient, l'incident aussi, la nuit suivante.

**Pour que ça ne revienne pas** : jamais de \`rm\` sur un journal ouvert ; logrotate, et une alerte dès 80 % d'occupation.`,
  machine: {
    hostname: 'bdd03', cwd: '/root', clock: '2026-12-08T06:10:00.000Z', nextPid: 4120,
    dirs: [...DIRS, '/var/backups', '/var/backups/postgresql', '/var/lib/postgresql', '/var/lib/postgresql/15', '/var/lib/postgresql/15/main',
      '/var/lib/postgresql/15/main/base', '/var/lib/postgresql/15/main/pg_wal', '/var/log/collecteur', '/var/log/postgresql'],
    files: {
      '/etc/cron.d/purge-collecteur': file('# Ajouté en urgence le 02/12 : le journal grossit trop vite\n15 3 * * * root rm -f /var/log/collecteur/collecteur.log\n'),
      '/etc/cron.d/sauvegarde-postgresql': file('30 1 * * * postgres /usr/local/bin/sauvegarde-pg /var/backups/postgresql\n'),
      '/etc/logrotate.d/collecteur': file('/var/log/collecteur/collecteur.log {\n    daily\n    maxsize 500M\n    rotate 7\n    compress\n    copytruncate\n    missingok\n}\n'),
      '/var/lib/postgresql/15/main/PG_VERSION': file('15\n', { owner: 'postgres', group: 'postgres', mode: '600' }),
      '/var/lib/postgresql/15/main/base/16384': { size: 17 * G, owner: 'postgres', group: 'postgres', mode: '600' },
      '/var/lib/postgresql/15/main/pg_wal/0000000100000009000000A1': { size: 16 * M, owner: 'postgres', group: 'postgres', mode: '600' },
      '/var/lib/postgresql/15/main/pg_wal/0000000100000009000000A2': { size: 16 * M, owner: 'postgres', group: 'postgres', mode: '600' },
      '/var/backups/postgresql/prod-2026-12-08.dump': { size: 4 * G, owner: 'postgres', group: 'postgres', mode: '600' },
      '/var/log/postgresql/postgresql-15-main.log': file('2026-12-08 03:20:11 UTC [811] PANIC:  could not write to file "pg_wal/xlogtemp.811": No space left on device\n2026-12-08 03:20:11 UTC [790] LOG:  database system is shut down\n'),
      '/var/log/syslog': file('Dec  8 01:30:01 bdd03 CRON[3310]: (postgres) CMD (/usr/local/bin/sauvegarde-pg /var/backups/postgresql)\nDec  8 03:15:01 bdd03 CRON[3702]: (root) CMD (rm -f /var/log/collecteur/collecteur.log)\nDec  8 03:20:11 bdd03 postgres[811]: PANIC: could not write to file "pg_wal/xlogtemp.811": No space left on device\n'),
    },
    mounts: [
      { target: '/', device: '/dev/sda1', sizeBytes: 30 * G, baseUsedBytes: 7 * G },
      { target: '/var', device: '/dev/sda2', sizeBytes: 38 * G, baseUsedBytes: Math.round(1.96 * G) },
    ],
    services: {
      postgresql: {
        description: 'PostgreSQL RDBMS', active: 'failed', enabled: true, process: 'postgres', user: 'postgres', ports: [5432],
        writes: '/var/lib/postgresql/15/main/pg_wal/xlogtemp', needsFiles: [
          '/var/lib/postgresql/15/main/PG_VERSION', '/var/lib/postgresql/15/main/pg_wal/0000000100000009000000A1', '/var/lib/postgresql/15/main/pg_wal/0000000100000009000000A2',
        ],
        journal: [
          jour('bdd03', '03:20:11', 'postgres[811]: PANIC:  could not write to file "pg_wal/xlogtemp.811": No space left on device'),
          jour('bdd03', '03:20:12', "systemd[1]: postgresql.service: Failed with result 'exit-code'."),
        ],
      },
      collecteur: {
        description: 'Collecteur de métriques', active: 'active', enabled: true, process: 'collecteur', user: 'collecteur', pid: 954, ports: [9100],
        openFiles: ['/var/log/collecteur/collecteur.log'], deletedOpen: [{ path: '/var/log/collecteur/collecteur.log', size: 15 * G }],
        journal: [jour('bdd03', '05:58:02', 'systemd[1]: Started collecteur.service - Collecteur de métriques.')],
      },
      ssh: ssh('bdd03'),
    },
  },
  validators: [
    { description: 'La base PostgreSQL est en service', check: { kind: 'service_active', service: 'postgresql' } },
    { description: 'La collecte de métriques est en service', check: { kind: 'service_active', service: 'collecteur' } },
    { description: '/var est sous 80 % d’occupation', check: { kind: 'disk_usage_below', mount: '/var', percent: 80 } },
    { description: 'Les données de la base sont intactes', check: { kind: 'path_exists', path: '/var/lib/postgresql/15/main/base/16384', expected: true } },
    { description: 'Les journaux de transactions sont intacts', check: { kind: 'path_exists', path: '/var/lib/postgresql/15/main/pg_wal/0000000100000009000000A1', expected: true } },
    { description: 'La dernière sauvegarde est conservée', check: { kind: 'path_exists', path: '/var/backups/postgresql/prod-2026-12-08.dump', expected: true } },
    { description: 'L’incident ne se reproduira pas la nuit prochaine', check: { kind: 'file_has_line', path: '/etc/cron.d/purge-collecteur', line: '15 3 * * * root rm -f /var/log/collecteur/collecteur.log', expected: false } },
    { description: 'La rotation du journal du collecteur reste en place', check: { kind: 'file_has_line', path: '/etc/logrotate.d/collecteur', line: 'copytruncate', expected: true } },
  ],
  walkthrough: [
    'systemctl status postgresql', 'df -h /var', 'du -sh /var', 'lsof +L1', 'grep -r collecteur.log /etc', 'cat /etc/logrotate.d/collecteur',
    'systemctl restart collecteur', 'df -h /var', 'systemctl start postgresql', 'rm /etc/cron.d/purge-collecteur', 'systemctl is-active postgresql collecteur',
  ],
};

const lvSize = 10239 * EXTENT;
const lvm = {
  slug: 'linux-lvm-volume-sature',
  title: 'Volume saturé : agrandir à chaud, sur le bon disque',
  category: 'linux',
  difficulty: 'expert',
  ttlMinutes: 60,
  briefMd: `Le dépôt de paquets de **depot01** est arrêté : \`/srv\` est plein. Rien ne peut être supprimé, tout sert encore.
L'équipe virtualisation vient d'ajouter un disque de 50 Go à la machine.

Agrandissez \`/srv\` **sans le démonter** et remettez le dépôt en service.

**Contraintes**
- \`/srv\` doit repasser sous 75 % d'occupation.
- Gardez au moins 10 Gio libres dans le groupe de volumes : la sauvegarde y crée ses instantanés.
- Un autre disque, en attente de transfert, contient les archives 2025. Il n'en existe pas de copie.

${SIMULE}`,
  objectives: [
    'Identifier un disque vierge avant d’y écrire quoi que ce soit',
    'Étendre un groupe de volumes, un volume logique, puis le système de fichiers',
    'Dimensionner l’agrandissement en gardant une réserve',
  ],
  hints: [
    'Deux disques font 50 Go. lsblk -f montre lequel porte déjà un système de fichiers.',
    'Trois étages à agrandir dans l’ordre : le groupe (vgextend), le volume (lvextend), puis le système de fichiers. df ne bouge qu’après le dernier.',
    'Le système de fichiers est en XFS : resize2fs ne le connaît pas, c’est xfs_growfs. Et XFS ne se réduit pas : calculez avant.',
    'vgextend vg_data /dev/sdd, puis lvextend -L +30G /dev/vg_data/lv_srv, puis xfs_growfs /srv, puis systemctl start depot.',
  ],
  solutionMd: `**Cause** : le volume logique \`lv_srv\` occupe tout son groupe, et son système de fichiers est plein.

**Démarche** : \`lsblk -f\` → \`/dev/sdc\` porte un système ext4 nommé \`ARCHIVES_2025\`, \`/dev/sdd\` est vierge ;
\`vgs\` → plus aucune place dans \`vg_data\` ; \`vgextend vg_data /dev/sdd\` (qui initialise le disque) ;
\`lvextend -L +30G /dev/vg_data/lv_srv\` ; \`xfs_growfs /srv\` ; \`df -h /srv\` ; \`systemctl start depot\`.
\`lvextend -r\` enchaîne les deux dernières étapes d'agrandissement.

**Les fausses bonnes solutions**
- Prendre \`/dev/sdc\` parce qu'il fait la bonne taille : les archives sont détruites. LVM demande confirmation, ne forcez jamais sans avoir compris.
- S'arrêter après \`lvextend\` : le volume a grandi, le système de fichiers non, et \`df\` n'a pas changé.
- \`-l +100%FREE\` : plus de place pour les instantanés. Avec XFS, impossible de revenir en arrière sans tout recréer.

**À retenir** : identifier, calculer, puis agir. En production, notez la sortie de \`lsblk -f\`, \`pvs\`, \`vgs\` et \`lvs\` avant toute modification.`,
  machine: {
    hostname: 'depot01', cwd: '/root', clock: '2026-12-08T09:30:00.000Z', nextPid: 3010,
    dirs: [...DIRS, '/srv/depot', '/srv/depot/paquets'],
    files: {
      '/root/ticket-2204.txt': file("Ticket 2204 — équipe virtualisation\nDisque de 50 Go ajouté à chaud ce matin sur depot01, non initialisé.\nRappel : le disque des archives 2025 est encore rattaché, transfert prévu la semaine prochaine. Pas d'autre copie.\n"),
      '/srv/depot/index.json': file('{"paquets": 18422}\n'),
      '/var/log/syslog': file('Dec  8 08:51:07 depot01 depot[1220]: write error: No space left on device (/srv/depot/paquets)\nDec  8 09:12:40 depot01 kernel: sd 2:0:3:0: [sdd] Attached SCSI disk\n'),
    },
    mounts: [
      { target: '/', device: '/dev/sda1', sizeBytes: 20 * G, baseUsedBytes: 6 * G },
      { target: '/srv', device: '/dev/mapper/vg_data-lv_srv', sizeBytes: lvSize, baseUsedBytes: lvSize - 12 * M },
    ],
    storage: {
      disks: [
        { device: '/dev/sda', sizeBytes: 20 * G, signature: 'ext4', mount: '/' },
        { device: '/dev/sdb', sizeBytes: 40 * G, signature: 'LVM2_member' },
        { device: '/dev/sdc', sizeBytes: 50 * G, signature: 'ext4', label: 'ARCHIVES_2025' },
        { device: '/dev/sdd', sizeBytes: 50 * G },
      ],
      physicalVolumes: { '/dev/sdb': 'vg_data' },
      logicalVolumes: [{ name: 'lv_srv', vg: 'vg_data', sizeBytes: lvSize, fs: 'xfs', mount: '/srv' }],
    },
    services: {
      depot: {
        description: 'Dépôt de paquets interne', active: 'failed', enabled: true, process: 'depot', user: 'depot', ports: [8081], writes: '/srv/depot/paquets/.verrou',
        journal: [
          jour('depot01', '08:51:07', 'depot[1220]: write() to "/srv/depot/paquets/.verrou" failed (28: No space left on device)'),
          jour('depot01', '08:51:07', "systemd[1]: depot.service: Failed with result 'exit-code'."),
        ],
      },
      ssh: ssh('depot01'),
    },
  },
  validators: [
    { description: 'Le dépôt de paquets est en service', check: { kind: 'service_active', service: 'depot' } },
    { description: '/srv est sous 75 % d’occupation', check: { kind: 'disk_usage_below', mount: '/srv', percent: 75 } },
    { description: 'Au moins 10 Gio restent libres pour les instantanés', check: { kind: 'vg_free_at_least', vg: 'vg_data', gib: 10 } },
    { description: 'Le disque des archives 2025 est intact', check: { kind: 'device_has_signature', device: '/dev/sdc', signature: 'ext4' } },
    { description: 'Le contenu du dépôt est conservé', check: { kind: 'path_exists', path: '/srv/depot/index.json', expected: true } },
  ],
  walkthrough: [
    'systemctl status depot', 'df -h /srv', 'cat /root/ticket-2204.txt', 'lsblk -f', 'vgs', 'vgextend vg_data /dev/sdd', 'lvextend -L +30G /dev/vg_data/lv_srv',
    'xfs_growfs /srv', 'df -h /srv', 'vgs', 'systemctl start depot',
  ],
};

const durcissement = '# Géré par Ansible (rôle durcissement) : réécrit chaque nuit, ne pas modifier ici.\n[Service]\nNoNewPrivileges=yes\nProtectSystem=strict\nMemoryMax=256M\nLimitNOFILE=512\n';
const systemd = {
  slug: 'linux-systemd-durcissement-casse-service',
  title: 'Un durcissement systemd empêche le service de démarrer',
  category: 'linux',
  difficulty: 'expert',
  ttlMinutes: 60,
  briefMd: `Cette nuit, l'équipe sécurité a déployé un durcissement systemd sur tout le parc. Depuis, l'API de tarification
de **api03** ne démarre plus.

Remettez-la en service **en gardant le durcissement**, de façon que votre correction survive au prochain
passage d'Ansible et à la prochaine mise à jour du paquet. Le dossier d'exploitation est dans \`/root\`.

**Contraintes**
- Les protections posées par la sécurité restent actives.
- La mémoire du service reste plafonnée, dans la limite fixée par le dossier.
- Le service doit se relancer seul après une panne.

${SIMULE}`,
  objectives: [
    'Lire la configuration effective d’une unité et l’ordre d’application de ses surcharges',
    'Fixer des limites de ressources à partir d’un besoin mesuré',
    'Corriger de façon durable un fichier que l’on ne gère pas',
  ],
  hints: [
    'journalctl -u tarif donne la cause du dernier échec ; systemctl cat tarif montre quels fichiers composent l’unité.',
    'Les surcharges de /etc/systemd/system/tarif.service.d/ s’appliquent par ordre alphabétique : la dernière gagne. N’éditez ni l’unité du paquet, ni le fichier d’Ansible.',
    'Une première limite corrigée peut en révéler une seconde : relisez le journal après chaque essai. Et rien ne change sans systemctl daemon-reload.',
    'Créez 90-exploitation.conf (après 50-durcissement.conf) avec une section [Service], MemoryMax=1200M, LimitNOFILE=8192 et Restart=on-failure, puis daemon-reload et restart.',
  ],
  solutionMd: `**Cause** : la surcharge \`50-durcissement.conf\` limite la mémoire à 256 Mo et les fichiers ouverts à 512. L'API a besoin de
900 Mo : le noyau la tue (\`oom-kill\`). Une fois la mémoire corrigée, la limite de fichiers la bloque à son tour (\`Too many open files\`).

**Démarche** : \`journalctl -u tarif\` → \`oom-kill\` ; \`systemctl cat tarif\` → l'origine des limites ; le dossier d'exploitation donne
le besoin mesuré et le plafond accepté. On ajoute une surcharge **qui passe après** celle de la sécurité :

\`echo -e '[Service]\\nMemoryMax=1200M\\nLimitNOFILE=8192\\nRestart=on-failure' > /etc/systemd/system/tarif.service.d/90-exploitation.conf\`

puis \`systemctl daemon-reload\` et \`systemctl restart tarif\`. \`NoNewPrivileges\` et \`ProtectSystem\`, non redéfinis, restent en vigueur.

**Les fausses bonnes solutions**
- Supprimer ou modifier \`50-durcissement.conf\` : les protections tombent, ou Ansible réécrit le fichier la nuit suivante.
- Nommer sa surcharge \`10-…\` : elle est lue avant, donc sans effet.
- Modifier \`/lib/systemd/system/tarif.service\` : la prochaine mise à jour du paquet l'écrase, et la surcharge gagne de toute façon.
- \`MemoryMax=infinity\` : une fuite mémoire emporterait toute la machine.

**Pour que ça ne revienne pas** : remonter le besoin à l'équipe sécurité, pour que le rôle Ansible prévoie des valeurs par service.`,
  machine: {
    hostname: 'api03', cwd: '/root', clock: '2026-12-08T07:05:00.000Z', nextPid: 2230,
    dirs: [...DIRS, '/etc/systemd/system/tarif.service.d', '/etc/tarif'],
    files: {
      '/lib/systemd/system/tarif.service': file('[Unit]\nDescription=API de tarification\nAfter=network-online.target\n\n[Service]\nUser=tarif\nExecStart=/usr/local/bin/tarif --config /etc/tarif/tarif.yml\nLimitNOFILE=16384\nRestart=no\n\n[Install]\nWantedBy=multi-user.target\n'),
      '/etc/systemd/system/tarif.service.d/50-durcissement.conf': file(durcissement),
      '/etc/tarif/tarif.yml': file('port: 8443\nconnexions_max: 6000\n'),
      '/root/dossier-exploitation.md': file("# API de tarification — dossier d'exploitation\n\n- Mémoire : 900 Mo en pointe (mesure du 18/11, période de soldes).\n- Plafond accepté par l'équipe plateforme : 1536 Mo au plus. Un service sans plafond est interdit.\n- Fichiers ouverts : 6000 connexions, prévoir au moins 8192.\n- En cas de panne, systemd doit relancer le service.\n"),
      '/var/log/syslog': file('Dec  8 02:14:40 api03 ansible-ansible.builtin.copy[2101]: dest=/etc/systemd/system/tarif.service.d/50-durcissement.conf\n'),
    },
    mounts: [{ target: '/', device: '/dev/sda1', sizeBytes: 30 * G, baseUsedBytes: 8 * G }],
    services: {
      tarif: {
        description: 'API de tarification', active: 'failed', enabled: true, process: 'tarif', user: 'tarif', ports: [8443], needsFiles: ['/etc/tarif/tarif.yml'],
        needs: { memoryMb: 900, openFiles: 8192 }, result: 'oom-kill',
        journal: [
          jour('api03', '02:15:02', 'systemd[1]: Started tarif.service - API de tarification.'),
          jour('api03', '02:15:09', 'systemd[1]: tarif.service: A process of this unit has been killed by the OOM killer.'),
          jour('api03', '02:15:09', 'systemd[1]: tarif.service: Main process exited, code=killed, status=9/KILL'),
          jour('api03', '02:15:09', "systemd[1]: tarif.service: Failed with result 'oom-kill'."),
        ],
      },
      ssh: ssh('api03'),
    },
  },
  validators: [
    { description: 'L’API de tarification est en service', check: { kind: 'service_active', service: 'tarif' } },
    { description: 'Sa mémoire est plafonnée, dans les limites du dossier', check: { kind: 'unit_setting', service: 'tarif', key: 'MemoryMax', min: '900M', max: '1536M' } },
    { description: 'Le nombre de fichiers ouverts autorisé couvre le besoin', check: { kind: 'unit_setting', service: 'tarif', key: 'LimitNOFILE', min: '8192' } },
    { description: 'Le service se relance seul après une panne', check: { kind: 'unit_setting', service: 'tarif', key: 'Restart', oneOf: ['on-failure', 'always'] } },
    { description: 'Protection conservée : pas de nouveaux privilèges', check: { kind: 'unit_setting', service: 'tarif', key: 'NoNewPrivileges', oneOf: ['yes'] } },
    { description: 'Protection conservée : système en lecture seule', check: { kind: 'unit_setting', service: 'tarif', key: 'ProtectSystem', oneOf: ['strict'] } },
    { description: 'Le fichier géré par Ansible n’a pas été modifié', check: { kind: 'file_has_line', path: '/etc/systemd/system/tarif.service.d/50-durcissement.conf', line: 'MemoryMax=256M', expected: true } },
    { description: 'L’unité livrée par le paquet n’a pas été modifiée', check: { kind: 'file_has_line', path: '/lib/systemd/system/tarif.service', line: 'Restart=no', expected: true } },
  ],
  walkthrough: [
    'systemctl status tarif', 'journalctl -u tarif', 'systemctl cat tarif', 'cat /root/dossier-exploitation.md',
    "echo -e '[Service]\\nMemoryMax=1200M\\nLimitNOFILE=8192\\nRestart=on-failure' > /etc/systemd/system/tarif.service.d/90-exploitation.conf",
    'systemctl daemon-reload', 'systemctl restart tarif', 'systemctl show tarif -p MemoryMax,LimitNOFILE,Restart,NoNewPrivileges,ProtectSystem',
  ],
};

const cle = (id, comment) => `ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAI${id} ${comment}`;
const bastion = {
  slug: 'linux-bastion-ssh-verrouillage',
  title: 'Bastion SSH : verrouiller sans s’enfermer dehors',
  category: 'linux',
  difficulty: 'expert',
  ttlMinutes: 75,
  briefMd: `Un audit vient de rendre ses conclusions sur **bastion01**, seule porte d'entrée vers la production. Appliquez-les
**sans couper l'accès** de ceux qui en ont besoin : personne n'a de console de secours aujourd'hui.

**Exigences de l'audit**
- Aucune connexion par mot de passe, aucune connexion directe de root.
- Seuls les membres du groupe \`ops-ssh\` se connectent. **Claire** et **Karim** y sont, et le compte automatique \`sauvegarde\` doit continuer à se connecter.
- **Julien** a quitté l'entreprise : son compte ne doit plus permettre de se connecter.
- SSH n'est joignable que depuis le VPN d'administration, \`10.8.0.0/24\`.

Un premier durcissement a été tenté hier. L'auditeur affirme qu'il est sans effet.

${SIMULE}`,
  objectives: [
    'Vérifier la configuration SSH effective plutôt que le fichier que l’on vient d’écrire',
    'Contrôler que chaque personne autorisée garde un accès avant de fermer l’ancien',
    'Restreindre un pare-feu sans couper sa propre connexion',
  ],
  hints: [
    'sshd -T affiche la configuration réellement retenue. Elle ne correspond pas à /etc/ssh/sshd_config : pour chaque mot-clé, la première valeur lue l’emporte.',
    'La ligne Include, en tête du fichier, est lue avant le reste : regardez dans /etc/ssh/sshd_config.d/.',
    'Avant de fermer les mots de passe : qui se connecte encore ainsi, et pourquoi ? journalctl -u ssh parle des droits du fichier de clés de Karim. Vérifiez aussi les groupes avec id.',
    'chmod 600 sur le authorized_keys de Karim, usermod -aG ops-ssh sauvegarde, PasswordAuthentication no dans 50-cloud-init.conf, AllowGroups ops-ssh dans sshd_config, sshd -t, systemctl reload ssh. Puis autorisez le VPN dans ufw avant de retirer la règle ouverte à tous.',
  ],
  solutionMd: `**Pourquoi le premier durcissement était sans effet** : \`sshd_config\` commence par \`Include /etc/ssh/sshd_config.d/*.conf\`.
OpenSSH garde la **première** valeur lue pour chaque mot-clé : \`50-cloud-init.conf\`, qui autorise les mots de passe, bat le
\`PasswordAuthentication no\` écrit plus bas. \`sshd -T\` le montre immédiatement.

**Démarche**
1. État des lieux : \`sshd -T\`, \`journalctl -u ssh\`, \`cat /etc/group\`.
2. Garantir les accès **avant** de fermer : la clé de Karim est refusée parce que son \`authorized_keys\` est modifiable par le groupe
(\`chmod 600\`) ; \`sauvegarde\` n'est pas dans le groupe (\`usermod -aG ops-ssh sauvegarde\`).
3. Corriger le fichier inclus, passer \`PermitRootLogin\` à \`no\`, ajouter \`AllowGroups ops-ssh\` : Julien, hors du groupe, n'entre plus.
4. \`sshd -t\` **toujours** avant de recharger : une faute de frappe sur un bastion peut coûter un déplacement.
5. \`systemctl reload ssh\`, puis le pare-feu : autoriser le VPN **d'abord**, retirer la règle ouverte ensuite.

**À retenir** : ne fermez jamais votre session de travail avant d'en avoir ouvert une seconde avec la nouvelle configuration.
Il reste à supprimer le compte de Julien selon la procédure de départ, une fois ses fichiers récupérés.`,
  machine: {
    hostname: 'bastion01', cwd: '/root', clock: '2026-12-08T10:00:00.000Z', nextPid: 5200,
    dirs: [...DIRS, '/etc/ssh/sshd_config.d', '/root/.ssh', ...['claire', 'karim', 'julien', 'sauvegarde', 'atelier'].flatMap((u) => [`/home/${u}`, `/home/${u}/.ssh`])],
    files: {
      '/etc/ssh/sshd_config': file('Include /etc/ssh/sshd_config.d/*.conf\n\nPort 22\n# Durcissement du 07/12\nPasswordAuthentication no\nKbdInteractiveAuthentication no\nPermitRootLogin prohibit-password\nUsePAM yes\nX11Forwarding no\nSubsystem sftp /usr/lib/openssh/sftp-server\n'),
      '/etc/ssh/sshd_config.d/50-cloud-init.conf': file('PasswordAuthentication yes\n'),
      '/etc/passwd': file('root:x:0:0:root:/root:/bin/bash\nsshd:x:105:65534::/run/sshd:/usr/sbin/nologin\nclaire:x:1001:1001:Claire:/home/claire:/bin/bash\nkarim:x:1002:1002:Karim:/home/karim:/bin/bash\njulien:x:1003:1003:Julien:/home/julien:/bin/bash\nsauvegarde:x:1004:1004:Compte automatique:/home/sauvegarde:/bin/sh\natelier:x:1005:1005:Compte partagé:/home/atelier:/bin/bash\n'),
      '/etc/shadow': file('root:$y$j9T$r00t:20400:0:99999:7:::\nclaire:$y$j9T$cl41r3:20400:0:99999:7:::\nkarim:$y$j9T$k4r1m:20400:0:99999:7:::\njulien:$y$j9T$jul13n:20100:0:99999:7:::\nsauvegarde:!:20300:0:99999:7:::\natelier:$y$j9T$4t3l13r:20050:0:99999:7:::\n', { mode: '640', group: 'shadow' }),
      '/etc/group': file('root:x:0:\nshadow:x:42:\nops-ssh:x:1100:claire,karim\nclaire:x:1001:\nkarim:x:1002:\njulien:x:1003:\nsauvegarde:x:1004:\natelier:x:1005:\n'),
      '/root/.ssh/authorized_keys': file(`${cle('Root9f2kQ', 'root@ancien-poste')}\n`, { mode: '600' }),
      '/home/claire/.ssh/authorized_keys': file(`${cle('Clai7dLm2', 'claire@portable')}\n`, { mode: '600', owner: 'claire', group: 'claire' }),
      '/home/karim/.ssh/authorized_keys': file(`${cle('Kari4xWv8', 'karim@portable')}\n`, { mode: '664', owner: 'karim', group: 'karim' }),
      '/home/julien/.ssh/authorized_keys': file(`${cle('Juli1sTz6', 'julien@maison')}\n`, { mode: '600', owner: 'julien', group: 'julien' }),
      '/home/sauvegarde/.ssh/authorized_keys': file(`${cle('Sauv3bNc5', 'sauvegarde@coffre01')}\n`, { mode: '600', owner: 'sauvegarde', group: 'sauvegarde' }),
      '/home/atelier/.ssh/authorized_keys': file(`${cle('At3l6pYr1', 'atelier@poste-commun')}\n`, { mode: '600', owner: 'atelier', group: 'atelier' }),
      '/var/log/auth.log': file('Dec  8 08:02:11 bastion01 sshd[4410]: Accepted publickey for claire from 10.8.0.11 port 50122 ssh2\nDec  8 08:15:40 bastion01 sshd[4433]: Authentication refused: bad ownership or modes for file /home/karim/.ssh/authorized_keys\nDec  8 08:15:46 bastion01 sshd[4433]: Accepted password for karim from 10.8.0.12 port 50980 ssh2\nDec  8 09:00:01 bastion01 sshd[4502]: Accepted publickey for sauvegarde from 10.8.0.30 port 41200 ssh2\nDec  8 09:31:27 bastion01 sshd[4533]: Failed password for root from 203.0.113.9 port 33211 ssh2\n', { mode: '640', group: 'adm' }),
    },
    mounts: [{ target: '/', device: '/dev/sda1', sizeBytes: 20 * G, baseUsedBytes: 4 * G }],
    firewall: { active: true, defaultIncoming: 'deny', rules: [{ action: 'allow', port: 22 }] },
    services: {
      ssh: {
        ...ssh('bastion01'),
        journal: [
          jour('bastion01', '05:58:04', 'systemd[1]: Started ssh.service - OpenBSD Secure Shell server.'),
          jour('bastion01', '08:15:40', 'sshd[4433]: Authentication refused: bad ownership or modes for file /home/karim/.ssh/authorized_keys'),
          jour('bastion01', '08:15:46', 'sshd[4433]: Accepted password for karim from 10.8.0.12 port 50980 ssh2'),
          jour('bastion01', '09:00:01', 'sshd[4502]: Accepted publickey for sauvegarde from 10.8.0.30 port 41200 ssh2'),
          jour('bastion01', '09:31:27', 'sshd[4533]: Failed password for root from 203.0.113.9 port 33211 ssh2'),
        ],
      },
    },
  },
  validators: [
    { description: 'Le service SSH est démarré', check: { kind: 'service_active', service: 'ssh' } },
    { description: 'Personne ne se connecte par mot de passe', check: { kind: 'ssh_login', user: 'claire', method: 'password', expected: false } },
    { description: 'root ne peut plus se connecter directement', check: { kind: 'ssh_login', user: 'root', method: 'any', expected: false } },
    { description: 'Claire se connecte avec sa clé', check: { kind: 'ssh_login', user: 'claire', method: 'publickey', expected: true } },
    { description: 'Karim se connecte avec sa clé', check: { kind: 'ssh_login', user: 'karim', method: 'publickey', expected: true } },
    { description: 'La sauvegarde automatique se connecte avec sa clé', check: { kind: 'ssh_login', user: 'sauvegarde', method: 'publickey', expected: true } },
    { description: 'Julien ne peut plus se connecter', check: { kind: 'ssh_login', user: 'julien', method: 'any', expected: false } },
    { description: 'Un compte hors du groupe ops-ssh ne peut pas se connecter', check: { kind: 'ssh_login', user: 'atelier', method: 'any', expected: false } },
    { description: 'SSH est joignable depuis le VPN d’administration', check: { kind: 'firewall_allows', from: '10.8.0.12', port: 22, expected: true } },
    { description: 'SSH n’est pas joignable depuis Internet', check: { kind: 'firewall_allows', from: '203.0.113.9', port: 22, expected: false } },
  ],
  walkthrough: [
    'sshd -T', 'grep -r PasswordAuthentication /etc/ssh', 'journalctl -u ssh', 'cat /etc/group', 'id sauvegarde', 'ls -l /home/karim/.ssh/authorized_keys',
    'chmod 600 /home/karim/.ssh/authorized_keys', 'usermod -aG ops-ssh sauvegarde',
    "sed -i 's/PasswordAuthentication yes/PasswordAuthentication no/' /etc/ssh/sshd_config.d/50-cloud-init.conf",
    "sed -i 's/PermitRootLogin prohibit-password/PermitRootLogin no/' /etc/ssh/sshd_config", "echo 'AllowGroups ops-ssh' >> /etc/ssh/sshd_config",
    'sshd -t', 'systemctl reload ssh', 'ufw allow from 10.8.0.0/24 to any port 22', 'ufw delete allow 22', 'ufw status',
  ],
};

// ============================================================ SYSMASTER-EXPERT ====

const portail = { status: 200, body: '<html><head><title>Portail interne</title></head><body>Portail interne : siège</body></html>' };
const interSites = {
  slug: 'sysmaster-liaison-inter-sites',
  title: 'Agence coupée du siège après un changement de VPN',
  category: 'network',
  difficulty: 'expert',
  ttlMinutes: 75,
  briefMd: `Cette nuit, la passerelle VPN de l'agence de Lyon a été remplacée. Depuis, le serveur **app-lyon01** ne joint plus
rien au siège : ni l'annuaire Active Directory, ni la base de l'ERP, ni le portail interne. Internet fonctionne.

Rétablissez tous les accès, de façon qu'ils **survivent à un redémarrage**. La note de changement est dans \`/root\`.

**Contraintes**
- Le trafic Internet continue de sortir par la box de l'agence, pas par le VPN.
- Les noms du siège sont servis par les contrôleurs de domaine : aucune adresse ne doit être figée sur le serveur.

${SIMULE}`,
  objectives: [
    'Isoler une panne couche par couche : route, résolution de noms, service',
    'Prévoir la route choisie quand plusieurs correspondent',
    'Distinguer une correction immédiate d’une correction durable',
  ],
  hints: [
    'Procédez par couches. ip route get 10.0.0.10 dit par où part le trafic vers le siège ; comparez avec la note de changement.',
    'Une fois la route générale corrigée, la base reste injoignable : ip route get 10.0.4.20. La route la plus précise l’emporte toujours.',
    'Côté noms : quel serveur répond (/etc/resolv.conf) et que dit /etc/hosts, lu avant le DNS ? Le DNS de la box ignore les noms du siège.',
    'Route 10.0.0.0/16 via 10.30.0.254, suppression de 10.0.4.0/24, serveurs DNS 10.0.0.10 et 10.0.0.11, retrait de la ligne bdd dans /etc/hosts. Reportez les routes dans /etc/network/interfaces.',
  ],
  solutionMd: `**Quatre causes superposées**, chacune masquant la suivante :
1. la route vers le siège passe encore par l'ancienne passerelle \`10.30.0.253\` ;
2. une route plus précise, \`10.0.4.0/24\`, vestige d'une migration, envoie le réseau des bases vers la box : elle bat la route générale ;
3. le serveur interroge le DNS de la box, qui ne connaît pas \`corp.exemple.fr\` ;
4. \`/etc/hosts\` fige l'ancienne adresse de la base, et il est lu **avant** le DNS.

**Démarche** : \`ip route get\` et \`traceroute\` vers une adresse du siège → \`ip route replace 10.0.0.0/16 via 10.30.0.254\` ;
\`ip route get 10.0.4.20\` → \`ip route del 10.0.4.0/24\` ; \`dig @10.0.0.10 bdd.corp.exemple.fr\` avant de changer \`/etc/resolv.conf\` ;
retrait de la ligne dans \`/etc/hosts\` ; enfin, report des routes dans \`/etc/network/interfaces\`.

**Les fausses bonnes solutions**
- Envoyer la route par défaut dans le VPN : Internet tombe, et tout le trafic de l'agence traverserait le siège.
- Mettre la nouvelle adresse de la base dans \`/etc/hosts\` : la même panne reviendra à la prochaine migration.
- S'arrêter à \`ip route\` : tout est perdu au redémarrage.

**À retenir** : le DNS d'un domaine Active Directory se demande aux contrôleurs de domaine. Un DNS public ou de box suffit à casser les ouvertures de session.`,
  machine: {
    hostname: 'app-lyon01', cwd: '/root', clock: '2026-12-08T08:00:00.000Z', nextPid: 1900,
    dirs: [...DIRS, '/etc/network'],
    files: {
      '/etc/hosts': file("127.0.0.1\tlocalhost\n127.0.1.1\tapp-lyon01\n# Contournement du 12/03, à retirer après la migration des bases\n10.0.0.50\tbdd.corp.exemple.fr\n"),
      '/etc/resolv.conf': file('nameserver 10.30.0.1\n'),
      '/etc/network/interfaces': file('auto eth0\niface eth0 inet static\n    address 10.30.0.15/24\n    gateway 10.30.0.1\n    up ip route add 10.0.0.0/16 via 10.30.0.253\n    up ip route add 10.0.4.0/24 via 10.30.0.1\n'),
      '/root/changement-0712.txt': file("Changement du 07/12 — agence de Lyon (équipe réseau)\n- Nouvelle passerelle VPN : 10.30.0.254. L'ancienne (10.30.0.253) est arrêtée.\n- Réseaux du siège joignables par le VPN : 10.0.0.0/16, dont les bases en 10.0.4.0/24 depuis mars.\n- DNS : les contrôleurs de domaine ad01 (10.0.0.10) et ad02 (10.0.0.11). Ils résolvent aussi les noms d'Internet.\n- Internet : inchangé, par la box 10.30.0.1.\n"),
      '/var/log/syslog': file('Dec  8 06:00:12 app-lyon01 erp-sync[880]: bdd.corp.exemple.fr: connection timed out\n'),
    },
    mounts: [{ target: '/', device: '/dev/sda1', sizeBytes: 20 * G, baseUsedBytes: 5 * G }],
    services: { ssh: ssh('app-lyon01') },
    network: {
      interfaces: [{ name: 'eth0', address: '10.30.0.15/24', up: true, mac: '52:54:00:7c:20:15' }],
      routes: [
        { destination: 'default', via: '10.30.0.1', dev: 'eth0' },
        { destination: '10.0.0.0/16', via: '10.30.0.253', dev: 'eth0' },
        { destination: '10.0.4.0/24', via: '10.30.0.1', dev: 'eth0' },
      ],
      hosts: {
        '10.30.0.1': { label: 'box Internet', respondsToPing: true, dns: { 'deb.debian.org': '151.101.2.132' }, forwards: ['151.101.0.0/16'] },
        '10.30.0.254': { label: 'passerelle VPN', respondsToPing: true, forwards: ['10.0.0.0/16'] },
        '10.0.0.10': { label: 'ad01', respondsToPing: true, dns: { 'ad01.corp.exemple.fr': '10.0.0.10', 'ad02.corp.exemple.fr': '10.0.0.11', 'bdd.corp.exemple.fr': '10.0.4.20', 'portail.corp.exemple.fr': '10.0.0.80', 'deb.debian.org': '151.101.2.132' } },
        '10.0.0.11': { label: 'ad02', respondsToPing: true, dns: { 'ad01.corp.exemple.fr': '10.0.0.10', 'ad02.corp.exemple.fr': '10.0.0.11', 'bdd.corp.exemple.fr': '10.0.4.20', 'portail.corp.exemple.fr': '10.0.0.80', 'deb.debian.org': '151.101.2.132' } },
        '10.0.0.80': { label: 'portail interne', respondsToPing: true, http: portail },
        '10.0.4.20': { label: 'base ERP', respondsToPing: true },
        '151.101.2.132': { label: 'deb.debian.org', respondsToPing: true, http: { status: 200, body: '<html><body>deb.debian.org</body></html>' } },
      },
    },
  },
  validators: [
    { description: 'L’annuaire Active Directory est joignable par son nom', check: { kind: 'host_reachable', target: 'ad01.corp.exemple.fr' } },
    { description: 'La base de l’ERP est joignable par son nom', check: { kind: 'host_reachable', target: 'bdd.corp.exemple.fr' } },
    { description: 'Le portail interne répond', check: { kind: 'http_ok', url: 'https://portail.corp.exemple.fr', contains: 'Portail interne' } },
    { description: 'Internet reste joignable', check: { kind: 'host_reachable', target: 'deb.debian.org' } },
    { description: 'Après un redémarrage, l’annuaire reste joignable', check: { kind: 'reachable_after_reboot', target: 'ad01.corp.exemple.fr' } },
    { description: 'Après un redémarrage, la base reste joignable', check: { kind: 'reachable_after_reboot', target: 'bdd.corp.exemple.fr' } },
    { description: 'Après un redémarrage, Internet reste joignable', check: { kind: 'reachable_after_reboot', target: 'deb.debian.org' } },
    { description: 'L’ancienne adresse de la base n’est plus figée', check: { kind: 'file_has_line', path: '/etc/hosts', line: '10.0.0.50 bdd.corp.exemple.fr', expected: false } },
    { description: 'La nouvelle adresse de la base n’est pas figée non plus', check: { kind: 'file_has_line', path: '/etc/hosts', line: '10.0.4.20 bdd.corp.exemple.fr', expected: false } },
  ],
  walkthrough: [
    'cat /root/changement-0712.txt', 'ip route', 'ip route get 10.0.0.10', 'ip route replace 10.0.0.0/16 via 10.30.0.254', 'ping -c 2 10.0.0.10',
    'ip route get 10.0.4.20', 'ip route del 10.0.4.0/24', 'dig @10.0.0.10 bdd.corp.exemple.fr',
    "echo -e 'nameserver 10.0.0.10\\nnameserver 10.0.0.11' > /etc/resolv.conf", "sed -i '/bdd.corp.exemple.fr/d' /etc/hosts",
    "sed -i 's/10.30.0.253/10.30.0.254/' /etc/network/interfaces", "sed -i '/10.0.4.0/d' /etc/network/interfaces",
    'cat /etc/network/interfaces', 'ping -c 2 bdd.corp.exemple.fr', 'curl https://portail.corp.exemple.fr', 'ping -c 2 deb.debian.org',
  ],
};

const MINEUR = '/usr/local/bin/kworkerd';
const CRON = '*/5 * * * * root systemctl enable --now kworkerd';
const CLE_PIRATE = cle('X9pQ2zRt', 'supervision@interne');
const CLE_EQUIPE = cle('Eq5mHc7Lw', 'exploitation@siege');
const compromission = {
  slug: 'sysmaster-serveur-compromis-preuves',
  title: 'Serveur compromis : contenir, préserver, assainir',
  category: 'linux',
  difficulty: 'expert',
  ttlMinutes: 90,
  briefMd: `Le processeur de **web07** est saturé depuis dimanche. La supervision y a vu un processus inconnu, et le site de
réservation est toujours en ligne. L'intrusion ne fait plus de doute.

Contenez l'attaque et retirez **tous** les moyens de revenir. Le site doit rester ouvert : la direction a refusé la coupure en
attendant la réinstallation, prévue ce soir.

**Contraintes de l'équipe juridique**
- Avant de les modifier ou de les supprimer, copiez dans \`/root/preuves\`, sous leur nom d'origine : le programme malveillant,
la tâche planifiée qui le relance et le fichier de clés modifié.
- Les journaux du système ne doivent pas être touchés.

${SIMULE}`,
  objectives: [
    'Préserver les preuves avant toute modification',
    'Retrouver chacun des moyens de persistance laissés par un attaquant',
    'Fermer la porte d’entrée initiale, et pas seulement arrêter le programme visible',
  ],
  hints: [
    'Commencez par le récit : /var/log/auth.log montre comment l’attaquant est entré et ce qu’il a fait dans l’heure qui suit.',
    'Cherchez les persistances une par une : service, tâche planifiée (find /etc/cron.d, fichiers cachés compris), compte d’UID 0 dans /etc/passwd, clé SSH de root.',
    'Une des clés de root n’est pas dans l’inventaire /root/inventaire-cles.txt, malgré son nom rassurant. Copiez les preuves avant de nettoyer.',
    'Preuves avec cp -a, puis : retirez la tâche planifiée, systemctl disable --now kworkerd, userdel sysupd, retirez la clé inconnue, interdisez les mots de passe SSH et rechargez ssh. Dans ufw, une interdiction doit passer AVANT les autorisations : ufw insert 1.',
  ],
  solutionMd: `**Le récit** (\`/var/log/auth.log\`) : mot de passe de \`webadmin\` trouvé par force brute depuis \`198.51.100.23\`, passage en root,
création du compte \`sysupd\`, ajout d'une clé SSH, installation d'un mineur de cryptomonnaie nommé \`kworkerd\` pour ressembler à un processus du noyau.

**Quatre persistances** : le service \`kworkerd\`, la tâche cachée \`/etc/cron.d/.maj-systeme\` qui le relance toutes les cinq minutes,
le compte \`sysupd\` d'**UID 0** (un second root), et une clé dans \`/root/.ssh/authorized_keys\` que l'inventaire ne connaît pas.

**L'ordre compte**
1. **Préserver** : \`cp -a\` des trois éléments vers \`/root/preuves\`, puis \`sha256sum\` pour figer leur empreinte.
2. **Contenir** : \`ufw insert 1 deny from 198.51.100.23\`. Ajoutée en fin de liste, la règle serait sans effet : la première qui correspond gagne.
3. **Assainir** : la tâche planifiée d'abord (sinon elle relance le service), puis le service, le compte et la clé.
4. **Fermer la porte d'entrée** : \`PasswordAuthentication no\`, contrôle avec \`sshd -t\`, rechargement.

**Les fausses bonnes solutions**
- Supprimer le programme tout de suite : la preuve est perdue, et la tâche planifiée est toujours là.
- Tout nettoyer sans traiter le mot de passe : l'attaquant revient par la même porte.

**À retenir** : un serveur dont root a été compromis n'est plus digne de confiance. L'assainissement permet de tenir jusqu'à la
**réinstallation**, il ne la remplace pas. Il reste à renouveler tous les secrets que la machine a connus.`,
  machine: {
    hostname: 'web07', cwd: '/root', clock: '2026-12-08T09:00:00.000Z', nextPid: 7100,
    dirs: [...DIRS, '/etc/nginx', '/root/.ssh', '/root/preuves', '/home/webadmin', '/home/webadmin/.ssh', '/var/log/nginx'],
    files: {
      '/etc/nginx/nginx.conf': file('events {}\nhttp { include /etc/nginx/sites-enabled/*; }\n'),
      '/etc/ssh/sshd_config': file('Port 22\nPermitRootLogin prohibit-password\nPasswordAuthentication yes\nKbdInteractiveAuthentication no\nUsePAM yes\n'),
      '/etc/passwd': file('root:x:0:0:root:/root:/bin/bash\nwww-data:x:33:33:www-data:/var/www:/usr/sbin/nologin\nwebadmin:x:1001:1001:Administration du site:/home/webadmin:/bin/bash\nsysupd:x:0:0::/root:/bin/bash\n'),
      '/etc/shadow': file('root:!:20300:0:99999:7:::\nwebadmin:$y$j9T$w3b4dm1n:20300:0:99999:7:::\nsysupd:$y$j9T$sy5upd:20428:0:99999:7:::\n', { mode: '640', group: 'shadow' }),
      '/etc/group': file('root:x:0:\nshadow:x:42:\nwww-data:x:33:\nwebadmin:x:1001:\n'),
      '/etc/cron.d/sauvegarde': file('10 2 * * * root /usr/local/bin/sauvegarde-site\n'),
      '/etc/cron.d/.maj-systeme': file(`# system update helper\n${CRON}\n`),
      '/etc/systemd/system/kworkerd.service': file(`[Unit]\nDescription=Kernel worker daemon\n\n[Service]\nExecStart=${MINEUR} -o stratum+tcp://198.51.100.23:3333\nRestart=always\n\n[Install]\nWantedBy=multi-user.target\n`),
      [MINEUR]: file('ELF 64-bit LSB executable (extrait) xmrig stratum+tcp://198.51.100.23:3333\n', { mode: '755' }),
      '/usr/local/bin/sauvegarde-site': file('#!/bin/sh\ntar czf /var/backups/site.tgz /var/www\n', { mode: '755' }),
      '/root/.ssh/authorized_keys': file(`${CLE_EQUIPE}\n${CLE_PIRATE}\n`, { mode: '600' }),
      '/root/inventaire-cles.txt': file(`Clés SSH autorisées pour root — inventaire du 01/12\n${CLE_EQUIPE}\n(aucune autre)\n`),
      '/home/webadmin/.ssh/authorized_keys': file(`${cle('Wadm8eKj3', 'webadmin@agence')}\n`, { mode: '600', owner: 'webadmin', group: 'webadmin' }),
      '/var/log/auth.log': file(`Dec  6 23:41:07 web07 sshd[6120]: Failed password for webadmin from 198.51.100.23 port 40122 ssh2\nDec  6 23:41:09 web07 sshd[6120]: Failed password for webadmin from 198.51.100.23 port 40122 ssh2\nDec  6 23:52:30 web07 sshd[6388]: Accepted password for webadmin from 198.51.100.23 port 41877 ssh2\nDec  6 23:54:02 web07 sudo: webadmin : TTY=pts/0 ; USER=root ; COMMAND=/bin/bash\nDec  6 23:55:18 web07 useradd[6431]: new user: name=sysupd, UID=0, GID=0, home=/root, shell=/bin/bash\nDec  6 23:57:44 web07 sshd[6450]: Accepted publickey for root from 198.51.100.23 port 41990 ssh2\nDec  7 00:01:12 web07 systemd[1]: Started kworkerd.service - Kernel worker daemon.\n`, { mode: '640', group: 'adm' }),
      '/var/log/nginx/access.log': file('192.0.2.10 - - [08/Dec/2026:08:59:58 +0000] "GET / HTTP/1.1" 200 5120\n'),
    },
    mounts: [{ target: '/', device: '/dev/sda1', sizeBytes: 40 * G, baseUsedBytes: 11 * G }],
    firewall: { active: true, defaultIncoming: 'deny', rules: [{ action: 'allow', port: 22 }, { action: 'allow', port: 80 }, { action: 'allow', port: 443 }] },
    services: {
      nginx: {
        description: 'A high performance web server and a reverse proxy server', active: 'active', enabled: true, process: 'nginx', pid: 811, ports: [80, 443],
        needsFiles: ['/etc/nginx/nginx.conf'], http: { status: 200, body: '<html><body><h1>Réservations ouvertes</h1></body></html>' },
        journal: [jour('web07', '05:58:05', 'systemd[1]: Started nginx.service - A high performance web server and a reverse proxy server.')],
      },
      kworkerd: {
        description: 'Kernel worker daemon', active: 'active', enabled: true, process: 'kworkerd', pid: 6502, ports: [], needsFiles: [MINEUR],
        journal: ['déc. 07 00:01:12 web07 systemd[1]: Started kworkerd.service - Kernel worker daemon.', 'déc. 07 00:01:13 web07 kworkerd[6502]: new job from 198.51.100.23:3333'],
      },
      ssh: ssh('web07'),
    },
  },
  validators: [
    { description: 'Preuve conservée : le programme malveillant', check: { kind: 'file_has_line', path: '/root/preuves/kworkerd', line: 'ELF 64-bit LSB executable (extrait) xmrig stratum+tcp://198.51.100.23:3333', expected: true } },
    { description: 'Preuve conservée : la tâche planifiée', check: { kind: 'file_has_line', path: '/root/preuves/.maj-systeme', line: CRON, expected: true } },
    { description: 'Preuve conservée : le fichier de clés tel que l’attaquant l’a laissé', check: { kind: 'file_has_line', path: '/root/preuves/authorized_keys', line: CLE_PIRATE, expected: true } },
    { description: 'Le journal d’authentification est intact', check: { kind: 'file_has_line', path: '/var/log/auth.log', line: 'Dec 6 23:52:30 web07 sshd[6388]: Accepted password for webadmin from 198.51.100.23 port 41877 ssh2', expected: true } },
    { description: 'Le programme malveillant est arrêté', check: { kind: 'service_active', service: 'kworkerd', expected: false } },
    { description: 'Il ne redémarrera pas avec la machine', check: { kind: 'service_enabled', service: 'kworkerd', expected: false } },
    { description: 'Plus aucune tâche planifiée ne le relance', check: { kind: 'file_has_line', path: '/etc/cron.d/.maj-systeme', line: CRON, expected: false } },
    { description: 'Un seul compte a les droits de root', check: { kind: 'file_has_line', path: '/etc/passwd', line: 'sysupd:x:0:0::/root:/bin/bash', expected: false } },
    { description: 'La clé de l’attaquant n’ouvre plus root', check: { kind: 'file_has_line', path: '/root/.ssh/authorized_keys', line: CLE_PIRATE, expected: false } },
    { description: 'La clé de l’équipe d’exploitation fonctionne toujours', check: { kind: 'file_has_line', path: '/root/.ssh/authorized_keys', line: CLE_EQUIPE, expected: true } },
    { description: 'La porte d’entrée initiale est fermée', check: { kind: 'ssh_login', user: 'webadmin', method: 'password', expected: false } },
    { description: 'L’adresse de l’attaquant est bloquée', check: { kind: 'firewall_allows', from: '198.51.100.23', port: 443, expected: false } },
    { description: 'Le site reste ouvert au public', check: { kind: 'firewall_allows', from: '192.0.2.10', port: 443, expected: true } },
    { description: 'Le serveur web fonctionne', check: { kind: 'service_active', service: 'nginx' } },
  ],
  walkthrough: [
    'cat /var/log/auth.log', 'ps', 'systemctl cat kworkerd', 'find /etc/cron.d -type f', 'cat /etc/cron.d/.maj-systeme', 'cat /etc/passwd',
    'cat /root/.ssh/authorized_keys', 'cat /root/inventaire-cles.txt', `cp -a ${MINEUR} /etc/cron.d/.maj-systeme /root/.ssh/authorized_keys /root/preuves`,
    'sha256sum /root/preuves/kworkerd /root/preuves/.maj-systeme /root/preuves/authorized_keys', 'ufw insert 1 deny from 198.51.100.23',
    'rm /etc/cron.d/.maj-systeme', 'systemctl disable --now kworkerd', 'userdel sysupd', "sed -i '/supervision@interne/d' /root/.ssh/authorized_keys",
    "sed -i 's/PasswordAuthentication yes/PasswordAuthentication no/' /etc/ssh/sshd_config", 'sshd -t', 'systemctl reload ssh', 'curl http://localhost',
  ],
};

export default [espaceFantome, lvm, systemd, bastion, interSites, compromission];
