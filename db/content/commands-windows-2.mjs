// Fiches commandes Windows, deuxième lot : réseau, copies, droits NTFS, services et stratégies.
// Mêmes exigences P-1 que le premier lot (vérifiées par apps/api/test/contenu.spec.ts).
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
    slug: 'windows-netstat', name: 'netstat', platform: 'windows', shell: 'cmd', difficulty: 'intermediate', requiresAdmin: false,
    summary: 'Affiche les connexions réseau ouvertes, les ports en écoute et le processus associé à chacun.',
    history: 'Héritée des Unix BSD, présente dans Windows depuis les premières versions de la pile TCP/IP. Sous Linux, elle est remplacée par ss.',
    internals: 'netstat lit les tables de connexions TCP et UDP tenues par la pile réseau de Windows. -o ajoute l’identifiant du processus (PID) propriétaire ; -b résout le nom de l’exécutable, ce qui demande les droits d’administrateur.',
    syntax: 'netstat [-a] [-n] [-o] [-b] [-p protocole] [intervalle]',
    why: 'Savoir quel programme occupe un port (« le port 80 est déjà utilisé »), voir vers où un poste se connecte, ou vérifier qu’un service écoute bien.',
    whenToUse: 'Pour un diagnostic rapide en invite de commandes. En PowerShell, Get-NetTCPConnection donne la même information sous forme d’objets filtrables.',
    context: 'Invite de commandes ou PowerShell. -b exige une console lancée en administrateur ; le reste fonctionne sans droits.',
    riskLevel: 'none',
    risks: [{ level: 'none', text: 'Lecture seule. La liste des connexions révèle les serveurs contactés : relisez-la avant de la partager.' }],
    bestPractices: [
      'Toujours ajouter -n : sans lui, netstat tente de résoudre chaque adresse en nom et devient très lent.',
      'Combiner -ano puis retrouver le programme avec tasklist /fi "PID eq N".',
      'Filtrer avec findstr pour ne garder qu’un port : netstat -ano | findstr :443',
    ],
    commonErrors: [
      { error: 'L’opération demandée nécessite une élévation.', cause: 'L’option -b a été utilisée dans une console non administrateur.', fix: 'Relancer la console en administrateur, ou utiliser -o et retrouver le programme avec tasklist.' },
    ],
    parameters: [
      { flag: '-a', description: 'Toutes les connexions et tous les ports en écoute.', riskLevel: 'none' },
      { flag: '-n', description: 'Adresses et ports en chiffres, sans résolution de noms.', riskLevel: 'none' },
      { flag: '-o', description: 'Ajoute le PID du processus propriétaire.', riskLevel: 'none' },
      { flag: '-b', description: 'Affiche le nom de l’exécutable (administrateur requis).', riskLevel: 'none' },
      { flag: '-p tcp|udp', description: 'Limite à un protocole.', riskLevel: 'none' },
      { flag: '-r', description: 'Affiche la table de routage (comme route print).', riskLevel: 'none' },
    ],
    examples: [
      { title: 'Qui occupe déjà le port 8080 ?', code: 'netstat -ano | findstr :8080\ntasklist /fi "PID eq 4312"', explanation: 'La dernière colonne de netstat donne le PID ; tasklist le traduit en nom de programme. On sait alors quoi arrêter ou reconfigurer.', isRealCase: true },
    ],
    alternatives: [
      { slug: 'linux-ss', note: 'Équivalent sous Linux (ss -ltnp).' },
      { slug: 'windows-tasklist', note: 'Pour retrouver le programme à partir du PID.' },
      { slug: 'windows-test-netconnection', note: 'Pour tester un port d’une machine distante.' },
    ],
    sources: [learn('netstat')],
  },

  {
    slug: 'windows-test-netconnection', name: 'Test-NetConnection', platform: 'windows', shell: 'powershell', difficulty: 'beginner', requiresAdmin: false,
    summary: 'Teste la connectivité vers une machine : ping, résolution de nom et ouverture d’un port TCP précis.',
    history: 'Introduite avec Windows 8.1 et Windows Server 2012 R2 dans le module NetTCPIP. Elle remplace avantageusement telnet hôte port, souvent absent.',
    internals: 'La cmdlet résout le nom, envoie un écho ICMP, puis, avec -Port, tente une connexion TCP complète. Le résultat est un objet : TcpTestSucceeded indique si le port a répondu.',
    syntax: 'Test-NetConnection [-ComputerName] hôte [-Port n] [-TraceRoute] [-InformationLevel Detailed]',
    why: 'Distinguer « la machine est injoignable » de « la machine répond mais le service est fermé ou filtré ». Un ping qui échoue ne prouve rien : beaucoup de serveurs bloquent ICMP.',
    whenToUse: 'Pour vérifier qu’un port (RDP 3389, SQL 1433, HTTPS 443) est accessible depuis un poste. Pour un simple test d’écho, ping suffit ; pour la résolution de noms seule, nslookup.',
    context: 'PowerShell 4 ou plus récent. Aucun droit d’administrateur requis.',
    riskLevel: 'none',
    risks: [{ level: 'none', text: 'Ouvre puis referme une connexion de test : sans effet sur la machine distante. Des tests en rafale sur un serveur qui n’est pas à vous peuvent être pris pour un balayage de ports.' }],
    bestPractices: [
      'Toujours préciser -Port : c’est le test du service qui compte, pas le ping.',
      'Lire PingSucceeded et TcpTestSucceeded ensemble : ping refusé mais port ouvert est un cas normal.',
      'Dans un script, utiliser -InformationLevel Quiet, qui renvoie simplement vrai ou faux.',
    ],
    commonErrors: [
      { error: 'WARNING: TCP connect to … failed', cause: 'Rien n’écoute sur ce port, ou un pare-feu bloque la connexion (sur le serveur ou entre les deux).', fix: 'Vérifier sur le serveur que le service écoute (netstat -ano | findstr :port), puis les règles du pare-feu Windows et du réseau.' },
    ],
    parameters: [
      { flag: '-ComputerName', description: 'Nom ou adresse de la machine à tester.', riskLevel: 'none' },
      { flag: '-Port', description: 'Port TCP à tester.', riskLevel: 'none' },
      { flag: '-CommonTCPPort', description: 'Raccourci : HTTP, RDP, SMB ou WINRM.', riskLevel: 'none' },
      { flag: '-TraceRoute', description: 'Ajoute le chemin parcouru (comme tracert).', riskLevel: 'none' },
      { flag: '-InformationLevel', description: 'Detailed pour plus d’informations, Quiet pour un simple booléen.', riskLevel: 'none' },
    ],
    examples: [
      { title: 'Le bureau à distance est-il accessible ?', code: 'Test-NetConnection srv-fichiers -Port 3389', explanation: 'Si TcpTestSucceeded est False alors que la résolution de nom fonctionne, le problème est le service ou un pare-feu, pas le réseau en général.', isRealCase: true },
    ],
    alternatives: [
      { slug: 'windows-ping', note: 'Pour un simple test d’écho.' },
      { slug: 'windows-nslookup', note: 'Pour isoler un problème de résolution de nom.' },
      { slug: 'windows-netstat', note: 'Pour vérifier côté serveur que le port est bien en écoute.' },
    ],
    sources: [psDoc('nettcpip', 'Test-NetConnection')],
  },

  {
    slug: 'windows-robocopy', name: 'robocopy', platform: 'windows', shell: 'cmd', difficulty: 'intermediate', requiresAdmin: false,
    summary: 'Copie ou synchronise des répertoires de façon robuste, avec reprise, journal et conservation des droits.',
    history: 'Apparue dans le Resource Kit de Windows NT 4 (1997), intégrée à Windows depuis Vista. Son nom signifie « Robust File Copy ».',
    internals: 'robocopy compare taille et date de chaque fichier et ne copie que ceux qui diffèrent. Elle réessaie après une erreur réseau et sait copier les attributs NTFS (droits, propriétaire, audit) avec /COPY ou /COPYALL.',
    syntax: 'robocopy source destination [fichiers] [options]',
    why: 'Migrer un partage de fichiers, faire une sauvegarde incrémentale ou copier à travers un réseau instable sans tout recommencer.',
    whenToUse: 'Pour de gros volumes, des copies répétées ou des copies qui doivent garder les droits NTFS. Pour un fichier isolé, copy suffit.',
    context: 'Invite de commandes ou PowerShell. Copier les droits et propriétaires (/COPYALL, /B) demande une console administrateur.',
    riskLevel: 'high',
    risks: [
      { level: 'low', text: 'Sans /MIR ni /PURGE, robocopy ajoute et met à jour mais ne supprime rien.' },
      { level: 'high', text: '/MIR rend la destination identique à la source : tout ce qui n’existe pas dans la source est supprimé. Inverser source et destination efface les données.' },
    ],
    bestPractices: [
      'Faire un essai avec /L (liste sans copier) avant tout /MIR.',
      'Écrire un journal avec /LOG:fichier et le relire.',
      'Réduire /R et /W (par exemple /R:2 /W:5) : par défaut robocopy réessaie un million de fois à 30 secondes d’intervalle.',
      'Ne pas oublier que les codes de retour 0 à 7 signifient un succès ; 8 et plus, des échecs.',
    ],
    commonErrors: [
      { error: 'ERREUR 5 (0x00000005) … Accès refusé', cause: 'Le compte n’a pas le droit de lire la source ou d’écrire la destination.', fix: 'Lancer en administrateur avec /B (mode sauvegarde), ou corriger les droits avec icacls.' },
      { error: 'Le script de sauvegarde signale un échec alors que tout est copié', cause: 'Le script considère tout code de retour non nul comme une erreur ; robocopy renvoie 1 quand des fichiers ont été copiés.', fix: 'Traiter comme erreur seulement un code supérieur ou égal à 8.' },
    ],
    parameters: [
      { flag: '/E', description: 'Copie les sous-répertoires, y compris vides.', riskLevel: 'low' },
      { flag: '/MIR', description: 'Miroir : /E plus suppression de ce qui n’existe plus dans la source.', riskLevel: 'high' },
      { flag: '/L', description: 'Liste ce qui serait fait, sans rien copier ni supprimer.', riskLevel: 'none' },
      { flag: '/COPYALL', description: 'Copie données, attributs, dates, droits, propriétaire et audit.', riskLevel: 'low' },
      { flag: '/Z', description: 'Mode redémarrable : reprend un gros fichier interrompu.', riskLevel: 'none' },
      { flag: '/R:n /W:n', description: 'Nombre de tentatives et délai entre elles, en secondes.', riskLevel: 'none' },
      { flag: '/LOG:fichier', description: 'Écrit le compte rendu dans un fichier.', riskLevel: 'none' },
    ],
    examples: [
      { title: 'Migrer un partage vers un nouveau serveur en gardant les droits', code: 'robocopy \\\\ancien\\Partage D:\\Partage /E /COPYALL /Z /R:2 /W:5 /L /LOG:C:\\temp\\essai.log\nrem relire le journal, puis relancer sans /L', explanation: '/L fait une répétition générale ; /COPYALL conserve les droits NTFS pour que chacun garde ses accès ; /R et /W évitent de bloquer des heures sur un fichier verrouillé.', isRealCase: true },
    ],
    alternatives: [
      { slug: 'linux-rsync', note: 'Équivalent sous Linux.' },
      { slug: 'windows-icacls', note: 'Pour vérifier ou corriger les droits après la copie.' },
    ],
    sources: [learn('robocopy')],
  },

  {
    slug: 'windows-icacls', name: 'icacls', platform: 'windows', shell: 'cmd', difficulty: 'advanced', requiresAdmin: false,
    summary: 'Affiche, modifie, sauvegarde et restaure les droits NTFS (listes de contrôle d’accès) des fichiers et dossiers.',
    history: 'Introduite avec Windows Server 2003 SP2 et Vista, elle remplace cacls et xcacls, qui géraient mal l’héritage.',
    internals: 'Chaque fichier NTFS porte une liste de contrôle d’accès (DACL) : des entrées « autoriser » ou « refuser » pour des comptes ou des groupes, éventuellement héritées du dossier parent. icacls lit et réécrit ces entrées via l’API de sécurité de Windows.',
    syntax: 'icacls chemin [/grant|/remove|/deny compte:(droits)] [/T] [/save|/restore fichier]',
    why: 'Comprendre pourquoi un utilisateur n’accède pas à un dossier, ou donner un accès précis sans passer par l’interface graphique sur des milliers de fichiers.',
    whenToUse: 'Pour lire ou corriger des droits en script, ou sur de nombreux fichiers. Pour un seul dossier, l’onglet Sécurité de l’Explorateur est plus lisible.',
    context: 'Lire les droits demande seulement l’accès au fichier ; les modifier demande le droit « Modifier les autorisations » sur l’objet (souvent administrateur ou propriétaire).',
    riskLevel: 'high',
    risks: [
      { level: 'none', text: 'icacls chemin, sans option, ne fait que lire.' },
      { level: 'high', text: 'Une modification avec /T s’applique à toute l’arborescence et n’a pas d’annulation : un /remove ou un /reset au mauvais endroit peut couper l’accès à tout un service.' },
      { level: 'medium', text: '/deny prime sur les autorisations : un refus sur un groupe large (Utilisateurs) bloque aussi les administrateurs qui en font partie.' },
    ],
    bestPractices: [
      'Sauvegarder les droits avant de toucher : icacls D:\\Partage /save droits.txt /T',
      'Donner les droits à des groupes, jamais à des personnes nommées.',
      'Éviter /deny : retirer l’autorisation suffit presque toujours.',
      'Utiliser les héritages (OI)(CI) plutôt que de poser des droits fichier par fichier.',
    ],
    commonErrors: [
      { error: 'Accès refusé. Nombre de fichiers traités avec succès : 0', cause: 'Le compte n’a pas le droit de modifier les autorisations, ou n’est pas propriétaire.', fix: 'Lancer en administrateur ; au besoin reprendre la propriété avec takeown /F chemin /R avant de corriger les droits.' },
    ],
    parameters: [
      { flag: '/grant compte:(OI)(CI)M', description: 'Accorde un droit ; (OI)(CI) le fait hériter aux fichiers et sous-dossiers. M = modifier, RX = lire et exécuter, F = contrôle total.', riskLevel: 'medium' },
      { flag: '/remove compte', description: 'Retire toutes les entrées d’un compte.', riskLevel: 'high' },
      { flag: '/deny compte:droit', description: 'Ajoute un refus explicite, prioritaire sur les autorisations.', riskLevel: 'high' },
      { flag: '/inheritance:e|d|r', description: 'Active, désactive (en copiant) ou retire l’héritage.', riskLevel: 'high' },
      { flag: '/T', description: 'Applique à toute l’arborescence.', riskLevel: 'high' },
      { flag: '/save fichier /restore fichier', description: 'Sauvegarde puis restaure les droits.', riskLevel: 'medium' },
    ],
    examples: [
      { title: 'Donner l’accès en modification à un groupe, avec une sauvegarde', code: 'icacls D:\\Partage\\Compta /save C:\\temp\\compta-droits.txt /T\nicacls D:\\Partage\\Compta /grant "MONDOMAINE\\GG-Compta":(OI)(CI)M', explanation: 'La sauvegarde permet un retour arrière (/restore). (OI)(CI)M donne le droit de modifier, hérité par tout le contenu, au groupe et non à des personnes.', isRealCase: true },
    ],
    alternatives: [
      { slug: 'linux-chmod', note: 'Équivalent conceptuel sous Linux (droits rwx).' },
      { slug: 'windows-robocopy', note: 'Pour copier des fichiers en conservant leurs droits.' },
    ],
    sources: [learn('icacls')],
  },

  {
    slug: 'windows-get-service', name: 'Get-Service', platform: 'windows', shell: 'powershell', difficulty: 'beginner', requiresAdmin: false,
    summary: 'Liste les services Windows et leur état ; avec Restart-Service, Stop-Service et Start-Service, les pilote.',
    history: 'Présente dès PowerShell 1.0 (2006). Elle remplace l’usage de net start et sc query, dont la sortie était du texte difficile à filtrer.',
    internals: 'Get-Service interroge le Gestionnaire de contrôle des services (SCM), qui tient la liste des services, leur état et leurs dépendances. Les cmdlets *-Service envoient des ordres au SCM, qui démarre ou arrête le processus du service.',
    syntax: 'Get-Service [-Name] nom | Restart-Service [-Force]',
    why: 'Savoir si un service est arrêté, pourquoi une application ne répond plus, et le redémarrer proprement en tenant compte de ses dépendances.',
    whenToUse: 'Pour vérifier ou redémarrer un service, sur un poste ou à distance. Pour le type de démarrage et le compte du service, utiliser Get-CimInstance Win32_Service ; pour la cause d’un arrêt, les journaux.',
    context: 'PowerShell. La lecture est ouverte à tous ; démarrer, arrêter ou redémarrer un service demande une console administrateur.',
    riskLevel: 'medium',
    risks: [
      { level: 'none', text: 'Get-Service est en lecture seule.' },
      { level: 'medium', text: 'Arrêter ou redémarrer un service interrompt ceux qui en dépendent et coupe les utilisateurs connectés (spouleur, serveur de fichiers, SQL Server).' },
    ],
    bestPractices: [
      'Regarder les dépendances avant d’arrêter : Get-Service nom -DependentServices.',
      'Prévenir les utilisateurs ou choisir le moment sur un serveur partagé.',
      'Après un redémarrage, vérifier l’état et lire le journal Système si le service ne repart pas.',
    ],
    commonErrors: [
      { error: 'Cannot open service on computer \'.\'', cause: 'La console n’est pas lancée en administrateur.', fix: 'Relancer PowerShell avec « Exécuter en tant qu’administrateur ».' },
      { error: 'Le service redémarre puis s’arrête aussitôt', cause: 'Le service plante à son démarrage (configuration, compte, dépendance).', fix: 'Lire les erreurs Service Control Manager (Id 7000, 7009, 7034) avec Get-WinEvent.' },
    ],
    parameters: [
      { flag: '-Name', description: 'Nom court du service (Spooler) ; accepte les jokers.', riskLevel: 'none' },
      { flag: '-DisplayName', description: 'Nom affiché dans la console Services.', riskLevel: 'none' },
      { flag: '-DependentServices', description: 'Liste les services qui dépendent de celui-ci.', riskLevel: 'none' },
      { flag: '-ComputerName', description: 'Interroge une autre machine (Windows PowerShell 5.1).', riskLevel: 'none' },
      { flag: '| Restart-Service -Force', description: 'Redémarre le service, en arrêtant aussi ses dépendants.', riskLevel: 'medium' },
    ],
    examples: [
      { title: 'Débloquer une file d’impression', code: 'Get-Service Spooler\nRestart-Service Spooler -Force\nGet-Service Spooler', explanation: 'On constate l’état, on redémarre le spouleur, puis on vérifie qu’il est bien Running. Les travaux bloqués sont souvent libérés au redémarrage.', isRealCase: true },
      { title: 'Repérer les services automatiques arrêtés', code: 'Get-CimInstance Win32_Service -Filter "StartMode=\'Auto\' AND State<>\'Running\'" | Select-Object Name, State, ExitCode', explanation: 'Un service censé démarrer automatiquement mais arrêté est souvent la cause d’une application qui ne répond plus ; ExitCode donne une piste.', isRealCase: false },
    ],
    alternatives: [
      { slug: 'linux-systemctl', note: 'Équivalent sous Linux.' },
      { slug: 'windows-get-winevent', note: 'Pour comprendre pourquoi un service s’est arrêté.' },
    ],
    sources: [psDoc('microsoft.powershell.management', 'Get-Service'), psDoc('microsoft.powershell.management', 'Restart-Service')],
  },

  {
    slug: 'windows-gpupdate', name: 'gpupdate', platform: 'windows', shell: 'cmd', difficulty: 'intermediate', requiresAdmin: false,
    summary: 'Applique immédiatement les stratégies de groupe (GPO) au poste et à l’utilisateur, sans attendre le cycle automatique.',
    history: 'Introduite avec Windows XP et Windows Server 2003, elle remplace secedit /refreshpolicy.',
    internals: 'gpupdate demande au service Client de stratégie de groupe de contacter un contrôleur de domaine, de télécharger les GPO qui s’appliquent et de les traiter. Sans cette commande, ce rafraîchissement a lieu toutes les 90 minutes environ.',
    syntax: 'gpupdate [/target:computer|user] [/force] [/boot] [/logoff]',
    why: 'Vérifier tout de suite l’effet d’une stratégie modifiée (lecteur réseau, imprimante, pare-feu) au lieu d’attendre, et confirmer qu’un poste reçoit bien ses stratégies.',
    whenToUse: 'Après une modification de GPO, ou quand un poste ne reçoit pas un réglage attendu. Pour savoir quelles GPO s’appliquent réellement, utiliser gpresult /r.',
    context: 'Poste membre d’un domaine Active Directory, avec un contrôleur de domaine joignable. La partie ordinateur demande une console administrateur pour être appliquée.',
    riskLevel: 'medium',
    risks: [
      { level: 'low', text: 'Applique des réglages déjà décidés par l’administrateur du domaine.' },
      { level: 'medium', text: 'Certaines stratégies (installation de logiciels, redirection de dossiers) exigent une fermeture de session ou un redémarrage ; /boot et /logoff les déclenchent aussitôt.' },
    ],
    bestPractices: [
      'Commencer sans /force : seules les stratégies modifiées sont retraitées, ce qui est plus rapide.',
      'Vérifier le résultat avec gpresult /r, ou gpresult /h rapport.html pour un rapport complet.',
      'Ne pas ajouter /boot sur un poste en cours d’utilisation sans prévenir.',
    ],
    commonErrors: [
      { error: 'L’ordinateur n’a pas pu résoudre le nom du domaine', cause: 'Le poste n’utilise pas les DNS du domaine ou ne joint pas le contrôleur de domaine (VPN coupé, mauvais réseau).', fix: 'Vérifier ipconfig /all (serveurs DNS) et nslookup du domaine, puis relancer.' },
    ],
    parameters: [
      { flag: '/target:computer|user', description: 'Ne traite que la partie ordinateur ou utilisateur.', riskLevel: 'low' },
      { flag: '/force', description: 'Réapplique toutes les stratégies, même inchangées.', riskLevel: 'low' },
      { flag: '/logoff', description: 'Ferme la session si une stratégie l’exige.', riskLevel: 'medium' },
      { flag: '/boot', description: 'Redémarre le poste si une stratégie l’exige.', riskLevel: 'medium' },
    ],
    examples: [
      { title: 'Le lecteur réseau prévu par GPO n’apparaît pas', code: 'gpupdate /target:user\ngpresult /r /scope:user', explanation: 'gpupdate réapplique la partie utilisateur ; gpresult indique si la GPO du lecteur figure parmi les stratégies appliquées ou filtrées, et pourquoi.', isRealCase: true },
    ],
    alternatives: [
      { slug: 'windows-get-winevent', note: 'Pour lire les erreurs de traitement des stratégies (journal Microsoft-Windows-GroupPolicy/Operational).' },
      { slug: 'windows-nslookup', note: 'Pour vérifier que le domaine se résout quand gpupdate échoue.' },
    ],
    sources: [learn('gpupdate'), learn('gpresult')],
  },

  {
    slug: 'windows-shutdown', name: 'shutdown', platform: 'windows', shell: 'cmd', difficulty: 'beginner', requiresAdmin: false,
    summary: 'Arrête, redémarre ou ferme la session d’un poste, localement ou à distance, avec un délai et un motif.',
    history: 'Présente depuis le Resource Kit de Windows NT, intégrée depuis Windows XP. Les motifs (/d) alimentent le suivi des arrêts de Windows Server.',
    internals: 'shutdown appelle l’API InitiateSystemShutdownEx, qui avertit les sessions, laisse un délai, demande aux applications de se fermer puis arrête les services. L’événement 1074 du journal Système enregistre qui a demandé l’arrêt et pourquoi.',
    syntax: 'shutdown /r|/s|/l|/a [/t secondes] [/m \\\\ordinateur] [/c "commentaire"] [/d p:x:y]',
    why: 'Redémarrer un serveur à distance après une mise à jour, programmer un redémarrage en dehors des heures de travail, et laisser une trace de la raison.',
    whenToUse: 'Pour un redémarrage planifié ou à distance. Pour annuler un arrêt programmé : shutdown /a. En PowerShell, Restart-Computer fait la même chose.',
    context: 'Arrêter sa propre machine ne demande pas de droits particuliers ; un serveur ou une machine distante demande le privilège d’arrêt (administrateur en pratique).',
    riskLevel: 'high',
    risks: [
      { level: 'none', text: 'shutdown /a annule un arrêt programmé, sans autre effet.' },
      { level: 'high', text: 'Redémarrer un serveur coupe tous ses utilisateurs et services. Avec /m, une faute dans le nom vise une autre machine.' },
      { level: 'high', text: '/f force la fermeture des applications : les documents non enregistrés sont perdus.' },
    ],
    bestPractices: [
      'Donner un délai (/t) et un commentaire (/c) pour prévenir les utilisateurs connectés.',
      'Indiquer un motif avec /d pour qu’il apparaisse dans l’événement 1074.',
      'Vérifier deux fois le nom de machine après /m.',
      'Ne pas éteindre (/s) une machine distante que personne ne peut rallumer : préférer /r.',
    ],
    commonErrors: [
      { error: 'Accès refusé (5) avec /m', cause: 'Le compte n’a pas le privilège d’arrêt à distance sur la machine cible.', fix: 'Utiliser un compte administrateur de la machine cible, ou passer par une session à distance.' },
      { error: 'Un arrêt de l’ordinateur est déjà programmé (1190)', cause: 'Un arrêt est déjà en attente, par exemple après une mise à jour.', fix: 'L’annuler avec shutdown /a si nécessaire, puis relancer la commande voulue.' },
    ],
    parameters: [
      { flag: '/r', description: 'Redémarre.', riskLevel: 'high' },
      { flag: '/s', description: 'Arrête.', riskLevel: 'high' },
      { flag: '/l', description: 'Ferme la session de l’utilisateur courant.', riskLevel: 'medium' },
      { flag: '/a', description: 'Annule un arrêt programmé.', riskLevel: 'none' },
      { flag: '/t secondes', description: 'Délai avant l’arrêt (jusqu’à 10 ans ; au-delà de 0, implique /f).', riskLevel: 'medium' },
      { flag: '/m \\\\ordinateur', description: 'Vise une machine distante.', riskLevel: 'high' },
      { flag: '/f', description: 'Force la fermeture des applications.', riskLevel: 'high' },
      { flag: '/c "texte"', description: 'Message affiché aux utilisateurs et enregistré dans le journal.', riskLevel: 'none' },
    ],
    examples: [
      { title: 'Redémarrer un serveur après une mise à jour, en prévenant', code: 'shutdown /r /m \\\\srv-app01 /t 600 /c "Redémarrage après mise à jour dans 10 minutes" /d p:2:17', explanation: 'Les utilisateurs ont 10 minutes pour enregistrer ; p:2:17 enregistre un motif « système d’exploitation : mise à jour planifiée », visible ensuite dans l’événement 1074.', isRealCase: true },
    ],
    alternatives: [
      { slug: 'windows-get-winevent', note: 'Pour savoir qui a redémarré une machine et pourquoi (événements 1074, 6008, 41).' },
      { slug: 'linux-systemctl', note: 'Équivalent sous Linux : systemctl reboot.' },
    ],
    sources: [learn('shutdown')],
  },
];
