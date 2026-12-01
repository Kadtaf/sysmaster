// Fiches commandes Windows, troisième lot : stratégies, identité, routage, tâches, partages, disques et pare-feu.
// Mêmes exigences P-1 que les lots précédents (vérifiées par apps/api/test/contenu.spec.ts).
const learn = (cmd) => ({
  title: `${cmd} (Microsoft Learn)`,
  url: `https://learn.microsoft.com/fr-fr/windows-server/administration/windows-commands/${cmd}`,
  publisher: 'Microsoft',
});

export default [
  {
    slug: 'windows-gpresult', name: 'gpresult', platform: 'windows', shell: 'cmd', difficulty: 'intermediate', requiresAdmin: false,
    summary: 'Affiche les stratégies de groupe (GPO) réellement appliquées à un poste et à un utilisateur, et celles qui ont été filtrées.',
    history: 'Introduite avec Windows XP et Windows Server 2003 pour remplacer les outils du Resource Kit. Le rapport HTML (/h) est apparu avec Windows Vista.',
    internals: 'gpresult lit le jeu de stratégies résultant (RSoP) enregistré par le service Client de stratégie de groupe lors du dernier traitement : GPO appliquées, GPO refusées et raison du refus (filtrage de sécurité, filtre WMI, lien désactivé).',
    syntax: 'gpresult [/r] [/scope user|computer] [/h rapport.html] [/user nom] [/s ordinateur]',
    why: 'Quand un réglage attendu n’arrive pas sur un poste, savoir si la GPO est appliquée, refusée ou inconnue avant de toucher à sa configuration.',
    whenToUse: 'Après un gpupdate qui ne produit pas l’effet attendu, ou pour vérifier quelles GPO s’appliquent à un poste. Pour forcer l’application, utiliser gpupdate.',
    context: 'Poste membre d’un domaine. La partie ordinateur (/scope computer) demande une console administrateur.',
    riskLevel: 'none',
    risks: [{ level: 'none', text: 'Lecture seule. Le rapport cite des noms de groupes et de comptes : à ne pas diffuser hors de l’équipe.' }],
    bestPractices: [
      'Utiliser /h rapport.html pour un rapport lisible, avec les paramètres appliqués et la GPO gagnante.',
      'Lancer dans une console administrateur pour voir aussi la partie ordinateur.',
      'Regarder la section « GPO refusées » : la raison du refus y est donnée.',
    ],
    commonErrors: [
      { error: 'L’utilisateur n’a pas de données RSoP', cause: 'Aucun traitement des stratégies n’a encore eu lieu pour cet utilisateur sur ce poste, ou la session est locale.', fix: 'Ouvrir une session de domaine, lancer gpupdate, puis relancer gpresult.' },
    ],
    parameters: [
      { flag: '/r', description: 'Résumé en texte : GPO appliquées et refusées, groupes de sécurité.', riskLevel: 'none' },
      { flag: '/scope user|computer', description: 'Limite à la partie utilisateur ou ordinateur.', riskLevel: 'none' },
      { flag: '/h fichier.html', description: 'Rapport HTML détaillé.', riskLevel: 'none' },
      { flag: '/user domaine\\nom', description: 'Rapport pour un autre utilisateur ayant ouvert une session sur le poste.', riskLevel: 'none' },
      { flag: '/s ordinateur', description: 'Interroge un poste distant.', riskLevel: 'none' },
    ],
    examples: [
      { title: 'Pourquoi la GPO « Fond d’écran » ne s’applique-t-elle pas ?', code: 'gpresult /h %TEMP%\\gpo.html /f\nstart %TEMP%\\gpo.html', explanation: 'Le rapport indique si la GPO figure parmi les refusées, et pourquoi : souvent un filtrage de sécurité qui ne contient pas le groupe de l’utilisateur.', isRealCase: true },
    ],
    alternatives: [
      { slug: 'windows-gpupdate', note: 'Pour réappliquer les stratégies avant de vérifier.' },
      { slug: 'windows-whoami', note: 'Pour vérifier les groupes de l’utilisateur, souvent cause d’un filtrage.' },
    ],
    sources: [learn('gpresult')],
  },

  {
    slug: 'windows-whoami', name: 'whoami', platform: 'windows', shell: 'cmd', difficulty: 'beginner', requiresAdmin: false,
    summary: 'Affiche le compte de la session en cours, ses groupes et ses privilèges.',
    history: 'Disponible dans le Resource Kit de Windows 2000, intégrée depuis Windows Server 2003 et Vista.',
    internals: 'whoami lit le jeton d’accès de la session : identifiant de sécurité (SID) du compte, groupes, niveau d’intégrité et privilèges. Ce jeton est créé à l’ouverture de session : un ajout à un groupe n’y figure qu’après reconnexion.',
    syntax: 'whoami [/user] [/groups] [/priv] [/all]',
    why: 'Comprendre un « Accès refusé » : sous quel compte la commande tourne-t-elle vraiment, et ce compte a-t-il le groupe ou le privilège attendu ?',
    whenToUse: 'Au début d’un diagnostic de droits, ou pour vérifier qu’une console est bien élevée en administrateur. Pour les droits d’un fichier, icacls.',
    context: 'Invite de commandes ou PowerShell, sans droits particuliers.',
    riskLevel: 'none',
    risks: [{ level: 'none', text: 'Lecture seule.' }],
    bestPractices: [
      'Regarder le « Niveau obligatoire » dans /groups : Élevé signifie une console administrateur, Moyen une console normale.',
      'Après un ajout à un groupe, fermer et rouvrir la session avant de conclure que cela ne fonctionne pas.',
    ],
    commonErrors: [
      { error: 'Le nouveau groupe n’apparaît pas dans whoami /groups', cause: 'Le jeton de la session date d’avant l’ajout au groupe.', fix: 'Fermer puis rouvrir la session (ou, pour un partage réseau, se déconnecter du partage).' },
    ],
    parameters: [
      { flag: '/user', description: 'Nom et SID du compte.', riskLevel: 'none' },
      { flag: '/groups', description: 'Groupes du jeton et niveau d’intégrité.', riskLevel: 'none' },
      { flag: '/priv', description: 'Privilèges et leur état (activé ou désactivé).', riskLevel: 'none' },
      { flag: '/all', description: 'Tout ce qui précède.', riskLevel: 'none' },
    ],
    examples: [
      { title: 'Ma console est-elle vraiment administrateur ?', code: 'whoami /groups | findstr /i "Niveau obligatoire Mandatory"', explanation: '« Niveau obligatoire élevé » (High Mandatory Level) confirme une console élevée ; sinon, les commandes d’administration échoueront avec « Accès refusé ».', isRealCase: true },
    ],
    alternatives: [
      { slug: 'windows-icacls', note: 'Pour voir les droits accordés sur un fichier ou dossier.' },
      { slug: 'windows-gpresult', note: 'Pour voir les groupes pris en compte par les stratégies.' },
    ],
    sources: [learn('whoami')],
  },

  {
    slug: 'windows-route', name: 'route', platform: 'windows', shell: 'cmd', difficulty: 'advanced', requiresAdmin: true,
    summary: 'Affiche et modifie la table de routage IP : par quelle passerelle partent les paquets vers chaque réseau.',
    history: 'Héritée des Unix BSD, présente dans Windows depuis NT. En PowerShell, Get-NetRoute et New-NetRoute la remplacent.',
    internals: 'Pour chaque paquet, Windows choisit la route au préfixe le plus long qui contient la destination, puis la métrique la plus basse en cas d’égalité. route print lit cette table ; route add et delete la modifient, en mémoire ou de façon persistante avec -p.',
    syntax: 'route print | route [-p] add réseau mask masque passerelle [metric n] [if interface] | route delete réseau',
    why: 'Comprendre pourquoi un réseau distant est injoignable alors qu’Internet fonctionne (VPN, deux cartes réseau, route manquante), et corriger le chemin.',
    whenToUse: 'Pour lire la table en diagnostic, ou ajouter une route vers un réseau interne. Pour une configuration durable sur un parc, préférer DHCP, la configuration du VPN ou une GPO.',
    context: 'route print est ouvert à tous ; add, change et delete demandent une console administrateur.',
    riskLevel: 'critical',
    risks: [
      { level: 'none', text: 'route print ne fait que lire.' },
      { level: 'high', text: 'Une route erronée envoie un réseau entier vers une mauvaise passerelle : le service devient injoignable pour ce poste.' },
      { level: 'critical', text: 'Supprimer ou remplacer la route par défaut (0.0.0.0) à distance coupe la session en cours et tout l’accès réseau du poste.' },
    ],
    bestPractices: [
      'Enregistrer la table avant de modifier : route print > %TEMP%\\routes-avant.txt',
      'Tester une route sans -p d’abord : elle disparaît au redémarrage si elle est fausse.',
      'Ne jamais toucher à la route 0.0.0.0 depuis une session à distance.',
    ],
    commonErrors: [
      { error: 'L’opération demandée nécessite une élévation.', cause: 'route add ou delete lancé dans une console non administrateur.', fix: 'Relancer la console en administrateur.' },
      { error: 'Le réseau interne n’est joignable qu’une fois le VPN coupé', cause: 'Le VPN annonce une route plus précise (ou une route par défaut) qui capture le trafic interne.', fix: 'Comparer route print avec et sans VPN ; corriger la configuration du tunnel (split tunneling) plutôt que d’ajouter des routes à la main.' },
    ],
    parameters: [
      { flag: 'print', description: 'Affiche la table de routage IPv4 et IPv6.', riskLevel: 'none' },
      { flag: 'add réseau mask masque passerelle', description: 'Ajoute une route.', riskLevel: 'high' },
      { flag: '-p', description: 'Rend la route persistante au redémarrage.', riskLevel: 'high' },
      { flag: 'delete réseau', description: 'Supprime une route.', riskLevel: 'critical' },
      { flag: 'metric n', description: 'Coût de la route ; la plus basse l’emporte à préfixe égal.', riskLevel: 'medium' },
    ],
    examples: [
      { title: 'Joindre un réseau de supervision par une seconde passerelle', code: 'route print > %TEMP%\\routes-avant.txt\nroute add 10.50.0.0 mask 255.255.0.0 192.168.1.254 metric 10\nping 10.50.0.10\nrem si tout fonctionne, rendre la route persistante :\nroute -p add 10.50.0.0 mask 255.255.0.0 192.168.1.254 metric 10', explanation: 'La route temporaire est testée avant d’être rendue persistante ; la sauvegarde de la table permet de revenir en arrière.', isRealCase: true },
    ],
    alternatives: [
      { slug: 'windows-tracert', note: 'Pour voir le chemin réellement suivi par les paquets.' },
      { slug: 'linux-ip', note: 'Équivalent sous Linux (ip route).' },
    ],
    sources: [learn('route_ws2008')],
  },

  {
    slug: 'windows-schtasks', name: 'schtasks', platform: 'windows', shell: 'cmd', difficulty: 'intermediate', requiresAdmin: false,
    summary: 'Crée, liste, lance et supprime des tâches planifiées Windows, localement ou à distance.',
    history: 'Introduite avec Windows XP pour remplacer at.exe. Le Planificateur de tâches 2.0 (Vista) a ajouté les déclencheurs sur événement et les conditions.',
    internals: 'schtasks dialogue avec le service Planificateur de tâches, qui stocke chaque tâche sous forme XML dans C:\\Windows\\System32\\Tasks et la lance selon ses déclencheurs, sous le compte indiqué.',
    syntax: 'schtasks /query | /create | /run | /end | /change | /delete [options]',
    why: 'Automatiser une sauvegarde, un script de maintenance ou un rapport, et vérifier quand une tâche a tourné pour la dernière fois et avec quel résultat.',
    whenToUse: 'Pour gérer des tâches en script ou à distance. Pour une exploration ponctuelle, la console Planificateur de tâches est plus lisible ; en PowerShell, Get-ScheduledTask et Register-ScheduledTask.',
    context: 'Lister ses tâches est ouvert à tous ; créer une tâche qui tourne sous SYSTEM ou un autre compte demande une console administrateur.',
    riskLevel: 'high',
    risks: [
      { level: 'none', text: '/query ne fait que lister.' },
      { level: 'high', text: 'Une tâche sous SYSTEM exécute son programme avec les pleins pouvoirs : si le script est modifiable par d’autres, c’est une élévation de privilèges.' },
      { level: 'medium', text: '/delete supprime la tâche sans confirmation avec /f ; elle ne s’exécutera plus, sans que personne ne le remarque.' },
    ],
    bestPractices: [
      'Placer les scripts lancés par une tâche dans un dossier modifiable par les administrateurs seuls.',
      'Utiliser un compte de service dédié plutôt que SYSTEM quand c’est possible.',
      'Vérifier « Dernier résultat » (0 = succès) avec /query /v.',
      'Exporter la tâche (/query /xml) avant de la modifier.',
    ],
    commonErrors: [
      { error: 'Dernier résultat 0x1 ou 0x2 alors que le script marche à la main', cause: 'Répertoire de démarrage, chemin relatif ou compte différents de ceux du test manuel.', fix: 'Utiliser des chemins absolus et lancer explicitement l’interpréteur (powershell.exe -File C:\\scripts\\x.ps1) ; tester avec /run.' },
    ],
    parameters: [
      { flag: '/query /v /fo list', description: 'Liste détaillée : prochaine exécution, dernier résultat, compte.', riskLevel: 'none' },
      { flag: '/create /tn nom /tr commande /sc fréquence', description: 'Crée une tâche (DAILY, WEEKLY, ONSTART…).', riskLevel: 'medium' },
      { flag: '/ru SYSTEM', description: 'Exécute la tâche sous le compte système.', riskLevel: 'high' },
      { flag: '/run /tn nom', description: 'Lance la tâche immédiatement.', riskLevel: 'medium' },
      { flag: '/delete /tn nom /f', description: 'Supprime la tâche sans confirmation.', riskLevel: 'medium' },
    ],
    examples: [
      { title: 'La sauvegarde nocturne a-t-elle tourné ?', code: 'schtasks /query /tn "Sauvegarde nocturne" /v /fo list | findstr /i "Heure Dernier Résultat Last Result"', explanation: 'On lit l’heure de la dernière exécution et son code de résultat : 0 signifie succès, toute autre valeur mérite un coup d’œil au journal du script.', isRealCase: true },
    ],
    alternatives: [
      { slug: 'linux-crontab', note: 'Équivalent sous Linux.' },
      { slug: 'windows-get-winevent', note: 'Pour l’historique des tâches (journal Microsoft-Windows-TaskScheduler/Operational).' },
    ],
    sources: [learn('schtasks')],
  },

  {
    slug: 'windows-net-use', name: 'net use', platform: 'windows', shell: 'cmd', difficulty: 'beginner', requiresAdmin: false,
    summary: 'Connecte, liste et déconnecte des lecteurs réseau (partages SMB).',
    history: 'Présente depuis LAN Manager et MS-DOS (années 1980). En PowerShell, New-SmbMapping et Get-SmbMapping offrent l’équivalent.',
    internals: 'net use demande au service Station de travail d’ouvrir une session SMB vers le serveur, avec les identifiants de la session ou ceux fournis, puis associe une lettre de lecteur au partage pour cette session utilisateur.',
    syntax: 'net use [lettre:] [\\\\serveur\\partage] [/user:domaine\\nom] [/persistent:yes|no] | net use lettre: /delete',
    why: 'Relier rapidement un partage, diagnostiquer un lecteur réseau déconnecté ou se reconnecter avec un autre compte.',
    whenToUse: 'Pour une connexion ponctuelle ou un script de connexion. Sur un parc, distribuer les lecteurs par GPO plutôt qu’à la main.',
    context: 'Invite de commandes, sans droits d’administrateur. Les lecteurs sont propres à chaque session et à chaque niveau d’élévation : une console administrateur ne voit pas ceux de la session normale.',
    riskLevel: 'medium',
    risks: [
      { level: 'none', text: 'net use sans argument ne fait que lister.' },
      { level: 'medium', text: '/delete déconnecte un lecteur : les fichiers ouverts depuis ce lecteur ne peuvent plus être enregistrés.' },
      { level: 'medium', text: 'Un mot de passe écrit sur la ligne de commande reste dans l’historique et les scripts.' },
    ],
    bestPractices: [
      'Mettre * à la place du mot de passe pour qu’il soit demandé sans être affiché.',
      'Utiliser le nom DNS complet du serveur plutôt que son adresse IP, pour que Kerberos fonctionne.',
      'Ne pas laisser de mot de passe dans un script de connexion.',
    ],
    commonErrors: [
      { error: 'Erreur système 1219 : plusieurs connexions au même serveur avec des noms d’utilisateur différents ne sont pas autorisées', cause: 'Une connexion existe déjà vers ce serveur sous un autre compte.', fix: 'Lister avec net use, supprimer les connexions vers ce serveur (net use \\\\serveur\\partage /delete), puis se reconnecter.' },
      { error: 'Erreur système 53 : le chemin réseau n’a pas été trouvé', cause: 'Nom du serveur introuvable, serveur éteint ou SMB (port 445) bloqué.', fix: 'Tester la résolution (nslookup) et le port (Test-NetConnection serveur -Port 445).' },
    ],
    parameters: [
      { flag: 'lettre: \\\\serveur\\partage', description: 'Associe une lettre au partage.', riskLevel: 'low' },
      { flag: '/user:domaine\\nom *', description: 'Se connecte avec un autre compte ; * demande le mot de passe.', riskLevel: 'low' },
      { flag: '/persistent:yes|no', description: 'Reconnecte ou non le lecteur à la prochaine ouverture de session.', riskLevel: 'low' },
      { flag: '/delete', description: 'Déconnecte un lecteur (ou * pour tous).', riskLevel: 'medium' },
    ],
    examples: [
      { title: 'Rétablir le lecteur S: d’un utilisateur', code: 'net use\nnet use S: /delete\nnet use S: \\\\srv-fichiers.mondomaine.local\\Service /persistent:yes', explanation: 'On voit d’abord l’état (Déconnecté, Non disponible), on supprime l’ancienne association, puis on recrée le lecteur avec le nom DNS complet.', isRealCase: true },
    ],
    alternatives: [
      { slug: 'windows-test-netconnection', note: 'Pour vérifier que le port SMB 445 du serveur répond.' },
      { slug: 'windows-gpupdate', note: 'Quand le lecteur est normalement distribué par GPO.' },
    ],
    sources: [learn('net-use')],
  },

  {
    slug: 'windows-diskpart', name: 'diskpart', platform: 'windows', shell: 'cmd', difficulty: 'expert', requiresAdmin: true,
    summary: 'Gère les disques, partitions et volumes en ligne de commande : lister, créer, étendre, formater, nettoyer.',
    history: 'Introduit avec Windows 2000 (ensuite intégré à Windows XP) pour remplacer fdisk. PowerShell propose depuis Windows 8 les cmdlets du module Storage (Get-Disk, Resize-Partition).',
    internals: 'diskpart est un interpréteur : on sélectionne un objet (disk, partition, volume), puis chaque commande s’applique à l’objet sélectionné. Il passe par le service de disque virtuel (VDS), qui écrit directement la table de partitions.',
    syntax: 'diskpart   puis : list disk | select disk N | list partition | extend | clean | create partition primary | format fs=ntfs quick',
    why: 'Préparer un disque, étendre un volume après agrandissement d’un disque virtuel, ou réparer un disque que la Gestion des disques ne sait pas traiter.',
    whenToUse: 'Quand l’interface graphique ne suffit pas (WinPE, Server Core, script d’installation). Pour une simple extension, la Gestion des disques ou Resize-Partition est moins risquée.',
    context: 'Console administrateur. Fonctionne aussi depuis l’environnement de récupération de Windows.',
    riskLevel: 'critical',
    risks: [
      { level: 'none', text: 'list disk, list volume et detail sont en lecture seule.' },
      { level: 'critical', text: 'clean efface la table de partitions du disque sélectionné : toutes ses données deviennent inaccessibles, sans confirmation. Sélectionner le mauvais numéro de disque est l’erreur classique.' },
      { level: 'high', text: 'format et delete partition détruisent les données du volume.' },
    ],
    bestPractices: [
      'Avant toute commande destructive : list disk, identifier le disque par sa taille, puis detail disk pour confirmer.',
      'Relire la ligne marquée d’un astérisque : c’est l’objet sélectionné.',
      'Avoir une sauvegarde vérifiée avant de partitionner un disque qui contient des données.',
      'Préférer la Gestion des disques ou les cmdlets Storage quand c’est possible.',
    ],
    commonErrors: [
      { error: 'Le volume ne peut pas être étendu car il n’y a pas d’espace contigu', cause: 'Une partition (souvent de récupération) se trouve entre le volume et l’espace libre.', fix: 'Déplacer ou supprimer la partition de récupération selon la procédure Microsoft, après sauvegarde, ou créer un nouveau volume dans l’espace libre.' },
      { error: 'Les données d’un disque ont disparu après clean', cause: 'Le mauvais disque était sélectionné.', fix: 'Arrêter toute écriture sur ce disque et faire appel à un outil ou un service de récupération ; restaurer depuis la sauvegarde.' },
    ],
    parameters: [
      { flag: 'list disk / list volume', description: 'Liste les disques ou volumes.', riskLevel: 'none' },
      { flag: 'select disk N', description: 'Sélectionne l’objet sur lequel agiront les commandes suivantes.', riskLevel: 'low' },
      { flag: 'detail disk', description: 'Modèle, type et volumes du disque sélectionné.', riskLevel: 'none' },
      { flag: 'extend', description: 'Étend le volume sélectionné dans l’espace libre contigu.', riskLevel: 'medium' },
      { flag: 'format fs=ntfs quick', description: 'Formate le volume sélectionné.', riskLevel: 'high' },
      { flag: 'clean', description: 'Efface la table de partitions du disque sélectionné.', riskLevel: 'critical' },
    ],
    examples: [
      { title: 'Étendre C: après agrandissement du disque virtuel', code: 'diskpart\nDISKPART> list volume\nDISKPART> select volume C\nDISKPART> extend\nDISKPART> list volume', explanation: 'On sélectionne le volume par sa lettre, ce qui évite de confondre les numéros ; extend utilise l’espace libre qui suit immédiatement. Aucune donnée n’est effacée.', isRealCase: true },
    ],
    alternatives: [
      { slug: 'windows-chkdsk', note: 'Pour vérifier le système de fichiers d’un volume existant.' },
      { slug: 'linux-lsblk', note: 'Pour identifier les disques sous Linux.' },
    ],
    sources: [learn('diskpart')],
  },

  {
    slug: 'windows-netsh-advfirewall', name: 'netsh advfirewall', platform: 'windows', shell: 'cmd', difficulty: 'advanced', requiresAdmin: true,
    summary: 'Consulte et modifie le Pare-feu Windows Defender : profils, règles entrantes et sortantes, journalisation.',
    history: 'Le contexte advfirewall de netsh est apparu avec Windows Vista et le pare-feu avec sécurité avancée. En PowerShell, Get-NetFirewallRule et New-NetFirewallRule l’ont rejoint depuis Windows 8.',
    internals: 'Le pare-feu applique trois profils (domaine, privé, public) selon le réseau détecté. Chaque règle autorise ou bloque un programme, un port ou une adresse ; un blocage explicite l’emporte sur une autorisation. netsh lit et écrit ces règles via le service Pare-feu Windows Defender.',
    syntax: 'netsh advfirewall show allprofiles | netsh advfirewall firewall add|delete|show rule name="…" [options]',
    why: 'Ouvrir précisément le port dont un service a besoin, vérifier qu’un profil n’est pas désactivé, ou comprendre pourquoi une connexion entrante est bloquée.',
    whenToUse: 'En script ou en Server Core. Sur un parc, gérer le pare-feu par GPO ; pour une exploration, la console wf.msc est plus lisible.',
    context: 'Console administrateur pour toute modification. Une règle de GPO peut écraser une règle locale.',
    riskLevel: 'critical',
    risks: [
      { level: 'none', text: 'show allprofiles et show rule ne font que lire.' },
      { level: 'high', text: 'Une règle trop large (tous programmes, toutes adresses) expose des services qui devaient rester internes.' },
      { level: 'critical', text: 'set allprofiles state off désactive tout le filtrage du poste ; à l’inverse, une politique de blocage par défaut mal préparée coupe l’accès à distance.' },
    ],
    bestPractices: [
      'Ouvrir un port précis, pour un programme précis, sur le profil Domaine seulement si c’est suffisant.',
      'Nommer clairement les règles pour pouvoir les retrouver et les supprimer.',
      'Exporter la configuration avant modification : netsh advfirewall export C:\\temp\\fw.wfw',
      'Ne jamais désactiver le pare-feu pour « voir si ça marche » : ajouter une règle ciblée et la supprimer si elle ne sert pas.',
    ],
    commonErrors: [
      { error: 'La règle est créée mais le port reste fermé', cause: 'Le réseau est classé dans un autre profil (Public au lieu de Domaine), ou rien n’écoute sur le port.', fix: 'Vérifier le profil actif (show currentprofile) et que le service écoute (netstat -ano), puis ajuster profile= dans la règle.' },
    ],
    parameters: [
      { flag: 'show allprofiles', description: 'État et politique par défaut de chaque profil.', riskLevel: 'none' },
      { flag: 'firewall show rule name=all', description: 'Liste les règles.', riskLevel: 'none' },
      { flag: 'firewall add rule … action=allow', description: 'Ajoute une règle (dir, protocol, localport, profile, remoteip).', riskLevel: 'high' },
      { flag: 'firewall delete rule name="…"', description: 'Supprime une règle par son nom.', riskLevel: 'medium' },
      { flag: 'set allprofiles state off', description: 'Désactive le pare-feu sur tous les profils.', riskLevel: 'critical' },
      { flag: 'export / import fichier.wfw', description: 'Sauvegarde ou restaure toute la configuration.', riskLevel: 'high' },
    ],
    examples: [
      { title: 'Ouvrir SQL Server au seul réseau des serveurs applicatifs', code: 'netsh advfirewall export C:\\temp\\fw-avant.wfw\nnetsh advfirewall firewall add rule name="SQL Server 1433 - applis" dir=in action=allow protocol=TCP localport=1433 remoteip=10.0.20.0/24 profile=domain', explanation: 'Le port n’est ouvert qu’aux applications qui en ont besoin, sur le profil Domaine ; l’export permet de revenir à l’état précédent.', isRealCase: true },
    ],
    alternatives: [
      { slug: 'linux-ufw', note: 'Équivalent simple sous Ubuntu et Debian.' },
      { slug: 'windows-netstat', note: 'Pour vérifier que le service écoute bien avant d’ouvrir le port.' },
    ],
    sources: [{ title: 'Netsh advfirewall (Microsoft Learn)', url: 'https://learn.microsoft.com/fr-fr/troubleshoot/windows-server/networking/netsh-advfirewall-firewall-control-firewall-behavior', publisher: 'Microsoft' }],
  },
];
