// Fiches commandes Linux, cinquième lot : stockage, paquets Red Hat, réseau, archives et environnement.
// Mêmes exigences P-1 que les lots précédents (vérifiées par apps/api/test/contenu.spec.ts).
const man = (page, section = 1) => ({
  title: `${page}(${section})`,
  url: `https://man7.org/linux/man-pages/man${section}/${page}.${section}.html`,
  publisher: 'man7.org',
});

export default [
  {
    slug: 'linux-fsck', name: 'fsck', platform: 'linux', shell: 'bash', difficulty: 'expert', requiresAdmin: true,
    summary: 'Vérifie et répare la structure d’un système de fichiers (ext4 surtout) après un arrêt brutal ou des erreurs disque.',
    history: 'Présente depuis les Unix des années 1980. Sous Linux, fsck est une façade qui appelle l’outil propre à chaque système (e2fsck pour ext2/3/4, xfs_repair pour XFS).',
    internals: 'fsck parcourt les métadonnées : inodes, blocs, répertoires, compteurs de liens. Il compare ce qui est déclaré à ce qui est réellement utilisé et corrige les incohérences ; les fichiers orphelins sont rangés dans lost+found. Sur un système monté en écriture, ces corrections entreraient en conflit avec le noyau.',
    syntax: 'sudo fsck [-n] [-y] périphérique   (volume démonté)',
    why: 'Après une coupure de courant ou des erreurs d’entrée-sortie, un système de fichiers incohérent peut passer en lecture seule ou perdre des données. fsck remet la structure d’aplomb.',
    whenToUse: 'Quand le noyau signale des erreurs de système de fichiers, qu’un volume passe en lecture seule ou que le démarrage le demande. Si le disque lui-même est défaillant (erreurs matérielles dans dmesg), copier d’abord les données.',
    context: 'Root, sur un volume démonté. Pour la racine, au démarrage (mode de secours ou fsck.mode=force) ou depuis un système de secours.',
    riskLevel: 'critical',
    risks: [
      { level: 'none', text: 'fsck -n vérifie sans rien modifier.' },
      { level: 'critical', text: 'Lancer une réparation sur un volume monté en écriture corrompt le système de fichiers.' },
      { level: 'high', text: 'Les réparations peuvent supprimer ou déplacer dans lost+found des fichiers endommagés ; sur un disque qui lâche, l’activité supplémentaire peut aggraver la panne.' },
    ],
    bestPractices: [
      'Vérifier que le volume est démonté (findmnt périphérique ne doit rien renvoyer).',
      'Commencer par fsck -n pour mesurer l’ampleur des dégâts.',
      'Sur un disque qui renvoie des erreurs matérielles, faire une image (ddrescue) et réparer la copie.',
      'Pour XFS, utiliser xfs_repair, pas fsck.',
    ],
    commonErrors: [
      { error: '/dev/sdb1 is mounted. e2fsck: Cannot continue, aborting.', cause: 'Le volume est encore monté ; e2fsck refuse pour ne pas le corrompre.', fix: 'Le démonter (umount), en arrêtant d’abord les services qui l’utilisent ; pour la racine, passer par le démarrage.' },
      { error: 'Le volume repasse en lecture seule peu après la réparation', cause: 'Le disque lui-même produit des erreurs ; la réparation ne traite que le symptôme.', fix: 'Lire dmesg et l’état SMART (smartctl -a), sauvegarder, puis remplacer le disque.' },
    ],
    parameters: [
      { flag: '-n', description: 'Vérifie sans rien modifier.', riskLevel: 'none' },
      { flag: '-y', description: 'Répond oui à toutes les réparations proposées.', riskLevel: 'high' },
      { flag: '-f', description: 'Force la vérification même si le système de fichiers semble propre.', riskLevel: 'low' },
      { flag: '-A', description: 'Vérifie tous les volumes listés dans /etc/fstab.', riskLevel: 'high' },
    ],
    examples: [
      { title: 'Un disque de données passe en lecture seule', code: 'sudo dmesg -T | grep -i -E \'ext4|i/o error\' | tail\nsudo systemctl stop monapp\nsudo umount /srv/data\nsudo fsck -n /dev/sdb1     # constat\nsudo fsck -y /dev/sdb1     # réparation\nsudo mount /srv/data && sudo systemctl start monapp', explanation: 'dmesg indique s’il s’agit d’un problème de structure ou d’un disque défaillant. On arrête le service, on démonte, on constate puis on répare, et on remonte.', isRealCase: true },
    ],
    alternatives: [
      { slug: 'linux-dmesg', note: 'Pour savoir si l’erreur vient du disque ou du système de fichiers.' },
      { slug: 'windows-chkdsk', note: 'Équivalent sous Windows.' },
    ],
    sources: [man('fsck', 8), man('e2fsck', 8)],
  },

  {
    slug: 'linux-mkfs', name: 'mkfs', platform: 'linux', shell: 'bash', difficulty: 'advanced', requiresAdmin: true,
    summary: 'Crée un système de fichiers (formate) sur une partition ou un volume : ext4, XFS, etc.',
    history: 'Présente depuis les premiers Unix. Sous Linux, mkfs appelle mkfs.ext4, mkfs.xfs et les autres selon l’option -t.',
    internals: 'mkfs écrit les structures vides d’un nouveau système de fichiers : superbloc, tables d’inodes, journal. L’ancien contenu n’est pas effacé octet par octet, mais il devient inaccessible par les moyens normaux.',
    syntax: 'sudo mkfs.ext4 [-L label] périphérique   |   sudo mkfs.xfs [-L label] périphérique',
    why: 'Préparer un nouveau disque ou une nouvelle partition avant de pouvoir y stocker des fichiers.',
    whenToUse: 'Uniquement sur un volume neuf ou dont le contenu doit disparaître. Pour réparer un système de fichiers existant, fsck ; pour l’agrandir, resize2fs ou xfs_growfs.',
    context: 'Root. Le volume ne doit pas être monté.',
    riskLevel: 'critical',
    risks: [
      { level: 'critical', text: 'mkfs sur le mauvais périphérique rend toutes ses données inaccessibles, sans confirmation dans la plupart des cas. Confondre /dev/sdb et /dev/sdc est l’erreur classique.' },
    ],
    bestPractices: [
      'Identifier le volume par sa taille, son modèle et l’absence de point de montage avec lsblk, juste avant la commande.',
      'Vérifier qu’il ne contient rien d’utile : sudo blkid périphérique doit être vide pour un disque neuf.',
      'Donner un label (-L) pour le reconnaître ensuite.',
      'Écrire le nom du périphérique en dernier, après avoir relu la ligne.',
    ],
    commonErrors: [
      { error: 'mkfs.ext4: /dev/sdb1 contains a xfs file system — Proceed anyway?', cause: 'Le volume contient déjà un système de fichiers : c’est peut-être le mauvais disque.', fix: 'Répondre non, revérifier avec lsblk -f, et ne continuer que si ce contenu doit vraiment disparaître.' },
    ],
    parameters: [
      { flag: '-t type', description: 'Type de système de fichiers (avec mkfs générique).', riskLevel: 'critical' },
      { flag: '-L label', description: 'Nom lisible du volume.', riskLevel: 'none' },
      { flag: '-n (mkfs.ext4)', description: 'Simule : affiche ce qui serait créé sans rien écrire.', riskLevel: 'none' },
      { flag: '-f (mkfs.xfs)', description: 'Écrase un système de fichiers existant sans demander.', riskLevel: 'critical' },
    ],
    examples: [
      { title: 'Formater le nouveau disque de données, et seulement lui', code: 'lsblk -o NAME,SIZE,TYPE,FSTYPE,MOUNTPOINTS,MODEL\nsudo blkid /dev/sdb1          # doit être vide\nsudo mkfs.ext4 -L donnees /dev/sdb1\nlsblk -f /dev/sdb', explanation: 'On confirme la cible juste avant d’agir, puis on vérifie que le volume porte bien le nouveau système de fichiers et son label.', isRealCase: true },
    ],
    alternatives: [
      { slug: 'linux-lsblk', note: 'Pour identifier le bon volume avant de formater.' },
      { slug: 'linux-mount', note: 'Pour monter le volume une fois formaté.' },
      { slug: 'windows-diskpart', note: 'Équivalent sous Windows.' },
    ],
    sources: [man('mkfs', 8), man('mke2fs', 8)],
  },

  {
    slug: 'linux-lvextend', name: 'lvextend', platform: 'linux', shell: 'bash', difficulty: 'advanced', requiresAdmin: true,
    summary: 'Agrandit un volume logique LVM et, avec -r, le système de fichiers qu’il contient, sans arrêter le service.',
    history: 'LVM2 est le gestionnaire de volumes logiques de Linux depuis 2002 ; il permet d’agrandir un volume à chaud en ajoutant de l’espace pris dans un groupe de volumes.',
    internals: 'LVM empile trois niveaux : volumes physiques (disques), groupe de volumes (réserve d’espace) et volumes logiques (partitions souples). lvextend réserve des extents supplémentaires du groupe ; -r appelle ensuite resize2fs ou xfs_growfs pour que le système de fichiers occupe le nouvel espace.',
    syntax: 'sudo lvextend -r -L +taille /dev/groupe/volume   |   -l +100%FREE',
    why: 'Quand une partition est pleine, l’agrandir en quelques secondes, sans redémarrer ni déplacer les données, si le groupe dispose d’espace libre.',
    whenToUse: 'Sur un système qui utilise LVM (lvs répond). Si le groupe n’a plus d’espace, ajouter d’abord un disque (pvcreate, vgextend). Réduire un volume est une autre opération, risquée, et impossible avec XFS.',
    context: 'Root. Le groupe de volumes doit avoir de l’espace libre (vgs, colonne VFree).',
    riskLevel: 'high',
    risks: [
      { level: 'low', text: 'Agrandir avec -r est sans perte de données et se fait à chaud pour ext4 et XFS.' },
      { level: 'medium', text: 'Sans -r, le volume grandit mais pas le système de fichiers : df ne montre aucun gain.' },
      { level: 'high', text: 'Confondre -L +10G (ajouter) et -L 10G (taille finale) peut tenter une réduction ; lvextend la refuse, mais lvresize ou lvreduce l’accepteraient et détruiraient des données.' },
    ],
    bestPractices: [
      'Toujours utiliser -r pour agrandir le système de fichiers dans la même commande.',
      'Écrire la taille avec + (ajout) pour éviter toute ambiguïté.',
      'Vérifier l’espace libre (vgs) avant, et le résultat (df -h) après.',
    ],
    commonErrors: [
      { error: 'Insufficient free space: N extents needed, but only M available', cause: 'Le groupe de volumes n’a plus assez d’espace libre.', fix: 'Ajouter un disque au groupe (pvcreate puis vgextend), ou demander moins d’espace.' },
    ],
    parameters: [
      { flag: '-L +taille', description: 'Ajoute la taille indiquée (+10G).', riskLevel: 'medium' },
      { flag: '-l +100%FREE', description: 'Ajoute tout l’espace libre du groupe.', riskLevel: 'medium' },
      { flag: '-r', description: 'Agrandit aussi le système de fichiers.', riskLevel: 'low' },
      { flag: '--test', description: 'Simule sans rien modifier.', riskLevel: 'none' },
    ],
    examples: [
      { title: '/var est plein : ajouter 10 Go à chaud', code: 'sudo vgs\nsudo lvextend -r -L +10G /dev/vg0/var\ndf -h /var', explanation: 'vgs confirme l’espace libre du groupe ; -r agrandit le volume puis le système de fichiers ; df montre le nouvel espace, sans redémarrage.', isRealCase: true },
    ],
    alternatives: [
      { slug: 'linux-df', note: 'Pour vérifier l’espace avant et après.' },
      { slug: 'linux-lsblk', note: 'Pour voir l’empilement des disques et volumes LVM.' },
    ],
    sources: [man('lvextend', 8), man('lvm', 8)],
  },

  {
    slug: 'linux-dnf', name: 'dnf', platform: 'linux', shell: 'bash', difficulty: 'beginner', requiresAdmin: true,
    summary: 'Installe, met à jour et supprime des logiciels sur Red Hat Enterprise Linux, Fedora, Rocky Linux et AlmaLinux.',
    history: 'Successeur de yum, introduit dans Fedora 22 (2015) puis RHEL 8. Il reprend la même syntaxe avec un résolveur de dépendances plus fiable.',
    internals: 'dnf lit les métadonnées des dépôts configurés (/etc/yum.repos.d), vérifie les signatures GPG, résout les dépendances avec libsolv, télécharge les paquets RPM puis les installe dans une transaction qu’il enregistre dans l’historique.',
    syntax: 'sudo dnf <install|upgrade|remove|search|info|history> [paquet…]',
    why: 'Installer un logiciel avec ses dépendances depuis des sources signées, appliquer les correctifs de sécurité et pouvoir annuler une transaction.',
    whenToUse: 'Sur les distributions de la famille Red Hat. Sur Debian et Ubuntu, l’équivalent est apt.',
    context: 'Root pour toute modification ; search, info et list n’en ont pas besoin.',
    riskLevel: 'high',
    risks: [
      { level: 'none', text: 'search, info, list et check-update ne font que lire.' },
      { level: 'medium', text: 'Une mise à jour peut changer de version un logiciel dont dépend une application, ou demander un redémarrage (noyau, glibc).' },
      { level: 'high', text: 'dnf remove supprime aussi les paquets qui dépendent de celui retiré : relire la liste avant de confirmer.' },
    ],
    bestPractices: [
      'Lire la liste des paquets touchés avant de répondre oui.',
      'Consulter dnf history pour savoir ce qui a changé, et dnf history undo N pour revenir en arrière.',
      'Pour les seuls correctifs de sécurité : dnf upgrade --security.',
      'Vérifier ensuite si un redémarrage est nécessaire : dnf needs-restarting -r.',
    ],
    commonErrors: [
      { error: 'Error: Unable to find a match: nom', cause: 'Nom incorrect, ou dépôt (EPEL, CodeReady) non activé.', fix: 'Chercher avec dnf search ; activer le dépôt nécessaire si le paquet vient d’EPEL.' },
      { error: 'Le service ne fonctionne plus après la mise à jour', cause: 'Changement de version incompatible avec la configuration ou l’application.', fix: 'Repérer la transaction avec dnf history, puis dnf history undo N, et lire les notes de version avant de réessayer.' },
    ],
    parameters: [
      { flag: 'install paquet', description: 'Installe un paquet et ses dépendances.', riskLevel: 'medium' },
      { flag: 'upgrade [--security]', description: 'Met à jour tout, ou seulement les correctifs de sécurité.', riskLevel: 'medium' },
      { flag: 'remove paquet', description: 'Supprime un paquet et ce qui en dépend.', riskLevel: 'high' },
      { flag: 'history [undo N]', description: 'Historique des transactions, et annulation.', riskLevel: 'medium' },
      { flag: 'check-update', description: 'Liste les mises à jour disponibles.', riskLevel: 'none' },
    ],
    examples: [
      { title: 'Appliquer les correctifs de sécurité et savoir s’il faut redémarrer', code: 'sudo dnf check-update --security\nsudo dnf upgrade --security\nsudo dnf needs-restarting -r', explanation: 'On voit d’abord ce qui va changer, on n’applique que la sécurité, puis on sait si un redémarrage est nécessaire (noyau ou bibliothèques de base).', isRealCase: true },
    ],
    alternatives: [
      { slug: 'linux-apt', note: 'Équivalent sur Debian et Ubuntu.' },
      { slug: 'linux-systemctl', note: 'Pour redémarrer un service après sa mise à jour.' },
    ],
    sources: [{ title: 'DNF Command Reference', url: 'https://dnf.readthedocs.io/en/latest/command_ref.html', publisher: 'DNF' }],
  },

  {
    slug: 'linux-nc', name: 'nc', platform: 'linux', shell: 'bash', difficulty: 'intermediate', requiresAdmin: false,
    summary: 'Netcat : ouvre une connexion TCP ou UDP brute vers un port, ou écoute sur un port, pour tester un service ou un pare-feu.',
    history: 'Écrit par « Hobbit » en 1995, surnommé le « couteau suisse du TCP/IP ». Plusieurs variantes existent : OpenBSD netcat (la plus courante), ncat (Nmap).',
    internals: 'nc relie l’entrée et la sortie standard à une socket : ce que l’on tape part sur le réseau, ce qui arrive s’affiche. Avec -z, il se contente de tenter l’ouverture de connexion, sans envoyer de données.',
    syntax: 'nc [-v] [-z] [-w secondes] hôte port   |   nc -l [port]',
    why: 'Savoir si un port est joignable depuis une machine précise (« le pare-feu laisse-t-il passer ? »), sans client dédié au service.',
    whenToUse: 'Pour un test de port ou de pare-feu. Pour un service HTTP, curl est plus parlant ; pour voir les ports en écoute localement, ss.',
    context: 'Souvent à installer (netcat-openbsd). Écouter sur un port inférieur à 1024 demande root.',
    riskLevel: 'medium',
    risks: [
      { level: 'none', text: 'nc -zv hôte port ne fait que tester l’ouverture de connexion.' },
      { level: 'medium', text: 'nc -l laisse un port ouvert sans authentification ni chiffrement : n’importe qui peut s’y connecter tant qu’il tourne.' },
    ],
    bestPractices: [
      'Ajouter -w pour ne pas attendre indéfiniment une machine qui ne répond pas.',
      'N’ouvrir un port en écoute que le temps du test, puis l’arrêter.',
      'Ne pas faire passer de données sensibles : rien n’est chiffré.',
    ],
    commonErrors: [
      { error: 'nc: connect to hôte port 5432 (tcp) failed: Connection refused', cause: 'La machine répond mais aucun service n’écoute sur ce port.', fix: 'Vérifier sur le serveur que le service tourne et écoute sur la bonne adresse (ss -ltnp) ; 127.0.0.1 n’accepte que les connexions locales.' },
      { error: 'Aucune réponse puis délai dépassé', cause: 'Un pare-feu ignore les paquets en chemin ou sur le serveur.', fix: 'Vérifier les règles du pare-feu des deux côtés et des équipements intermédiaires.' },
    ],
    parameters: [
      { flag: '-z', description: 'Teste l’ouverture de connexion sans envoyer de données.', riskLevel: 'none' },
      { flag: '-v', description: 'Affiche le résultat de la connexion.', riskLevel: 'none' },
      { flag: '-w secondes', description: 'Délai d’attente maximal.', riskLevel: 'none' },
      { flag: '-u', description: 'Utilise UDP au lieu de TCP.', riskLevel: 'none' },
      { flag: '-l', description: 'Écoute sur un port au lieu de se connecter.', riskLevel: 'medium' },
    ],
    examples: [
      { title: 'L’application peut-elle joindre la base de données ?', code: 'nc -zv -w 3 db.interne 5432', explanation: '« succeeded » prouve que le chemin réseau et le pare-feu laissent passer ; « refused » oriente vers le service ; un délai dépassé vers un filtrage.', isRealCase: true },
      { title: 'Tester un flux à travers un pare-feu avant d’installer le service', code: '# sur le serveur (temporairement) :\nnc -l 8443\n# depuis le client :\nnc -zv -w 3 serveur 8443', explanation: 'On vérifie l’ouverture du pare-feu avant même que l’application soit en place ; on arrête ensuite l’écoute avec Ctrl+C.', isRealCase: false },
    ],
    alternatives: [
      { slug: 'linux-curl', note: 'Pour tester un service HTTP de bout en bout.' },
      { slug: 'linux-ss', note: 'Pour vérifier côté serveur ce qui écoute.' },
      { slug: 'windows-test-netconnection', note: 'Équivalent sous Windows.' },
    ],
    sources: [{ title: 'nc(1)', url: 'https://man.openbsd.org/nc.1', publisher: 'OpenBSD' }],
  },

  {
    slug: 'linux-nft', name: 'nft', platform: 'linux', shell: 'bash', difficulty: 'expert', requiresAdmin: true,
    summary: 'Configure nftables, le pare-feu du noyau Linux : tables, chaînes et règles de filtrage et de traduction d’adresses.',
    history: 'nftables a été intégré au noyau 3.13 (2014) pour remplacer iptables, ip6tables et ebtables par un seul outil. C’est le pare-feu par défaut de Debian, RHEL et Ubuntu récents.',
    internals: 'Les règles sont compilées en instructions exécutées par une petite machine virtuelle du noyau. Une table regroupe des chaînes ; une chaîne de type filter accrochée à un point (input, forward, output) applique ses règles dans l’ordre, puis sa politique par défaut. nft -f charge un fichier de règles en une transaction atomique.',
    syntax: 'sudo nft list ruleset | sudo nft add rule table chaîne expression | sudo nft -f fichier',
    why: 'Maîtriser exactement ce qui entre et sort d’une machine, au-delà de ce que permettent ufw ou firewalld, par exemple pour une passerelle ou un routeur.',
    whenToUse: 'Pour des règles complexes ou sur un système sans surcouche. Si ufw ou firewalld est en place, passer par eux, sinon leurs règles et les vôtres se contredisent.',
    context: 'Root. Les règles saisies à la main sont perdues au redémarrage sauf si elles sont enregistrées (/etc/nftables.conf et service nftables).',
    riskLevel: 'critical',
    risks: [
      { level: 'none', text: 'nft list ruleset ne fait que lire.' },
      { level: 'critical', text: 'Une politique drop sur la chaîne input sans règle pour SSH, ou un flush ruleset sur une machine distante, coupe immédiatement l’accès.' },
      { level: 'high', text: 'Une règle accept trop large placée avant les autres annule tout le filtrage qui suit.' },
    ],
    bestPractices: [
      'Écrire les règles dans un fichier et le vérifier avec nft -c -f fichier avant de le charger.',
      'Autoriser les connexions établies et SSH avant toute politique drop.',
      'Prévoir un retour arrière automatique pendant les tests à distance (par exemple un rechargement de l’ancien fichier programmé dans 5 minutes).',
      'Sauvegarder l’état courant : nft list ruleset > sauvegarde.nft',
    ],
    commonErrors: [
      { error: 'Error: Could not process rule: No such file or directory', cause: 'La table ou la chaîne indiquée n’existe pas.', fix: 'Lister l’existant avec nft list ruleset, puis créer la table et la chaîne, ou corriger leur nom.' },
      { error: 'Accès SSH perdu après le chargement des règles', cause: 'Politique drop sans règle pour le port 22 ou pour les connexions établies.', fix: 'Depuis la console, recharger la sauvegarde (nft -f sauvegarde.nft) et corriger le fichier.' },
    ],
    parameters: [
      { flag: 'list ruleset', description: 'Affiche toutes les règles chargées.', riskLevel: 'none' },
      { flag: '-c -f fichier', description: 'Vérifie un fichier de règles sans le charger.', riskLevel: 'none' },
      { flag: '-f fichier', description: 'Charge un fichier de règles en une transaction.', riskLevel: 'critical' },
      { flag: 'add rule …', description: 'Ajoute une règle à la fin d’une chaîne.', riskLevel: 'high' },
      { flag: 'flush ruleset', description: 'Supprime toutes les règles.', riskLevel: 'critical' },
    ],
    examples: [
      { title: 'Charger une politique de filtrage en sécurité', code: 'sudo nft list ruleset > ~/avant.nft\nsudo nft -c -f /etc/nftables.conf     # vérification\nsudo nft -f /etc/nftables.conf\nsudo nft list chain inet filter input', explanation: 'La sauvegarde permet de revenir en arrière, -c détecte les erreurs de syntaxe sans rien appliquer, et la lecture finale confirme les règles réellement actives.', isRealCase: true },
    ],
    alternatives: [
      { slug: 'linux-ufw', note: 'Pour un filtrage simple sur Ubuntu et Debian.' },
      { slug: 'windows-netsh-advfirewall', note: 'Équivalent pour le pare-feu Windows.' },
    ],
    sources: [man('nft', 8), { title: 'nftables wiki', url: 'https://wiki.nftables.org/wiki-nftables/index.php/Main_Page', publisher: 'nftables' }],
  },

  {
    slug: 'linux-wget', name: 'wget', platform: 'linux', shell: 'bash', difficulty: 'beginner', requiresAdmin: false,
    summary: 'Télécharge des fichiers en HTTP, HTTPS ou FTP, avec reprise après coupure.',
    history: 'GNU Wget est sorti en 1996. Il est pensé pour télécharger de façon autonome et robuste, là où curl vise plutôt les échanges avec des API.',
    internals: 'wget ouvre la connexion, vérifie le certificat TLS, suit les redirections et écrit la réponse dans un fichier nommé d’après l’URL. Avec -c, il demande seulement la partie manquante d’un fichier déjà commencé.',
    syntax: 'wget [options] URL',
    why: 'Récupérer une archive d’installation, une image ou une sauvegarde sur un serveur sans interface, en reprenant si la connexion coupe.',
    whenToUse: 'Pour télécharger un fichier. Pour tester une API, examiner des en-têtes ou envoyer des données, curl est plus adapté.',
    context: 'Disponible sur la plupart des distributions. Aucun droit particulier.',
    riskLevel: 'high',
    risks: [
      { level: 'low', text: 'Un téléchargement écrit un fichier dans le répertoire courant, en écrasant éventuellement une version plus ancienne selon les options.' },
      { level: 'medium', text: '--no-check-certificate désactive la vérification TLS : le fichier peut venir d’un intermédiaire malveillant.' },
      { level: 'high', text: 'wget -O- URL | sh exécute un script sans l’avoir lu ni vérifié.' },
    ],
    bestPractices: [
      'Vérifier l’empreinte publiée par l’éditeur après téléchargement : sha256sum fichier.',
      'Utiliser -c pour reprendre un gros téléchargement interrompu.',
      'Ne pas désactiver la vérification des certificats.',
      'Lire un script téléchargé avant de l’exécuter.',
    ],
    commonErrors: [
      { error: 'ERROR: cannot verify certificate … Issued certificate has expired', cause: 'Certificat du serveur expiré, ou autorités de certification du système pas à jour.', fix: 'Mettre à jour le paquet ca-certificates ; si le serveur est en cause, prévenir son administrateur plutôt que de contourner.' },
    ],
    parameters: [
      { flag: '-O fichier', description: 'Nom du fichier de sortie (- pour la sortie standard).', riskLevel: 'low' },
      { flag: '-c', description: 'Reprend un téléchargement partiel.', riskLevel: 'none' },
      { flag: '-q', description: 'Mode silencieux.', riskLevel: 'none' },
      { flag: '--limit-rate=1m', description: 'Limite le débit pour ne pas saturer le lien.', riskLevel: 'none' },
      { flag: '--no-check-certificate', description: 'Ne vérifie pas le certificat TLS.', riskLevel: 'medium' },
    ],
    examples: [
      { title: 'Télécharger une image et vérifier qu’elle est intacte', code: 'wget -c https://exemple.org/images/installateur.iso\nwget https://exemple.org/images/SHA256SUMS\nsha256sum -c --ignore-missing SHA256SUMS', explanation: '-c reprend en cas de coupure ; la vérification d’empreinte garantit que le fichier est complet et qu’il est bien celui publié par l’éditeur.', isRealCase: true },
    ],
    alternatives: [
      { slug: 'linux-curl', note: 'Pour les API, les en-têtes et le diagnostic HTTP.' },
      { slug: 'linux-scp', note: 'Pour récupérer un fichier depuis un serveur accessible en SSH.' },
    ],
    sources: [{ title: 'GNU Wget Manual', url: 'https://www.gnu.org/software/wget/manual/wget.html', publisher: 'GNU' }],
  },

  {
    slug: 'linux-gzip', name: 'gzip', platform: 'linux', shell: 'bash', difficulty: 'beginner', requiresAdmin: false,
    summary: 'Compresse ou décompresse un fichier au format .gz.',
    history: 'Écrit par Jean-loup Gailly et Mark Adler en 1992 pour remplacer compress, entravé par un brevet. Son algorithme (DEFLATE) est aussi celui de zip et de la compression HTTP.',
    internals: 'gzip compresse un seul fichier, remplace l’original par fichier.gz et conserve le nom et la date. Pour un répertoire, on l’associe à tar (tar -czf).',
    syntax: 'gzip [-k] [-d] [-1…-9] fichier…   |   gunzip fichier.gz   |   zcat fichier.gz',
    why: 'Réduire fortement la place des journaux texte et des exports avant de les archiver ou de les transférer.',
    whenToUse: 'Pour compresser des fichiers isolés, notamment des journaux. Pour regrouper un répertoire, tar -czf ; pour lire un journal compressé, zcat ou zgrep, sans décompresser.',
    context: 'Disponible partout. Il faut pouvoir écrire dans le répertoire du fichier.',
    riskLevel: 'medium',
    risks: [
      { level: 'low', text: 'Par défaut, l’original est remplacé par la version compressée ; un programme qui attend l’original ne le trouve plus.' },
      { level: 'medium', text: 'Compresser le journal qu’un service est en train d’écrire : le service continue d’écrire dans l’ancien fichier supprimé, et ces lignes sont perdues.' },
    ],
    bestPractices: [
      'Utiliser -k pour garder l’original.',
      'Ne pas compresser à la main un journal en cours d’écriture : laisser logrotate s’en charger.',
      'Lire sans décompresser avec zcat, zless ou zgrep.',
    ],
    commonErrors: [
      { error: 'gzip: fichier.gz already exists; do you wish to overwrite (y or n)?', cause: 'Une version compressée existe déjà.', fix: 'Vérifier laquelle est la bonne avant de répondre ; renommer l’une des deux si besoin.' },
    ],
    parameters: [
      { flag: '-k', description: 'Garde le fichier d’origine.', riskLevel: 'none' },
      { flag: '-d', description: 'Décompresse (comme gunzip).', riskLevel: 'low' },
      { flag: '-1 … -9', description: 'Rapidité (1) ou compression maximale (9).', riskLevel: 'none' },
      { flag: '-l', description: 'Affiche les tailles et le taux de compression.', riskLevel: 'none' },
      { flag: '-t', description: 'Vérifie l’intégrité d’un fichier compressé.', riskLevel: 'none' },
    ],
    examples: [
      { title: 'Chercher dans des journaux déjà compressés', code: 'zgrep -h \'Failed password\' /var/log/auth.log.*.gz | wc -l', explanation: 'zgrep lit directement les .gz : on compte les tentatives de connexion échouées des semaines passées sans rien décompresser sur le disque.', isRealCase: true },
    ],
    alternatives: [
      { slug: 'linux-tar', note: 'Pour regrouper et compresser un répertoire entier.' },
      { slug: 'linux-grep', note: 'Sur les fichiers non compressés ; zgrep pour les .gz.' },
    ],
    sources: [{ title: 'GNU Gzip manual', url: 'https://www.gnu.org/software/gzip/manual/gzip.html', publisher: 'GNU' }],
  },

  {
    slug: 'linux-sort', name: 'sort', platform: 'linux', shell: 'bash', difficulty: 'beginner', requiresAdmin: false,
    summary: 'Trie des lignes de texte, par ordre alphabétique, numérique ou selon une colonne ; avec uniq, compte les doublons.',
    history: 'Présente dès la première version d’Unix (1971). Associée à uniq, elle forme l’un des enchaînements les plus utilisés en administration.',
    internals: 'sort lit toutes les lignes, puis les trie selon la clé et l’ordre demandés. Pour les gros volumes, il découpe le travail en fichiers temporaires triés qu’il fusionne ensuite. L’ordre alphabétique dépend de la langue (variable LC_ALL).',
    syntax: 'sort [-n] [-r] [-k colonne] [-t séparateur] [-u] [fichier…]',
    why: 'Transformer une liste brute (adresses IP, codes d’erreur, tailles) en classement : ce qui revient le plus, les plus gros, les plus récents.',
    whenToUse: 'Dans un enchaînement avec grep, awk ou du. Pour des calculs plus complexes sur des colonnes, awk.',
    context: 'Disponible partout. Les gros tris utilisent /tmp : prévoir de la place.',
    riskLevel: 'low',
    risks: [
      { level: 'none', text: 'sort affiche le résultat et ne modifie pas le fichier lu.' },
      { level: 'low', text: 'sort fichier > fichier vide le fichier avant de le lire : utiliser -o fichier pour trier sur place.' },
    ],
    bestPractices: [
      'Ajouter -n pour des nombres, sinon 10 passe avant 9.',
      'Utiliser -h pour les tailles lisibles (2K, 1G) de du -h.',
      'Combiner sort | uniq -c | sort -rn pour un classement des occurrences.',
      'Fixer LC_ALL=C pour un tri rapide et identique sur toutes les machines.',
    ],
    commonErrors: [
      { error: '100 apparaît avant 20 dans le classement', cause: 'Tri alphabétique par défaut : le texte « 100 » vient avant « 20 ».', fix: 'Ajouter -n (ou -h pour les tailles avec unité).' },
    ],
    parameters: [
      { flag: '-n', description: 'Tri numérique.', riskLevel: 'none' },
      { flag: '-h', description: 'Tri des tailles lisibles (K, M, G).', riskLevel: 'none' },
      { flag: '-r', description: 'Ordre inverse.', riskLevel: 'none' },
      { flag: '-k N', description: 'Trie selon la colonne N.', riskLevel: 'none' },
      { flag: '-t sép', description: 'Séparateur de colonnes.', riskLevel: 'none' },
      { flag: '-u', description: 'Supprime les doublons.', riskLevel: 'none' },
      { flag: '-o fichier', description: 'Écrit le résultat dans un fichier (peut être le fichier d’entrée).', riskLevel: 'low' },
    ],
    examples: [
      { title: 'Quels dossiers occupent le plus de place ?', code: 'sudo du -xh --max-depth=1 /var | sort -rh | head', explanation: '-h comprend les unités de du -h et -r place les plus gros en tête : on sait où regarder en premier.', isRealCase: true },
      { title: 'Les erreurs les plus fréquentes d’un journal', code: 'grep -o \'ERROR [A-Z_]*\' app.log | sort | uniq -c | sort -rn | head', explanation: 'uniq -c compte les lignes identiques (qui doivent être adjacentes, d’où le premier sort), le second sort les classe.', isRealCase: false },
    ],
    alternatives: [
      { slug: 'linux-awk', note: 'Pour totaliser ou calculer sur des colonnes.' },
      { slug: 'linux-du', note: 'Pour obtenir les tailles à trier.' },
    ],
    sources: [man('sort'), man('uniq')],
  },

  {
    slug: 'linux-stat', name: 'stat', platform: 'linux', shell: 'bash', difficulty: 'intermediate', requiresAdmin: false,
    summary: 'Affiche tous les détails d’un fichier : taille, droits, propriétaire, inode et les trois dates (accès, modification, changement).',
    history: 'Ajoutée à GNU coreutils en 2001 ; elle expose directement ce que renvoie l’appel système stat().',
    internals: 'stat interroge l’inode du fichier. La date de modification (mtime) change quand le contenu change ; la date de changement (ctime) quand le contenu ou les métadonnées (droits, propriétaire) changent ; la date d’accès (atime) dépend des options de montage (relatime).',
    syntax: 'stat [-c format] fichier…',
    why: 'Savoir précisément quand un fichier a été modifié ou quand ses droits ont changé : un indice essentiel pour relier un incident à un changement.',
    whenToUse: 'Pour enquêter sur un fichier précis. Pour un aperçu de plusieurs fichiers, ls -l suffit ; pour en chercher selon leur date, find -mtime.',
    context: 'Disponible partout, sans droits particuliers sur le fichier lui-même (seulement le droit de traverser son répertoire).',
    riskLevel: 'none',
    risks: [{ level: 'none', text: 'Lecture seule.' }],
    bestPractices: [
      'Comparer Modify et Change : un Change récent sans Modify signale un changement de droits ou de propriétaire.',
      'Utiliser -c pour extraire un seul champ dans un script (stat -c %U fichier donne le propriétaire).',
      'Ne pas se fier à Access pour savoir si un fichier est lu : relatime ne la met pas toujours à jour.',
    ],
    commonErrors: [
      { error: 'La date d’accès ne change pas quand je lis le fichier', cause: 'L’option de montage relatime (par défaut) ne met à jour atime qu’occasionnellement.', fix: 'C’est normal ; pour tracer les lectures, utiliser l’audit du noyau (auditd), pas atime.' },
    ],
    parameters: [
      { flag: '-c format', description: 'N’affiche que les champs demandés (%U propriétaire, %a droits en octal, %y date de modification…).', riskLevel: 'none' },
      { flag: '-L', description: 'Suit les liens symboliques.', riskLevel: 'none' },
      { flag: '-f', description: 'Informations sur le système de fichiers plutôt que sur le fichier.', riskLevel: 'none' },
    ],
    examples: [
      { title: 'Cette configuration a-t-elle été touchée juste avant la panne ?', code: 'stat /etc/nginx/nginx.conf\nstat -c \'%a %U:%G %y\' /etc/nginx/conf.d/*.conf', explanation: 'Les dates de modification et de changement, comparées à l’heure de l’incident, disent si un fichier a été édité ou si ses droits ont changé à ce moment-là.', isRealCase: true },
    ],
    alternatives: [
      { slug: 'linux-ls', note: 'Pour un aperçu de plusieurs fichiers.' },
      { slug: 'linux-find', note: 'Pour trouver tous les fichiers modifiés dans une période.' },
    ],
    sources: [man('stat'), man('inode', 7)],
  },

  {
    slug: 'linux-env', name: 'env', platform: 'linux', shell: 'bash', difficulty: 'intermediate', requiresAdmin: false,
    summary: 'Affiche les variables d’environnement, ou lance une commande avec un environnement modifié.',
    history: 'Présente dans Unix System III (1980) et normalisée par POSIX. Elle sert aussi dans la première ligne des scripts : #!/usr/bin/env python3.',
    internals: 'Chaque processus reçoit une copie de l’environnement de son parent. env l’affiche, ou ajoute, retire ou vide des variables avant d’exécuter la commande demandée, sans toucher à l’environnement du shell courant.',
    syntax: 'env   |   env [-i] [-u NOM] [NOM=valeur…] commande',
    why: 'Beaucoup de « ça marche chez moi mais pas dans le service » viennent d’un environnement différent : PATH, langue, proxy, variables de configuration.',
    whenToUse: 'Pour comparer l’environnement d’une session à celui d’un service, ou tester une commande avec une variable différente. Pour un service systemd, l’environnement réel se lit dans /proc/PID/environ.',
    context: 'Disponible partout, sans droits.',
    riskLevel: 'low',
    risks: [
      { level: 'low', text: 'L’affichage peut révéler des secrets (jetons, mots de passe passés en variables) : ne pas le coller tel quel dans un ticket.' },
    ],
    bestPractices: [
      'Filtrer avec grep plutôt que d’afficher et de partager tout l’environnement.',
      'Utiliser env -i pour reproduire l’environnement minimal d’un service ou de cron.',
      'Ne pas stocker de secrets dans des variables exportées dans le profil.',
    ],
    commonErrors: [
      { error: 'command not found dans un service, alors que la commande marche dans le terminal', cause: 'Le PATH du service est plus court que celui de la session interactive.', fix: 'Comparer avec env -i PATH=/usr/bin:/bin commande, puis utiliser des chemins absolus ou définir PATH dans le service.' },
    ],
    parameters: [
      { flag: '(sans argument)', description: 'Affiche toutes les variables d’environnement.', riskLevel: 'low' },
      { flag: 'NOM=valeur commande', description: 'Lance la commande avec cette variable en plus.', riskLevel: 'none' },
      { flag: '-i', description: 'Démarre avec un environnement vide.', riskLevel: 'none' },
      { flag: '-u NOM', description: 'Retire une variable pour cette commande.', riskLevel: 'none' },
    ],
    examples: [
      { title: 'Comparer l’environnement d’un service à celui de la session', code: 'env | grep -E \'^(PATH|LANG|HTTPS?_PROXY)=\'\nsudo tr \'\\0\' \'\\n\' < /proc/$(systemctl show -p MainPID --value monapp)/environ | grep -E \'^(PATH|LANG|HTTPS?_PROXY)=\'', explanation: 'On compare les variables qui changent souvent le comportement : un proxy absent ou un PATH réduit côté service explique bien des échecs.', isRealCase: true },
    ],
    alternatives: [
      { slug: 'linux-systemctl', note: 'Pour définir l’environnement d’un service (systemctl edit, Environment=).' },
      { slug: 'linux-crontab', note: 'Pour l’environnement minimal des tâches planifiées.' },
    ],
    sources: [man('env'), man('environ', 7)],
  },

  {
    slug: 'linux-nohup', name: 'nohup', platform: 'linux', shell: 'bash', difficulty: 'intermediate', requiresAdmin: false,
    summary: 'Lance une commande qui continue de tourner après la fermeture du terminal ou la coupure de la session SSH.',
    history: 'Présente depuis les premiers Unix. Son nom vient du signal SIGHUP (« hang up », raccrocher) envoyé aux processus quand le terminal se ferme.',
    internals: 'nohup fait ignorer SIGHUP à la commande et, si la sortie est un terminal, la redirige vers nohup.out. Combiné à & , le processus tourne en arrière-plan et survit à la déconnexion.',
    syntax: 'nohup commande > journal.log 2>&1 &',
    why: 'Une copie ou une migration de plusieurs heures ne doit pas s’arrêter parce que la connexion Wi-Fi ou VPN a coupé.',
    whenToUse: 'Pour une tâche longue et ponctuelle. Pour pouvoir revenir voir l’avancement, tmux ou screen sont plus confortables ; pour un service permanent, une unité systemd.',
    context: 'Disponible partout, sans droits particuliers.',
    riskLevel: 'medium',
    risks: [
      { level: 'low', text: 'La commande continue sans surveillance : une erreur n’est visible que dans son journal.' },
      { level: 'medium', text: 'Une tâche oubliée en arrière-plan peut continuer d’écrire, de consommer de la mémoire ou de bloquer un fichier pendant des jours.' },
    ],
    bestPractices: [
      'Toujours rediriger la sortie vers un journal explicite.',
      'Noter le PID affiché ($!) pour pouvoir suivre ou arrêter la tâche.',
      'Préférer tmux pour une tâche qu’on veut pouvoir reprendre en main.',
    ],
    commonErrors: [
      { error: 'La tâche s’est quand même arrêtée à la déconnexion', cause: 'Lancée sans nohup, ou systemd-logind tue les processus de la session à la fermeture (KillUserProcesses=yes).', fix: 'Utiliser nohup ou tmux ; dans le second cas, lancer la tâche avec systemd-run --user --scope ou activer loginctl enable-linger.' },
    ],
    parameters: [
      { flag: 'commande', description: 'La commande à protéger contre SIGHUP.', riskLevel: 'low' },
      { flag: '> fichier 2>&1', description: 'Redirige sortie et erreurs vers un journal (redirection du shell).', riskLevel: 'none' },
      { flag: '&', description: 'Lance en arrière-plan (opérateur du shell).', riskLevel: 'low' },
    ],
    examples: [
      { title: 'Lancer une longue copie qui survit à une coupure SSH', code: 'nohup rsync -a /srv/data/ /mnt/backup/data/ > ~/copie.log 2>&1 &\necho $!            # PID à noter\ntail -f ~/copie.log', explanation: 'La copie continue même si la session tombe ; le journal et le PID permettent de suivre l’avancement et de vérifier le résultat à la reconnexion.', isRealCase: true },
    ],
    alternatives: [
      { slug: 'linux-systemctl', note: 'Pour un traitement permanent, mieux géré en service.' },
      { slug: 'linux-ps', note: 'Pour retrouver une tâche lancée en arrière-plan.' },
    ],
    sources: [man('nohup')],
  },
];
