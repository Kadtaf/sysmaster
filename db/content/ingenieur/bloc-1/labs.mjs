// Labs d'entraînement du bloc 1. Ils préparent aux labs d'examen (db/content/labs-expert.mjs) sans en
// reprendre la situation ni dévoiler la solution. Les vérifications décrivent un résultat.
import { DIRS, G, M, SIMULE, file, jour, ssh } from '../lab-outils.mjs';

const J = 'déc. 29';

// ------------------------------------------------------------------ Méthode USE ----
const bride = { kind: 'unit_setting', service: 'indexeur', key: 'IOWeight', max: '50' };
const uniteIndexeur = '[Unit]\nDescription=Indexation du catalogue\n\n[Service]\nUser=indexeur\nExecStart=/usr/local/bin/indexeur --continu\nCPUWeight=100\nIOWeight=1000\nRestart=on-failure\n\n[Install]\nWantedBy=multi-user.target\n';

const lenteur = {
  slug: 'ing-linux-lenteur-methode-use',
  title: 'Le site rame depuis ce matin',
  category: 'linux',
  difficulty: 'advanced',
  ttlMinutes: 60,
  briefMd: `Depuis ce matin, les pages de la boutique hébergée sur **boutique01** mettent 6 secondes à s'afficher, au lieu
d'une demi-seconde. Le responsable veut commander un serveur avec deux fois plus de processeurs.

Trouvez la ressource qui limite, le programme qui la monopolise, et rendez le site fluide.

**Contraintes**
- L'indexation du catalogue doit **continuer de tourner** : sans elle, les nouveaux produits sont invisibles.
- Elle doit pouvoir utiliser toute la machine quand personne d'autre n'en a besoin : pas de plafond fixe.
- Votre correction doit survivre à un redémarrage et à une mise à jour du paquet.

Mesures disponibles : \`uptime\`, \`vmstat\`, \`mpstat\`, \`free\`, \`iostat\`, \`pidstat\`, \`top\`, \`dmesg\`.

${SIMULE}`,
  objectives: [
    'Dérouler la méthode USE pour désigner la ressource saturée',
    'Relier une ressource saturée au service responsable',
    'Faire cohabiter deux services avec un poids plutôt qu’un plafond',
  ],
  hints: [
    'Une charge élevée ne désigne pas le processeur. Dans vmstat, comparez les colonnes r, b, id et wa.',
    'iostat donne la ressource, pidstat le programme. Regardez ensuite l’unité de ce programme avec systemctl cat.',
    'Un poids (IOWeight) partage le disque seulement quand il y a concurrence. L’unité actuelle lui donne dix fois la valeur par défaut, qui est 100.',
    'Créez /etc/systemd/system/indexeur.service.d/90-partage.conf avec [Service] et IOWeight=20, puis systemctl daemon-reload et systemctl restart indexeur. Mesurez de nouveau.',
  ],
  solutionMd: `**Cause** : le disque est saturé, pas le processeur. \`vmstat\` montre 1 à 2 tâches prêtes (\`r\`) pour 4 cœurs, mais une douzaine
bloquées (\`b\`) et 60 % d'attente (\`wa\`). \`iostat\` : 48 ms de latence et 14 opérations en attente. \`pidstat\` désigne \`indexeur\`,
déployé la veille au soir avec \`IOWeight=1000\`, dix fois le poids par défaut.

**Démarche** : \`mkdir -p /etc/systemd/system/indexeur.service.d\`, puis une surcharge avec \`IOWeight=20\`, \`systemctl daemon-reload\`,
\`systemctl restart indexeur\`, et surtout **les mêmes mesures qu'au départ** : la latence revient à 3 ms.

**Les fausses bonnes solutions**
- Acheter des processeurs : le processeur est libre ou en attente à plus de 85 %.
- Arrêter l'indexation : le site va vite, et les nouveaux produits disparaissent.
- Baisser \`CPUWeight\` : ce n'est pas la ressource disputée.
- Modifier \`/lib/systemd/system/indexeur.service\` : la prochaine mise à jour efface la correction.

**Pour que ça ne revienne pas** : mesurer l'effet de tout nouveau traitement de fond avant de le mettre en service, et suivre
la latence du disque, pas seulement son taux d'occupation.

**Sur une vraie machine** : \`IOWeight\` n'agit que si l'ordonnanceur du disque le permet (\`bfq\`, ou \`io.cost\` configuré).
Vérifiez avec \`cat /sys/block/sda/queue/scheduler\`.`,
  machine: {
    hostname: 'boutique01', cwd: '/root', clock: '2026-12-29T09:20:00.000Z', nextPid: 6100,
    dirs: [...DIRS, '/etc/nginx', '/srv/boutique', '/var/lib/indexeur'],
    files: {
      '/lib/systemd/system/indexeur.service': file(uniteIndexeur),
      '/lib/systemd/system/nginx.service': file('[Unit]\nDescription=Serveur web de la boutique\n\n[Service]\nExecStart=/usr/sbin/nginx -g "daemon off;"\n\n[Install]\nWantedBy=multi-user.target\n'),
      '/etc/nginx/nginx.conf': file('user www-data;\nworker_processes auto;\nhttp { server { listen 80; root /srv/boutique; } }\n'),
      '/srv/boutique/index.html': file('<html><title>Boutique</title></html>\n'),
      '/root/changements.txt': file('28/12 18:40  Installation du paquet indexeur 2.1 (équipe catalogue)\n22/12 10:05  Mise à jour de sécurité d’openssl\n'),
      '/var/log/syslog': file('Dec 28 18:40:12 boutique01 systemd[1]: Started indexeur.service - Indexation du catalogue.\n'),
    },
    mounts: [{ target: '/', device: '/dev/sda1', sizeBytes: 80 * G, baseUsedBytes: 31 * G }],
    services: {
      nginx: {
        description: 'Serveur web de la boutique', active: 'active', enabled: true, process: 'nginx', pid: 911, ports: [80], needsFiles: ['/etc/nginx/nginx.conf'],
        journal: [jour(J, 'boutique01', '05:58:06', 'systemd[1]: Started nginx.service - Serveur web de la boutique.')],
        http: { status: 200, body: '<html><title>Boutique</title></html>' },
      },
      indexeur: {
        description: 'Indexation du catalogue', active: 'active', enabled: true, process: 'indexeur', user: 'indexeur', pid: 2840, ports: [],
        journal: [
          jour('déc. 28', 'boutique01', '18:40:12', 'systemd[1]: Started indexeur.service - Indexation du catalogue.'),
          jour(J, 'boutique01', '07:30:00', 'indexeur[2840]: reconstruction complète de l’index : 4,2 millions de fiches'),
        ],
      },
      ssh: ssh('boutique01', J),
    },
    observations: [
      { command: 'uptime', when: bride, output: ' 09:31:02 up 12 days,  3:32,  1 user,  load average: 1.42, 6.90, 10.61' },
      { command: 'uptime', output: ' 09:20:01 up 12 days,  3:21,  1 user,  load average: 13.72, 13.05, 11.88' },
      { command: 'vmstat', when: bride, output: 'procs -----------memory---------- ---swap-- -----io---- -system-- -------cpu-------\n r  b   swpd   free   buff  cache   si   so    bi    bo   in   cs us sy id wa st\n 1  1      0 612340 180220 5120400    0    0  9100  2400 2100 3900 11  3 80  6  0\n 2  0      0 611980 180220 5120610    0    0  8800  2600 2050 3850 12  3 80  5  0' },
      { command: 'vmstat', output: 'procs -----------memory---------- ---swap-- -----io---- -system-- -------cpu-------\n r  b   swpd   free   buff  cache   si   so    bi    bo   in   cs us sy id wa st\n 1 12      0 604112 180220 5118204    0    0 38400  9200 3900 6100  8  5 27 60  0\n 2 11      0 603870 180220 5118420    0    0 37900  9600 3850 6050  7  5 26 62  0' },
      { command: 'mpstat', when: bride, output: 'CPU    %usr   %sys %iowait  %steal   %idle\nall   11.50   3.00    5.50    0.00   80.00\n  0   12.00   3.00    6.00    0.00   79.00\n  1   11.00   3.00    5.00    0.00   81.00\n  2   12.00   3.00    6.00    0.00   79.00\n  3   11.00   3.00    5.00    0.00   81.00' },
      { command: 'mpstat', output: 'CPU    %usr   %sys %iowait  %steal   %idle\nall    7.50   5.00   61.00    0.00   26.50\n  0    8.00   5.00   62.00    0.00   25.00\n  1    7.00   5.00   60.00    0.00   28.00\n  2    8.00   5.00   61.00    0.00   26.00\n  3    7.00   5.00   61.00    0.00   27.00' },
      { command: 'free', output: '               total        used        free      shared  buff/cache   available\nMem:           7.8Gi       2.1Gi       590Mi        42Mi       5.1Gi       5.4Gi\nSwap:          2.0Gi          0B       2.0Gi' },
      { command: 'iostat', when: bride, output: 'Device     r/s   rkB/s r_await rareq-sz     w/s   wkB/s w_await  aqu-sz  %util\nsda      62.00 8960.00    3.10   144.52   28.00 2500.00    2.40    0.26  21.00' },
      { command: 'iostat', output: 'Device     r/s   rkB/s r_await rareq-sz     w/s   wkB/s w_await  aqu-sz  %util\nsda     212.00 38150.00   48.20   179.95   82.00 9400.00   46.10   14.00 100.00' },
      { command: 'pidstat', when: bride, output: '  UID       PID   kB_rd/s   kB_wr/s iodelay  Command\n   33       913    240.00      0.00       1  nginx\n  998      6101   8700.00   2480.00      92  indexeur' },
      { command: 'pidstat', output: '  UID       PID   kB_rd/s   kB_wr/s iodelay  Command\n   33       913    310.00      0.00     487  nginx\n  998      2840  37820.00   9380.00     120  indexeur' },
      { command: 'top', when: bride, output: '%Cpu(s): 11.5 us,  3.0 sy,  0.0 ni, 80.0 id,  5.5 wa\n  PID USER      PR  NI    RES S  %CPU  %MEM COMMAND\n 6101 indexeur  20   0   410m S  14.2   5.1 indexeur\n  913 www-data  20   0    38m S   6.0   0.5 nginx' },
      { command: 'top', output: '%Cpu(s):  7.5 us,  5.0 sy,  0.0 ni, 26.5 id, 61.0 wa\n  PID USER      PR  NI    RES S  %CPU  %MEM COMMAND\n 2840 indexeur  20   0   412m D  21.4   5.2 indexeur\n  913 www-data  20   0    38m D   3.1   0.5 nginx' },
      { command: 'dmesg', output: '[1045210.112033] systemd-journald[402]: Time jumped backwards, rotating.' },
    ],
  },
  validators: [
    { description: 'Le site de la boutique répond', check: { kind: 'http_ok', url: 'http://localhost', contains: 'Boutique' } },
    { description: 'L’indexation du catalogue tourne toujours', check: { kind: 'service_active', service: 'indexeur' } },
    { description: 'L’indexation repartira au prochain démarrage', check: { kind: 'service_enabled', service: 'indexeur', expected: true } },
    { description: 'L’indexation cède la ressource disputée au site', check: { kind: 'unit_setting', service: 'indexeur', key: 'IOWeight', min: '1', max: '50' } },
    { description: 'L’unité livrée par le paquet n’a pas été modifiée', check: { kind: 'file_has_line', path: '/lib/systemd/system/indexeur.service', line: 'IOWeight=1000', expected: true } },
  ],
  walkthrough: [
    'uptime', 'vmstat 1 5', 'free -h', 'iostat -xz 1 3', 'pidstat -d 1 3', 'systemctl cat indexeur', 'mkdir -p /etc/systemd/system/indexeur.service.d',
    "echo -e '[Service]\\nIOWeight=20' > /etc/systemd/system/indexeur.service.d/90-partage.conf", 'systemctl daemon-reload', 'systemctl restart indexeur',
    'iostat -xz 1 3', 'vmstat 1 5', 'curl http://localhost',
  ],
};

