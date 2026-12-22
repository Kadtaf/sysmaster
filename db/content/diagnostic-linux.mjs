// Connaissances du moteur de déduction pour les serveurs Linux (seed 018, généré par
// infra/scripts/build-diagnostic-seed.mjs). Même forme qu'une cause du back-office
// (CauseContentSchema) : chaque règle P(symptôme | cause) est justifiée, car le moteur cite la
// justification à l'utilisateur ; le plan d'action commence toujours par une vérification sans danger.
// Les probabilités sont des estimations d'expert, à recalibrer avec les retours des utilisateurs.

export const symptoms = [
  { code: 'linux_service_failed', label: 'Un service ne démarre pas ou passe en échec', synonyms: ['failed', 'ne démarre pas', 'ne demarre plus', 'ne démarre plus', 'inactive (dead)', 'échoue au démarrage', 'service en échec', 'start request repeated too quickly'] },
  { code: 'linux_disk_full', label: '« No space left on device » ou disque plein', synonyms: ['no space left', 'disque plein', 'plus de place', 'partition pleine', '100 %', '100%'] },
  { code: 'linux_slow', label: 'Le serveur est très lent, charge élevée', synonyms: ['très lent', 'lenteur', 'load average', 'charge élevée', 'rame', 'ralenti', 'cpu à 100'] },
  { code: 'linux_process_killed', label: 'Un processus est tué sans raison apparente', synonyms: ['tué', 'killed', 'oom', 's’arrête tout seul', "s'arrête tout seul", 'disparaît', 'meurt'] },
  { code: 'linux_permission_denied', label: '« Permission denied » dans les messages', synonyms: ['permission denied', 'accès refusé', 'permission refusée', 'operation not permitted', 'eacces'] },
  { code: 'linux_port_in_use', label: '« Address already in use » au démarrage', synonyms: ['address already in use', 'port déjà utilisé', 'port deja utilise', 'port occupé', 'bind failed', 'eaddrinuse'] },
  { code: 'linux_after_config_change', label: 'Apparu après une modification de configuration', synonyms: ['après modification', 'j’ai modifié', "j'ai modifié", 'changé la config', 'modifié la configuration', 'édité', 'après avoir modifié'] },
  { code: 'linux_after_upgrade', label: 'Apparu après une mise à jour des paquets', synonyms: ['apt upgrade', 'dnf update', 'mise à jour', 'après upgrade', 'après la mise à jour', 'mis à jour'] },
  { code: 'linux_dns_fail', label: 'Les noms de machines ne se résolvent plus', synonyms: ['temporary failure in name resolution', 'could not resolve', 'nom introuvable', 'résolution de noms', 'dns', 'unknown host'] },
  { code: 'linux_ssh_unreachable', label: 'Connexion SSH impossible', synonyms: ['ssh', 'connection refused', 'connexion refusée', 'connection timed out', 'impossible de me connecter'] },
  { code: 'linux_readonly_fs', label: 'Système de fichiers passé en lecture seule', synonyms: ['read-only file system', 'lecture seule', 'read only'] },
  { code: 'linux_swapping', label: 'La machine utilise beaucoup de swap', synonyms: ['swap', 'swappe', 'mémoire pleine', 'plus de mémoire', 'ram pleine'] },
];

