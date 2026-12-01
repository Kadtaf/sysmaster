// Fiches commandes Windows, cinquième lot : registre, certificats, réseau local, propriété et fichiers.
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
    slug: 'windows-reg', name: 'reg', platform: 'windows', shell: 'cmd', difficulty: 'advanced', requiresAdmin: false,
    summary: 'Lit, modifie, exporte et importe des clés et valeurs du registre Windows en ligne de commande.',
    history: 'Livrée avec Windows XP (auparavant dans le Resource Kit). Elle permet de faire en script ce que l’Éditeur du Registre fait à la main.',
    internals: 'Le registre est une base hiérarchique : ruches (HKLM pour la machine, HKCU pour l’utilisateur), clés et valeurs typées (REG_SZ, REG_DWORD…). reg passe par l’API du registre, avec les droits du compte qui lance la commande.',
    syntax: 'reg query|add|delete|export|import Clé [/v Valeur] [/t Type] [/d Données] [/f]',
    why: 'Vérifier ou appliquer un réglage qui n’existe que dans le registre, sur un poste ou dans un script, et sauvegarder une clé avant de la modifier.',
    whenToUse: 'Pour un réglage documenté par l’éditeur. Sur un parc, préférer une GPO (préférences de registre) pour garder une trace et pouvoir revenir en arrière.',
    context: 'HKCU est modifiable par l’utilisateur ; HKLM demande une console administrateur.',
    riskLevel: 'critical',
    risks: [
      { level: 'none', text: 'reg query et reg export ne font que lire.' },
      { level: 'high', text: 'Une valeur erronée peut empêcher un service, un pilote ou l’ouverture de session de fonctionner.' },
      { level: 'critical', text: 'reg delete /f sur une clé système supprime toute l’arborescence sans confirmation et peut rendre Windows inutilisable.' },
    ],
    bestPractices: [
      'Exporter la clé avant toute modification : reg export Clé sauvegarde.reg',
      'N’appliquer que des réglages documentés par Microsoft ou l’éditeur.',
      'Éviter /f, qui supprime la demande de confirmation.',
      'Sur un parc, passer par GPO plutôt que par des scripts reg.',
    ],
    commonErrors: [
      { error: 'ERREUR : Accès refusé.', cause: 'Modification sous HKLM dans une console non administrateur, ou clé protégée.', fix: 'Relancer la console en administrateur ; ne pas modifier les droits d’une clé système pour contourner.' },
      { error: 'ERREUR : Le système n’a pas trouvé la clé ou la valeur de Registre spécifiée.', cause: 'Chemin mal écrit (abréviation HKLM, guillemets autour des espaces) ou valeur absente.', fix: 'Vérifier avec reg query sur la clé parente et mettre le chemin entre guillemets.' },
    ],
    parameters: [
      { flag: 'query Clé [/v Valeur] [/s]', description: 'Lit une valeur, ou toute la clé (/s : récursif).', riskLevel: 'none' },
      { flag: 'export Clé fichier.reg', description: 'Sauvegarde une clé.', riskLevel: 'none' },
      { flag: 'add Clé /v Valeur /t Type /d Données', description: 'Crée ou modifie une valeur.', riskLevel: 'high' },
      { flag: 'delete Clé [/v Valeur]', description: 'Supprime une valeur ou une clé entière.', riskLevel: 'critical' },
      { flag: 'import fichier.reg', description: 'Réimporte une sauvegarde.', riskLevel: 'high' },
      { flag: '/f', description: 'N’affiche aucune confirmation.', riskLevel: 'high' },
    ],
    examples: [
      { title: 'Vérifier puis corriger un réglage, avec sauvegarde', code: 'reg query "HKLM\\SYSTEM\\CurrentControlSet\\Control\\Terminal Server" /v fDenyTSConnections\nreg export "HKLM\\SYSTEM\\CurrentControlSet\\Control\\Terminal Server" %TEMP%\\ts-avant.reg\nreg add "HKLM\\SYSTEM\\CurrentControlSet\\Control\\Terminal Server" /v fDenyTSConnections /t REG_DWORD /d 0', explanation: 'On lit la valeur actuelle (1 = bureau à distance refusé), on sauvegarde la clé, puis on change une seule valeur. En cas de problème : reg import du fichier exporté.', isRealCase: true },
    ],
    alternatives: [
      { slug: 'windows-gpresult', note: 'Pour savoir si une GPO impose déjà ce réglage (elle le réécrirait).' },
      { slug: 'windows-gpupdate', note: 'Pour appliquer un réglage distribué par GPO plutôt qu’à la main.' },
    ],
    sources: [learn('reg')],
  },

  {
    slug: 'windows-certutil', name: 'certutil', platform: 'windows', shell: 'cmd', difficulty: 'advanced', requiresAdmin: false,
    summary: 'Examine certificats et magasins de certificats, vérifie une chaîne et sa révocation, et calcule l’empreinte d’un fichier.',
    history: 'Livrée avec les services de certificats de Windows 2000, elle est présente sur tous les Windows récents.',
    internals: 'certutil lit les magasins de certificats de Windows (machine et utilisateur), décode les fichiers de certificats et peut construire et vérifier une chaîne en interrogeant les listes de révocation (CRL) et les répondeurs OCSP.',
    syntax: 'certutil -hashfile fichier SHA256 | -dump certificat | -verify -urlfetch certificat | -store My',
    why: 'Vérifier qu’un fichier téléchargé est intact, comprendre pourquoi un certificat est refusé (chaîne, révocation, expiration) ou lister les certificats d’un serveur.',
    whenToUse: 'Pour un diagnostic de certificat ou une vérification d’empreinte. Pour gérer les certificats au quotidien, la console certlm.msc ou les cmdlets PowerShell (Get-ChildItem Cert:) sont plus lisibles.',
    context: 'La lecture fonctionne sans droits ; le magasin de l’ordinateur et les suppressions demandent une console administrateur.',
    riskLevel: 'high',
    risks: [
      { level: 'none', text: '-hashfile, -dump et -verify ne font que lire.' },
      { level: 'high', text: '-delstore supprime un certificat d’un magasin : un site, un VPN ou une authentification qui en dépend cesse de fonctionner.' },
      { level: 'medium', text: '-urlcache -f URL télécharge des fichiers : c’est un usage détourné connu des attaquants, souvent bloqué ou surveillé par les antivirus.' },
    ],
    bestPractices: [
      'Comparer l’empreinte SHA256 à celle publiée par l’éditeur avant d’installer un fichier.',
      'Utiliser -verify -urlfetch pour tester aussi l’accès aux listes de révocation.',
      'Exporter un certificat (avec sa clé privée si nécessaire, protégée par mot de passe) avant de le supprimer.',
      'Ne pas utiliser certutil pour télécharger : utiliser un vrai client (navigateur, Invoke-WebRequest).',
    ],
    commonErrors: [
      { error: 'Impossible de vérifier la révocation : le serveur de révocation est hors connexion (0x80092013)', cause: 'Le poste ne joint pas les adresses de CRL ou OCSP indiquées dans le certificat (proxy, pare-feu).', fix: 'Tester ces URL depuis le poste (-verify -urlfetch les affiche) et ouvrir l’accès nécessaire.' },
    ],
    parameters: [
      { flag: '-hashfile fichier SHA256', description: 'Calcule l’empreinte d’un fichier.', riskLevel: 'none' },
      { flag: '-dump fichier', description: 'Décode un certificat ou un fichier PKCS.', riskLevel: 'none' },
      { flag: '-verify -urlfetch fichier', description: 'Vérifie la chaîne et la révocation.', riskLevel: 'none' },
      { flag: '-store My', description: 'Liste les certificats d’un magasin.', riskLevel: 'none' },
      { flag: '-delstore Magasin Id', description: 'Supprime un certificat.', riskLevel: 'high' },
    ],
    examples: [
      { title: 'Vérifier un installeur avant de le lancer', code: 'certutil -hashfile %USERPROFILE%\\Downloads\\agent-setup.msi SHA256', explanation: 'Si l’empreinte affichée diffère de celle publiée par l’éditeur, le fichier est corrompu ou a été modifié : ne pas l’installer.', isRealCase: true },
      { title: 'Pourquoi ce certificat est-il refusé ?', code: 'certutil -verify -urlfetch C:\\temp\\serveur.cer', explanation: 'La sortie indique chaque maillon de la chaîne et le résultat de chaque vérification de révocation : on voit lequel manque ou lequel est injoignable.', isRealCase: false },
    ],
    alternatives: [
      { slug: 'linux-openssl', note: 'Équivalent sous Linux pour examiner certificats et chaînes.' },
    ],
    sources: [learn('certutil')],
  },

  {
    slug: 'windows-arp', name: 'arp', platform: 'windows', shell: 'cmd', difficulty: 'intermediate', requiresAdmin: false,
    summary: 'Affiche et gère le cache ARP : la correspondance entre adresses IP du réseau local et adresses physiques (MAC).',
    history: 'Présente dans Windows depuis NT, comme sur tous les systèmes TCP/IP. En PowerShell, Get-NetNeighbor offre l’équivalent.',
    internals: 'Pour joindre une machine du même réseau, le poste doit connaître son adresse MAC. Il la demande par une diffusion ARP, puis la garde en cache quelques minutes. arp -a affiche ce cache, interface par interface.',
    syntax: 'arp -a [adresse]   |   arp -d [adresse]',
    why: 'Diagnostiquer un conflit d’adresse IP, retrouver l’équipement (et son fabricant) derrière une adresse, ou repérer une usurpation ARP.',
    whenToUse: 'Pour un problème limité au réseau local. Au-delà de la passerelle, ARP ne sert plus : utiliser tracert ou Test-NetConnection.',
    context: 'arp -a fonctionne sans droits ; supprimer des entrées (-d) demande une console administrateur.',
    riskLevel: 'medium',
    risks: [
      { level: 'none', text: 'arp -a ne fait que lire.' },
      { level: 'low', text: 'arp -d vide des entrées : elles sont redemandées aussitôt, sans conséquence durable.' },
      { level: 'medium', text: 'arp -s crée une entrée statique : si l’équipement change de carte, le poste ne le joint plus jusqu’à sa suppression.' },
    ],
    bestPractices: [
      'Faire un ping de l’adresse avant arp -a pour que l’entrée soit à jour.',
      'Comparer le début de l’adresse MAC à la base des fabricants pour identifier l’équipement.',
      'Éviter les entrées statiques sauf besoin documenté.',
    ],
    commonErrors: [
      { error: 'Deux adresses MAC différentes pour la même IP au fil du temps', cause: 'Conflit d’adresse IP (deux équipements configurés avec la même) ou usurpation ARP.', fix: 'Identifier les deux équipements par leur MAC (table du commutateur), corriger l’adresse fixe en cause, ou alerter la sécurité en cas de doute.' },
    ],
    parameters: [
      { flag: '-a [adresse]', description: 'Affiche le cache ARP (ou une seule entrée).', riskLevel: 'none' },
      { flag: '-d [adresse]', description: 'Supprime une entrée, ou tout le cache.', riskLevel: 'low' },
      { flag: '-s adresse mac', description: 'Ajoute une entrée statique.', riskLevel: 'medium' },
    ],
    examples: [
      { title: 'Qui utilise l’adresse 192.168.1.50 ?', code: 'ping -n 1 192.168.1.50\narp -a 192.168.1.50', explanation: 'Le ping remplit le cache ; arp affiche l’adresse MAC correspondante. Son préfixe indique le fabricant, et le commutateur dira sur quelle prise elle se trouve.', isRealCase: true },
    ],
    alternatives: [
      { slug: 'windows-ipconfig', note: 'Pour l’adresse et la passerelle du poste lui-même.' },
      { slug: 'linux-ip', note: 'Équivalent sous Linux (ip neigh).' },
    ],
    sources: [learn('arp')],
  },

  {
    slug: 'windows-pathping', name: 'pathping', platform: 'windows', shell: 'cmd', difficulty: 'intermediate', requiresAdmin: false,
    summary: 'Combine tracert et ping : trace le chemin jusqu’à une destination puis mesure les pertes et la latence à chaque routeur.',
    history: 'Introduite avec Windows 2000. Elle répond à la limite de tracert, qui ne mesure chaque saut que trois fois.',
    internals: 'pathping découvre d’abord le chemin comme tracert, puis envoie pendant environ 25 secondes par saut (par défaut 100 requêtes) des échos à chaque routeur. Elle calcule les pertes propres à chaque lien et à chaque routeur.',
    syntax: 'pathping [-n] [-q nombre] [-p délai] destination',
    why: 'Prouver où se produisent des pertes de paquets intermittentes, pour orienter un ticket vers l’opérateur ou l’équipe réseau avec des chiffres.',
    whenToUse: 'Pour des coupures ou lenteurs intermittentes. Pour savoir seulement par où passe le trafic, tracert est plus rapide.',
    context: 'Invite de commandes, sans droits d’administrateur. La mesure dure plusieurs minutes.',
    riskLevel: 'none',
    risks: [{ level: 'none', text: 'Envoie des paquets de test, sans effet. Un routeur qui limite ses réponses ICMP peut afficher des pertes sans que le trafic réel en souffre.' }],
    bestPractices: [
      'Ajouter -n pour gagner du temps sans résolution de noms.',
      'Ne tenir compte que des pertes qui se répercutent sur tous les sauts suivants.',
      'Lancer la mesure pendant que le problème se produit.',
    ],
    commonErrors: [
      { error: '100 % de pertes sur un routeur intermédiaire, mais 0 % à la destination', cause: 'Ce routeur ne répond pas aux échos (ou les limite), mais transmet bien le trafic.', fix: 'Ignorer ce saut : seules comptent les pertes qui persistent jusqu’à la destination.' },
    ],
    parameters: [
      { flag: '-n', description: 'Pas de résolution de noms.', riskLevel: 'none' },
      { flag: '-q nombre', description: 'Nombre de requêtes par saut (100 par défaut).', riskLevel: 'none' },
      { flag: '-h sauts', description: 'Nombre maximal de sauts.', riskLevel: 'none' },
      { flag: '-p ms', description: 'Délai entre deux requêtes.', riskLevel: 'none' },
    ],
    examples: [
      { title: 'Les appels en visio coupent : où se perdent les paquets ?', code: 'pathping -n visio.exemple.com', explanation: 'Si les pertes commencent à un saut précis et persistent jusqu’au bout, ce lien est en cause. Le rapport, chiffré, peut être joint au ticket chez l’opérateur.', isRealCase: true },
    ],
    alternatives: [
      { slug: 'windows-tracert', note: 'Pour seulement voir le chemin, plus rapidement.' },
      { slug: 'linux-traceroute', note: 'Équivalent sous Linux (mtr pour la mesure continue).' },
    ],
    sources: [learn('pathping')],
  },

  {
    slug: 'windows-takeown', name: 'takeown', platform: 'windows', shell: 'cmd', difficulty: 'advanced', requiresAdmin: true,
    summary: 'Reprend la propriété d’un fichier ou d’un dossier, pour pouvoir ensuite en corriger les droits.',
    history: 'Introduite avec Windows Server 2003 et Vista. Elle traduit le privilège « Prendre possession de fichiers » réservé aux administrateurs.',
    internals: 'Le propriétaire d’un objet NTFS peut toujours en modifier les droits, même s’ils ne lui donnent aucun accès. takeown change le propriétaire pour vous ou pour le groupe Administrateurs ; les droits eux-mêmes ne changent pas, il faut ensuite icacls.',
    syntax: 'takeown /f chemin [/r] [/a] [/d o|n]',
    why: 'Récupérer l’accès à un dossier dont les droits ont été cassés, ou aux fichiers d’un compte supprimé, quand plus personne ne peut les ouvrir.',
    whenToUse: 'En dernier recours, quand icacls répond « Accès refusé » même en administrateur. Jamais sur les dossiers du système (C:\\Windows).',
    context: 'Console administrateur.',
    riskLevel: 'critical',
    risks: [
      { level: 'high', text: 'Changer le propriétaire peut casser une application ou un service qui comptait sur l’ancien propriétaire.' },
      { level: 'critical', text: 'Appliquée en récursif à des dossiers système (C:\\Windows, C:\\Program Files\\WindowsApps), elle peut empêcher mises à jour et réparations de Windows.' },
    ],
    bestPractices: [
      'Cibler le dossier exact, jamais un lecteur ou un dossier système entier.',
      'Utiliser /a pour donner la propriété au groupe Administrateurs plutôt qu’à votre compte.',
      'Sauvegarder les droits avant (icacls chemin /save fichier /t) et les corriger juste après avec icacls.',
    ],
    commonErrors: [
      { error: 'L’accès est toujours refusé après takeown', cause: 'takeown change le propriétaire mais pas les autorisations.', fix: 'Accorder ensuite le droit nécessaire : icacls chemin /grant Administrateurs:F /t.' },
    ],
    parameters: [
      { flag: '/f chemin', description: 'Fichier ou dossier visé (jokers acceptés).', riskLevel: 'high' },
      { flag: '/r', description: 'Récursif : tout le contenu du dossier.', riskLevel: 'critical' },
      { flag: '/a', description: 'Donne la propriété au groupe Administrateurs.', riskLevel: 'high' },
      { flag: '/d o|n', description: 'Réponse par défaut quand un sous-dossier n’est pas listable.', riskLevel: 'medium' },
    ],
    examples: [
      { title: 'Récupérer les fichiers d’un ancien employé dont le compte est supprimé', code: 'icacls "D:\\Partage\\Profils\\jdupont" /save C:\\temp\\droits-jdupont.txt /t\ntakeown /f "D:\\Partage\\Profils\\jdupont" /r /a /d o\nicacls "D:\\Partage\\Profils\\jdupont" /grant "MONDOMAINE\\GG-Responsables":(OI)(CI)RX /t', explanation: 'On sauvegarde les droits, on donne la propriété aux administrateurs, puis on accorde la lecture au groupe chargé de la reprise, et à lui seul.', isRealCase: true },
    ],
    alternatives: [
      { slug: 'windows-icacls', note: 'Pour corriger les droits une fois la propriété reprise.' },
      { slug: 'linux-chown', note: 'Équivalent sous Linux.' },
    ],
    sources: [learn('takeown')],
  },

  {
    slug: 'windows-get-content', name: 'Get-Content', platform: 'windows', shell: 'powershell', difficulty: 'beginner', requiresAdmin: false,
    summary: 'Lit le contenu d’un fichier texte ; avec -Tail et -Wait, affiche la fin d’un journal et le suit en direct.',
    history: 'Présente dès PowerShell 1.0 (2006). -Tail a été ajouté avec PowerShell 3.0 (2012).',
    internals: 'Get-Content lit le fichier ligne par ligne et renvoie chaque ligne comme un objet texte. -Tail lit à partir de la fin sans parcourir tout le fichier ; -Wait garde le fichier ouvert et affiche les lignes ajoutées.',
    syntax: 'Get-Content chemin [-Tail N] [-Wait] [-Encoding …]',
    why: 'Lire le journal d’une application ou d’IIS sur un serveur sans interface, et suivre ce qui s’écrit pendant qu’on reproduit le problème.',
    whenToUse: 'Pour les journaux texte. Pour les journaux d’événements Windows, Get-WinEvent ; pour chercher un motif dans de nombreux fichiers, Select-String.',
    context: 'PowerShell. Il faut le droit de lecture sur le fichier.',
    riskLevel: 'none',
    risks: [{ level: 'none', text: 'Lecture seule. Sur un très gros fichier, sans -Tail, la lecture complète peut être longue et consommer de la mémoire.' }],
    bestPractices: [
      'Toujours ajouter -Tail sur un gros journal.',
      'Filtrer en direct avec Select-String : Get-Content … -Wait | Select-String error.',
      'Préciser -Encoding si les accents s’affichent mal.',
    ],
    commonErrors: [
      { error: 'Caractères étranges à la place des accents', cause: 'Le fichier n’est pas dans l’encodage supposé par PowerShell.', fix: 'Préciser -Encoding UTF8 (ou Default pour l’ancien encodage Windows).' },
    ],
    parameters: [
      { flag: '-Tail N', description: 'N’affiche que les N dernières lignes.', riskLevel: 'none' },
      { flag: '-Wait', description: 'Suit le fichier et affiche les nouvelles lignes.', riskLevel: 'none' },
      { flag: '-TotalCount N', description: 'N’affiche que les N premières lignes.', riskLevel: 'none' },
      { flag: '-Encoding', description: 'Encodage du fichier.', riskLevel: 'none' },
    ],
    examples: [
      { title: 'Suivre les erreurs d’un journal applicatif pendant un test', code: 'Get-Content C:\\App\\logs\\app.log -Tail 50 -Wait | Select-String -Pattern \'ERROR|WARN\'', explanation: 'On affiche les 50 dernières lignes puis chaque nouvelle ligne contenant ERROR ou WARN, en direct ; Ctrl+C arrête le suivi.', isRealCase: true },
    ],
    alternatives: [
      { slug: 'linux-tail', note: 'Équivalent sous Linux (tail -F).' },
      { slug: 'windows-get-winevent', note: 'Pour les journaux d’événements de Windows.' },
    ],
    sources: [psDoc('microsoft.powershell.management', 'Get-Content')],
  },

  {
    slug: 'windows-invoke-webrequest', name: 'Invoke-WebRequest', platform: 'windows', shell: 'powershell', difficulty: 'intermediate', requiresAdmin: false,
    summary: 'Envoie une requête HTTP ou HTTPS depuis PowerShell : tester un site ou une API, lire le code de réponse, télécharger un fichier.',
    history: 'Introduite avec PowerShell 3.0 (2012). Dans Windows PowerShell 5.1, l’alias curl pointe vers elle, ce qui surprend ceux qui attendent le vrai curl.',
    internals: 'La cmdlet utilise la pile HTTP de .NET : résolution, connexion, négociation TLS avec vérification du certificat, puis renvoie un objet avec le code de statut, les en-têtes et le contenu. Invoke-RestMethod fait de même et convertit directement le JSON en objets.',
    syntax: 'Invoke-WebRequest -Uri URL [-Method GET|POST…] [-OutFile fichier] [-UseBasicParsing]',
    why: 'Savoir depuis un serveur Windows si un site ou une API répond, avec quel code, à travers le proxy de l’entreprise, sans installer d’outil.',
    whenToUse: 'Pour tester ou télécharger en PowerShell. Pour un test de port brut, Test-NetConnection ; pour des API JSON, Invoke-RestMethod est plus pratique.',
    context: 'PowerShell. Aucun droit particulier. Dans Windows PowerShell 5.1, ajouter -UseBasicParsing sur les serveurs sans Internet Explorer.',
    riskLevel: 'high',
    risks: [
      { level: 'none', text: 'Une requête GET de test ne modifie rien côté poste.' },
      { level: 'medium', text: 'Les méthodes POST, PUT et DELETE agissent sur le service distant.' },
      { level: 'high', text: 'Télécharger puis exécuter un script sans le lire (iwr URL | iex) lance n’importe quel code avec vos droits.' },
    ],
    bestPractices: [
      'Enregistrer un script téléchargé avec -OutFile, le lire, vérifier son empreinte, puis seulement l’exécuter.',
      'Lire StatusCode plutôt que de se fier à l’absence d’erreur.',
      'Ne pas désactiver la vérification des certificats (-SkipCertificateCheck) en dehors d’un test ponctuel.',
    ],
    commonErrors: [
      { error: 'La demande a été abandonnée : Impossible de créer un canal sécurisé SSL/TLS.', cause: 'Windows PowerShell 5.1 n’active pas TLS 1.2 par défaut sur d’anciens systèmes ; le serveur le refuse.', fix: '[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12 avant la requête, ou utiliser PowerShell 7.' },
    ],
    parameters: [
      { flag: '-Uri', description: 'Adresse à interroger.', riskLevel: 'none' },
      { flag: '-Method', description: 'Méthode HTTP (GET par défaut).', riskLevel: 'medium' },
      { flag: '-OutFile fichier', description: 'Enregistre la réponse dans un fichier.', riskLevel: 'low' },
      { flag: '-Headers @{…}', description: 'En-têtes à envoyer (jeton, type de contenu).', riskLevel: 'none' },
      { flag: '-UseBasicParsing', description: 'Analyse simple, sans moteur Internet Explorer (5.1).', riskLevel: 'none' },
    ],
    examples: [
      { title: 'Le site interne répond-il depuis ce serveur ?', code: '$r = Invoke-WebRequest -Uri https://intranet.mondomaine.local/sante -UseBasicParsing\n$r.StatusCode\n$r.Headers[\'Server\']', explanation: 'Un 200 confirme que le site répond à travers le réseau et le proxy de ce serveur ; une exception donne la cause (nom introuvable, certificat, délai).', isRealCase: true },
    ],
    alternatives: [
      { slug: 'linux-curl', note: 'Équivalent sous Linux, aussi disponible sous Windows 10 et plus (curl.exe).' },
      { slug: 'windows-test-netconnection', note: 'Pour tester seulement l’ouverture du port.' },
    ],
    sources: [psDoc('microsoft.powershell.utility', 'Invoke-WebRequest')],
  },
];
