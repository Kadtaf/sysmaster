// Fiches commandes Windows, quatrième lot : inventaire, comptes, logiciels, chiffrement, processus et heure.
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
    slug: 'windows-systeminfo', name: 'systeminfo', platform: 'windows', shell: 'cmd', difficulty: 'beginner', requiresAdmin: false,
    summary: 'Affiche la fiche d’identité d’un poste : version de Windows, date d’installation, dernier démarrage, mémoire, correctifs et cartes réseau.',
    history: 'Introduite avec Windows XP Professionnel et Windows Server 2003.',
    internals: 'systeminfo rassemble des informations de WMI et du registre : version et build du système, fabricant et modèle, BIOS, heure du dernier démarrage, mémoire, domaine, correctifs installés et configuration réseau.',
    syntax: 'systeminfo [/s ordinateur] [/fo table|list|csv]',
    why: 'Joindre à un ticket la version exacte de Windows, savoir depuis quand le poste n’a pas redémarré ou vérifier qu’il est bien dans le domaine, en une commande.',
    whenToUse: 'Au début d’un diagnostic ou d’un inventaire. Pour des informations précises en script, Get-ComputerInfo ou Get-CimInstance sont plus faciles à filtrer.',
    context: 'Invite de commandes, sans droits d’administrateur. /s demande des droits sur le poste distant.',
    riskLevel: 'none',
    risks: [{ level: 'none', text: 'Lecture seule. La sortie contient le nom du poste, du domaine et des adresses : la relire avant de la diffuser.' }],
    bestPractices: [
      'Filtrer avec findstr pour ne garder que les lignes utiles.',
      'Utiliser /fo csv pour un inventaire dans un tableur.',
      'Lire « Heure de démarrage du système » pour savoir si un redémarrage demandé a eu lieu.',
    ],
    commonErrors: [
      { error: 'La commande semble bloquée pendant de longues secondes', cause: 'systeminfo interroge WMI et la liste des correctifs, ce qui est lent sur certains postes.', fix: 'Patienter ; pour une seule information, utiliser une commande ciblée (Get-CimInstance Win32_OperatingSystem).' },
    ],
    parameters: [
      { flag: '/fo list|csv', description: 'Format de sortie (liste lisible ou CSV).', riskLevel: 'none' },
      { flag: '/s ordinateur', description: 'Interroge un poste distant.', riskLevel: 'none' },
      { flag: '/u domaine\\nom', description: 'Compte à utiliser avec /s.', riskLevel: 'none' },
    ],
    examples: [
      { title: 'Version et dernier démarrage pour un ticket', code: 'systeminfo | findstr /i /c:"Nom du système" /c:"Version du système" /c:"Heure de démarrage" /c:"OS Name" /c:"OS Version" /c:"Boot Time"', explanation: 'On obtient en quelques lignes la version exacte et l’heure du dernier démarrage, à joindre à la demande d’assistance.', isRealCase: true },
    ],
    alternatives: [
      { slug: 'windows-get-hotfix', note: 'Pour la liste des correctifs avec leurs dates d’installation.' },
      { slug: 'linux-hostnamectl', note: 'Équivalent rapide sous Linux.' },
    ],
    sources: [learn('systeminfo')],
  },

  {
    slug: 'windows-net-user', name: 'net user', platform: 'windows', shell: 'cmd', difficulty: 'intermediate', requiresAdmin: true,
    summary: 'Affiche, crée, modifie ou désactive des comptes utilisateurs locaux, et lit les informations d’un compte de domaine.',
    history: 'Présente depuis LAN Manager. En PowerShell, le module LocalAccounts (Get-LocalUser, New-LocalUser) l’a complétée depuis Windows 10.',
    internals: 'net user agit sur la base de comptes locale (SAM) du poste. Avec /domain, il interroge un contrôleur de domaine en lecture, ce qui permet de voir l’état d’un compte Active Directory (verrouillé, expiré, dernier changement de mot de passe).',
    syntax: 'net user [nom [motdepasse|*] [/add|/delete] [/active:yes|no] [/domain]]',
    why: 'Savoir rapidement si un compte est actif, verrouillé ou expiré, et gérer les comptes locaux d’un poste hors domaine.',
    whenToUse: 'Pour les comptes locaux ou une lecture rapide d’un compte de domaine. Pour administrer Active Directory, utiliser les outils AD (Get-ADUser, console Utilisateurs et ordinateurs).',
    context: 'La lecture fonctionne sans droits ; créer, modifier ou supprimer un compte local demande une console administrateur.',
    riskLevel: 'high',
    risks: [
      { level: 'none', text: 'net user nom et net user nom /domain ne font que lire.' },
      { level: 'medium', text: 'Un mot de passe tapé en clair sur la ligne de commande reste dans l’historique et les scripts.' },
      { level: 'high', text: '/delete supprime un compte local et son identifiant de sécurité : les droits accordés à ce compte sont perdus, même si on le recrée sous le même nom.' },
    ],
    bestPractices: [
      'Utiliser * à la place du mot de passe pour qu’il soit demandé sans être affiché.',
      'Désactiver (/active:no) plutôt que supprimer un compte dont on n’est pas sûr.',
      'Ne pas laisser de compte administrateur local partagé : préférer LAPS pour ces mots de passe.',
    ],
    commonErrors: [
      { error: 'Erreur système 5 : Accès refusé', cause: 'Modification de compte dans une console non administrateur.', fix: 'Relancer la console en administrateur.' },
      { error: 'Le nom d’utilisateur est introuvable', cause: 'Compte de domaine cherché sans /domain, ou faute de frappe.', fix: 'Ajouter /domain pour un compte Active Directory, ou lister les comptes locaux avec net user.' },
    ],
    parameters: [
      { flag: 'nom', description: 'Affiche le détail d’un compte local.', riskLevel: 'none' },
      { flag: 'nom /domain', description: 'Affiche le détail d’un compte de domaine.', riskLevel: 'none' },
      { flag: 'nom * /add', description: 'Crée un compte local, mot de passe demandé.', riskLevel: 'medium' },
      { flag: '/active:no', description: 'Désactive le compte sans le supprimer.', riskLevel: 'medium' },
      { flag: '/delete', description: 'Supprime le compte local.', riskLevel: 'high' },
    ],
    examples: [
      { title: 'Pourquoi cet utilisateur ne peut-il plus se connecter ?', code: 'net user jdupont /domain', explanation: 'Les lignes « Compte : actif », « Le compte expire » et « Dernier changement du mot de passe » montrent si le compte est désactivé, expiré ou si son mot de passe a expiré.', isRealCase: true },
    ],
    alternatives: [
      { slug: 'windows-whoami', note: 'Pour voir les groupes et privilèges de la session en cours.' },
      { slug: 'linux-usermod', note: 'Équivalent sous Linux pour modifier ou désactiver un compte.' },
    ],
    sources: [learn('net-user')],
  },

  {
    slug: 'windows-winget', name: 'winget', platform: 'windows', shell: 'powershell', difficulty: 'beginner', requiresAdmin: false,
    summary: 'Installe, met à jour et désinstalle des logiciels depuis un dépôt, en ligne de commande.',
    history: 'Le Gestionnaire de package Windows a été annoncé en 2020 et livré dans Windows 10 et 11 via le Programme d’installation d’application.',
    internals: 'winget lit des manifestes (sources winget et Microsoft Store) qui décrivent chaque logiciel : éditeur, URL de l’installeur, empreinte SHA-256 et paramètres d’installation silencieuse. Il télécharge l’installeur, vérifie l’empreinte puis le lance.',
    syntax: 'winget search|install|upgrade|uninstall|list [--id Éditeur.Logiciel] [--exact]',
    why: 'Installer ou mettre à jour un logiciel de façon reproductible, sans chercher le bon site ni cliquer dans un assistant, et voir ce qui a une mise à jour en attente.',
    whenToUse: 'Pour équiper un poste ou le mettre à jour. Sur un parc géré, passer par l’outil de déploiement de l’entreprise (Intune, Configuration Manager).',
    context: 'Windows 10 (1809 et plus) et Windows 11. Certains installeurs demandent une élévation, que winget déclenche.',
    riskLevel: 'medium',
    risks: [
      { level: 'none', text: 'search, show et list ne font que lire.' },
      { level: 'medium', text: 'Installer un paquet exécute l’installeur de son éditeur : un nom approximatif peut installer un autre logiciel que prévu.' },
      { level: 'medium', text: 'upgrade --all met tout à jour d’un coup, y compris un logiciel dont une version précise est requise.' },
    ],
    bestPractices: [
      'Installer par identifiant exact : --id Éditeur.Logiciel --exact.',
      'Vérifier l’éditeur avec winget show avant d’installer.',
      'Relire la liste de winget upgrade avant un --all sur un poste de production.',
    ],
    commonErrors: [
      { error: 'Plusieurs packages trouvés correspondant aux critères d’entrée', cause: 'Le nom donné correspond à plusieurs logiciels.', fix: 'Copier l’identifiant exact depuis winget search et ajouter --exact.' },
    ],
    parameters: [
      { flag: 'search terme', description: 'Cherche un logiciel dans les sources.', riskLevel: 'none' },
      { flag: 'show --id X', description: 'Affiche éditeur, version et URL de l’installeur.', riskLevel: 'none' },
      { flag: 'install --id X --exact', description: 'Installe le logiciel.', riskLevel: 'medium' },
      { flag: 'upgrade [--all]', description: 'Liste ou applique les mises à jour.', riskLevel: 'medium' },
      { flag: 'uninstall --id X', description: 'Désinstalle le logiciel.', riskLevel: 'medium' },
    ],
    examples: [
      { title: 'Mettre à jour un poste en contrôlant la liste', code: 'winget upgrade\nwinget upgrade --id Mozilla.Firefox --exact\nwinget upgrade --id 7zip.7zip --exact', explanation: 'On lit d’abord ce qui a une mise à jour, puis on met à jour logiciel par logiciel ce qui doit l’être, plutôt que tout d’un coup.', isRealCase: true },
    ],
    alternatives: [
      { slug: 'linux-apt', note: 'Équivalent sous Debian et Ubuntu.' },
      { slug: 'windows-get-hotfix', note: 'Pour les mises à jour de Windows lui-même.' },
    ],
    sources: [{ title: 'Utiliser winget (Microsoft Learn)', url: 'https://learn.microsoft.com/fr-fr/windows/package-manager/winget/', publisher: 'Microsoft' }],
  },

  {
    slug: 'windows-manage-bde', name: 'manage-bde', platform: 'windows', shell: 'cmd', difficulty: 'advanced', requiresAdmin: true,
    summary: 'Gère le chiffrement BitLocker des volumes : état, protecteurs, clé de récupération, suspension.',
    history: 'Livré avec BitLocker dans Windows Vista (2007). En PowerShell, le module BitLocker (Get-BitLockerVolume) offre l’équivalent.',
    internals: 'BitLocker chiffre le volume avec une clé de volume, elle-même protégée par un ou plusieurs protecteurs : puce TPM, code PIN, mot de passe numérique de récupération (48 chiffres). manage-bde lit et modifie ces protecteurs et l’état du chiffrement.',
    syntax: 'manage-bde -status [C:] | -protectors -get C: | -protectors -disable C: -RebootCount N | -on|-off C:',
    why: 'Vérifier qu’un portable est chiffré (exigence de sécurité et RGPD en cas de perte), retrouver l’identifiant de la clé de récupération, ou suspendre BitLocker avant une mise à jour du BIOS.',
    whenToUse: 'Pour un diagnostic ou une opération ponctuelle. Sur un parc, piloter BitLocker par stratégie et sauvegarder les clés dans Active Directory ou Entra ID.',
    context: 'Console administrateur. Éditions Professionnel, Entreprise et Éducation de Windows.',
    riskLevel: 'critical',
    risks: [
      { level: 'none', text: '-status et -protectors -get ne font que lire. La clé de récupération affichée est un secret : ne pas la coller dans un ticket.' },
      { level: 'high', text: 'Mettre à jour le BIOS ou modifier le démarrage sans suspendre BitLocker déclenche une demande de clé de récupération au redémarrage.' },
      { level: 'critical', text: 'Supprimer des protecteurs ou chiffrer sans avoir sauvegardé la clé de récupération peut rendre les données définitivement inaccessibles.' },
    ],
    bestPractices: [
      'Vérifier que la clé de récupération est sauvegardée (AD, Entra ID ou coffre) avant toute opération.',
      'Suspendre avec -protectors -disable C: -RebootCount 1 avant une mise à jour du BIOS ou du microprogramme.',
      'Ne jamais transmettre la clé de récupération par un canal non sécurisé.',
    ],
    commonErrors: [
      { error: 'Le poste demande la clé de récupération après une mise à jour du BIOS', cause: 'Les mesures du TPM ont changé et BitLocker n’avait pas été suspendu.', fix: 'Saisir la clé de récupération retrouvée par son identifiant (affiché à l’écran), puis suspendre BitLocker lors des prochaines mises à jour.' },
    ],
    parameters: [
      { flag: '-status', description: 'État du chiffrement de chaque volume.', riskLevel: 'none' },
      { flag: '-protectors -get C:', description: 'Liste les protecteurs et leurs identifiants.', riskLevel: 'none' },
      { flag: '-protectors -disable C: -RebootCount N', description: 'Suspend BitLocker pour N redémarrages.', riskLevel: 'high' },
      { flag: '-on C:', description: 'Active le chiffrement du volume.', riskLevel: 'high' },
      { flag: '-off C:', description: 'Déchiffre le volume.', riskLevel: 'critical' },
    ],
    examples: [
      { title: 'Préparer une mise à jour du BIOS', code: 'manage-bde -status C:\nmanage-bde -protectors -disable C: -RebootCount 1\nrem lancer la mise à jour du BIOS, puis après redémarrage :\nmanage-bde -status C:', explanation: 'La suspension ne dure qu’un redémarrage : le disque reste chiffré, mais la clé n’est pas demandée. Le second -status confirme que la protection est revenue.', isRealCase: true },
    ],
    alternatives: [
      { slug: 'windows-diskpart', note: 'Pour la gestion des volumes eux-mêmes.' },
      { slug: 'windows-systeminfo', note: 'Pour l’inventaire général du poste.' },
    ],
    sources: [learn('manage-bde')],
  },

  {
    slug: 'windows-get-hotfix', name: 'Get-HotFix', platform: 'windows', shell: 'powershell', difficulty: 'beginner', requiresAdmin: false,
    summary: 'Liste les mises à jour de Windows installées sur un poste, avec leur numéro KB et leur date d’installation.',
    history: 'Présente depuis PowerShell 2.0 (2009). Elle remplace la lecture de la classe WMI Win32_QuickFixEngineering à la main.',
    internals: 'Get-HotFix interroge la classe Win32_QuickFixEngineering. Elle liste les mises à jour du système (sécurité, cumulatives) mais pas toutes les mises à jour d’applications ni celles installées par le Microsoft Store.',
    syntax: 'Get-HotFix [-Id KB…] [-ComputerName poste]',
    why: 'Vérifier qu’un correctif de sécurité précis est installé, ou relier un problème apparu à une date à la mise à jour installée ce jour-là.',
    whenToUse: 'Pour une vérification rapide de correctifs. Pour l’historique complet de Windows Update, utiliser Paramètres > Windows Update > Historique ou les journaux.',
    context: 'PowerShell, sans droits d’administrateur pour le poste local.',
    riskLevel: 'none',
    risks: [{ level: 'none', text: 'Lecture seule.' }],
    bestPractices: [
      'Trier par date pour repérer les installations récentes.',
      'Chercher un correctif précis avec -Id plutôt que de parcourir la liste.',
      'Se souvenir que la liste n’inclut pas les mises à jour de pilotes ni du Store.',
    ],
    commonErrors: [
      { error: 'Get-HotFix : Impossible de trouver le correctif « KB… »', cause: 'Le correctif n’est pas installé, ou il a été remplacé par une mise à jour cumulative plus récente.', fix: 'Vérifier dans le catalogue Microsoft quelle mise à jour cumulative remplace ce KB, puis chercher celle-ci.' },
    ],
    parameters: [
      { flag: '-Id KB…', description: 'Cherche un ou plusieurs correctifs précis.', riskLevel: 'none' },
      { flag: '-ComputerName', description: 'Interroge un autre poste.', riskLevel: 'none' },
      { flag: '-Description', description: 'Filtre par type (Security Update, Update…).', riskLevel: 'none' },
    ],
    examples: [
      { title: 'Qu’est-ce qui a été installé juste avant la panne ?', code: 'Get-HotFix | Sort-Object InstalledOn -Descending | Select-Object -First 5 HotFixID, Description, InstalledOn', explanation: 'Les cinq dernières mises à jour, avec leur date : si un problème est apparu le même jour, c’est une piste à vérifier avant d’envisager une désinstallation.', isRealCase: true },
    ],
    alternatives: [
      { slug: 'windows-systeminfo', note: 'Pour la version de Windows et la liste brute des correctifs.' },
      { slug: 'windows-get-winevent', note: 'Pour les erreurs d’installation de Windows Update.' },
    ],
    sources: [psDoc('microsoft.powershell.management', 'Get-HotFix')],
  },

  {
    slug: 'windows-get-process', name: 'Get-Process', platform: 'windows', shell: 'powershell', difficulty: 'beginner', requiresAdmin: false,
    summary: 'Liste les processus en cours avec leur consommation de processeur et de mémoire ; avec Stop-Process, les arrête.',
    history: 'Présente dès PowerShell 1.0 (2006). Elle renvoie des objets, faciles à trier et filtrer, là où tasklist renvoie du texte.',
    internals: 'Get-Process s’appuie sur les compteurs du système pour chaque processus : identifiant, mémoire de travail (WS), temps processeur cumulé (CPU), nombre de handles. -IncludeUserName ajoute le propriétaire et demande une console administrateur.',
    syntax: 'Get-Process [-Name nom] [-Id PID] | Sort-Object … | Stop-Process',
    why: 'Trouver le programme qui consomme la mémoire ou le processeur d’un poste qui rame, et l’arrêter proprement si nécessaire.',
    whenToUse: 'Pour un diagnostic en PowerShell ou en script. Pour un service Windows, utiliser plutôt Get-Service et Restart-Service ; pour une vue interactive, le Gestionnaire des tâches.',
    context: 'PowerShell. La lecture est ouverte à tous ; arrêter le processus d’un autre utilisateur ou du système demande une console administrateur.',
    riskLevel: 'high',
    risks: [
      { level: 'none', text: 'Get-Process ne fait que lire.' },
      { level: 'medium', text: 'Stop-Process arrête le programme sans lui laisser enregistrer son travail.' },
      { level: 'high', text: 'Arrêter un processus système (lsass, csrss, winlogon) provoque un redémarrage immédiat ou un écran bleu.' },
    ],
    bestPractices: [
      'Trier par mémoire ou par processeur pour trouver le coupable : Sort-Object WS -Descending.',
      'Arrêter par -Id plutôt que par -Name, qui vise toutes les instances.',
      'Ajouter -WhatIf à Stop-Process pour voir ce qui serait arrêté.',
      'Pour un service, passer par Restart-Service.',
    ],
    commonErrors: [
      { error: 'Stop-Process : Impossible d’arrêter le processus … Accès refusé', cause: 'Le processus appartient à un autre utilisateur ou au système.', fix: 'Relancer PowerShell en administrateur, après avoir vérifié qu’il est raisonnable de l’arrêter.' },
    ],
    parameters: [
      { flag: '-Name / -Id', description: 'Sélectionne les processus par nom (jokers acceptés) ou par identifiant.', riskLevel: 'none' },
      { flag: '-IncludeUserName', description: 'Ajoute le propriétaire (administrateur requis).', riskLevel: 'none' },
      { flag: '| Stop-Process -WhatIf', description: 'Montre ce qui serait arrêté, sans rien faire.', riskLevel: 'none' },
      { flag: '| Stop-Process', description: 'Arrête les processus reçus.', riskLevel: 'high' },
    ],
    examples: [
      { title: 'Le poste rame : qui consomme la mémoire ?', code: 'Get-Process | Sort-Object WS -Descending | Select-Object -First 10 Name, Id, @{n=\'Mo\';e={[int]($_.WS/1MB)}}, CPU', explanation: 'Les dix processus qui occupent le plus de mémoire, en mégaoctets. On sait alors quelle application fermer, ou quel service redémarrer.', isRealCase: true },
    ],
    alternatives: [
      { slug: 'windows-tasklist', note: 'Équivalent en invite de commandes.' },
      { slug: 'windows-get-service', note: 'Quand le processus correspond à un service Windows.' },
      { slug: 'linux-ps', note: 'Équivalent sous Linux.' },
    ],
    sources: [psDoc('microsoft.powershell.management', 'Get-Process'), psDoc('microsoft.powershell.management', 'Stop-Process')],
  },

  {
    slug: 'windows-w32tm', name: 'w32tm', platform: 'windows', shell: 'cmd', difficulty: 'advanced', requiresAdmin: true,
    summary: 'Vérifie et règle la synchronisation de l’heure de Windows (service Temps Windows).',
    history: 'Livrée avec le service Temps Windows depuis Windows 2000, pour que l’heure des postes d’un domaine reste alignée, condition de Kerberos.',
    internals: 'Dans un domaine, chaque poste se synchronise sur un contrôleur de domaine, et le contrôleur principal (émulateur PDC) sur une source externe. w32tm interroge et configure le service W32Time : source, état, décalage mesuré.',
    syntax: 'w32tm /query /status | /query /source | /resync | /config /manualpeerlist:"…" /syncfromflags:manual /update',
    why: 'Un écart de plus de cinq minutes casse l’authentification Kerberos : ouverture de session, accès aux partages et aux applications échouent avec des erreurs peu claires.',
    whenToUse: 'Quand l’heure d’un poste dérive ou que des erreurs Kerberos apparaissent. Sur un poste du domaine, ne configurer la source que sur l’émulateur PDC ; les autres suivent la hiérarchie.',
    context: 'Les requêtes fonctionnent sans droits ; /resync et /config demandent une console administrateur.',
    riskLevel: 'high',
    risks: [
      { level: 'none', text: '/query ne fait que lire.' },
      { level: 'medium', text: '/resync peut faire sauter l’horloge si l’écart est grand : tâches planifiées et journaux en sont affectés.' },
      { level: 'high', text: 'Configurer une source externe sur un contrôleur de domaine autre que l’émulateur PDC désaligne la hiérarchie de temps de tout le domaine.' },
    ],
    bestPractices: [
      'Commencer par /query /source et /query /status pour savoir sur qui le poste se synchronise.',
      'Sur un poste membre, laisser la synchronisation sur la hiérarchie du domaine (/syncfromflags:domhier).',
      'Ne configurer une source NTP externe que sur l’émulateur PDC.',
    ],
    commonErrors: [
      { error: 'Source : Local CMOS Clock', cause: 'Le poste ne se synchronise sur aucune source et dérive avec son horloge matérielle.', fix: 'Sur un poste du domaine : w32tm /config /syncfromflags:domhier /update puis w32tm /resync ; vérifier que le port UDP 123 vers le contrôleur est ouvert.' },
      { error: 'L’ordinateur n’a pas été resynchronisé car aucune donnée de temps n’était disponible', cause: 'La source ne répond pas (pare-feu, nom erroné, service arrêté).', fix: 'Vérifier la source avec /query /source, puis tester la source avec w32tm /stripchart /computer:source /samples:3.' },
    ],
    parameters: [
      { flag: '/query /status', description: 'État : source, dernière synchronisation, décalage.', riskLevel: 'none' },
      { flag: '/query /source', description: 'Source de temps utilisée.', riskLevel: 'none' },
      { flag: '/stripchart /computer:X /samples:N', description: 'Mesure l’écart avec une machine.', riskLevel: 'none' },
      { flag: '/resync', description: 'Force une synchronisation immédiate.', riskLevel: 'medium' },
      { flag: '/config … /update', description: 'Change la configuration du service.', riskLevel: 'high' },
    ],
    examples: [
      { title: 'Erreurs Kerberos sur un poste : l’heure est-elle bonne ?', code: 'w32tm /query /source\nw32tm /stripchart /computer:dc01.mondomaine.local /samples:3 /dataonly\nw32tm /resync', explanation: 'On vérifie la source, on mesure l’écart avec le contrôleur de domaine, puis on resynchronise. Au-delà de cinq minutes d’écart, Kerberos refuse l’authentification.', isRealCase: true },
    ],
    alternatives: [
      { slug: 'linux-timedatectl', note: 'Équivalent sous Linux.' },
      { slug: 'windows-get-winevent', note: 'Pour les événements du service Temps Windows (source Time-Service).' },
    ],
    sources: [{ title: 'Outils et paramètres du service de temps Windows (Microsoft Learn)', url: 'https://learn.microsoft.com/fr-fr/windows-server/networking/windows-time-service/windows-time-service-tools-and-settings', publisher: 'Microsoft' }],
  },
];