export const causes = [
  {
    code: 'linux_config_syntax', label: 'Erreur dans un fichier de configuration', platform: 'linux', prior: 0.18,
    explanation: 'Le service relit sa configuration au démarrage ou au rechargement ; une directive mal écrite (point-virgule manquant, option inconnue, chemin faux) le fait refuser de démarrer. C’est la cause la plus fréquente d’un service en échec juste après une modification.',
    actionPlan: [
      { step: 'Lire les dernières lignes du journal du service : journalctl -u <service> -n 50', why: 'Le service écrit presque toujours le fichier et la ligne fautifs.', risk: 'none', commandSlug: 'linux-journalctl' },
      { step: 'Valider la configuration avec l’outil du service (nginx -t, apachectl configtest, sshd -t…)', why: 'Confirme l’erreur sans toucher au service en marche.', risk: 'none', commandSlug: null },
      { step: 'Corriger, valider à nouveau, puis recharger (systemctl reload) plutôt que redémarrer', why: 'Un rechargement garde l’ancienne configuration si la nouvelle est refusée.', risk: 'low', commandSlug: 'linux-systemctl' },
    ],
    rules: [
      { symptom: 'linux_service_failed', likelihood: 0.85, rationale: 'Un service qui ne comprend pas sa configuration refuse de démarrer.' },
      { symptom: 'linux_after_config_change', likelihood: 0.9, rationale: 'La panne suit directement une modification : c’est le premier suspect.' },
      { symptom: 'linux_ssh_unreachable', likelihood: 0.25, rationale: 'Une erreur dans sshd_config empêche sshd de redémarrer.' },
      { symptom: 'linux_after_upgrade', likelihood: 0.2, rationale: 'Une mise à jour peut remplacer ou rendre obsolète une directive.' },
      { symptom: 'linux_port_in_use', likelihood: 0.05, rationale: 'Rare : une erreur de syntaxe est signalée avant l’ouverture des ports.' },
    ],
    evidencePatterns: [
      { name: 'Erreur de syntaxe de configuration', source: 'journald', pattern: '(syntax error|invalid (directive|option|value|argument)|unknown directive|unexpected "?[;}]|bad configuration option)', boost: 3 },
      { name: 'nginx [emerg]', source: 'nginx', pattern: '\\[emerg\\]', boost: 2.5 },
    ],
  },
  {
    code: 'linux_disk_full', label: 'Partition pleine', platform: 'linux', prior: 0.18,
    explanation: 'Quand une partition est pleine, les écritures échouent : journaux, fichiers temporaires, bases de données. Les services s’arrêtent ou refusent de démarrer, souvent avec « No space left on device ». Les inodes épuisés (beaucoup de petits fichiers) donnent le même message avec de la place libre.',
    actionPlan: [
      { step: 'Mesurer l’espace et les inodes : df -h puis df -i', why: 'Savoir quelle partition est pleine, et si ce sont les octets ou les inodes.', risk: 'none', commandSlug: 'linux-df' },
      { step: 'Trouver ce qui occupe la place : du -xh --max-depth=1 / | sort -h', why: 'Viser le bon dossier avant de supprimer quoi que ce soit.', risk: 'none', commandSlug: 'linux-du' },
      { step: 'Chercher les fichiers supprimés encore ouverts : lsof +L1', why: 'Un journal effacé mais encore ouvert garde sa place tant que le processus vit.', risk: 'none', commandSlug: 'linux-lsof' },
      { step: 'Libérer proprement (journalctl --vacuum-size, logrotate, apt clean) puis agrandir si besoin', why: 'Éviter de supprimer un fichier utile, et traiter la cause durable.', risk: 'medium', commandSlug: 'linux-logrotate' },
    ],
    rules: [
      { symptom: 'linux_disk_full', likelihood: 0.95, rationale: 'Le message désigne directement le manque de place.' },
      { symptom: 'linux_service_failed', likelihood: 0.45, rationale: 'Un service qui ne peut plus écrire son fichier PID ou ses journaux s’arrête.' },
      { symptom: 'linux_slow', likelihood: 0.15, rationale: 'Peu lié : une partition pleine bloque plus qu’elle ne ralentit.' },
      { symptom: 'linux_readonly_fs', likelihood: 0.05, rationale: 'Une partition pleine reste en écriture ; la lecture seule vient d’une erreur du système de fichiers.' },
    ],
    evidencePatterns: [
      { name: 'No space left on device', source: 'journald', pattern: '(No space left on device|ENOSPC|disk full|could not extend file)', boost: 4 },
    ],
  },
  {
    code: 'linux_oom', label: 'Mémoire épuisée : le noyau tue des processus', platform: 'linux', prior: 0.12,
    explanation: 'Quand la mémoire et le swap sont épuisés, le noyau choisit un processus et le tue (OOM killer) : souvent le plus gros, c’est-à-dire la base de données ou l’application. Avant d’en arriver là, la machine swappe et ralentit fortement.',
    actionPlan: [
      { step: 'Chercher les traces de l’OOM killer : journalctl -k | grep -i -E "out of memory|killed process"', why: 'Confirme quel processus a été tué et à quelle heure.', risk: 'none', commandSlug: 'linux-dmesg' },
      { step: 'Mesurer la mémoire et les plus gros consommateurs : free -h, puis top trié par mémoire', why: 'Distinguer une fuite d’un serveur simplement sous-dimensionné.', risk: 'none', commandSlug: 'linux-free' },
      { step: 'Limiter le service fautif (MemoryMax= dans systemd, réglages de cache de l’application) ou ajouter de la mémoire', why: 'Un service limité est tué seul, sans emporter le reste de la machine.', risk: 'low', commandSlug: 'linux-systemctl' },
    ],
    rules: [
      { symptom: 'linux_process_killed', likelihood: 0.9, rationale: 'C’est exactement ce que fait l’OOM killer.' },
      { symptom: 'linux_swapping', likelihood: 0.8, rationale: 'La machine swappe avant d’épuiser toute la mémoire.' },
      { symptom: 'linux_slow', likelihood: 0.6, rationale: 'Le swap rend tout très lent avant l’arrêt du processus.' },
      { symptom: 'linux_service_failed', likelihood: 0.35, rationale: 'Le service tué apparaît en échec dans systemd.' },
      { symptom: 'linux_ssh_unreachable', likelihood: 0.15, rationale: 'Une machine qui swappe beaucoup peut ne plus répondre à temps.' },
    ],
    evidencePatterns: [
      { name: 'OOM killer', source: 'journald', pattern: '(Out of memory|oom-kill|Killed process [0-9]+|oom_reaper|invoked oom-killer)', boost: 4 },
    ],
  },
  {
    code: 'linux_port_conflict', label: 'Port déjà occupé par un autre processus', platform: 'linux', prior: 0.08,
    explanation: 'Deux programmes ne peuvent pas écouter sur le même port. Le second refuse de démarrer avec « Address already in use » : ancienne instance restée en vie, autre serveur web installé par un paquet, conteneur qui publie le même port.',
    actionPlan: [
      { step: 'Trouver qui écoute sur le port : ss -tlnp | grep :80', why: 'Le nom et le PID du processus disent tout de suite d’où il vient.', risk: 'none', commandSlug: 'linux-ss' },
      { step: 'Arrêter et désactiver le service en trop (systemctl disable --now <service>), ou changer le port de l’un des deux', why: 'Corrige la cause au lieu de tuer le processus, qui reviendrait au prochain démarrage.', risk: 'low', commandSlug: 'linux-systemctl' },
    ],
    rules: [
      { symptom: 'linux_port_in_use', likelihood: 0.95, rationale: 'Le message désigne directement le conflit de port.' },
      { symptom: 'linux_service_failed', likelihood: 0.7, rationale: 'Le service qui ne peut pas ouvrir son port s’arrête aussitôt.' },
      { symptom: 'linux_after_upgrade', likelihood: 0.2, rationale: 'Une mise à jour peut installer et démarrer un second serveur web.' },
      { symptom: 'linux_after_config_change', likelihood: 0.25, rationale: 'Un changement de port peut tomber sur un port déjà pris.' },
    ],
    evidencePatterns: [
      { name: 'Address already in use', source: 'journald', pattern: '(Address already in use|EADDRINUSE|bind\\(\\) to .* failed)', boost: 4 },
    ],
  },
  {
    code: 'linux_wrong_permissions', label: 'Droits ou propriétaire incorrects sur un fichier', platform: 'linux', prior: 0.12,
    explanation: 'Le service tourne sous un compte dédié (www-data, postgres…). Un fichier copié par root, ou un chmod trop restrictif, l’empêche de lire sa configuration, son certificat ou d’écrire ses données.',
    actionPlan: [
      { step: 'Lire le chemin exact refusé dans le journal, puis ls -l sur ce chemin et chacun de ses dossiers parents', why: 'Un seul dossier parent sans droit d’exécution suffit à bloquer l’accès.', risk: 'none', commandSlug: 'linux-ls' },
      { step: 'Vérifier sous quel compte tourne le service (ps -o user= -p <PID> ou User= dans l’unité)', why: 'Les droits se lisent pour ce compte, pas pour root.', risk: 'none', commandSlug: 'linux-ps' },
      { step: 'Rendre le fichier au bon propriétaire (chown) avec les droits minimaux (chmod 640 pour une clé)', why: 'Corriger sans ouvrir trop : jamais de chmod 777.', risk: 'low', commandSlug: 'linux-chown' },
    ],
    rules: [
      { symptom: 'linux_permission_denied', likelihood: 0.9, rationale: 'Le message désigne directement un refus d’accès.' },
      { symptom: 'linux_service_failed', likelihood: 0.5, rationale: 'Un service qui ne peut pas lire sa configuration ou sa clé s’arrête.' },
      { symptom: 'linux_after_config_change', likelihood: 0.35, rationale: 'Un fichier remplacé par copie prend souvent le propriétaire de celui qui copie.' },
      { symptom: 'linux_after_upgrade', likelihood: 0.1, rationale: 'Rare : les paquets gardent les droits de leurs fichiers.' },
    ],
    evidencePatterns: [
      { name: 'Permission denied', source: 'journald', pattern: '(Permission denied|EACCES)', boost: 2.5 },
    ],
  },
  {
    code: 'linux_selinux_denial', label: 'Accès refusé par SELinux ou AppArmor', platform: 'linux', prior: 0.05,
    explanation: 'Sur Rocky, RHEL ou Fedora (SELinux) et Ubuntu (AppArmor), une politique de sécurité peut refuser un accès même quand les droits Unix l’autorisent : fichier déplacé qui garde un mauvais contexte, port non standard.',
    actionPlan: [
      { step: 'Chercher les refus : ausearch -m avc -ts recent (SELinux) ou journalctl -k | grep apparmor="DENIED"', why: 'Confirme que c’est la politique, et pas les droits Unix, qui bloque.', risk: 'none', commandSlug: null },
      { step: 'Rétablir le contexte attendu (restorecon -Rv <chemin>) ou déclarer le port (semanage port -a)', why: 'Corrige la cause en gardant la protection active.', risk: 'low', commandSlug: null },
      { step: 'Ne pas désactiver SELinux ou AppArmor pour « régler » le problème', why: 'On retire une protection pour toute la machine au lieu de corriger un fichier.', risk: 'none', commandSlug: null },
    ],
    rules: [
      { symptom: 'linux_permission_denied', likelihood: 0.7, rationale: 'Le refus apparaît comme un « Permission denied » ordinaire.' },
      { symptom: 'linux_service_failed', likelihood: 0.45, rationale: 'Un service bloqué par la politique ne démarre pas.' },
      { symptom: 'linux_after_config_change', likelihood: 0.3, rationale: 'Déplacer un fichier ou changer de port déclenche souvent un refus.' },
    ],
    evidencePatterns: [
      { name: 'Refus SELinux ou AppArmor', source: 'journald', pattern: '(avc: +denied|SELinux is preventing|apparmor="DENIED")', boost: 5 },
    ],
  },
  {
    code: 'linux_dns_resolution', label: 'Résolution DNS en panne', platform: 'linux', prior: 0.1,
    explanation: 'Si le serveur ne sait plus traduire les noms en adresses, tout ce qui appelle un autre service par son nom échoue : mises à jour, appels d’API, connexions aux bases, envoi de courrier. Les connexions par adresse IP continuent de fonctionner.',
    actionPlan: [
      { step: 'Comparer une résolution par nom et une connexion par adresse : dig exemple.fr, puis ping -c1 1.1.1.1', why: 'Sépare la panne DNS d’une panne réseau.', risk: 'none', commandSlug: 'linux-dig' },
      { step: 'Lire le résolveur utilisé : resolvectl status (ou /etc/resolv.conf)', why: 'Un serveur DNS injoignable ou remplacé par DHCP est la cause la plus fréquente.', risk: 'none', commandSlug: 'linux-resolvectl' },
      { step: 'Corriger le serveur DNS dans la configuration réseau (netplan, NetworkManager), pas dans /etc/resolv.conf directement', why: 'Ce fichier est souvent réécrit au prochain redémarrage.', risk: 'low', commandSlug: 'linux-nmcli' },
    ],
    rules: [
      { symptom: 'linux_dns_fail', likelihood: 0.9, rationale: 'Le symptôme désigne directement la résolution de noms.' },
      { symptom: 'linux_ssh_unreachable', likelihood: 0.1, rationale: 'La connexion par nom échoue, celle par adresse marche.' },
      { symptom: 'linux_slow', likelihood: 0.2, rationale: 'Des délais de résolution ralentissent les connexions (SSH qui met 30 s à répondre, par exemple).' },
      { symptom: 'linux_after_upgrade', likelihood: 0.15, rationale: 'Une mise à jour de systemd-resolved ou du réseau peut changer le résolveur.' },
    ],
    evidencePatterns: [
      { name: 'Résolution de noms impossible', source: 'journald', pattern: '(Temporary failure in name resolution|Could not resolve host|Name or service not known|SERVFAIL|NXDOMAIN)', boost: 3 },
    ],
  },
  {
    code: 'linux_fs_error', label: 'Erreur du système de fichiers ou du disque', platform: 'linux', prior: 0.05,
    explanation: 'Quand le noyau détecte une incohérence ou des erreurs d’entrée-sortie, il repasse la partition en lecture seule pour protéger les données. C’est souvent le signe d’un disque qui faiblit, ou d’un arrêt brutal.',
    actionPlan: [
      { step: 'Lire les messages du noyau : journalctl -k | grep -i -E "ext4|xfs|I/O error"', why: 'Distinguer une erreur logique d’un disque défaillant.', risk: 'none', commandSlug: 'linux-dmesg' },
      { step: 'Vérifier l’état du disque : smartctl -a /dev/sdX', why: 'Des secteurs réalloués en hausse annoncent une panne prochaine.', risk: 'none', commandSlug: 'linux-smartctl' },
      { step: 'Sauvegarder ce qui est lisible avant toute réparation', why: 'Une réparation peut aggraver les pertes sur un disque mourant.', risk: 'none', commandSlug: 'linux-rsync' },
      { step: 'Réparer hors ligne avec fsck, partition démontée (mode secours)', why: 'fsck sur une partition montée corrompt les données.', risk: 'high', commandSlug: 'linux-fsck' },
    ],
    rules: [
      { symptom: 'linux_readonly_fs', likelihood: 0.9, rationale: 'Le noyau remonte la partition en lecture seule après une erreur.' },
      { symptom: 'linux_service_failed', likelihood: 0.3, rationale: 'Les services qui écrivent échouent.' },
      { symptom: 'linux_slow', likelihood: 0.25, rationale: 'Un disque qui réessaie ses lectures ralentit tout.' },
      { symptom: 'linux_disk_full', likelihood: 0.05, rationale: 'Rare : les messages sont différents.' },
    ],
    evidencePatterns: [
      { name: 'Erreur du système de fichiers', source: 'journald', pattern: '(Remounting filesystem read-only|EXT4-fs error|XFS .*(corruption|Shutting down)|Buffer I/O error|blk_update_request: I/O error)', boost: 4 },
    ],
  },
  {
    code: 'linux_upgrade_regression', label: 'Mise à jour de paquets incomplète ou incompatible', platform: 'linux', prior: 0.08,
    explanation: 'Une mise à jour interrompue, des dépôts mélangés ou une nouvelle version qui change un comportement laissent des paquets à moitié installés ou un service qui ne démarre plus avec l’ancienne configuration.',
    actionPlan: [
      { step: 'Lire l’historique : /var/log/apt/history.log ou dnf history', why: 'Savoir exactement quels paquets ont changé et quand.', risk: 'none', commandSlug: 'linux-apt' },
      { step: 'Terminer une installation interrompue : sudo dpkg --configure -a, puis sudo apt -f install', why: 'Remet les paquets dans un état cohérent.', risk: 'low', commandSlug: 'linux-apt' },
      { step: 'Comparer la configuration avec la nouvelle version fournie (.dpkg-dist, .rpmnew)', why: 'Une option renommée explique souvent le refus de démarrer.', risk: 'none', commandSlug: null },
      { step: 'En dernier recours, revenir à la version précédente du paquet', why: 'Rétablit le service le temps de comprendre.', risk: 'medium', commandSlug: 'linux-apt' },
    ],
    rules: [
      { symptom: 'linux_after_upgrade', likelihood: 0.85, rationale: 'Corrélation directe avec la mise à jour.' },
      { symptom: 'linux_service_failed', likelihood: 0.5, rationale: 'Le service mis à jour refuse l’ancienne configuration ou une bibliothèque manque.' },
      { symptom: 'linux_ssh_unreachable', likelihood: 0.1, rationale: 'Rare, mais une mise à jour d’OpenSSH peut retirer un algorithme ancien.' },
    ],
    evidencePatterns: [
      { name: 'Paquets cassés', source: 'syslog', pattern: '(dpkg: error|dpkg was interrupted|held broken packages|Unmet dependencies|GLIBC_[0-9.]+.* not found|error while loading shared libraries)', boost: 3 },
    ],
  },
  {
    code: 'linux_firewall_block', label: 'Pare-feu qui bloque la connexion', platform: 'linux', prior: 0.07,
    explanation: 'Le service fonctionne et écoute, mais le pare-feu du serveur (ufw, nftables, firewalld) ou celui de l’hébergeur rejette les connexions. Typique après l’activation d’ufw sans règle pour SSH.',
    actionPlan: [
      { step: 'Vérifier que le service écoute bien sur toutes les interfaces : ss -tlnp', why: 'Un service sur 127.0.0.1 n’est pas un problème de pare-feu.', risk: 'none', commandSlug: 'linux-ss' },
      { step: 'Lire les règles actives : ufw status verbose ou nft list ruleset', why: 'Trouver la règle manquante ou la politique « deny ».', risk: 'none', commandSlug: 'linux-ufw' },
      { step: 'Ajouter une règle précise (port et source), avec un retour arrière prévu si vous êtes à distance', why: 'Éviter de vous couper l’accès, et ne pas tout ouvrir.', risk: 'medium', commandSlug: 'linux-nft' },
    ],
    rules: [
      { symptom: 'linux_ssh_unreachable', likelihood: 0.7, rationale: 'Un pare-feu activé sans règle SSH coupe l’accès à distance.' },
      { symptom: 'linux_after_config_change', likelihood: 0.4, rationale: 'Une modification des règles précède souvent la coupure.' },
      { symptom: 'linux_service_failed', likelihood: 0.05, rationale: 'Le service tourne : c’est l’accès qui est bloqué.' },
    ],
    evidencePatterns: [
      { name: 'Paquets bloqués par le pare-feu', source: 'syslog', pattern: '(\\[UFW BLOCK\\]|nft.*(drop|reject)|REJECT IN=)', boost: 2.5 },
    ],
  },
  {
    code: 'linux_runaway_process', label: 'Processus qui monopolise le processeur ou les disques', platform: 'linux', prior: 0.1,
    explanation: 'Une tâche planifiée, une requête lourde ou un processus bloqué dans une boucle occupe le processeur ou les disques : la charge monte, tout ralentit, sans erreur particulière dans les journaux.',
    actionPlan: [
      { step: 'Identifier le processus : top (trié par processeur), puis iostat -x 2 pour les disques', why: 'Savoir si c’est le processeur, la mémoire ou les disques qui saturent.', risk: 'none', commandSlug: 'linux-top' },
      { step: 'Regarder ce qu’il fait avant de l’arrêter : ps -o pid,etime,args -p <PID>, journal du service', why: 'Une sauvegarde ou une indexation légitime doit finir, pas être tuée.', risk: 'none', commandSlug: 'linux-ps' },
      { step: 'Baisser sa priorité (renice, ionice) ou l’arrêter proprement (SIGTERM)', why: 'Rend la main aux autres services sans perte de données.', risk: 'low', commandSlug: 'linux-renice' },
    ],
    rules: [
      { symptom: 'linux_slow', likelihood: 0.85, rationale: 'La saturation d’une ressource ralentit tout le serveur.' },
      { symptom: 'linux_swapping', likelihood: 0.15, rationale: 'Peu lié, sauf si le processus consomme aussi la mémoire.' },
      { symptom: 'linux_ssh_unreachable', likelihood: 0.1, rationale: 'Une machine saturée répond lentement à SSH.' },
    ],
    evidencePatterns: [],
  },
];