// ------------------------------------------------------------ Mémoire : victime ou coupable ----
const oomKernel = '[Tue Dec 29 02:41:17 2026] python3 invoked oom-killer: gfp_mask=0x140cca(GFP_HIGHUSER_MOVABLE|__GFP_COMP), order=0, oom_score_adj=0\n[Tue Dec 29 02:41:17 2026] [  pid  ]   uid  total_vm      rss oom_score_adj name\n[Tue Dec 29 02:41:17 2026] [   1204]   113  2310144  1677721             0 postgres\n[Tue Dec 29 02:41:17 2026] [   3977]  1007  1730560  1572864             0 rapport\n[Tue Dec 29 02:41:17 2026] [    702]     0     3860     2110         -1000 sshd\n[Tue Dec 29 02:41:17 2026] oom-kill:constraint=CONSTRAINT_NONE,nodemask=(null),cpuset=/,mems_allowed=0,global_oom,task=postgres,pid=1204,uid=113\n[Tue Dec 29 02:41:17 2026] Out of memory: Killed process 1204 (postgres) total-vm:9240576kB, anon-rss:6710884kB';
const memoireBornee = { kind: 'unit_setting', service: 'rapport', key: 'MemoryMax', min: '800M', max: '4G' };

const memoire = {
  slug: 'ing-linux-memoire-voisin-bruyant',
  title: 'La base est tuée chaque nuit, mais ce n’est pas elle',
  category: 'linux',
  difficulty: 'advanced',
  ttlMinutes: 60,
  briefMd: `Pour la troisième nuit de suite, PostgreSQL a été arrêté par le noyau sur **erp02** (16 Go de mémoire). L'équipe
s'apprête à lui retirer de la mémoire.

Trouvez pourquoi la machine en manque, remettez la base en service, et protégez-la pour la nuit prochaine.

**Contraintes**
- La configuration de PostgreSQL ne change pas : elle a été validée par l'éditeur de l'ERP.
- Le service de rapports doit continuer de fonctionner. Son besoin réel est décrit dans \`/root\`.
- Votre protection doit survivre à un redémarrage et à une mise à jour du paquet.

Mesures disponibles : \`free\`, \`dmesg\`, \`top\`, \`vmstat\`, \`uptime\`.

${SIMULE}`,
  objectives: [
    'Lire une trace de l’OOM killer et distinguer la victime du coupable',
    'Dimensionner une limite de mémoire à partir d’un besoin mesuré',
    'Borner un service sans modifier l’unité du paquet',
  ],
  hints: [
    'dmesg liste tous les processus au moment du drame, pas seulement celui qui a été tué. La colonne rss est en pages de 4 Kio.',
    'PostgreSQL utilise ce qui était prévu. Un autre programme occupait presque autant : quel est son besoin normal, d’après /root ?',
    'Bornez le coupable, pas la victime : une surcharge avec MemoryMax. Trop bas, le rapport sera tué pendant son travail normal ; trop haut, la base n’est pas protégée.',
    'Dans /etc/systemd/system/rapport.service.d/90-memoire.conf : [Service], MemoryHigh=1200M, MemoryMax=1536M. Puis daemon-reload, restart rapport, start postgresql.',
  ],
  solutionMd: `**Cause** : \`rapport\` fuit. La trace du noyau le montre à 1 572 864 pages de 4 Kio, soit **6 Gio**, alors que son besoin
mesuré est de 700 Mo. PostgreSQL utilisait 6,4 Gio, conformément à sa configuration. À court de mémoire, le noyau a choisi le plus gros
processus : c'est une **victime**. \`CONSTRAINT_NONE\` confirme un manque de la machine entière, et non d'une limite de service.

**Démarche** : \`dmesg\` → les deux gros processus ; \`cat /root/mesures-rapport.md\` → le besoin réel ; une surcharge avec
\`MemoryHigh=1200M\` (freine et alerte) et \`MemoryMax=1536M\` (arrête la fuite dans le service) ; \`daemon-reload\` ;
\`restart rapport\`, qui libère aussi la mémoire fuitée ; \`start postgresql\`.

**Les fausses bonnes solutions**
- Réduire la mémoire de PostgreSQL : la fuite prendra la place libérée, un peu plus tard dans la nuit.
- Ajouter de la mémoire : même effet, plus cher.
- \`OOMScoreAdjust=-1000\` sur la base : le noyau tuera autre chose, et la machine peut se figer.
- Arrêter les rapports : la comptabilité en a besoin.

**Pour que ça ne revienne pas** : signaler la fuite à l'équipe qui développe \`rapport\`, avec votre mesure. La limite protège, elle ne répare pas.`,
  machine: {
    hostname: 'erp02', cwd: '/root', clock: '2026-12-29T06:15:00.000Z', nextPid: 5210,
    dirs: [...DIRS, '/etc/postgresql', '/var/lib/postgresql', '/var/lib/rapport'],
    files: {
      '/lib/systemd/system/rapport.service': file('[Unit]\nDescription=Rapports comptables\nAfter=postgresql.service\n\n[Service]\nUser=rapport\nExecStart=/usr/bin/python3 /usr/local/bin/rapport\nRestart=on-failure\n\n[Install]\nWantedBy=multi-user.target\n'),
      '/etc/postgresql/postgresql.conf': file('shared_buffers = 4GB\neffective_cache_size = 10GB\nwork_mem = 32MB\nmax_connections = 80\n', { owner: 'postgres', group: 'postgres', mode: '640' }),
      '/root/mesures-rapport.md': file('# Service rapport — mesures\n\n- Régime normal : 700 Mo au maximum, clôture mensuelle comprise (mesuré du 1er au 30/11).\n- Version 3.4 installée le 26/12.\n- Le serveur a 16 Go, dont 10 sont réservés à PostgreSQL et à son cache.\n'),
      '/var/log/syslog': file('Dec 26 17:02:45 erp02 systemd[1]: Started rapport.service - Rapports comptables.\nDec 27 03:55:10 erp02 kernel: Out of memory: Killed process 1188 (postgres)\nDec 28 03:12:48 erp02 kernel: Out of memory: Killed process 1197 (postgres)\nDec 29 02:41:17 erp02 kernel: Out of memory: Killed process 1204 (postgres)\n'),
    },
    mounts: [{ target: '/', device: '/dev/sda1', sizeBytes: 100 * G, baseUsedBytes: 44 * G }],
    services: {
      postgresql: {
        description: 'PostgreSQL RDBMS', active: 'failed', enabled: true, process: 'postgres', user: 'postgres', ports: [5432], needsFiles: ['/etc/postgresql/postgresql.conf'], result: 'oom-kill',
        journal: [
          jour(J, 'erp02', '02:41:17', 'systemd[1]: postgresql.service: A process of this unit has been killed by the OOM killer.'),
          jour(J, 'erp02', '02:41:18', "systemd[1]: postgresql.service: Failed with result 'oom-kill'."),
        ],
      },
      rapport: {
        description: 'Rapports comptables', active: 'active', enabled: true, process: 'rapport', user: 'rapport', pid: 3977, ports: [], needs: { memoryMb: 700 },
        journal: [
          jour('déc. 26', 'erp02', '17:02:45', 'systemd[1]: Started rapport.service - Rapports comptables.'),
          jour(J, 'erp02', '02:30:00', 'rapport[3977]: préparation des écritures du jour'),
        ],
      },
      ssh: ssh('erp02', J),
    },
    observations: [
      { command: 'dmesg', output: oomKernel },
      { command: 'free', when: memoireBornee, output: '               total        used        free      shared  buff/cache   available\nMem:            15Gi       1.4Gi        12Gi        20Mi       2.1Gi        14Gi\nSwap:             0B          0B          0B' },
      { command: 'free', output: '               total        used        free      shared  buff/cache   available\nMem:            15Gi       7.6Gi       5.9Gi        20Mi       2.0Gi       7.8Gi\nSwap:             0B          0B          0B' },
      { command: 'top', when: memoireBornee, output: 'MiB Mem :  15990.0 total,  12410.0 free,   1430.0 used,   2150.0 buff/cache\n  PID USER      PR  NI    RES S  %CPU  %MEM COMMAND\n 5211 rapport   20   0   312m S   0.7   2.0 rapport' },
      { command: 'top', output: 'MiB Mem :  15990.0 total,   6060.0 free,   7830.0 used,   2100.0 buff/cache\n  PID USER      PR  NI    RES S  %CPU  %MEM COMMAND\n 3977 rapport   20   0   6.6g S   1.3  42.1 rapport\n  702 root      20   0     8m S   0.0   0.1 sshd' },
      { command: 'vmstat', output: 'procs -----------memory---------- ---swap-- -----io---- -system-- -------cpu-------\n r  b   swpd   free   buff  cache   si   so    bi    bo   in   cs us sy id wa st\n 0  0      0 6205440  92000 2058000    0    0     4    12  310  540  1  0 99  0  0' },
      { command: 'uptime', output: ' 06:15:01 up 41 days,  8:03,  1 user,  load average: 0.08, 0.05, 0.01' },
    ],
  },
  validators: [
    { description: 'PostgreSQL est en service', check: { kind: 'service_active', service: 'postgresql' } },
    { description: 'Le service de rapports tourne', check: { kind: 'service_active', service: 'rapport' } },
    { description: 'La fuite ne peut plus emporter la machine, et le travail normal reste possible', check: { kind: 'unit_setting', service: 'rapport', key: 'MemoryMax', min: '800M', max: '4G' } },
    { description: 'La configuration de PostgreSQL est inchangée', check: { kind: 'file_has_line', path: '/etc/postgresql/postgresql.conf', line: 'shared_buffers = 4GB', expected: true } },
    { description: 'L’unité livrée par le paquet n’a pas été modifiée', check: { kind: 'file_has_line', path: '/lib/systemd/system/rapport.service', line: 'MemoryMax=1536M', expected: false } },
  ],
  walkthrough: [
    'systemctl status postgresql', 'dmesg', 'free -h', 'top', 'cat /root/mesures-rapport.md', 'systemctl cat rapport', 'mkdir -p /etc/systemd/system/rapport.service.d',
    "echo -e '[Service]\\nMemoryHigh=1200M\\nMemoryMax=1536M' > /etc/systemd/system/rapport.service.d/90-memoire.conf", 'systemctl daemon-reload', 'systemctl restart rapport',
    'systemctl start postgresql', 'systemctl show rapport -p MemoryHigh,MemoryMax', 'free -h',
  ],
};

