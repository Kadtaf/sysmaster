// Fiches commandes Linux, sixième lot : clés SSH, démarrage, performances, DNS et processus.
// Mêmes exigences P-1 que les lots précédents (vérifiées par apps/api/test/contenu.spec.ts).
const man = (page, section = 1) => ({
  title: `${page}(${section})`,
  url: `https://man7.org/linux/man-pages/man${section}/${page}.${section}.html`,
  publisher: 'man7.org',
});

export default [
  {
    slug: 'linux-ssh-keygen', name: 'ssh-keygen', platform: 'linux', shell: 'bash', difficulty: 'beginner', requiresAdmin: false,
    summary: 'Crée et gère les paires de clés SSH, et retire d’anciennes empreintes d’hôtes connus.',
    history: 'Livrée avec SSH depuis 1995 et avec OpenSSH depuis 1999. Le type Ed25519, ajouté en 2014, est aujourd’hui le choix recommandé.',
    internals: 'ssh-keygen produit une clé privée (à garder secrète) et une clé publique (.pub) à déposer sur les serveurs. La phrase de passe chiffre la clé privée sur le disque ; ssh-agent la garde déverrouillée en mémoire pendant la session.',
    syntax: 'ssh-keygen -t ed25519 -C "commentaire"   |   ssh-keygen -R hôte   |   ssh-keygen -lf clé.pub',
    why: 'Une clé protégée par une phrase de passe est bien plus résistante qu’un mot de passe, et permet de désactiver l’authentification par mot de passe sur les serveurs.',
    whenToUse: 'Pour créer sa clé personnelle, ou nettoyer known_hosts après la réinstallation d’un serveur. Pour déposer la clé sur un serveur, ssh-copy-id.',
    context: 'Disponible avec OpenSSH, sans droits particuliers. Les clés vont dans ~/.ssh.',
    riskLevel: 'medium',
    risks: [
      { level: 'low', text: 'Créer une nouvelle clé ne modifie aucun serveur.' },
      { level: 'medium', text: 'Générer une clé avec le même nom écrase l’ancienne : les serveurs qui ne connaissent que l’ancienne refusent alors la connexion.' },
      { level: 'medium', text: 'Une clé privée sans phrase de passe, copiée ou volée, donne accès à tous les serveurs qui l’acceptent.' },
    ],
    bestPractices: [
      'Choisir -t ed25519 et protéger la clé par une phrase de passe.',
      'Une clé par personne et par poste, jamais partagée.',
      'Mettre un commentaire explicite (-C "prenom@poste-2026") pour pouvoir la retirer plus tard des serveurs.',
      'Garder la clé privée en 600 et ne jamais la déposer dans un dépôt.',
    ],
    commonErrors: [
      { error: '~/.ssh/id_ed25519 already exists. Overwrite (y/n)?', cause: 'Une clé du même nom existe déjà.', fix: 'Répondre n, puis choisir un autre nom avec -f, sauf si l’ancienne doit vraiment être remplacée partout.' },
    ],
    parameters: [
      { flag: '-t ed25519', description: 'Type de clé recommandé.', riskLevel: 'none' },
      { flag: '-C "commentaire"', description: 'Commentaire inscrit dans la clé publique.', riskLevel: 'none' },
      { flag: '-f fichier', description: 'Nom du fichier de clé.', riskLevel: 'medium' },
      { flag: '-R hôte', description: 'Retire un hôte de known_hosts.', riskLevel: 'low' },
      { flag: '-lf fichier', description: 'Affiche l’empreinte d’une clé.', riskLevel: 'none' },
      { flag: '-p', description: 'Change la phrase de passe d’une clé existante.', riskLevel: 'low' },
    ],
    examples: [
      { title: 'Créer sa clé et l’installer sur un serveur', code: 'ssh-keygen -t ed25519 -C "amartin@portable-2026"\nssh-copy-id -i ~/.ssh/id_ed25519.pub amartin@web01\nssh amartin@web01', explanation: 'La clé est créée avec une phrase de passe, la partie publique est ajoutée à authorized_keys sur le serveur, puis la connexion se fait par clé.', isRealCase: true },
    ],
    alternatives: [
      { slug: 'linux-ssh', note: 'Pour utiliser la clé et diagnostiquer une connexion (ssh -v).' },
      { slug: 'linux-chmod', note: 'Pour corriger les droits d’une clé refusée car trop ouverte.' },
    ],
    sources: [{ title: 'ssh-keygen(1)', url: 'https://man.openbsd.org/ssh-keygen.1', publisher: 'OpenBSD' }],
  },

  {
    slug: 'linux-systemd-analyze', name: 'systemd-analyze', platform: 'linux', shell: 'bash', difficulty: 'intermediate', requiresAdmin: false,
    summary: 'Mesure la durée du démarrage et désigne les services qui le ralentissent ; vérifie aussi les fichiers d’unités.',
    history: 'Livré avec systemd depuis 2012, il rend visible le démarrage en parallèle des services.',
    internals: 'systemd enregistre l’instant où chaque unité commence et finit de démarrer. blame les classe par durée ; critical-chain montre la chaîne de dépendances qui a réellement retardé la fin du démarrage.',
    syntax: 'systemd-analyze [time|blame|critical-chain|verify fichier]',
    why: 'Comprendre pourquoi un serveur met trois minutes à être disponible après un redémarrage, et lequel de ses services en est responsable.',
    whenToUse: 'Après un démarrage lent ou avant de modifier une unité systemd (verify). Pour l’état des services, systemctl.',
    context: 'Systèmes avec systemd, sans droits particuliers.',
    riskLevel: 'none',
    risks: [{ level: 'none', text: 'Lecture et vérification seulement.' }],
    bestPractices: [
      'Lire critical-chain plutôt que blame : un service long qui démarre en parallèle ne retarde pas forcément le reste.',
      'Vérifier une unité modifiée avec systemd-analyze verify avant de la recharger.',
      'Un délai de 90 secondes signale souvent un service qui attend un réseau ou un disque absent.',
    ],
    commonErrors: [
      { error: 'NetworkManager-wait-online.service en tête de blame', cause: 'Le démarrage attend que le réseau soit configuré (DHCP lent, interface débranchée).', fix: 'Vérifier les interfaces ; si aucun service n’a besoin du réseau au démarrage, désactiver cette attente avec prudence.' },
    ],
    parameters: [
      { flag: 'time', description: 'Durée totale du démarrage (micrologiciel, noyau, espace utilisateur).', riskLevel: 'none' },
      { flag: 'blame', description: 'Services classés par durée de démarrage.', riskLevel: 'none' },
      { flag: 'critical-chain [unité]', description: 'Chaîne de dépendances qui a retardé le démarrage.', riskLevel: 'none' },
      { flag: 'verify fichier', description: 'Vérifie la syntaxe d’un fichier d’unité.', riskLevel: 'none' },
    ],
    examples: [
      { title: 'Le serveur met trop longtemps à redémarrer', code: 'systemd-analyze time\nsystemd-analyze critical-chain\nsystemd-analyze blame | head', explanation: 'time donne la durée totale, critical-chain le chemin qui a vraiment retardé le démarrage, blame les services les plus longs : on sait lequel examiner.', isRealCase: true },
    ],
    alternatives: [
      { slug: 'linux-systemctl', note: 'Pour l’état d’un service et ses dépendances.' },
      { slug: 'linux-journalctl', note: 'Pour les messages du démarrage (journalctl -b).' },
    ],
    sources: [man('systemd-analyze')],
  },

  {
    slug: 'linux-vmstat', name: 'vmstat', platform: 'linux', shell: 'bash', difficulty: 'intermediate', requiresAdmin: false,
    summary: 'Affiche à intervalle régulier l’état de la mémoire, du swap, du processeur et des entrées-sorties.',
    history: 'Apparue dans 3BSD (1979). La version Linux fait partie de procps.',
    internals: 'vmstat lit /proc/stat, /proc/meminfo et /proc/vmstat. La première ligne est une moyenne depuis le démarrage ; les suivantes portent sur l’intervalle écoulé, ce sont elles qui reflètent la situation actuelle.',
    syntax: 'vmstat [-w] [intervalle [nombre]]',
    why: 'Distinguer en quelques secondes un manque de mémoire (si/so : échanges avec le swap), un processeur saturé (us, sy) ou des disques trop lents (wa, b).',
    whenToUse: 'Pour qualifier une lenteur globale. Pour savoir quel processus en est la cause, top ; pour quel disque, iostat.',
    context: 'Disponible partout, sans droits.',
    riskLevel: 'none',
    risks: [{ level: 'none', text: 'Lecture seule.' }],
    bestPractices: [
      'Ignorer la première ligne (moyenne depuis le démarrage).',
      'Lancer vmstat 2 10 : dix mesures à deux secondes d’intervalle.',
      'Des valeurs si et so non nulles en continu signalent un vrai manque de mémoire.',
    ],
    commonErrors: [
      { error: 'Conclure à tort sur la première ligne', cause: 'Elle est la moyenne depuis le démarrage, pas l’état présent.', fix: 'Toujours donner un intervalle et lire les lignes suivantes.' },
    ],
    parameters: [
      { flag: 'intervalle nombre', description: 'Mesure toutes les N secondes, M fois.', riskLevel: 'none' },
      { flag: '-w', description: 'Colonnes larges, plus lisibles.', riskLevel: 'none' },
      { flag: '-S M', description: 'Unités en mégaoctets.', riskLevel: 'none' },
    ],
    examples: [
      { title: 'Processeur, mémoire ou disque ?', code: 'vmstat -w 2 10', explanation: 'r (processus prêts) au-dessus du nombre de cœurs : processeur saturé ; si/so non nuls : la mémoire manque ; wa et b élevés : les disques ne suivent pas.', isRealCase: true },
    ],
    alternatives: [
      { slug: 'linux-top', note: 'Pour voir quel processus consomme.' },
      { slug: 'linux-iostat', note: 'Pour savoir quel disque est saturé.' },
    ],
    sources: [man('vmstat', 8)],
  },

  {
    slug: 'linux-iostat', name: 'iostat', platform: 'linux', shell: 'bash', difficulty: 'advanced', requiresAdmin: false,
    summary: 'Mesure l’activité de chaque disque : débit, nombre d’opérations, temps d’attente et taux d’occupation.',
    history: 'Fait partie de sysstat, publié par Sébastien Godard depuis 1999.',
    internals: 'iostat lit /proc/diskstats à intervalle régulier et calcule, pour chaque périphérique, les lectures et écritures par seconde, le temps moyen de réponse (r_await, w_await) et le pourcentage de temps occupé (%util).',
    syntax: 'iostat -xz [intervalle [nombre]]',
    why: 'Quand vmstat ou top montrent une attente disque, savoir quel disque est en cause et s’il répond lentement ou s’il est simplement très sollicité.',
    whenToUse: 'Pour qualifier un problème de stockage. Pour savoir quel processus écrit, iotop ou pidstat -d.',
    context: 'Paquet sysstat à installer. Aucun droit particulier.',
    riskLevel: 'none',
    risks: [{ level: 'none', text: 'Lecture seule.' }],
    bestPractices: [
      'Utiliser -x (statistiques étendues) et -z (masque les disques inactifs).',
      'Ignorer le premier rapport, qui est une moyenne depuis le démarrage.',
      'Lire r_await et w_await : quelques millisecondes pour un SSD, beaucoup plus signale un problème.',
      'Sur un SSD ou un volume en réseau, %util à 100 % ne veut pas forcément dire saturé : se fier aux temps d’attente.',
    ],
    commonErrors: [
      { error: 'iostat: command not found', cause: 'Le paquet sysstat n’est pas installé.', fix: 'Installer sysstat (apt install sysstat ou dnf install sysstat).' },
    ],
    parameters: [
      { flag: '-x', description: 'Statistiques étendues (await, %util…).', riskLevel: 'none' },
      { flag: '-z', description: 'Masque les périphériques sans activité.', riskLevel: 'none' },
      { flag: '-m', description: 'Débits en Mo/s.', riskLevel: 'none' },
      { flag: '-p disque', description: 'Détaille aussi les partitions d’un disque.', riskLevel: 'none' },
    ],
    examples: [
      { title: 'La base de données est lente : le disque suit-il ?', code: 'iostat -xzm 2 5', explanation: 'Si le disque de la base affiche des w_await de plusieurs dizaines de millisecondes, le stockage est le goulot d’étranglement ; s’il reste rapide, chercher du côté des requêtes.', isRealCase: true },
    ],
    alternatives: [
      { slug: 'linux-vmstat', note: 'Pour la vue globale avant de descendre au niveau des disques.' },
      { slug: 'linux-df', note: 'Pour l’espace, quand c’est la place qui manque et non la vitesse.' },
    ],
    sources: [{ title: 'iostat(1)', url: 'https://sysstat.github.io/man/iostat.html', publisher: 'sysstat' }],
  },

  {
    slug: 'linux-resolvectl', name: 'resolvectl', platform: 'linux', shell: 'bash', difficulty: 'intermediate', requiresAdmin: false,
    summary: 'Affiche et teste la résolution DNS gérée par systemd-resolved : serveurs utilisés par interface, cache, requêtes.',
    history: 'Livré avec systemd-resolved (2016), utilisé par défaut sur Ubuntu et Fedora. Il remplace systemd-resolve.',
    internals: 'Sur ces systèmes, /etc/resolv.conf pointe vers un résolveur local (127.0.0.53). systemd-resolved choisit ensuite les serveurs DNS selon l’interface et le domaine (VPN, réseau d’entreprise), et garde les réponses en cache.',
    syntax: 'resolvectl status | resolvectl query nom | sudo resolvectl flush-caches',
    why: 'Quand un nom ne se résout que d’un côté (avec ou sans VPN), savoir quel serveur DNS est réellement interrogé pour quel domaine.',
    whenToUse: 'Sur les systèmes utilisant systemd-resolved. Pour interroger un serveur précis et voir la réponse brute, dig.',
    context: 'Lecture sans droits ; vider le cache demande root.',
    riskLevel: 'low',
    risks: [
      { level: 'none', text: 'status et query ne font que lire.' },
      { level: 'low', text: 'flush-caches vide le cache : les prochaines résolutions sont un peu plus lentes, sans autre effet.' },
    ],
    bestPractices: [
      'Commencer par resolvectl status pour voir les serveurs et domaines de chaque interface.',
      'Comparer resolvectl query (chemin du système) et dig @serveur (serveur précis).',
      'Ne pas modifier /etc/resolv.conf à la main : il est géré par le système.',
    ],
    commonErrors: [
      { error: 'Les noms internes ne se résolvent plus quand le VPN est actif', cause: 'Le VPN ne déclare pas le domaine interne, ou ses serveurs DNS ne sont pas associés à ce domaine.', fix: 'Vérifier dans resolvectl status les « DNS Domain » de l’interface VPN, et corriger la configuration du VPN.' },
    ],
    parameters: [
      { flag: 'status [interface]', description: 'Serveurs et domaines DNS par interface.', riskLevel: 'none' },
      { flag: 'query nom', description: 'Résout un nom comme le ferait le système.', riskLevel: 'none' },
      { flag: 'statistics', description: 'Statistiques du cache.', riskLevel: 'none' },
      { flag: 'flush-caches', description: 'Vide le cache DNS local.', riskLevel: 'low' },
    ],
    examples: [
      { title: 'Le site interne ne s’ouvre plus depuis ce poste', code: 'resolvectl status\nresolvectl query intranet.mondomaine.local\ndig @10.0.10.2 intranet.mondomaine.local +short', explanation: 'On voit quel serveur le système interroge pour ce domaine, puis on compare avec la réponse du serveur DNS de l’entreprise : si seul ce dernier répond, c’est la configuration locale qui est en cause.', isRealCase: true },
    ],
    alternatives: [
      { slug: 'linux-dig', note: 'Pour interroger un serveur DNS précis et voir la réponse détaillée.' },
      { slug: 'windows-resolve-dnsname', note: 'Équivalent sous Windows.' },
    ],
    sources: [man('resolvectl')],
  },

  {
    slug: 'linux-pkill', name: 'pkill', platform: 'linux', shell: 'bash', difficulty: 'intermediate', requiresAdmin: false,
    summary: 'Envoie un signal aux processus désignés par leur nom ou d’autres critères ; pgrep, son jumeau, les liste seulement.',
    history: 'Apparues dans Solaris 7 (1998), reprises par procps sous Linux.',
    internals: 'pgrep et pkill parcourent /proc et comparent le nom (ou la ligne de commande complète avec -f) à une expression régulière. pkill envoie ensuite le signal demandé (SIGTERM par défaut) à chaque processus trouvé.',
    syntax: 'pgrep -a motif   |   pkill [-signal] [-u utilisateur] [-f] motif',
    why: 'Arrêter un processus bloqué sans chercher son numéro, ou demander à un programme de recharger sa configuration (signal HUP).',
    whenToUse: 'Pour des processus qui ne sont pas des services systemd. Pour un service, systemctl stop ou reload ; pour un seul processus connu par son PID, kill.',
    context: 'On ne peut signaler que ses propres processus, sauf en root.',
    riskLevel: 'high',
    risks: [
      { level: 'none', text: 'pgrep ne fait que lister.' },
      { level: 'high', text: 'Un motif trop large touche d’autres processus : pkill -f python arrête tous les programmes Python de la machine, y compris des outils système.' },
      { level: 'high', text: 'Le signal -9 (KILL) ne laisse pas le programme enregistrer son travail ni nettoyer ses fichiers.' },
    ],
    bestPractices: [
      'Toujours lancer d’abord pgrep -a avec le même motif pour voir ce qui sera touché.',
      'Ancrer le motif (^nom$) ou préciser l’utilisateur (-u).',
      'Essayer SIGTERM avant -9.',
      'Préférer systemctl pour les services.',
    ],
    commonErrors: [
      { error: 'Le processus redémarre aussitôt après pkill', cause: 'Il est géré par systemd ou un superviseur qui le relance.', fix: 'Arrêter le service avec systemctl stop plutôt que le processus.' },
    ],
    parameters: [
      { flag: '-a (pgrep)', description: 'Affiche aussi la ligne de commande.', riskLevel: 'none' },
      { flag: '-f', description: 'Compare à la ligne de commande complète, pas seulement au nom.', riskLevel: 'medium' },
      { flag: '-u utilisateur', description: 'Limite aux processus d’un compte.', riskLevel: 'none' },
      { flag: '-HUP', description: 'Demande souvent un rechargement de configuration.', riskLevel: 'medium' },
      { flag: '-9', description: 'Arrêt immédiat, sans nettoyage.', riskLevel: 'high' },
    ],
    examples: [
      { title: 'Arrêter des exports bloqués lancés par un compte de service', code: 'pgrep -a -u batch -f \'export_clients\'\n# relire la liste, puis :\nsudo pkill -u batch -f \'export_clients\'', explanation: 'Le même motif est d’abord affiché, puis utilisé : seuls les processus de ce compte et de ce script sont arrêtés, proprement (SIGTERM).', isRealCase: true },
    ],
    alternatives: [
      { slug: 'linux-kill', note: 'Pour un processus connu par son PID.' },
      { slug: 'linux-systemctl', note: 'Pour arrêter ou recharger un service.' },
    ],
    sources: [man('pkill')],
  },

  {
    slug: 'linux-renice', name: 'renice', platform: 'linux', shell: 'bash', difficulty: 'intermediate', requiresAdmin: false,
    summary: 'Change la priorité d’un processus en cours ; nice lance une commande directement avec une priorité donnée.',
    history: 'nice existe depuis Unix Version 4 (1973), renice depuis 4.2BSD (1983).',
    internals: 'La valeur « nice » va de -20 (le plus prioritaire) à 19 (le plus effacé). L’ordonnanceur donne moins de temps processeur aux processus « gentils » quand le processeur est disputé ; s’il est libre, ils tournent normalement. ionice joue le même rôle pour les disques.',
    syntax: 'nice -n 10 commande   |   renice -n 10 -p PID',
    why: 'Laisser une compression, une sauvegarde ou un calcul tourner sans ralentir l’application que les utilisateurs attendent.',
    whenToUse: 'Pour une tâche lourde mais pas urgente. Pour un service, définir Nice= et IOSchedulingClass= dans son unité systemd.',
    context: 'Chacun peut réduire la priorité de ses processus ; l’augmenter (valeur négative) demande root.',
    riskLevel: 'medium',
    risks: [
      { level: 'low', text: 'Réduire la priorité d’une tâche ne fait que la ralentir quand le processeur est occupé.' },
      { level: 'medium', text: 'Donner une priorité très haute (-20) à un processus peut priver le reste du système, y compris votre session, de processeur.' },
    ],
    bestPractices: [
      'Préférer abaisser la priorité des tâches de fond plutôt qu’augmenter celle de l’application.',
      'Combiner avec ionice -c3 pour une tâche qui sollicite surtout le disque.',
      'Vérifier la valeur appliquée dans la colonne NI de top ou ps.',
    ],
    commonErrors: [
      { error: 'renice: failed to set priority for N: Permission denied', cause: 'Tentative d’augmenter la priorité (valeur plus basse) sans être root.', fix: 'Utiliser sudo si c’est justifié, ou plutôt baisser la priorité des autres tâches.' },
    ],
    parameters: [
      { flag: '-n valeur', description: 'Valeur nice (-20 à 19).', riskLevel: 'medium' },
      { flag: '-p PID', description: 'Processus visé (renice).', riskLevel: 'low' },
      { flag: '-u utilisateur', description: 'Tous les processus d’un compte (renice).', riskLevel: 'medium' },
    ],
    examples: [
      { title: 'Lancer une sauvegarde sans gêner les utilisateurs', code: 'nice -n 15 ionice -c3 tar -czf /mnt/backup/www.tar.gz /srv/www', explanation: 'La compression ne prend le processeur et le disque que lorsqu’ils sont libres ; l’application garde sa réactivité.', isRealCase: true },
      { title: 'Calmer une tâche déjà lancée', code: 'pgrep -a rsync\nrenice -n 15 -p 48213', explanation: 'On abaisse la priorité de la copie en cours sans l’interrompre.', isRealCase: false },
    ],
    alternatives: [
      { slug: 'linux-top', note: 'Pour voir les valeurs de priorité (colonne NI) et la charge.' },
      { slug: 'linux-systemctl', note: 'Pour fixer durablement la priorité d’un service.' },
    ],
    sources: [man('renice'), man('nice')],
  },
];