/** Cas réels : la cause attendue doit sortir en tête (vérifié en CI et à chaque modification relue). */
export const referenceCases = [
  { name: 'Linux : nginx en échec après modification', platform: 'linux', description: 'nginx ne démarre plus depuis que j’ai modifié la configuration', symptoms: [], evidence: 'nginx: [emerg] unexpected ";" in /etc/nginx/sites-enabled/site:12', expectedCause: 'linux_config_syntax' },
  { name: 'Linux : No space left on device', platform: 'linux', description: 'PostgreSQL s’est arrêté', symptoms: ['linux_service_failed'], evidence: 'could not write to file "pg_wal/xlogtemp.1234": No space left on device', expectedCause: 'linux_disk_full' },
  { name: 'Linux : base tuée la nuit, serveur qui swappe', platform: 'linux', description: 'Le serveur est très lent et swappe, puis MySQL est tué', symptoms: [], evidence: 'kernel: Out of memory: Killed process 2211 (mysqld)', expectedCause: 'linux_oom' },
  { name: 'Linux : Address already in use', platform: 'linux', description: 'Apache ne démarre pas après la mise à jour', symptoms: [], evidence: '(98)Address already in use: AH00072: make_sock: could not bind to address [::]:80', expectedCause: 'linux_port_conflict' },
  { name: 'Linux : clé TLS illisible par le service', platform: 'linux', description: 'Le service échoue au démarrage avec permission denied', symptoms: [], evidence: 'cannot load certificate key "/etc/ssl/private/site.key": Permission denied', expectedCause: 'linux_wrong_permissions' },
  { name: 'Linux : refus SELinux sur un nouveau dossier', platform: 'linux', description: 'Permission denied alors que les droits sont bons', symptoms: [], evidence: 'type=AVC msg=audit: avc:  denied  { read } for pid=1452 comm="httpd" name="index.html"', expectedCause: 'linux_selinux_denial' },
  { name: 'Linux : plus de résolution de noms', platform: 'linux', description: 'apt update échoue', symptoms: [], evidence: 'Temporary failure in name resolution', expectedCause: 'linux_dns_resolution' },
  { name: 'Linux : partition en lecture seule', platform: 'linux', description: 'Plus rien ne s’écrit, read-only file system', symptoms: [], evidence: 'EXT4-fs error (device sda1): ext4_lookup:1601 ... Remounting filesystem read-only', expectedCause: 'linux_fs_error' },
  { name: 'Linux : dpkg interrompu', platform: 'linux', description: 'Après la mise à jour, apt refuse tout', symptoms: [], evidence: "E: dpkg was interrupted, you must manually run 'sudo dpkg --configure -a'", expectedCause: 'linux_upgrade_regression' },
  { name: 'Linux : SSH coupé après activation du pare-feu', platform: 'linux', description: 'Connexion SSH impossible depuis que j’ai modifié les règles', symptoms: [], evidence: '[UFW BLOCK] IN=eth0 SRC=203.0.113.9 DST=198.51.100.4 PROTO=TCP DPT=22', expectedCause: 'linux_firewall_block' },
  { name: 'Linux : serveur lent sans erreur', platform: 'linux', description: 'Le serveur est très lent, load average à 24', symptoms: [], evidence: '', expectedCause: 'linux_runaway_process' },
];