// ------------------------------------------------------------------ LVM et ext4 ----
const lv = 40 * G;
const ext4 = {
  slug: 'ing-linux-lvm-agrandir-ext4',
  title: 'Agrandir le volume d’une base en service',
  category: 'linux',
  difficulty: 'intermediate',
  ttlMinutes: 45,
  briefMd: `La supervision de **bdd07** alerte : \`/var/lib/mysql\` est rempli à plus de 90 % et gagne environ 1 Go par jour. La base
est en service et le restera pendant votre intervention.

Agrandissez ce volume pour repasser **sous 60 %**.

**Contraintes**
- Gardez au moins 20 Gio libres dans le groupe de volumes : la sauvegarde nocturne y crée un instantané.
- Un autre volume, \`lv_journaux\`, partage ce groupe. Il n'a besoin de rien.
- Aucun arrêt de la base.

${SIMULE}`,
  objectives: [
    'Calculer un agrandissement avant de l’exécuter',
    'Agrandir un volume logique et son système de fichiers ext4 en service',
    'Préserver une réserve dans le groupe de volumes',
  ],
  hints: [
    'Commencez par lire : df -h, lvs, vgs. Combien de place reste-t-il dans le groupe, et combien pouvez-vous en prendre ?',
    'Occupation visée : 37 Go utilisés pour moins de 60 %, il faut un volume d’au moins 62 Go. Ajoutez une marge, sans entamer la réserve.',
    'Deux couches à agrandir : lvextend pour le volume, puis resize2fs pour ext4. L’option -r fait les deux.',
    'lvextend -r -L +30G /dev/vg_bdd/lv_mysql, puis vérifiez avec df -h et vgs.',
  ],
  solutionMd: `**Calcul** : environ 37 Go utilisés sur 40. Pour passer sous 60 %, il faut au moins 62 Go, donc ajouter plus de 22 Go.
Le groupe a 60 Gio libres, dont 20 à conserver : on peut ajouter jusqu'à 40. **+30G** donne 70 Go, soit 53 %, et laisse 30 Gio.

**Démarche** : \`df -h /var/lib/mysql\`, \`vgs\`, \`lvs\`, \`lvextend -r -L +30G /dev/vg_bdd/lv_mysql\`, puis \`df -h\` et \`vgs\`.

**Les fausses bonnes solutions**
- \`lvextend\` sans \`-r\` ni \`resize2fs\` : \`lvs\` annonce 70 Go, \`df\` toujours 40.
- \`-l +100%FREE\` : l'instantané de la nuit n'aura plus de place, et la sauvegarde échouera.
- \`-L 30G\`, sans le \`+\` : on demande une taille totale de 30 Go. \`lvextend\` refuse, \`lvresize\` aurait proposé de **réduire**.
- \`xfs_growfs\` : le système de fichiers est en ext4.

**À retenir** : à 1 Go par jour, vous avez gagné un mois. Notez la date de la prochaine échéance et cherchez **pourquoi** la base grossit.`,
  machine: {
    hostname: 'bdd07', cwd: '/root', clock: '2026-12-29T10:05:00.000Z', nextPid: 3300,
    dirs: [...DIRS, '/etc/mysql', '/var/lib/mysql', '/var/lib/mysql/erp', '/var/journaux'],
    files: {
      '/etc/mysql/my.cnf': file('[mysqld]\ndatadir = /var/lib/mysql\n'),
      '/var/lib/mysql/erp/commandes.ibd': { size: 33 * G, owner: 'mysql', group: 'mysql', mode: '660' },
      '/etc/fstab': file('/dev/mapper/vg_bdd-lv_mysql /var/lib/mysql ext4 defaults,noatime 0 2\n/dev/mapper/vg_bdd-lv_journaux /var/journaux ext4 defaults 0 2\n'),
    },
    mounts: [
      { target: '/', device: '/dev/sda1', sizeBytes: 30 * G, baseUsedBytes: 9 * G },
      { target: '/var/lib/mysql', device: '/dev/mapper/vg_bdd-lv_mysql', sizeBytes: lv, baseUsedBytes: 4 * G },
      { target: '/var/journaux', device: '/dev/mapper/vg_bdd-lv_journaux', sizeBytes: 20 * G, baseUsedBytes: 6 * G },
    ],
    storage: {
      disks: [
        { device: '/dev/sda', sizeBytes: 30 * G, signature: 'ext4', mount: '/' },
        { device: '/dev/sdb', sizeBytes: 120 * G + 4 * M, signature: 'LVM2_member' },
      ],
      physicalVolumes: { '/dev/sdb': 'vg_bdd' },
      logicalVolumes: [
        { name: 'lv_mysql', vg: 'vg_bdd', sizeBytes: lv, fs: 'ext4', mount: '/var/lib/mysql' },
        { name: 'lv_journaux', vg: 'vg_bdd', sizeBytes: 20 * G, fs: 'ext4', mount: '/var/journaux' },
      ],
    },
    services: {
      mariadb: {
        description: 'MariaDB database server', active: 'active', enabled: true, process: 'mariadbd', user: 'mysql', pid: 1310, ports: [3306],
        needsFiles: ['/etc/mysql/my.cnf'], writes: '/var/lib/mysql/ib_logfile0',
        journal: [jour(J, 'bdd07', '05:58:11', 'systemd[1]: Started mariadb.service - MariaDB database server.')],
      },
      ssh: ssh('bdd07', J),
    },
  },
  validators: [
    { description: 'La base est en service', check: { kind: 'service_active', service: 'mariadb' } },
    { description: 'Le volume de la base est sous 60 % d’occupation', check: { kind: 'disk_usage_below', mount: '/var/lib/mysql', percent: 60 } },
    { description: 'Au moins 20 Gio restent libres pour la sauvegarde', check: { kind: 'vg_free_at_least', vg: 'vg_bdd', gib: 20 } },
    { description: 'Les données de la base sont intactes', check: { kind: 'path_exists', path: '/var/lib/mysql/erp/commandes.ibd', expected: true } },
  ],
  walkthrough: ['df -h /var/lib/mysql', 'lsblk -f', 'lvs', 'vgs', 'lvextend -r -L +30G /dev/vg_bdd/lv_mysql', 'df -h /var/lib/mysql', 'vgs', 'systemctl is-active mariadb'],
};

