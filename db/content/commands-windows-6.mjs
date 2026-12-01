// Fiches commandes Windows, sixième lot : services, volumes, DNS, cartes réseau, scripts et fichiers.
// Mêmes exigences P-1 que les lots précédents (vérifiées par apps/api/test/contenu.spec.ts).
const learn = (cmd) => ({
  title: `${cmd} (Microsoft Learn)`,
  url: `https://learn.microsoft.com/fr-fr/windows-server/administration/windows-commands/${cmd}`,
  publisher: 'Microsoft',
});
const psDoc = (module, cmdlet) => ({
  title: `${cmdlet} (Microsoft Learn)`,
  url: `https://learn.microsoft.com/fr-fr/powershell/module/${module}/${cmdlet.toLowerCase()}`,
  publisher: 'Microsoft',
});

export default [
  {
    slug: 'windows-sc', name: 'sc', platform: 'windows', shell: 'cmd', difficulty: 'advanced', requiresAdmin: true,
    summary: 'Interroge et configure les services Windows : état, type de démarrage, compte, actions en cas d’échec.',
    history: 'Présente depuis Windows NT (Resource Kit) puis intégrée à Windows XP. En PowerShell, l’alias sc désigne Set-Content : il faut taper sc.exe.',
    internals: 'sc dialogue directement avec le Gestionnaire de contrôle des services (SCM). Il donne accès à des réglages que Get-Service n’expose pas : actions de récupération, dépendances, descripteur de sécurité du service.',
    syntax: 'sc.exe query|qc|start|stop|config|failure nom [options]',
    why: 'Savoir pourquoi un service ne démarre pas (compte, chemin, dépendance), et régler son redémarrage automatique en cas de plantage.',
    whenToUse: 'Pour les réglages avancés d’un service. Pour démarrer, arrêter ou lister, Get-Service et Restart-Service sont plus simples.',
    context: 'query et qc fonctionnent sans droits ; config, failure, start et stop demandent une console administrateur. Attention : la syntaxe exige une espace après chaque signe égal (start= auto).',
    riskLevel: 'critical',
    risks: [
      { level: 'none', text: 'query et qc ne font que lire.' },
      { level: 'high', text: 'config start= disabled sur un service nécessaire (pilote, sécurité, réseau) peut empêcher des fonctions essentielles, voire le démarrage.' },
      { level: 'critical', text: 'sc delete supprime la déclaration du service : le logiciel ne fonctionne plus et seule une réinstallation le rétablit.' },
    ],
    bestPractices: [
      'Lire la configuration (sc.exe qc nom) avant de la modifier, et noter les valeurs d’origine.',
      'Taper sc.exe en PowerShell, pas sc.',
      'Ne jamais utiliser sc delete sur un service que l’on n’a pas créé soi-même.',
      'Pour un service critique, définir des actions de récupération plutôt que de le surveiller à la main.',
    ],
    commonErrors: [
      { error: '[SC] OpenService échec(s) 5 : Accès refusé.', cause: 'Commande de modification lancée dans une console non administrateur.', fix: 'Relancer la console en administrateur.' },
      { error: 'sc config ne prend pas en compte l’option', cause: 'Il manque l’espace après le signe égal (start=auto au lieu de start= auto).', fix: 'Écrire option= valeur, avec une espace après le signe égal.' },
    ],
    parameters: [
      { flag: 'query nom', description: 'État du service.', riskLevel: 'none' },
      { flag: 'qc nom', description: 'Configuration : type de démarrage, chemin, compte, dépendances.', riskLevel: 'none' },
      { flag: 'config nom start= auto|demand|disabled', description: 'Change le type de démarrage.', riskLevel: 'high' },
      { flag: 'failure nom reset= 86400 actions= restart/60000', description: 'Actions en cas de plantage.', riskLevel: 'medium' },
      { flag: 'delete nom', description: 'Supprime la déclaration du service.', riskLevel: 'critical' },
    ],
    examples: [
      { title: 'Faire redémarrer automatiquement un agent qui plante', code: 'sc.exe qc MonAgent\nsc.exe failure MonAgent reset= 86400 actions= restart/60000/restart/60000//\nsc.exe qfailure MonAgent', explanation: 'Après lecture de la configuration, on demande deux redémarrages automatiques à une minute d’intervalle, avec remise à zéro du compteur chaque jour ; qfailure confirme le réglage.', isRealCase: true },
    ],
    alternatives: [
      { slug: 'windows-get-service', note: 'Pour l’état et le redémarrage simple d’un service.' },
      { slug: 'linux-systemctl', note: 'Équivalent sous Linux (Restart= dans l’unité).' },
    ],
    sources: [learn('sc-config'), learn('sc-query')],
  },

  {
    slug: 'windows-get-volume', name: 'Get-Volume', platform: 'windows', shell: 'powershell', difficulty: 'beginner', requiresAdmin: false,
    summary: 'Liste les volumes avec leur lettre, leur système de fichiers, leur état de santé, leur taille et leur espace libre.',
    history: 'Introduite avec le module Storage de Windows 8 et Windows Server 2012.',
    internals: 'Get-Volume interroge le fournisseur de stockage de Windows (classe MSFT_Volume). La colonne HealthStatus reflète l’état que le système de fichiers et le pilote remontent : Healthy, Warning ou Unhealthy.',
    syntax: 'Get-Volume [-DriveLetter X]',
    why: 'Voir d’un coup d’œil quel volume est presque plein ou signalé en mauvais état, avant qu’une application tombe en panne faute de place.',
    whenToUse: 'Pour un inventaire ou une vérification rapide. Pour savoir quels dossiers occupent la place, utiliser l’Explorateur ou un outil d’analyse ; pour réparer, chkdsk.',
    context: 'PowerShell, sans droits d’administrateur pour la lecture.',
    riskLevel: 'none',
    risks: [{ level: 'none', text: 'Lecture seule.' }],
    bestPractices: [
      'Calculer le pourcentage libre pour repérer les volumes à risque.',
      'Surveiller HealthStatus : autre chose que Healthy mérite un chkdsk ou un examen du disque.',
      'Interroger plusieurs serveurs d’un coup avec -CimSession.',
    ],
    commonErrors: [
      { error: 'Un volume n’apparaît pas', cause: 'Le volume n’a pas de lettre ou le disque est hors ligne.', fix: 'Vérifier avec Get-Disk et Get-Partition, ou dans la Gestion des disques.' },
    ],
    parameters: [
      { flag: '-DriveLetter X', description: 'Limite à une lettre de lecteur.', riskLevel: 'none' },
      { flag: '-FileSystemLabel', description: 'Sélectionne par nom de volume.', riskLevel: 'none' },
      { flag: '-CimSession', description: 'Interroge un autre serveur.', riskLevel: 'none' },
    ],
    examples: [
      { title: 'Quels volumes ont moins de 15 % d’espace libre ?', code: 'Get-Volume | Where-Object { $_.DriveLetter -and $_.Size -gt 0 -and ($_.SizeRemaining / $_.Size) -lt 0.15 } |\n  Select-Object DriveLetter, FileSystemLabel, HealthStatus, @{n=\'Libre %\';e={[int](100*$_.SizeRemaining/$_.Size)}}', explanation: 'On repère les lecteurs à surveiller avant qu’ils ne soient pleins, avec leur état de santé.', isRealCase: true },
    ],
    alternatives: [
      { slug: 'windows-chkdsk', note: 'Quand un volume est signalé en mauvais état.' },
      { slug: 'linux-df', note: 'Équivalent sous Linux.' },
    ],
    sources: [psDoc('storage', 'Get-Volume')],
  },

  {
    slug: 'windows-resolve-dnsname', name: 'Resolve-DnsName', platform: 'windows', shell: 'powershell', difficulty: 'intermediate', requiresAdmin: false,
    summary: 'Interroge le DNS depuis PowerShell : adresses, alias, enregistrements MX ou TXT, avec le serveur de son choix.',
    history: 'Introduite avec Windows 8 et Windows Server 2012 dans le module DnsClient. Contrairement à nslookup, elle utilise le même client DNS que le reste du système.',
    internals: 'Par défaut, Resolve-DnsName passe par le client DNS de Windows (cache, fichier hosts, suffixes de domaine). Avec -Server, elle interroge directement le serveur indiqué ; -DnsOnly ignore hosts et le cache.',
    syntax: 'Resolve-DnsName nom [-Type A|MX|TXT|CNAME…] [-Server serveur] [-DnsOnly]',
    why: 'Savoir si un nom se résout, vers quelle adresse et selon quel serveur, pour séparer un problème DNS d’un problème réseau ou applicatif.',
    whenToUse: 'Pour tout test DNS en PowerShell. nslookup reste utile partout, mais n’utilise pas le client DNS de Windows et peut donner une réponse différente de celle que voient les applications.',
    context: 'PowerShell, sans droits particuliers.',
    riskLevel: 'none',
    risks: [{ level: 'none', text: 'Lecture seule : quelques requêtes DNS.' }],
    bestPractices: [
      'Comparer la réponse sans -Server (ce que voit le poste) et avec -Server (ce que dit le serveur de référence).',
      'Ajouter -DnsOnly pour écarter l’effet du fichier hosts et du cache.',
      'Vider le cache local (Clear-DnsClientCache) après une correction côté serveur.',
    ],
    commonErrors: [
      { error: 'Resolve-DnsName : nom : Nom DNS inexistant', cause: 'Le nom n’existe pas dans la zone, ou le suffixe de domaine attendu n’a pas été ajouté.', fix: 'Essayer le nom complet (FQDN) ; vérifier l’enregistrement sur le serveur DNS.' },
    ],
    parameters: [
      { flag: '-Type', description: 'Type d’enregistrement (A, AAAA, CNAME, MX, TXT, SRV…).', riskLevel: 'none' },
      { flag: '-Server', description: 'Serveur DNS à interroger directement.', riskLevel: 'none' },
      { flag: '-DnsOnly', description: 'Ignore le fichier hosts et le cache.', riskLevel: 'none' },
      { flag: '-NoHostsFile', description: 'Ignore seulement le fichier hosts.', riskLevel: 'none' },
    ],
    examples: [
      { title: 'Le poste voit-il la même adresse que le serveur DNS ?', code: 'Resolve-DnsName intranet.mondomaine.local\nResolve-DnsName intranet.mondomaine.local -Server 10.0.10.2 -DnsOnly', explanation: 'Si les deux réponses diffèrent, le poste utilise un autre serveur, une entrée du fichier hosts ou un cache périmé : la correction se fait sur le poste, pas sur le serveur.', isRealCase: true },
    ],
    alternatives: [
      { slug: 'windows-nslookup', note: 'Outil classique, disponible partout.' },
      { slug: 'linux-dig', note: 'Équivalent sous Linux.' },
    ],
    sources: [psDoc('dnsclient', 'Resolve-DnsName')],
  },

  {
    slug: 'windows-get-netadapter', name: 'Get-NetAdapter', platform: 'windows', shell: 'powershell', difficulty: 'intermediate', requiresAdmin: false,
    summary: 'Liste les cartes réseau avec leur état, leur vitesse de lien et leur adresse physique ; Restart-NetAdapter les redémarre.',
    history: 'Introduite avec le module NetAdapter de Windows 8 et Windows Server 2012.',
    internals: 'Get-NetAdapter interroge les pilotes réseau via WMI (MSFT_NetAdapter). Status indique si le lien est établi (Up), débranché (Disconnected) ou désactivé (Disabled) ; LinkSpeed donne la vitesse négociée avec le commutateur.',
    syntax: 'Get-NetAdapter [-Name nom] | Restart-NetAdapter',
    why: 'Distinguer un câble débranché, une carte désactivée ou un lien négocié trop lentement (100 Mb/s au lieu de 1 Gb/s) d’un problème d’adressage.',
    whenToUse: 'Au début d’un diagnostic de connectivité sur un poste ou un serveur. Pour les adresses et passerelles, ipconfig ou Get-NetIPConfiguration.',
    context: 'Lecture sans droits ; activer, désactiver ou redémarrer une carte demande une console administrateur.',
    riskLevel: 'critical',
    risks: [
      { level: 'none', text: 'Get-NetAdapter ne fait que lire.' },
      { level: 'high', text: 'Restart-NetAdapter coupe le réseau de la carte quelques secondes : les connexions en cours tombent.' },
      { level: 'critical', text: 'Disable-NetAdapter sur la carte utilisée pour une session à distance coupe l’accès, sans moyen de la réactiver à distance.' },
    ],
    bestPractices: [
      'Comparer LinkSpeed à la vitesse attendue : un lien à 100 Mb/s signale souvent un câble ou une prise défectueux.',
      'Ne jamais désactiver ni redémarrer à distance la carte qui porte la session.',
      'Repérer la carte par son nom ou son adresse MAC avant d’agir.',
    ],
    commonErrors: [
      { error: 'Status : Disconnected', cause: 'Pas de lien physique : câble, prise, port de commutateur désactivé ou Wi-Fi coupé.', fix: 'Vérifier le câble et la prise ; côté commutateur, l’état du port.' },
    ],
    parameters: [
      { flag: '-Name', description: 'Sélectionne une carte par nom.', riskLevel: 'none' },
      { flag: '-Physical', description: 'Seulement les cartes physiques (pas les virtuelles).', riskLevel: 'none' },
      { flag: '| Restart-NetAdapter', description: 'Redémarre la carte.', riskLevel: 'high' },
      { flag: '| Disable-NetAdapter', description: 'Désactive la carte.', riskLevel: 'critical' },
    ],
    examples: [
      { title: 'Le poste est lent sur le réseau : quelle vitesse de lien ?', code: 'Get-NetAdapter -Physical | Select-Object Name, Status, LinkSpeed, MacAddress', explanation: 'Une carte filaire en 100 Mbps au lieu de 1 Gbps explique des transferts dix fois plus lents : changer le câble ou la prise règle souvent le problème.', isRealCase: true },
    ],
    alternatives: [
      { slug: 'windows-ipconfig', note: 'Pour les adresses IP, la passerelle et le DNS.' },
      { slug: 'linux-ip', note: 'Équivalent sous Linux (ip link).' },
    ],
    sources: [psDoc('netadapter', 'Get-NetAdapter')],
  },

  {
    slug: 'windows-set-executionpolicy', name: 'Set-ExecutionPolicy', platform: 'windows', shell: 'powershell', difficulty: 'intermediate', requiresAdmin: false,
    summary: 'Règle la stratégie d’exécution de PowerShell : quels scripts peuvent être lancés (aucun, signés seulement, locaux…).',
    history: 'Présente depuis PowerShell 1.0 (2006). Sur les postes Windows, la valeur par défaut est Restricted (aucun script) ; sur Windows Server, RemoteSigned.',
    internals: 'La stratégie est lue à plusieurs niveaux (GPO, processus, utilisateur, machine), le plus prioritaire l’emportant. RemoteSigned exige une signature pour les scripts marqués comme venant d’Internet (Mark of the Web). Ce n’est pas une barrière de sécurité : c’est un garde-fou contre l’exécution involontaire.',
    syntax: 'Get-ExecutionPolicy -List   |   Set-ExecutionPolicy RemoteSigned -Scope CurrentUser',
    why: 'Pouvoir lancer ses propres scripts d’administration tout en gardant une protection contre les scripts téléchargés par erreur.',
    whenToUse: 'Quand un script refuse de se lancer (« l’exécution de scripts est désactivée »). Sur un parc, la régler par GPO.',
    context: 'Scope CurrentUser sans droits ; LocalMachine en administrateur. Une GPO peut imposer une valeur que l’on ne peut pas changer localement.',
    riskLevel: 'high',
    risks: [
      { level: 'none', text: 'Get-ExecutionPolicy -List ne fait que lire.' },
      { level: 'medium', text: 'RemoteSigned autorise tous les scripts locaux : un script malveillant déposé sur le poste pourra s’exécuter.' },
      { level: 'high', text: 'Unrestricted ou Bypass au niveau machine retire le garde-fou pour tous les utilisateurs et tous les scripts.' },
    ],
    bestPractices: [
      'Choisir RemoteSigned avec -Scope CurrentUser plutôt qu’un réglage machine.',
      'Pour un besoin ponctuel, -Scope Process ne dure que le temps de la console.',
      'Ne pas utiliser Unrestricted ni Bypass de façon permanente.',
      'Débloquer un script téléchargé de confiance avec Unblock-File après l’avoir lu.',
    ],
    commonErrors: [
      { error: 'Impossible de charger le fichier script.ps1, car l’exécution de scripts est désactivée sur ce système.', cause: 'Stratégie Restricted (par défaut sur les postes).', fix: 'Set-ExecutionPolicy RemoteSigned -Scope CurrentUser, puis relancer.' },
      { error: 'Le réglage n’a aucun effet', cause: 'Une GPO impose une autre stratégie, prioritaire.', fix: 'Vérifier avec Get-ExecutionPolicy -List (lignes MachinePolicy et UserPolicy) et voir avec l’administrateur du domaine.' },
    ],
    parameters: [
      { flag: '-List (Get-)', description: 'Affiche la stratégie de chaque niveau.', riskLevel: 'none' },
      { flag: 'RemoteSigned', description: 'Scripts locaux autorisés, scripts d’Internet signés seulement.', riskLevel: 'medium' },
      { flag: 'AllSigned', description: 'Seuls les scripts signés s’exécutent.', riskLevel: 'low' },
      { flag: 'Unrestricted / Bypass', description: 'Aucune restriction (Bypass : sans aucun avertissement).', riskLevel: 'high' },
      { flag: '-Scope Process|CurrentUser|LocalMachine', description: 'Niveau auquel la stratégie s’applique.', riskLevel: 'medium' },
    ],
    examples: [
      { title: 'Pouvoir lancer ses scripts sans tout ouvrir', code: 'Get-ExecutionPolicy -List\nSet-ExecutionPolicy RemoteSigned -Scope CurrentUser\nGet-ExecutionPolicy', explanation: 'On vérifie qu’aucune GPO n’impose déjà une valeur, puis on autorise les scripts locaux pour son seul compte ; les scripts téléchargés restent bloqués s’ils ne sont pas signés.', isRealCase: true },
    ],
    alternatives: [
      { slug: 'windows-gpresult', note: 'Pour savoir si une GPO impose la stratégie.' },
      { slug: 'windows-certutil', note: 'Pour vérifier l’empreinte d’un script téléchargé avant de le débloquer.' },
    ],
    sources: [psDoc('microsoft.powershell.security', 'Set-ExecutionPolicy')],
  },

  {
    slug: 'windows-get-childitem', name: 'Get-ChildItem', platform: 'windows', shell: 'powershell', difficulty: 'beginner', requiresAdmin: false,
    summary: 'Liste fichiers et dossiers (ou clés de registre, certificats), avec filtres par nom, taille ou date, et en récursif.',
    history: 'Présente dès PowerShell 1.0 (2006). Ses alias dir, ls et gci rappellent les commandes historiques.',
    internals: 'Get-ChildItem parcourt un « fournisseur » PowerShell : système de fichiers, registre (HKLM:), certificats (Cert:). Elle renvoie des objets dont on peut trier et filtrer les propriétés (Length, LastWriteTime…). -Filter est appliqué par le système de fichiers, donc plus rapide que Where-Object.',
    syntax: 'Get-ChildItem [-Path] chemin [-Filter motif] [-Recurse] [-File|-Directory] [-Force]',
    why: 'Trouver les gros fichiers qui remplissent un disque, les fichiers modifiés juste avant un incident ou tous les fichiers d’un type, puis agir dessus dans un script.',
    whenToUse: 'Pour explorer ou sélectionner des fichiers en PowerShell. Pour une copie de masse, robocopy ; pour lire un fichier, Get-Content.',
    context: 'PowerShell. Les dossiers non accessibles produisent des erreurs sans arrêter le parcours.',
    riskLevel: 'high',
    risks: [
      { level: 'none', text: 'Get-ChildItem seule ne fait que lister.' },
      { level: 'high', text: 'Envoyée vers Remove-Item, une sélection mal filtrée supprime des fichiers en masse, sans corbeille.' },
    ],
    bestPractices: [
      'Vérifier la sélection avant toute action : compter (Measure-Object) ou afficher, puis Remove-Item -WhatIf.',
      'Préférer -Filter à Where-Object pour un filtre par nom.',
      'Ajouter -Force pour voir les fichiers cachés et système.',
      'Ajouter -ErrorAction SilentlyContinue seulement après avoir vérifié que les erreurs n’étaient pas importantes.',
    ],
    commonErrors: [
      { error: 'Accès au chemin … refusé', cause: 'Dossier protégé ou non autorisé pour le compte.', fix: 'Normal pour certains dossiers système ; lancer en administrateur si le dossier fait partie du diagnostic.' },
    ],
    parameters: [
      { flag: '-Recurse', description: 'Parcourt les sous-dossiers.', riskLevel: 'none' },
      { flag: '-Filter motif', description: 'Filtre par nom, appliqué par le système de fichiers (*.log).', riskLevel: 'none' },
      { flag: '-File / -Directory', description: 'Seulement les fichiers ou les dossiers.', riskLevel: 'none' },
      { flag: '-Force', description: 'Inclut fichiers cachés et système.', riskLevel: 'none' },
      { flag: '| Remove-Item', description: 'Supprime ce qui a été sélectionné.', riskLevel: 'high' },
    ],
    examples: [
      { title: 'Les vingt plus gros fichiers du disque D:', code: 'Get-ChildItem D:\\ -Recurse -File -ErrorAction SilentlyContinue |\n  Sort-Object Length -Descending | Select-Object -First 20 FullName, @{n=\'Go\';e={[math]::Round($_.Length/1GB,2)}}, LastWriteTime', explanation: 'On obtient la liste des fichiers qui occupent le plus de place, avec leur date : de quoi décider quoi archiver ou supprimer, en connaissance de cause.', isRealCase: true },
      { title: 'Purger des journaux de plus de 30 jours, en deux temps', code: 'Get-ChildItem C:\\App\\logs -Filter *.log | Where-Object LastWriteTime -lt (Get-Date).AddDays(-30) | Remove-Item -WhatIf\n# relire, puis relancer sans -WhatIf', explanation: '-WhatIf affiche exactement ce qui serait supprimé ; on ne retire cette option qu’après relecture.', isRealCase: false },
    ],
    alternatives: [
      { slug: 'linux-find', note: 'Équivalent sous Linux.' },
      { slug: 'windows-get-volume', note: 'Pour l’espace libre de chaque volume.' },
    ],
    sources: [psDoc('microsoft.powershell.management', 'Get-ChildItem')],
  },
];
