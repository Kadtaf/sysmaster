// Fiches commandes Linux, troisième lot : processus, texte, comptes, réseau, sécurité et noyau.
// Mêmes exigences P-1 que les lots précédents (vérifiées par apps/api/test/contenu.spec.ts).
const man = (page, section = 1) => ({
  title: `${page}(${section})`,
  url: `https://man7.org/linux/man-pages/man${section}/${page}.${section}.html`,
  publisher: 'man7.org',
});

export default [
  {
    slug: 'linux-top', name: 'top', platform: 'linux', shell: 'bash', difficulty: 'beginner', requiresAdmin: false,
    summary: 'Affiche en temps réel la charge du système et les processus qui consomment le plus de processeur ou de mémoire.',
    history: 'Écrite par William LeFebvre en 1984 pour BSD. La version Linux fait partie de procps ; htop et btop en sont des variantes plus visuelles.',
    internals: 'top relit /proc toutes les quelques secondes et calcule, entre deux lectures, la part de temps processeur de chaque processus. L’en-tête reprend la charge moyenne (/proc/loadavg), la mémoire (/proc/meminfo) et la répartition du temps processeur.',
    syntax: 'top [-d secondes] [-p PID] [-u utilisateur] [-b -n N]',
    why: 'Quand une machine rame, savoir en quelques secondes si c’est le processeur, la mémoire ou les entrées-sorties disque, et quel processus en est la cause.',
    whenToUse: 'Pour un diagnostic en direct. Pour une photo exploitable dans un script ou à joindre à un ticket, utiliser ps ou top -b -n 1.',
    context: 'Disponible partout, sans droits particuliers. Les actions depuis top (tuer, changer la priorité) sont limitées à vos processus sauf en root.',
    riskLevel: 'high',
    risks: [
      { level: 'none', text: 'L’affichage est en lecture seule.' },
      { level: 'high', text: 'La touche k envoie un signal à un processus : sur le mauvais PID, en root, on arrête un service ou le système.' },
    ],
    bestPractices: [
      'Lire d’abord l’en-tête : wa élevé signale une attente disque, pas un manque de processeur.',
      'Trier par mémoire avec M, par processeur avec P.',
      'Comparer la charge moyenne au nombre de cœurs (nproc) : 4 sur 4 cœurs est plein, 4 sur 32 est calme.',
      'Préférer systemctl pour arrêter un service plutôt que k dans top.',
    ],
    commonErrors: [
      { error: 'Un processus à plus de 100 % de CPU', cause: 'top compte par cœur : 250 % signifie deux cœurs et demi occupés.', fix: 'Appuyer sur Maj+I pour basculer en pourcentage du total, ou comparer au nombre de cœurs.' },
    ],
    parameters: [
      { flag: '-d secondes', description: 'Intervalle de rafraîchissement.', riskLevel: 'none' },
      { flag: '-p PID', description: 'Ne suit que les processus indiqués.', riskLevel: 'none' },
      { flag: '-u utilisateur', description: 'Ne montre que les processus d’un compte.', riskLevel: 'none' },
      { flag: '-b -n 1', description: 'Mode non interactif, une seule mesure : utilisable dans un script.', riskLevel: 'none' },
      { flag: 'k (touche)', description: 'Envoie un signal au processus choisi.', riskLevel: 'high' },
    ],
    examples: [
      { title: 'Le serveur rame : processeur, mémoire ou disque ?', code: 'top -d 2\n# en-tête : load average, %Cpu(s) us/sy/wa, MiB Mem\n# puis P (tri processeur) ou M (tri mémoire)', explanation: 'Un wa élevé oriente vers le disque, une colonne available faible vers la mémoire, un us élevé vers un processus gourmand qu’on identifie en tête de liste.', isRealCase: true },
    ],
    alternatives: [
      { slug: 'linux-ps', note: 'Pour une liste figée et filtrable des processus.' },
      { slug: 'linux-free', note: 'Pour la mémoire seule, avec la colonne available.' },
    ],
    sources: [man('top')],
  },

  {
    slug: 'linux-ln', name: 'ln', platform: 'linux', shell: 'bash', difficulty: 'intermediate', requiresAdmin: false,
    summary: 'Crée un lien vers un fichier : lien symbolique (raccourci vers un chemin) ou lien physique (second nom du même fichier).',
    history: 'Présente depuis les premiers Unix pour les liens physiques ; les liens symboliques sont arrivés avec 4.2BSD (1983).',
    internals: 'Un lien physique est une seconde entrée de répertoire qui pointe vers le même inode : le fichier n’est effacé que quand son dernier nom disparaît. Un lien symbolique est un petit fichier qui contient un chemin, résolu à chaque accès : il casse si la cible est déplacée.',
    syntax: 'ln [-s] [-f] [-n] cible nom_du_lien',
    why: 'Activer une configuration sans la copier (sites-enabled → sites-available), basculer entre deux versions d’une application en changeant un seul lien, ou rendre un outil accessible depuis le PATH.',
    whenToUse: 'Pour pointer vers un fichier qui doit rester unique. Pour une copie indépendante, utiliser cp.',
    context: 'Il faut le droit d’écriture dans le répertoire où le lien est créé. Les liens physiques ne traversent pas les systèmes de fichiers et ne s’appliquent pas aux répertoires.',
    riskLevel: 'medium',
    risks: [
      { level: 'low', text: 'Créer un lien ne modifie pas la cible.' },
      { level: 'medium', text: 'ln -sf remplace sans prévenir un fichier existant portant le nom du lien.' },
      { level: 'medium', text: 'Un chemin relatif est résolu depuis le répertoire du lien, pas depuis celui où l’on tape la commande : le lien pointe alors dans le vide.' },
    ],
    bestPractices: [
      'Toujours mettre la cible en premier, le lien en second (comme cp).',
      'Vérifier le résultat avec ls -l : la flèche montre la cible.',
      'Pour basculer une version de façon atomique : ln -sfn nouvelle_version courant.',
      'Utiliser des chemins absolus sauf si l’ensemble doit pouvoir être déplacé.',
    ],
    commonErrors: [
      { error: 'Lien rouge dans ls, ou « No such file or directory » en le suivant', cause: 'Le lien symbolique pointe vers un chemin inexistant (cible déplacée ou chemin relatif mal calculé).', fix: 'Vérifier avec readlink -f lien, puis recréer le lien avec le bon chemin.' },
    ],
    parameters: [
      { flag: '-s', description: 'Crée un lien symbolique (sinon, un lien physique).', riskLevel: 'low' },
      { flag: '-f', description: 'Remplace le fichier existant qui porte le nom du lien.', riskLevel: 'medium' },
      { flag: '-n', description: 'Traite un lien existant vers un répertoire comme un fichier (indispensable pour le remplacer).', riskLevel: 'low' },
      { flag: '-r', description: 'Calcule automatiquement un chemin relatif.', riskLevel: 'none' },
    ],
    examples: [
      { title: 'Activer un site nginx', code: 'sudo ln -s /etc/nginx/sites-available/monsite /etc/nginx/sites-enabled/\nsudo nginx -t && sudo systemctl reload nginx', explanation: 'Le fichier reste unique dans sites-available ; le désactiver revient à supprimer le lien. nginx -t vérifie avant de recharger.', isRealCase: true },
      { title: 'Basculer vers une nouvelle version d’une application', code: 'ln -sfn /srv/app/releases/2026-12-01 /srv/app/current', explanation: 'Le lien current change de cible en une opération ; revenir en arrière revient à le refaire pointer vers la version précédente.', isRealCase: false },
    ],
    alternatives: [
      { slug: 'linux-cp', note: 'Pour une copie indépendante de l’original.' },
      { slug: 'linux-ls', note: 'Pour voir où pointe un lien (ls -l).' },
    ],
    sources: [man('ln'), man('symlink', 7)],
  },

  {
    slug: 'linux-sed', name: 'sed', platform: 'linux', shell: 'bash', difficulty: 'intermediate', requiresAdmin: false,
    summary: 'Transforme du texte ligne par ligne : remplacer, supprimer ou extraire des lignes, dans un flux ou directement dans un fichier.',
    history: 'Écrit par Lee McMahon aux Bell Labs en 1973-1974. Son nom signifie « stream editor » : il applique les commandes de l’éditeur ed à un flux.',
    internals: 'sed lit une ligne dans son espace de travail, applique la suite de commandes, écrit le résultat, puis passe à la ligne suivante. Avec -i, GNU sed écrit dans un fichier temporaire puis le renomme à la place de l’original.',
    syntax: 'sed [-n] [-E] [-i[suffixe]] \'commande\' [fichier…]',
    why: 'Modifier la même ligne dans cent fichiers, corriger une valeur dans une configuration depuis un script, ou extraire une plage de lignes d’un journal.',
    whenToUse: 'Pour des remplacements simples et répétables. Pour des fichiers structurés (YAML, JSON), un outil dédié (yq, jq) évite de casser la syntaxe ; pour de simples recherches, grep suffit.',
    context: 'Disponible partout. La syntaxe de -i diffère entre GNU sed (Linux) et BSD sed (macOS).',
    riskLevel: 'high',
    risks: [
      { level: 'none', text: 'Sans -i, sed n’affiche que le résultat et ne modifie rien.' },
      { level: 'high', text: 'Avec -i, le fichier est réécrit sur place ; une expression trop large modifie des lignes inattendues, sans annulation.' },
    ],
    bestPractices: [
      'Tester sans -i et relire la sortie (ou la comparer avec diff) avant de modifier le fichier.',
      'Utiliser -i.bak pour garder une copie de l’original.',
      'Ancrer les motifs (^ et $) pour ne toucher que les lignes voulues.',
      'Changer de délimiteur pour les chemins : s#/ancien#/nouveau# évite d’échapper chaque barre oblique.',
    ],
    commonErrors: [
      { error: 'sed: -e expression #1, char N: unknown option to `s\'', cause: 'Le motif ou le remplacement contient le délimiteur /, par exemple un chemin.', fix: 'Choisir un autre délimiteur : sed \'s#/var/www#/srv/www#\'.' },
      { error: 'Le service ne démarre plus après un sed -i', cause: 'Le remplacement a touché d’autres lignes que prévu (motif non ancré, ligne commentée).', fix: 'Restaurer depuis la copie .bak, puis refaire avec un motif ancré, testé sans -i.' },
    ],
    parameters: [
      { flag: 's/motif/remplacement/g', description: 'Remplace le motif (g : toutes les occurrences de la ligne).', riskLevel: 'none' },
      { flag: '-n … p', description: 'N’affiche que les lignes demandées explicitement.', riskLevel: 'none' },
      { flag: '-E', description: 'Expressions régulières étendues.', riskLevel: 'none' },
      { flag: '-i[.bak]', description: 'Modifie le fichier sur place, avec copie de sauvegarde si un suffixe est donné.', riskLevel: 'high' },
      { flag: '/motif/d', description: 'Supprime les lignes correspondantes (dans la sortie, ou dans le fichier avec -i).', riskLevel: 'medium' },
    ],
    examples: [
      { title: 'Changer un paramètre de configuration en deux temps', code: 'sed -E \'s/^#?PasswordAuthentication .*/PasswordAuthentication no/\' /etc/ssh/sshd_config | diff /etc/ssh/sshd_config -\n# si le diff ne montre que la ligne voulue :\nsudo sed -E -i.bak \'s/^#?PasswordAuthentication .*/PasswordAuthentication no/\' /etc/ssh/sshd_config\nsudo sshd -t && sudo systemctl reload ssh', explanation: 'diff montre exactement ce qui changerait ; -i.bak garde l’original ; sshd -t vérifie la syntaxe avant le rechargement, pour ne pas se fermer la porte.', isRealCase: true },
      { title: 'Extraire une plage horaire d’un journal', code: 'sed -n \'/^2026-12-01 14:00/,/^2026-12-01 14:15/p\' app.log', explanation: '-n et p n’affichent que les lignes entre les deux motifs : le quart d’heure de l’incident.', isRealCase: false },
    ],
    alternatives: [
      { slug: 'linux-grep', note: 'Pour seulement trouver des lignes, sans les transformer.' },
      { slug: 'linux-cp', note: 'Pour sauvegarder un fichier avant une modification sur place.' },
    ],
    sources: [{ title: 'GNU sed manual', url: 'https://www.gnu.org/software/sed/manual/sed.html', publisher: 'GNU' }],
  },

  {
    slug: 'linux-crontab', name: 'crontab', platform: 'linux', shell: 'bash', difficulty: 'intermediate', requiresAdmin: false,
    summary: 'Affiche ou modifie la liste des tâches planifiées d’un utilisateur, exécutées par le démon cron.',
    history: 'cron existe depuis Unix Version 7 (1979) ; la version de Paul Vixie (1987) a introduit les crontabs par utilisateur, encore utilisées aujourd’hui.',
    internals: 'crontab -e ouvre une copie de la table dans votre éditeur, vérifie la syntaxe puis l’installe dans /var/spool/cron. Chaque minute, cron lit les tables et lance les tâches dont l’heure correspond, avec un environnement minimal (PATH réduit, pas de profil).',
    syntax: 'crontab [-u utilisateur] -l | -e | -r      ligne : minute heure jour mois jour_semaine commande',
    why: 'Automatiser une sauvegarde nocturne, une purge ou un rapport sans intervention humaine.',
    whenToUse: 'Pour une tâche simple et régulière d’un utilisateur. Pour un service système avec dépendances, journalisation et rattrapage des exécutions manquées, préférer un timer systemd.',
    context: 'Chaque utilisateur a sa propre table. -u pour gérer celle d’un autre compte demande root. L’accès peut être restreint par /etc/cron.allow et cron.deny.',
    riskLevel: 'high',
    risks: [
      { level: 'none', text: 'crontab -l ne fait que lister.' },
      { level: 'high', text: 'crontab -r supprime toute la table sans confirmation ; la touche r est voisine de e sur le clavier.' },
      { level: 'medium', text: 'Une tâche mal planifiée (* au lieu de 0 dans la minute) s’exécute 60 fois par heure.' },
    ],
    bestPractices: [
      'Sauvegarder la table avant de la modifier : crontab -l > ~/crontab.bak',
      'Utiliser des chemins absolus : cron ne charge pas votre PATH.',
      'Rediriger la sortie vers un journal (>> /var/log/tache.log 2>&1) pour savoir ce qui s’est passé.',
      'Vérifier une expression avec un outil de traduction avant de l’enregistrer.',
    ],
    commonErrors: [
      { error: 'Le script marche à la main mais pas dans cron', cause: 'Environnement différent : PATH réduit, pas de variables du profil, répertoire courant différent.', fix: 'Utiliser des chemins absolus, définir PATH en tête de la table, et journaliser la sortie pour voir l’erreur.' },
      { error: 'Toutes les tâches ont disparu', cause: 'crontab -r lancé à la place de crontab -e.', fix: 'Restaurer avec crontab ~/crontab.bak si une sauvegarde existe ; sinon, reconstruire depuis la documentation ou les journaux de cron.' },
    ],
    parameters: [
      { flag: '-l', description: 'Affiche la table.', riskLevel: 'none' },
      { flag: '-e', description: 'Modifie la table dans l’éditeur, avec vérification de syntaxe.', riskLevel: 'medium' },
      { flag: '-r', description: 'Supprime toute la table.', riskLevel: 'high' },
      { flag: '-u utilisateur', description: 'Agit sur la table d’un autre compte (root).', riskLevel: 'medium' },
    ],
    examples: [
      { title: 'Sauvegarde nocturne journalisée', code: 'crontab -l > ~/crontab.bak\ncrontab -e\n# ajouter :\n30 2 * * * /usr/local/bin/sauvegarde.sh >> /var/log/sauvegarde.log 2>&1', explanation: 'La tâche tourne chaque jour à 2 h 30. La sortie et les erreurs vont dans un journal : sans cela, un échec passe inaperçu.', isRealCase: true },
    ],
    alternatives: [
      { slug: 'linux-systemctl', note: 'Pour des timers systemd : rattrapage, dépendances et journalisation intégrés.' },
      { slug: 'linux-journalctl', note: 'Pour voir si cron a bien lancé la tâche (journalctl -u cron).' },
    ],
    sources: [man('crontab'), man('crontab', 5)],
  },

  {
    slug: 'linux-useradd', name: 'useradd', platform: 'linux', shell: 'bash', difficulty: 'intermediate', requiresAdmin: true,
    summary: 'Crée un compte utilisateur, avec son répertoire personnel, son shell et ses groupes.',
    history: 'Issue de la suite shadow-utils (1989), qui a déplacé les mots de passe chiffrés de /etc/passwd vers /etc/shadow, lisible par root seul.',
    internals: 'useradd ajoute une ligne dans /etc/passwd, /etc/shadow et /etc/group, choisit un identifiant libre, puis, avec -m, crée le répertoire personnel en copiant /etc/skel. Les valeurs par défaut viennent de /etc/default/useradd et /etc/login.defs.',
    syntax: 'sudo useradd [-m] [-s shell] [-G groupes] [-c commentaire] nom',
    why: 'Donner à chaque personne et à chaque service son propre compte, pour tracer qui fait quoi et limiter ce que chacun peut toucher.',
    whenToUse: 'Dans un script ou une recette d’installation. Sur Debian et Ubuntu, adduser est plus guidé pour une création à la main. Pour modifier un compte existant, usermod.',
    context: 'Root nécessaire. Le nom doit respecter les règles de la distribution (minuscules, chiffres, tirets).',
    riskLevel: 'medium',
    risks: [
      { level: 'low', text: 'Créer un compte sans mot de passe ni clé ne permet pas encore de se connecter.' },
      { level: 'medium', text: 'Ajouter le compte aux groupes sudo, wheel ou docker lui donne de fait les droits root.' },
      { level: 'medium', text: 'Un compte de service avec un shell interactif et un mot de passe faible devient une porte d’entrée.' },
    ],
    bestPractices: [
      'Ajouter -m pour créer le répertoire personnel (ce n’est pas le défaut partout).',
      'Pour un compte de service : --system --shell /usr/sbin/nologin, sans mot de passe.',
      'Préférer une clé SSH à un mot de passe, déposée dans ~/.ssh/authorized_keys.',
      'Vérifier le résultat avec id nom.',
    ],
    commonErrors: [
      { error: 'useradd: user \'nom\' already exists', cause: 'Le compte existe déjà, éventuellement créé par un paquet.', fix: 'Vérifier avec id nom, puis modifier le compte avec usermod plutôt que de le recréer.' },
      { error: 'L’utilisateur se connecte sans répertoire personnel (/ comme dossier)', cause: 'Le compte a été créé sans -m.', fix: 'sudo mkhomedir_helper nom, ou créer le dossier et le donner au compte avec chown.' },
    ],
    parameters: [
      { flag: '-m', description: 'Crée le répertoire personnel à partir de /etc/skel.', riskLevel: 'low' },
      { flag: '-s shell', description: 'Shell de connexion (/bin/bash, ou /usr/sbin/nologin pour un service).', riskLevel: 'low' },
      { flag: '-G groupes', description: 'Groupes secondaires, séparés par des virgules.', riskLevel: 'medium' },
      { flag: '--system', description: 'Compte de service : identifiant bas, pas d’expiration.', riskLevel: 'low' },
      { flag: '-c "commentaire"', description: 'Nom complet ou description.', riskLevel: 'none' },
    ],
    examples: [
      { title: 'Créer un compte de service sans connexion possible', code: 'sudo useradd --system --no-create-home --shell /usr/sbin/nologin monapp\nid monapp', explanation: 'Le service tourne sous ce compte dédié ; personne ne peut ouvrir de session avec. id confirme l’identifiant et les groupes.', isRealCase: true },
      { title: 'Créer un compte d’administrateur nommé', code: 'sudo useradd -m -s /bin/bash -c "Alice Martin" -G sudo amartin\nsudo install -d -m 700 -o amartin -g amartin /home/amartin/.ssh', explanation: 'Un compte par personne permet de tracer les actions ; le groupe sudo donne les droits d’administration, à n’accorder qu’aux bonnes personnes.', isRealCase: false },
    ],
    alternatives: [
      { slug: 'linux-sudo', note: 'Pour définir précisément ce que le nouveau compte pourra lancer en root.' },
      { slug: 'linux-chown', note: 'Pour donner au compte les fichiers dont il a besoin.' },
    ],
    sources: [man('useradd', 8)],
  },

  {
    slug: 'linux-ping', name: 'ping', platform: 'linux', shell: 'bash', difficulty: 'beginner', requiresAdmin: false,
    summary: 'Envoie des paquets ICMP « echo » à une machine et mesure le temps de réponse et les pertes.',
    history: 'Écrit par Mike Muuss en 1983, nommé d’après le son d’un sonar. La version Linux fait partie d’iputils.',
    internals: 'ping envoie un paquet ICMP Echo Request et attend l’Echo Reply. Il affiche le temps aller-retour de chaque paquet, puis un résumé : pertes, temps minimal, moyen, maximal et écart (mdev).',
    syntax: 'ping [-c nombre] [-i intervalle] [-4|-6] hôte',
    why: 'Vérifier en quelques secondes qu’une machine est joignable, que le nom se résout, et si la liaison perd des paquets ou varie en latence.',
    whenToUse: 'Au début d’un diagnostic réseau. Un ping qui échoue ne prouve pas que la machine est éteinte : beaucoup de pare-feu bloquent ICMP. Pour tester un service, utiliser curl ou un test de port.',
    context: 'Disponible partout. Sur les distributions récentes, pas besoin de root (sockets ICMP non privilégiées ou capacité accordée au binaire).',
    riskLevel: 'low',
    risks: [
      { level: 'none', text: 'Quelques paquets de test, sans effet sur la machine visée.' },
      { level: 'low', text: 'Un intervalle très court (-i 0.01, -f en root) envoie un flot qui peut saturer un lien lent ou être pris pour une attaque.' },
    ],
    bestPractices: [
      'Toujours limiter avec -c : sans lui, ping tourne jusqu’à Ctrl+C.',
      'Tester dans l’ordre : passerelle, DNS, puis Internet, pour localiser la panne.',
      'Regarder mdev et les pertes, pas seulement le temps moyen : une liaison instable se voit là.',
    ],
    commonErrors: [
      { error: 'ping: nom: Name or service not known', cause: 'Le nom ne se résout pas : problème DNS, pas forcément réseau.', fix: 'Tester avec l’adresse IP ; si elle répond, diagnostiquer la résolution avec dig.' },
      { error: 'Destination Host Unreachable', cause: 'La passerelle ou la machine locale ne trouve pas de chemin (machine éteinte sur le même réseau, mauvaise route).', fix: 'Vérifier l’adresse, ip route et la passerelle ; tester la passerelle elle-même.' },
    ],
    parameters: [
      { flag: '-c N', description: 'Envoie N paquets puis s’arrête.', riskLevel: 'none' },
      { flag: '-i secondes', description: 'Intervalle entre deux paquets (minimum 0,2 s sans root).', riskLevel: 'low' },
      { flag: '-4 / -6', description: 'Force IPv4 ou IPv6.', riskLevel: 'none' },
      { flag: '-s taille', description: 'Taille des données, utile pour tester la MTU avec -M do.', riskLevel: 'none' },
      { flag: '-W secondes', description: 'Délai d’attente d’une réponse.', riskLevel: 'none' },
    ],
    examples: [
      { title: 'Localiser une panne d’accès Internet', code: 'ip route | grep default     # passerelle\nping -c 3 192.168.1.1        # la passerelle répond ?\nping -c 3 1.1.1.1            # Internet par adresse ?\nping -c 3 exemple.fr         # et par nom ?', explanation: 'Chaque étape isole un maillon : réseau local, sortie Internet, puis DNS. La première qui échoue désigne le coupable.', isRealCase: true },
    ],
    alternatives: [
      { slug: 'linux-dig', note: 'Quand le nom ne se résout pas.' },
      { slug: 'linux-curl', note: 'Pour tester un service web quand ICMP est filtré.' },
      { slug: 'windows-ping', note: 'Équivalent sous Windows.' },
    ],
    sources: [man('ping', 8)],
  },

  {
    slug: 'linux-tcpdump', name: 'tcpdump', platform: 'linux', shell: 'bash', difficulty: 'advanced', requiresAdmin: true,
    summary: 'Capture et affiche les paquets qui passent sur une interface réseau, avec des filtres précis.',
    history: 'Écrit au Lawrence Berkeley Laboratory en 1988, avec la bibliothèque libpcap, devenue la base de Wireshark et de nombreux outils.',
    internals: 'tcpdump ouvre une socket de capture sur l’interface et compile le filtre en programme BPF, exécuté dans le noyau : seuls les paquets retenus sont copiés vers l’espace utilisateur. -w enregistre les paquets bruts au format pcap, lisible par Wireshark.',
    syntax: 'sudo tcpdump [-i interface] [-n] [-c N] [-w fichier.pcap] [filtre]',
    why: 'Prouver ce qui circule réellement : la requête part-elle ? Une réponse revient-elle ? Le pare-feu la bloque-t-il ? C’est l’arbitre quand chaque équipe dit « chez moi tout va bien ».',
    whenToUse: 'Quand les outils plus simples (ping, curl, ss) ne suffisent pas à expliquer un problème. Pour analyser confortablement une capture, l’ouvrir ensuite dans Wireshark.',
    context: 'Root ou capacités CAP_NET_RAW et CAP_NET_ADMIN nécessaires. La capture doit être faite sur une machine que l’on administre, dans le cadre de son travail.',
    riskLevel: 'high',
    risks: [
      { level: 'medium', text: 'Une capture sans filtre sur un serveur chargé consomme du processeur et peut remplir le disque avec -w.' },
      { level: 'high', text: 'Les paquets peuvent contenir des données personnelles et des identifiants transmis en clair : une capture est une donnée sensible (RGPD) à protéger et à supprimer après usage.' },
    ],
    bestPractices: [
      'Toujours filtrer (hôte, port) et limiter avec -c ou une durée.',
      'Ajouter -n pour ne pas résoudre les noms, ce qui ajouterait du trafic DNS et de la lenteur.',
      'Avec -w, faire tourner les fichiers (-C taille -W nombre) pour ne pas remplir le disque.',
      'Ne partager une capture qu’après l’avoir réduite à l’échange utile ; la supprimer une fois le problème résolu.',
    ],
    commonErrors: [
      { error: 'tcpdump: eth0: You don\'t have permission to capture on that device', cause: 'Commande lancée sans droits suffisants.', fix: 'Relancer avec sudo.' },
      { error: 'Aucun paquet capturé alors que le trafic existe', cause: 'Mauvaise interface (le trafic passe par ens192, docker0, un VPN…).', fix: 'Lister les interfaces avec tcpdump -D ou ip -br link, ou capturer sur -i any pour vérifier.' },
    ],
    parameters: [
      { flag: '-i interface', description: 'Interface à écouter (any pour toutes).', riskLevel: 'low' },
      { flag: '-n', description: 'N’effectue pas de résolution de noms ni de ports.', riskLevel: 'none' },
      { flag: '-c N', description: 'S’arrête après N paquets.', riskLevel: 'none' },
      { flag: '-w fichier', description: 'Enregistre les paquets bruts dans un fichier pcap.', riskLevel: 'high' },
      { flag: '-A', description: 'Affiche le contenu des paquets en texte.', riskLevel: 'high' },
      { flag: 'host / port / tcp', description: 'Filtres BPF : host 10.0.0.5 and port 443.', riskLevel: 'none' },
    ],
    examples: [
      { title: 'La base de données reçoit-elle les connexions de l’application ?', code: 'sudo tcpdump -i any -n -c 20 \'host 10.0.2.15 and tcp port 5432\'', explanation: 'Des paquets SYN sans réponse SYN-ACK indiquent un filtrage ou un service absent ; des RST indiquent un refus actif. On sait alors de quel côté chercher.', isRealCase: true },
    ],
    alternatives: [
      { slug: 'linux-ss', note: 'Pour voir les connexions établies sans capturer leur contenu.' },
      { slug: 'linux-curl', note: 'Pour tester un service HTTP avant de descendre au niveau des paquets.' },
    ],
    sources: [{ title: 'tcpdump(1)', url: 'https://www.tcpdump.org/manpages/tcpdump.1.html', publisher: 'tcpdump.org' }],
  },

  {
    slug: 'linux-ufw', name: 'ufw', platform: 'linux', shell: 'bash', difficulty: 'intermediate', requiresAdmin: true,
    summary: 'Configure simplement le pare-feu d’une machine Ubuntu ou Debian : autoriser ou bloquer des ports et des adresses.',
    history: 'Uncomplicated Firewall a été créé pour Ubuntu 8.04 (2008) afin de simplifier iptables. Il pilote aujourd’hui iptables ou nftables selon le système.',
    internals: 'ufw traduit des règles lisibles (allow 22/tcp) en chaînes du pare-feu du noyau, les enregistre dans /etc/ufw et les recharge au démarrage. La politique par défaut décide du sort de tout ce qu’aucune règle n’autorise.',
    syntax: 'sudo ufw <status|enable|disable|allow|deny|delete|reload> [règle]',
    why: 'N’exposer que les services nécessaires : un serveur web n’a besoin d’ouvrir que 80, 443 et l’accès d’administration.',
    whenToUse: 'Sur un serveur Ubuntu ou Debian pour un filtrage simple. Sur Red Hat, l’équivalent est firewall-cmd ; pour des règles complexes, nftables directement.',
    context: 'Root nécessaire. Activé à distance, ufw peut couper votre propre session SSH si le port n’est pas autorisé avant.',
    riskLevel: 'critical',
    risks: [
      { level: 'none', text: 'ufw status ne fait que lister.' },
      { level: 'critical', text: 'ufw enable sans avoir autorisé SSH coupe l’accès à distance : il faut alors une console physique ou celle de l’hébergeur.' },
      { level: 'high', text: 'ufw disable ou une règle allow trop large expose tous les services de la machine.' },
    ],
    bestPractices: [
      'Autoriser SSH avant d’activer : sudo ufw allow OpenSSH.',
      'Limiter l’administration aux adresses connues : allow from 203.0.113.0/24 to any port 22.',
      'Vérifier avec ufw status numbered avant et après chaque changement.',
      'Garder une console de secours (hébergeur, KVM) ouverte pendant la première activation.',
    ],
    commonErrors: [
      { error: 'Connexion SSH perdue juste après ufw enable', cause: 'Aucune règle n’autorisait le port SSH, et la politique par défaut refuse les entrées.', fix: 'Depuis la console de l’hébergeur : sudo ufw allow OpenSSH, puis vérifier ufw status.' },
      { error: 'Un conteneur Docker reste accessible malgré ufw deny', cause: 'Docker insère ses propres règles avant celles d’ufw pour les ports publiés.', fix: 'Publier le port sur 127.0.0.1 seulement (-p 127.0.0.1:8080:80), ou filtrer dans la chaîne DOCKER-USER.' },
    ],
    parameters: [
      { flag: 'status verbose|numbered', description: 'Affiche l’état, les politiques et les règles numérotées.', riskLevel: 'none' },
      { flag: 'allow port/proto', description: 'Autorise un port (allow 443/tcp) ou un profil (allow OpenSSH).', riskLevel: 'high' },
      { flag: 'deny / reject', description: 'Bloque silencieusement ou en répondant un refus.', riskLevel: 'medium' },
      { flag: 'delete N', description: 'Supprime la règle numéro N.', riskLevel: 'high' },
      { flag: 'enable', description: 'Active le pare-feu, au démarrage aussi.', riskLevel: 'critical' },
      { flag: 'disable', description: 'Désactive tout le filtrage.', riskLevel: 'high' },
    ],
    examples: [
      { title: 'Protéger un serveur web sans se couper l’accès', code: 'sudo ufw default deny incoming\nsudo ufw default allow outgoing\nsudo ufw allow OpenSSH\nsudo ufw allow 80,443/tcp\nsudo ufw enable\nsudo ufw status verbose', explanation: 'SSH est autorisé avant l’activation, puis seuls le web et l’administration restent ouverts. Le status final confirme les règles en place.', isRealCase: true },
    ],
    alternatives: [
      { slug: 'linux-ss', note: 'Pour voir quels services écoutent avant de décider quoi ouvrir.' },
      { slug: 'windows-netsh-advfirewall', note: 'Équivalent pour le pare-feu Windows.' },
    ],
    sources: [{ title: 'ufw(8)', url: 'https://manpages.ubuntu.com/manpages/noble/man8/ufw.8.html', publisher: 'Ubuntu' }],
  },

  {
    slug: 'linux-openssl', name: 'openssl', platform: 'linux', shell: 'bash', difficulty: 'advanced', requiresAdmin: false,
    summary: 'Boîte à outils TLS : vérifier le certificat d’un serveur, lire un certificat, générer une clé ou une demande de certificat.',
    history: 'Dérivé de SSLeay (Eric Young et Tim Hudson, 1995), OpenSSL est né en 1998. La faille Heartbleed (2014) a conduit à un financement et à un audit accrus.',
    internals: 'openssl est un ensemble de sous-commandes au-dessus de la bibliothèque libssl/libcrypto. s_client ouvre une vraie connexion TLS et affiche la chaîne de certificats reçue ; x509 décode un certificat ; req et genpkey produisent clés et demandes de signature.',
    syntax: 'openssl <s_client|x509|req|genpkey|verify> [options]',
    why: 'La plupart des erreurs HTTPS (certificat expiré, chaîne incomplète, mauvais nom) se lisent directement dans ce que le serveur envoie. openssl le montre sans navigateur.',
    whenToUse: 'Pour diagnostiquer un certificat, vérifier une date d’expiration ou préparer un certificat. Pour un simple test HTTP, curl -v suffit souvent ; pour obtenir un certificat public, un client ACME (certbot) automatise tout.',
    context: 'Disponible presque partout. Aucun droit particulier, sauf pour lire des clés privées protégées.',
    riskLevel: 'high',
    risks: [
      { level: 'none', text: 's_client, x509 -noout et verify ne font que lire.' },
      { level: 'medium', text: 'Écrire une clé avec -out sur un fichier existant écrase l’ancienne : le certificat associé devient inutilisable.' },
      { level: 'high', text: 'Une clé privée générée sans protection et laissée lisible (droits 644, dépôt Git) permet d’usurper le serveur.' },
    ],
    bestPractices: [
      'Passer -servername avec s_client : sans SNI, le serveur peut renvoyer un autre certificat.',
      'Protéger les clés privées : chmod 600, jamais dans un dépôt.',
      'Surveiller les dates d’expiration plutôt que de les découvrir le jour J.',
    ],
    commonErrors: [
      { error: 'verify error:num=20:unable to get local issuer certificate', cause: 'Le serveur n’envoie pas le certificat intermédiaire, ou l’autorité n’est pas connue du client.', fix: 'Configurer le serveur avec la chaîne complète (fullchain) ; pour une autorité interne, passer -CAfile.' },
      { error: 'Le site présente le certificat d’un autre domaine', cause: 'Plusieurs sites sur la même adresse et requête sans SNI, ou mauvais bloc de configuration.', fix: 'Retester avec -servername ; si le problème persiste, corriger le serveur virtuel concerné.' },
    ],
    parameters: [
      { flag: 's_client -connect hôte:443', description: 'Ouvre une connexion TLS et affiche la chaîne reçue.', riskLevel: 'none' },
      { flag: '-servername nom', description: 'Envoie le nom demandé (SNI).', riskLevel: 'none' },
      { flag: 'x509 -noout -dates -subject', description: 'Lit les dates de validité et le sujet d’un certificat.', riskLevel: 'none' },
      { flag: 'genpkey -out clé', description: 'Génère une clé privée.', riskLevel: 'high' },
      { flag: 'req -new', description: 'Crée une demande de signature (CSR).', riskLevel: 'medium' },
    ],
    examples: [
      { title: 'Quand le certificat du site expire-t-il, et la chaîne est-elle complète ?', code: 'openssl s_client -connect exemple.fr:443 -servername exemple.fr </dev/null 2>/dev/null | openssl x509 -noout -subject -issuer -dates', explanation: 'notAfter donne la date d’expiration ; l’émetteur et la ligne « Verify return code » de s_client indiquent si la chaîne est reconnue.', isRealCase: true },
    ],
    alternatives: [
      { slug: 'linux-curl', note: 'Pour tester le site de bout en bout (curl -v affiche aussi la négociation TLS).' },
    ],
    sources: [{ title: 'openssl(1)', url: 'https://docs.openssl.org/3.0/man1/openssl/', publisher: 'OpenSSL' }],
  },

  {
    slug: 'linux-dmesg', name: 'dmesg', platform: 'linux', shell: 'bash', difficulty: 'intermediate', requiresAdmin: false,
    summary: 'Affiche les messages du noyau : détection du matériel, erreurs de disque, arrêts pour manque de mémoire.',
    history: 'Présente depuis les premiers Unix (« display message »). La version Linux fait partie d’util-linux et sait afficher des dates lisibles depuis 2011.',
    internals: 'Le noyau écrit ses messages dans un tampon circulaire en mémoire (ring buffer). dmesg le lit via /dev/kmsg ou syslog(2). Le tampon est de taille fixe : les messages les plus anciens disparaissent ; journald les conserve s’il est actif.',
    syntax: 'dmesg [-T] [-l niveaux] [-w] [-H]',
    why: 'Les problèmes matériels et noyau (disque qui renvoie des erreurs d’entrée-sortie, clé USB reconnue ou non, processus tué par l’OOM killer) n’apparaissent souvent nulle part ailleurs.',
    whenToUse: 'Après un branchement de matériel, une erreur d’entrée-sortie ou un arrêt inexpliqué de processus. Pour l’historique sur plusieurs démarrages, journalctl -k -b -1.',
    context: 'Sur beaucoup de distributions récentes, la lecture est réservée à root (kernel.dmesg_restrict=1) : utiliser sudo.',
    riskLevel: 'medium',
    risks: [
      { level: 'none', text: 'La lecture ne modifie rien.' },
      { level: 'medium', text: 'dmesg -C vide le tampon : les messages utiles au diagnostic sont perdus s’ils n’ont pas été enregistrés ailleurs.' },
    ],
    bestPractices: [
      'Utiliser -T pour des dates lisibles (approximatives après une mise en veille).',
      'Filtrer les niveaux graves : dmesg -l err,crit,alert,emerg.',
      'Suivre en direct avec -w pendant qu’on branche un périphérique.',
      'Ne pas vider le tampon sur une machine en incident.',
    ],
    commonErrors: [
      { error: 'dmesg: read kernel buffer failed: Operation not permitted', cause: 'La lecture du tampon est réservée à root sur cette distribution.', fix: 'sudo dmesg, ou journalctl -k pour un utilisateur du groupe adm ou systemd-journal.' },
    ],
    parameters: [
      { flag: '-T', description: 'Dates lisibles au lieu de secondes depuis le démarrage.', riskLevel: 'none' },
      { flag: '-l niveaux', description: 'Filtre par niveau (err, warn, info…).', riskLevel: 'none' },
      { flag: '-w', description: 'Suit les nouveaux messages en direct.', riskLevel: 'none' },
      { flag: '-H', description: 'Affichage lisible avec pagination et couleurs.', riskLevel: 'none' },
      { flag: '-C', description: 'Vide le tampon des messages.', riskLevel: 'medium' },
    ],
    examples: [
      { title: 'Le disque est-il en train de lâcher ?', code: 'sudo dmesg -T -l err,crit | grep -iE \'i/o error|ata|nvme|sd[a-z]\'', explanation: 'Des « I/O error » ou des réinitialisations de lien répétées sur le même disque annoncent une panne : sauvegarder d’abord, puis vérifier avec smartctl.', isRealCase: true },
    ],
    alternatives: [
      { slug: 'linux-journalctl', note: 'Pour les messages du noyau des démarrages précédents (journalctl -k -b -1).' },
      { slug: 'linux-free', note: 'Pour confirmer un manque de mémoire après un arrêt par l’OOM killer.' },
    ],
    sources: [man('dmesg')],
  },

  {
    slug: 'linux-lsof', name: 'lsof', platform: 'linux', shell: 'bash', difficulty: 'intermediate', requiresAdmin: false,
    summary: 'Liste les fichiers ouverts par les processus : fichiers, répertoires, sockets réseau et périphériques.',
    history: 'Écrit par Vic Abell en 1994, porté sur la plupart des Unix. Sous Unix « tout est fichier », d’où son utilité bien au-delà des fichiers ordinaires.',
    internals: 'lsof parcourt /proc/<pid>/fd et /proc/<pid>/maps de chaque processus et affiche, pour chaque descripteur, son type et sa cible. Sans root, il ne voit que vos propres processus.',
    syntax: 'lsof [-p PID] [-u utilisateur] [-i [:port]] [+D répertoire] [fichier]',
    why: 'Comprendre pourquoi un disque reste plein après suppression d’un gros fichier, pourquoi une partition refuse de se démonter, ou quel programme tient un port.',
    whenToUse: 'Pour trouver qui utilise un fichier, un point de montage ou un port. Pour les seuls ports, ss -ltnp est plus rapide.',
    context: 'Souvent à installer (paquet lsof). sudo nécessaire pour voir les processus des autres utilisateurs.',
    riskLevel: 'none',
    risks: [{ level: 'none', text: 'Lecture seule. Sur une machine avec des millions de fichiers ouverts, un lsof sans filtre peut être long.' }],
    bestPractices: [
      'Toujours filtrer (un fichier, un port, un PID) : la sortie complète est énorme.',
      'Ajouter -n -P pour éviter la résolution des noms et des ports.',
      'Chercher les fichiers supprimés mais encore ouverts avec lsof +L1.',
    ],
    commonErrors: [
      { error: 'df indique un disque plein alors que du ne trouve rien', cause: 'Un fichier supprimé est encore ouvert par un processus (souvent un journal) : l’espace n’est libéré qu’à sa fermeture.', fix: 'sudo lsof +L1 pour trouver le processus, puis le redémarrer proprement (ou recharger le service) pour libérer l’espace.' },
    ],
    parameters: [
      { flag: '-i :port', description: 'Connexions et ports en écoute (tous, ou un port précis).', riskLevel: 'none' },
      { flag: '-p PID', description: 'Fichiers ouverts par un processus.', riskLevel: 'none' },
      { flag: '-u utilisateur', description: 'Fichiers ouverts par les processus d’un compte.', riskLevel: 'none' },
      { flag: '+D répertoire', description: 'Fichiers ouverts sous un répertoire (récursif, lent).', riskLevel: 'none' },
      { flag: '+L1', description: 'Fichiers supprimés mais toujours ouverts.', riskLevel: 'none' },
      { flag: '-n -P', description: 'Pas de résolution de noms ni de ports.', riskLevel: 'none' },
    ],
    examples: [
      { title: 'Retrouver l’espace disque « fantôme »', code: 'sudo lsof -n +L1 | sort -k7 -n | tail', explanation: 'Les dernières lignes montrent les plus gros fichiers supprimés mais encore ouverts, et le processus qui les tient. Le redémarrer libère l’espace.', isRealCase: true },
      { title: 'Pourquoi /mnt/usb refuse-t-il de se démonter ?', code: 'sudo lsof /mnt/usb', explanation: 'Affiche les processus (souvent un shell placé dans ce répertoire) qui utilisent le montage ; il suffit de les fermer ou d’en sortir.', isRealCase: false },
    ],
    alternatives: [
      { slug: 'linux-ss', note: 'Pour les seuls ports et connexions réseau.' },
      { slug: 'linux-du', note: 'Pour l’espace occupé par des fichiers visibles.' },
    ],
    sources: [{ title: 'lsof(8)', url: 'https://lsof.readthedocs.io/en/latest/manpage/', publisher: 'lsof-org' }],
  },

  {
    slug: 'linux-scp', name: 'scp', platform: 'linux', shell: 'bash', difficulty: 'beginner', requiresAdmin: false,
    summary: 'Copie des fichiers entre machines à travers une connexion SSH chiffrée.',
    history: 'Inspirée de rcp (BSD, 1982), sans chiffrement. Depuis OpenSSH 9.0 (2022), scp utilise par défaut le protocole SFTP plutôt que l’ancien protocole SCP, jugé fragile.',
    internals: 'scp ouvre une session SSH vers la machine distante, s’authentifie comme ssh, puis transfère les fichiers dans le canal chiffré. Il copie toujours tout le fichier, sans reprise ni comparaison.',
    syntax: 'scp [options] source… destination   (distant : utilisateur@hôte:chemin)',
    why: 'Envoyer un fichier de configuration ou récupérer un journal sur un serveur en une commande, avec le même accès que SSH.',
    whenToUse: 'Pour quelques fichiers, ponctuellement. Pour de gros volumes, des transferts répétés ou une reprise après coupure, utiliser rsync.',
    context: 'Accès SSH à la machine distante. Les droits sont ceux du compte distant utilisé.',
    riskLevel: 'medium',
    risks: [
      { level: 'low', text: 'La copie est chiffrée de bout en bout.' },
      { level: 'medium', text: 'scp écrase sans prévenir un fichier distant de même nom.' },
    ],
    bestPractices: [
      'Vérifier le chemin distant avant d’envoyer : ssh hôte ls -l chemin.',
      'Utiliser -p pour conserver dates et droits.',
      'Passer à rsync dès que le volume ou la fréquence augmente.',
    ],
    commonErrors: [
      { error: 'scp: dest open "/etc/fichier": Permission denied', cause: 'Le compte distant ne peut pas écrire dans ce répertoire.', fix: 'Copier dans un dossier accessible (/tmp ou le répertoire personnel), puis déplacer avec sudo sur le serveur.' },
    ],
    parameters: [
      { flag: '-r', description: 'Copie récursive des répertoires.', riskLevel: 'low' },
      { flag: '-p', description: 'Conserve dates et droits.', riskLevel: 'none' },
      { flag: '-P port', description: 'Port SSH (majuscule, contrairement à ssh -p).', riskLevel: 'none' },
      { flag: '-J bastion', description: 'Passe par une machine intermédiaire.', riskLevel: 'none' },
      { flag: '-i clé', description: 'Clé privée à utiliser.', riskLevel: 'none' },
    ],
    examples: [
      { title: 'Récupérer un journal pour l’analyser localement', code: 'scp admin@web01:/var/log/nginx/error.log ./web01-error.log', explanation: 'Le fichier distant est copié dans le répertoire courant sous un nom qui rappelle sa provenance.', isRealCase: true },
    ],
    alternatives: [
      { slug: 'linux-rsync', note: 'Pour de gros volumes, des transferts répétés ou une reprise possible.' },
      { slug: 'linux-ssh', note: 'Pour agir directement sur le serveur plutôt que copier.' },
    ],
    sources: [{ title: 'scp(1)', url: 'https://man.openbsd.org/scp.1', publisher: 'OpenBSD' }],
  },
];