// ------------------------------------------------------------------ SSH ----
const cle = (id, comment) => `ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAI${id} ${comment}\n`;
const durcirSsh = {
  slug: 'ing-linux-durcir-ssh',
  title: 'Fermer les mots de passe SSH',
  category: 'linux',
  difficulty: 'advanced',
  ttlMinutes: 45,
  briefMd: `Le serveur **web05** subit des milliers d'essais de mots de passe par jour. La direction demande de ne plus accepter que
les clés, dès aujourd'hui.

Deux personnes y travaillent : **Lina**, développeuse, et **Omar**, administrateur. Tous deux affirment « utiliser leur clé ».

**Attendu**
- Plus aucune connexion par mot de passe, et plus de connexion directe de root.
- Lina **et** Omar se connectent toujours.

${SIMULE}`,
  objectives: [
    'Vérifier comment chacun se connecte réellement avant de fermer un accès',
    'Corriger des droits qui rendent une clé inutilisable',
    'Contrôler la configuration effective, puis recharger sans couper les sessions',
  ],
  hints: [
    'Les gens décrivent ce qu’ils croient faire. Le journal, lui, dit « Accepted publickey » ou « Accepted password ».',
    'Une clé refusée côté serveur laisse une trace : bad ownership or modes. Regardez les droits du fichier désigné.',
    'Réparez d’abord l’accès de Lina. Modifiez ensuite sshd_config, vérifiez avec sshd -t et sshd -T, puis rechargez.',
    'chmod 600 /home/lina/.ssh/authorized_keys ; PasswordAuthentication no et PermitRootLogin no dans /etc/ssh/sshd_config ; sshd -t ; systemctl reload ssh.',
  ],
  solutionMd: `**Le piège** : Lina possède bien une clé, mais le serveur la refuse parce que son \`authorized_keys\` est modifiable par
d'autres. Son client passe alors au mot de passe, sans qu'elle le remarque. Fermer les mots de passe l'aurait exclue.

**Démarche**
1. \`journalctl -u ssh\` : \`Accepted password for lina\`, précédé de \`bad ownership or modes\`.
2. \`chmod 600 /home/lina/.ssh/authorized_keys\`.
3. \`PasswordAuthentication no\` et \`PermitRootLogin no\`.
4. \`sshd -t\`, \`systemctl reload ssh\`, \`sshd -T\`.

**Les fausses bonnes solutions**
- Croire les réponses orales : le journal est la seule preuve.
- Modifier le fichier sans recharger : rien ne change, et l'on ferme le ticket en confiance.
- Changer de port : moins de bruit, même faiblesse.

**En vrai** : gardez votre session ouverte, armez un retour arrière automatique, et demandez à Lina de se connecter **pendant**
que vous êtes encore là.`,
  machine: {
    hostname: 'web05', cwd: '/root', clock: '2026-12-29T14:00:00.000Z', nextPid: 7050,
    dirs: [...DIRS, '/root/.ssh', '/home/lina', '/home/lina/.ssh', '/home/omar', '/home/omar/.ssh'],
    files: {
      '/etc/ssh/sshd_config': file('Port 22\nPermitRootLogin yes\nPubkeyAuthentication yes\nPasswordAuthentication yes\nKbdInteractiveAuthentication no\nUsePAM yes\nX11Forwarding no\n'),
      '/etc/passwd': file('root:x:0:0:root:/root:/bin/bash\nsshd:x:105:65534::/run/sshd:/usr/sbin/nologin\nlina:x:1001:1001:Lina:/home/lina:/bin/bash\nomar:x:1002:1002:Omar:/home/omar:/bin/bash\n'),
      '/etc/shadow': file('root:$y$j9T$r00t:20400:0:99999:7:::\nlina:$y$j9T$l1n4:20400:0:99999:7:::\nomar:$y$j9T$0m4r:20400:0:99999:7:::\n', { mode: '640', group: 'shadow' }),
      '/etc/group': file('root:x:0:\nshadow:x:42:\nlina:x:1001:\nomar:x:1002:\n'),
      '/root/.ssh/authorized_keys': file(cle('Root5pLq1', 'root@installation'), { mode: '600' }),
      '/home/lina/.ssh/authorized_keys': file(cle('Lina8wXc3', 'lina@portable'), { mode: '666', owner: 'lina', group: 'lina' }),
      '/home/omar/.ssh/authorized_keys': file(cle('Omar2kRt7', 'omar@portable'), { mode: '600', owner: 'omar', group: 'omar' }),
    },
    mounts: [{ target: '/', device: '/dev/sda1', sizeBytes: 40 * G, baseUsedBytes: 12 * G }],
    services: {
      ssh: {
        ...ssh('web05', J),
        journal: [
          jour(J, 'web05', '05:58:04', 'systemd[1]: Started ssh.service - OpenBSD Secure Shell server.'),
          jour(J, 'web05', '08:11:32', 'sshd[6120]: Accepted publickey for omar from 10.4.0.8 port 51820 ssh2'),
          jour(J, 'web05', '09:02:15', 'sshd[6188]: Authentication refused: bad ownership or modes for file /home/lina/.ssh/authorized_keys'),
          jour(J, 'web05', '09:02:21', 'sshd[6188]: Accepted password for lina from 10.4.0.15 port 49211 ssh2'),
          jour(J, 'web05', '13:47:09', 'sshd[7012]: Failed password for root from 203.0.113.44 port 40122 ssh2'),
        ],
      },
    },
  },
  validators: [
    { description: 'Le service SSH est démarré', check: { kind: 'service_active', service: 'ssh' } },
    { description: 'Lina se connecte avec sa clé', check: { kind: 'ssh_login', user: 'lina', method: 'publickey', expected: true } },
    { description: 'Omar se connecte avec sa clé', check: { kind: 'ssh_login', user: 'omar', method: 'publickey', expected: true } },
    { description: 'Personne ne se connecte par mot de passe', check: { kind: 'ssh_login', user: 'lina', method: 'password', expected: false } },
    { description: 'root ne se connecte plus directement', check: { kind: 'ssh_login', user: 'root', method: 'any', expected: false } },
  ],
  walkthrough: [
    'journalctl -u ssh', 'ls -l /home/lina/.ssh/authorized_keys', 'chmod 600 /home/lina/.ssh/authorized_keys',
    "sed -i 's/PasswordAuthentication yes/PasswordAuthentication no/' /etc/ssh/sshd_config", "sed -i 's/PermitRootLogin yes/PermitRootLogin no/' /etc/ssh/sshd_config",
    'sshd -t', 'systemctl reload ssh', 'sshd -T',
  ],
};

export default [memoire, lenteur, ext4, durcirSsh];
