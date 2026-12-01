// Fiches commandes Linux, quatrième lot : comptes, identité du système, réseau, texte et suivi.
// Mêmes exigences P-1 que les lots précédents (vérifiées par apps/api/test/contenu.spec.ts).
const man = (page, section = 1) => ({
  title: `${page}(${section})`,
  url: `https://man7.org/linux/man-pages/man${section}/${page}.${section}.html`,
  publisher: 'man7.org',
});

export default [
  {
    slug: 'linux-usermod', name: 'usermod', platform: 'linux', shell: 'bash', difficulty: 'intermediate', requiresAdmin: true,
    summary: 'Modifie un compte existant : groupes, shell, répertoire personnel, verrouillage ou date d’expiration.',
    history: 'Fait partie de shadow-utils (1989), avec useradd et userdel.',
    internals: 'usermod réécrit les lignes du compte dans /etc/passwd, /etc/shadow et /etc/group. Les changements de groupes ne s’appliquent qu’aux nouvelles sessions : les processus déjà lancés gardent leurs anciens groupes.',
    syntax: 'sudo usermod [options] nom',
    why: 'Donner à un compte l’accès à une ressource partagée par un groupe, verrouiller le compte d’une personne qui part, ou corriger un shell de connexion.',
    whenToUse: 'Pour modifier un compte existant. Pour le créer, useradd ; pour changer son mot de passe, passwd.',
    context: 'Root nécessaire. Certaines modifications (identifiant, nom) échouent si l’utilisateur a des processus en cours.',
    riskLevel: 'high',
    risks: [
      { level: 'high', text: 'usermod -G sans -a remplace tous les groupes secondaires : le compte perd par exemple sudo, ou l’accès aux dossiers de son équipe.' },
      { level: 'medium', text: 'Ajouter un compte aux groupes sudo, wheel ou docker lui donne de fait les droits root.' },
      { level: 'medium', text: '-L verrouille le mot de passe mais pas forcément les clés SSH : le compte peut rester accessible.' },
    ],
    bestPractices: [
      'Toujours écrire -aG (ajouter) et jamais -G seul pour ajouter un groupe.',
      'Vérifier avant et après avec id nom.',
      'Pour désactiver un compte, combiner -L et --expiredate 1, qui bloque aussi les connexions par clé.',
    ],
    commonErrors: [
      { error: 'L’utilisateur a perdu l’accès à sudo après un usermod -G docker', cause: 'Sans -a, la liste des groupes secondaires a été remplacée par docker seul.', fix: 'Remettre les groupes depuis un autre compte administrateur : sudo usermod -aG sudo nom ; à l’avenir, toujours -aG.' },
      { error: 'Le nouveau groupe ne fonctionne pas', cause: 'La session de l’utilisateur a été ouverte avant l’ajout.', fix: 'Fermer et rouvrir la session (ou newgrp groupe pour un test ponctuel).' },
    ],
    parameters: [
      { flag: '-aG groupe', description: 'Ajoute le compte à des groupes secondaires sans retirer les autres.', riskLevel: 'medium' },
      { flag: '-G groupes', description: 'Remplace la liste complète des groupes secondaires.', riskLevel: 'high' },
      { flag: '-s shell', description: 'Change le shell de connexion.', riskLevel: 'low' },
      { flag: '-L / -U', description: 'Verrouille ou déverrouille le mot de passe.', riskLevel: 'medium' },
      { flag: '--expiredate AAAA-MM-JJ', description: 'Date à partir de laquelle le compte est désactivé (1 : immédiatement).', riskLevel: 'medium' },
    ],
    examples: [
      { title: 'Donner l’accès au groupe web sans retirer les autres', code: 'id amartin\nsudo usermod -aG www-data amartin\nid amartin', explanation: 'Le second id doit montrer les anciens groupes plus www-data. L’utilisateur devra rouvrir sa session.', isRealCase: true },
      { title: 'Désactiver le compte d’une personne qui quitte l’équipe', code: 'sudo usermod -L --expiredate 1 jdupont', explanation: 'Le mot de passe est verrouillé et le compte expiré, ce qui bloque aussi les connexions par clé SSH. Les fichiers restent en place pour la passation.', isRealCase: false },
    ],
    alternatives: [
      { slug: 'linux-useradd', note: 'Pour créer le compte.' },
      { slug: 'linux-passwd', note: 'Pour changer ou forcer le changement d’un mot de passe.' },
    ],
    sources: [man('usermod', 8)],
  },

  {
    slug: 'linux-passwd', name: 'passwd', platform: 'linux', shell: 'bash', difficulty: 'beginner', requiresAdmin: false,
    summary: 'Change le mot de passe d’un compte, et permet à root de le verrouiller ou d’en forcer le changement.',
    history: 'Présente depuis les premiers Unix. Les empreintes de mots de passe ont quitté /etc/passwd pour /etc/shadow à la fin des années 1980.',
    internals: 'passwd passe par PAM, qui applique les règles de complexité configurées, calcule une empreinte salée (yescrypt ou SHA-512 selon la distribution) et l’écrit dans /etc/shadow. Le mot de passe en clair n’est jamais enregistré.',
    syntax: 'passwd [options] [nom]',
    why: 'Changer un mot de passe compromis ou initial, ou obliger un utilisateur à choisir le sien à sa première connexion.',
    whenToUse: 'Pour les comptes locaux. Les comptes d’annuaire (LDAP, Active Directory) se changent dans l’annuaire. Pour l’accès SSH, préférer les clés aux mots de passe.',
    context: 'Chacun peut changer son propre mot de passe ; changer celui d’un autre ou utiliser -l, -u, -e demande root.',
    riskLevel: 'medium',
    risks: [
      { level: 'low', text: 'Changer son propre mot de passe : penser aux services qui l’utilisaient (montages, scripts).' },
      { level: 'medium', text: 'Verrouiller (-l) le mauvais compte bloque une personne ou un service ; root peut se retrouver sans accès s’il n’a pas d’autre moyen de connexion.' },
    ],
    bestPractices: [
      'Pour un nouveau compte, définir un mot de passe temporaire puis forcer le changement avec passwd -e.',
      'Transmettre un mot de passe temporaire par un canal distinct de l’identifiant.',
      'Vérifier l’état d’un compte avec passwd -S.',
    ],
    commonErrors: [
      { error: 'BAD PASSWORD: The password is too similar to the old one', cause: 'Les règles PAM (pwquality) refusent un mot de passe trop proche, trop court ou trop simple.', fix: 'Choisir une phrase de passe plus longue et différente ; les règles sont dans /etc/security/pwquality.conf.' },
    ],
    parameters: [
      { flag: '(sans option)', description: 'Change le mot de passe de l’utilisateur courant, ou de nom pour root.', riskLevel: 'low' },
      { flag: '-e', description: 'Expire le mot de passe : changement obligatoire à la prochaine connexion.', riskLevel: 'low' },
      { flag: '-l / -u', description: 'Verrouille ou déverrouille le mot de passe.', riskLevel: 'medium' },
      { flag: '-S', description: 'Affiche l’état du mot de passe (actif, verrouillé, date de changement).', riskLevel: 'none' },
    ],
    examples: [
      { title: 'Remettre un compte avec changement obligatoire', code: 'sudo passwd amartin\nsudo passwd -e amartin\nsudo passwd -S amartin', explanation: 'Le mot de passe temporaire ne sert qu’une fois : l’utilisateur doit en choisir un nouveau dès sa connexion. -S confirme l’état.', isRealCase: true },
    ],
    alternatives: [
      { slug: 'linux-usermod', note: 'Pour désactiver complètement un compte, clés SSH comprises (--expiredate).' },
      { slug: 'linux-ssh', note: 'Pour se connecter par clé plutôt que par mot de passe.' },
    ],
    sources: [man('passwd'), man('shadow', 5)],
  },

  {
    slug: 'linux-hostnamectl', name: 'hostnamectl', platform: 'linux', shell: 'bash', difficulty: 'beginner', requiresAdmin: false,
    summary: 'Affiche ou change le nom de la machine, avec le système d’exploitation, le noyau et le type de matériel.',
    history: 'Introduite avec systemd en 2012 (systemd-hostnamed) pour remplacer la modification manuelle de /etc/hostname et la commande hostname.',
    internals: 'hostnamectl dialogue par D-Bus avec systemd-hostnamed, qui écrit /etc/hostname et applique le nom au noyau. Il distingue le nom statique (persistant), le nom transitoire (donné par DHCP) et un nom « joli » libre.',
    syntax: 'hostnamectl [status] | sudo hostnamectl set-hostname nom',
    why: 'Le nom de la machine apparaît dans les journaux, l’invite, la supervision et les certificats. Un nom clair évite de taper une commande sur le mauvais serveur.',
    whenToUse: 'Pour connaître rapidement la distribution, le noyau et le type de machine, ou renommer un serveur. Penser ensuite à /etc/hosts et au DNS.',
    context: 'Systèmes avec systemd. Lecture sans droits ; changement avec sudo.',
    riskLevel: 'medium',
    risks: [
      { level: 'none', text: 'hostnamectl (status) ne fait que lire.' },
      { level: 'medium', text: 'Renommer une machine peut casser ce qui dépend de son nom : entrées /etc/hosts, certificats, supervision, appartenance à un domaine ou un cluster.' },
    ],
    bestPractices: [
      'Mettre à jour /etc/hosts en même temps (ligne 127.0.1.1 sur Debian et Ubuntu).',
      'Choisir un nom en minuscules, sans espace, qui dit le rôle et le lieu (web01-par).',
      'Prévenir la supervision et le DNS avant de renommer un serveur en production.',
    ],
    commonErrors: [
      { error: 'sudo: unable to resolve host nouveau-nom', cause: '/etc/hosts contient encore l’ancien nom.', fix: 'Remplacer l’ancien nom par le nouveau dans /etc/hosts.' },
    ],
    parameters: [
      { flag: 'status', description: 'Affiche le nom, le système, le noyau, l’architecture et le type de machine.', riskLevel: 'none' },
      { flag: 'set-hostname nom', description: 'Change le nom statique.', riskLevel: 'medium' },
      { flag: '--pretty', description: 'Agit sur le nom « joli », libre et sans effet technique.', riskLevel: 'low' },
    ],
    examples: [
      { title: 'Renommer un serveur proprement', code: 'sudo hostnamectl set-hostname web01-par\nsudo sed -i \'s/\\bancien-nom\\b/web01-par/\' /etc/hosts\nhostnamectl', explanation: 'Le nom est appliqué immédiatement et au redémarrage ; /etc/hosts est corrigé pour que sudo et les services résolvent toujours le nom local.', isRealCase: true },
    ],
    alternatives: [
      { slug: 'linux-timedatectl', note: 'Pour l’autre réglage d’identité du système : fuseau et synchronisation de l’heure.' },
      { slug: 'linux-ip', note: 'Pour l’identité réseau : adresses et routes.' },
    ],
    sources: [man('hostnamectl')],
  },

  {
    slug: 'linux-timedatectl', name: 'timedatectl', platform: 'linux', shell: 'bash', difficulty: 'beginner', requiresAdmin: false,
    summary: 'Affiche et règle l’heure, le fuseau horaire et la synchronisation NTP de la machine.',
    history: 'Introduite avec systemd en 2012 (systemd-timedated), elle remplace la modification de /etc/localtime et une partie de l’usage de date et hwclock.',
    internals: 'timedatectl interroge systemd-timedated, qui gère le lien /etc/localtime vers le fuseau choisi et active le service de synchronisation (systemd-timesyncd ou chrony). L’horloge système est en UTC ; le fuseau ne change que l’affichage.',
    syntax: 'timedatectl [status] | sudo timedatectl set-timezone Zone | sudo timedatectl set-ntp true',
    why: 'Une heure fausse casse TLS (certificats « pas encore valides »), Kerberos, les tâches planifiées et rend les journaux impossibles à corréler entre serveurs.',
    whenToUse: 'Pour vérifier que l’horloge est synchronisée ou régler le fuseau. Pour le détail de la synchronisation, chronyc tracking ou timedatectl timesync-status.',
    context: 'Systèmes avec systemd. Lecture sans droits ; réglages avec sudo.',
    riskLevel: 'medium',
    risks: [
      { level: 'none', text: 'La lecture ne modifie rien.' },
      { level: 'medium', text: 'Régler l’heure à la main (set-time) fait sauter l’horloge : tâches planifiées déclenchées ou sautées, journaux incohérents.' },
    ],
    bestPractices: [
      'Laisser NTP régler l’heure (set-ntp true) plutôt que la saisir à la main.',
      'Garder les serveurs en UTC pour comparer facilement les journaux ; le fuseau local sert surtout aux postes.',
      'Vérifier la ligne « System clock synchronized: yes ».',
    ],
    commonErrors: [
      { error: 'System clock synchronized: no', cause: 'Aucun service NTP actif, ou le port UDP 123 est bloqué vers les serveurs de temps.', fix: 'sudo timedatectl set-ntp true, puis vérifier le pare-feu et timedatectl timesync-status.' },
    ],
    parameters: [
      { flag: 'status', description: 'Heure locale, UTC, fuseau et état de synchronisation.', riskLevel: 'none' },
      { flag: 'list-timezones', description: 'Liste les fuseaux disponibles.', riskLevel: 'none' },
      { flag: 'set-timezone Zone', description: 'Change le fuseau (Europe/Paris).', riskLevel: 'low' },
      { flag: 'set-ntp true|false', description: 'Active ou coupe la synchronisation automatique.', riskLevel: 'medium' },
      { flag: 'set-time "AAAA-MM-JJ HH:MM:SS"', description: 'Règle l’heure à la main (NTP doit être coupé).', riskLevel: 'medium' },
    ],
    examples: [
      { title: 'Certificats « pas encore valides » sur un serveur', code: 'timedatectl\nsudo timedatectl set-ntp true\ntimedatectl timesync-status', explanation: 'Si l’horloge a des heures de retard et n’est pas synchronisée, les certificats récents semblent venir du futur. Réactiver NTP corrige l’heure en douceur.', isRealCase: true },
    ],
    alternatives: [
      { slug: 'linux-journalctl', note: 'Pour voir les messages du service de synchronisation (journalctl -u systemd-timesyncd).' },
      { slug: 'windows-w32tm', note: 'Équivalent sous Windows.' },
    ],
    sources: [man('timedatectl')],
  },

  {
    slug: 'linux-nmcli', name: 'nmcli', platform: 'linux', shell: 'bash', difficulty: 'intermediate', requiresAdmin: true,
    summary: 'Pilote NetworkManager en ligne de commande : connexions, adresses IP, DNS, Wi-Fi.',
    history: 'Livré avec NetworkManager depuis 2010, c’est l’outil standard de configuration réseau sur Red Hat, Fedora et de nombreux postes Ubuntu.',
    internals: 'nmcli dialogue avec le démon NetworkManager par D-Bus. Une « connexion » est un profil enregistré (dans /etc/NetworkManager/system-connections) qu’on active sur une interface ; modifier le profil n’a d’effet qu’après sa réactivation.',
    syntax: 'nmcli [general|device|connection] [status|show|modify|up|down] …',
    why: 'Configurer une adresse fixe ou des DNS de façon persistante, sans éditer de fichiers à la main, sur les systèmes gérés par NetworkManager.',
    whenToUse: 'Quand NetworkManager gère le réseau (nmcli general status répond). Sur un serveur Ubuntu géré par netplan et systemd-networkd, modifier netplan à la place. Pour un diagnostic sans rien changer, ip suffit.',
    context: 'La lecture est ouverte à tous ; les modifications demandent root (ou une autorisation polkit).',
    riskLevel: 'critical',
    risks: [
      { level: 'none', text: 'status et show ne font que lire.' },
      { level: 'high', text: 'Une adresse ou une passerelle erronée rend la machine injoignable dès la réactivation du profil.' },
      { level: 'critical', text: 'connection down sur l’interface utilisée par votre session SSH coupe immédiatement l’accès à distance.' },
    ],
    bestPractices: [
      'Garder une console de secours (hyperviseur, hébergeur) avant de modifier l’interface d’administration.',
      'Enchaîner modify et up dans la même commande pour limiter la coupure.',
      'Relire le profil avec nmcli connection show nom avant de l’activer.',
    ],
    commonErrors: [
      { error: 'La nouvelle adresse n’est pas prise en compte', cause: 'Le profil a été modifié mais pas réactivé.', fix: 'sudo nmcli connection up nom (ou redémarrer l’interface).' },
      { error: 'Error: Connection activation failed: No suitable device found', cause: 'Le profil est lié à un nom d’interface qui n’existe pas sur cette machine.', fix: 'Vérifier les noms avec nmcli device, puis corriger connection.interface-name.' },
    ],
    parameters: [
      { flag: 'device status', description: 'État de chaque interface et profil actif.', riskLevel: 'none' },
      { flag: 'connection show [nom]', description: 'Liste les profils, ou détaille un profil.', riskLevel: 'none' },
      { flag: 'connection modify nom ipv4.addresses … ipv4.method manual', description: 'Modifie un profil (adresse, passerelle, DNS).', riskLevel: 'high' },
      { flag: 'connection up nom', description: 'Active ou réactive un profil.', riskLevel: 'high' },
      { flag: 'connection down nom', description: 'Désactive un profil.', riskLevel: 'critical' },
    ],
    examples: [
      { title: 'Passer une interface en adresse fixe', code: 'nmcli connection show\nsudo nmcli connection modify "ens192" ipv4.method manual ipv4.addresses 10.0.10.21/24 ipv4.gateway 10.0.10.1 ipv4.dns "10.0.10.2 10.0.10.3" && sudo nmcli connection up "ens192"', explanation: 'Le profil est modifié puis réactivé dans la foulée. Si l’on est connecté par cette interface, la session tombe si l’adresse change : prévoir la console.', isRealCase: true },
    ],
    alternatives: [
      { slug: 'linux-ip', note: 'Pour un diagnostic ou un réglage temporaire, sans profil persistant.' },
      { slug: 'linux-ping', note: 'Pour vérifier la connectivité après le changement.' },
    ],
    sources: [{ title: 'nmcli(1)', url: 'https://networkmanager.dev/docs/api/latest/nmcli.html', publisher: 'NetworkManager' }],
  },

  {
    slug: 'linux-traceroute', name: 'traceroute', platform: 'linux', shell: 'bash', difficulty: 'intermediate', requiresAdmin: false,
    summary: 'Affiche les routeurs traversés jusqu’à une destination et le temps de réponse de chacun.',
    history: 'Écrit par Van Jacobson en 1987. mtr, apparu ensuite, combine traceroute et ping en continu.',
    internals: 'traceroute envoie des paquets avec une durée de vie (TTL) croissante : 1, 2, 3… Chaque routeur qui fait tomber le TTL à zéro renvoie un message ICMP « Time Exceeded », ce qui révèle son adresse. Par défaut, il envoie des paquets UDP sur des ports élevés.',
    syntax: 'traceroute [-n] [-I|-T] [-p port] destination',
    why: 'Savoir où se perd un trafic : dans le réseau local, chez l’opérateur, ou près de la destination. Utile pour orienter un ticket vers la bonne équipe.',
    whenToUse: 'Quand la destination ne répond pas ou que la latence est anormale. Pour une mesure continue des pertes par saut, mtr est plus parlant.',
    context: 'Souvent à installer (paquet traceroute). -I et -T demandent root.',
    riskLevel: 'none',
    risks: [{ level: 'none', text: 'Quelques paquets de test, sans effet. Des étoiles ne signifient pas une panne : beaucoup de routeurs ne répondent simplement pas à ces sondes.' }],
    bestPractices: [
      'Ajouter -n pour aller plus vite sans résolution de noms.',
      'Si l’UDP est filtré, essayer -T -p 443 (TCP) ou -I (ICMP).',
      'Ne conclure qu’à partir du premier saut où tout s’arrête, pas d’une étoile isolée.',
    ],
    commonErrors: [
      { error: 'Lignes * * * au milieu du chemin', cause: 'Ce routeur ne répond pas aux sondes, mais transmet bien le trafic (les sauts suivants répondent).', fix: 'Ignorer les étoiles isolées ; ne s’inquiéter que si tous les sauts suivants restent muets.' },
    ],
    parameters: [
      { flag: '-n', description: 'Pas de résolution de noms.', riskLevel: 'none' },
      { flag: '-I', description: 'Sondes ICMP (comme tracert sous Windows).', riskLevel: 'none' },
      { flag: '-T -p port', description: 'Sondes TCP vers un port, utiles à travers les pare-feu.', riskLevel: 'none' },
      { flag: '-m N', description: 'Nombre maximal de sauts (30 par défaut).', riskLevel: 'none' },
    ],
    examples: [
      { title: 'Le site distant est lent : où ?', code: 'sudo traceroute -n -T -p 443 exemple.fr', explanation: 'Si la latence augmente fortement à un saut précis et reste élevée ensuite, le ralentissement se situe à cet endroit. Les sondes TCP 443 passent là où l’UDP serait filtré.', isRealCase: true },
    ],
    alternatives: [
      { slug: 'linux-ping', note: 'Pour tester simplement si la destination répond.' },
      { slug: 'windows-tracert', note: 'Équivalent sous Windows.' },
    ],
    sources: [man('traceroute', 8)],
  },

  {
    slug: 'linux-awk', name: 'awk', platform: 'linux', shell: 'bash', difficulty: 'advanced', requiresAdmin: false,
    summary: 'Découpe du texte en colonnes et calcule dessus : extraire un champ, filtrer, compter ou totaliser.',
    history: 'Créé en 1977 aux Bell Labs par Aho, Weinberger et Kernighan, dont les initiales forment le nom. GNU awk (gawk) et mawk sont les versions courantes sous Linux.',
    internals: 'awk lit chaque ligne, la découpe en champs ($1, $2…) selon un séparateur, puis exécute les blocs motif { action } dont le motif correspond. Les blocs BEGIN et END s’exécutent avant la première ligne et après la dernière, par exemple pour afficher un total.',
    syntax: 'awk [-F séparateur] \'motif { action }\' [fichier…]',
    why: 'Répondre en une ligne à « quelles adresses IP font le plus de requêtes ? » ou « combien de mémoire consomment ces processus au total ? » à partir d’un journal ou d’une sortie de commande.',
    whenToUse: 'Pour travailler sur des colonnes. Pour seulement filtrer des lignes, grep ; pour remplacer du texte, sed ; au-delà de quelques lignes de logique, un vrai script (Python) devient plus lisible.',
    context: 'Disponible partout. Ne modifie jamais les fichiers lus (la sortie va à l’écran ou vers une redirection).',
    riskLevel: 'low',
    risks: [
      { level: 'none', text: 'awk lit et affiche ; il ne modifie pas ses fichiers d’entrée.' },
      { level: 'low', text: 'Une redirection > vers le fichier d’entrée le vide avant sa lecture : écrire dans un autre fichier.' },
    ],
    bestPractices: [
      'Mettre le programme entre apostrophes pour que le shell n’interprète pas les $.',
      'Préciser le séparateur avec -F pour les fichiers CSV ou /etc/passwd (-F:).',
      'Tester sur head -20 du fichier avant de lancer sur un gros journal.',
    ],
    commonErrors: [
      { error: 'Les colonnes sont décalées', cause: 'Le séparateur par défaut (espaces) ne correspond pas au format, ou certains champs contiennent des espaces.', fix: 'Indiquer le bon séparateur avec -F, ou choisir un format de journal sans ambiguïté.' },
    ],
    parameters: [
      { flag: '-F sép', description: 'Séparateur de champs (-F: , -F\',\').', riskLevel: 'none' },
      { flag: '$1, $NF', description: 'Premier champ, dernier champ ; $0 est la ligne entière.', riskLevel: 'none' },
      { flag: 'NR', description: 'Numéro de la ligne en cours.', riskLevel: 'none' },
      { flag: 'BEGIN { } END { }', description: 'Actions avant la lecture et après la dernière ligne.', riskLevel: 'none' },
      { flag: '-v var=valeur', description: 'Passe une variable depuis le shell, sans l’injecter dans le programme.', riskLevel: 'none' },
    ],
    examples: [
      { title: 'Les dix adresses IP les plus actives sur le serveur web', code: 'awk \'{ n[$1]++ } END { for (ip in n) print n[ip], ip }\' /var/log/nginx/access.log | sort -rn | head', explanation: 'Le premier champ est l’adresse du client ; awk compte les requêtes par adresse, sort les classe. Un pic anormal pointe vers un robot ou une attaque.', isRealCase: true },
      { title: 'Comptes ayant un shell de connexion', code: 'awk -F: \'$7 !~ /(nologin|false)$/ { print $1, $7 }\' /etc/passwd', explanation: 'Le septième champ de /etc/passwd est le shell : on liste les comptes qui peuvent ouvrir une session, à vérifier lors d’un audit.', isRealCase: false },
    ],
    alternatives: [
      { slug: 'linux-grep', note: 'Pour seulement filtrer des lignes.' },
      { slug: 'linux-sed', note: 'Pour remplacer du texte.' },
    ],
    sources: [{ title: 'The GNU Awk User’s Guide', url: 'https://www.gnu.org/software/gawk/manual/gawk.html', publisher: 'GNU' }],
  },

  {
    slug: 'linux-less', name: 'less', platform: 'linux', shell: 'bash', difficulty: 'beginner', requiresAdmin: false,
    summary: 'Affiche un fichier ou une sortie page par page, avec recherche, sans le charger entièrement.',
    history: 'Écrit par Mark Nudelman en 1983 comme amélioration de more, qui ne permettait pas de revenir en arrière ; d’où le nom (« less is more »).',
    internals: 'less lit le fichier au fur et à mesure de l’affichage, ce qui permet d’ouvrir instantanément un journal de plusieurs gigaoctets. Il ne modifie jamais le fichier.',
    syntax: 'less [options] fichier   (dans less : /motif, n, G, F, q)',
    why: 'Lire un journal ou une configuration volumineuse sans risque de la modifier, contrairement à un éditeur ouvert par habitude.',
    whenToUse: 'Pour parcourir un fichier. Pour seulement les dernières lignes, tail ; pour extraire des lignes précises, grep.',
    context: 'Disponible partout. Il faut le droit de lecture sur le fichier.',
    riskLevel: 'low',
    risks: [
      { level: 'none', text: 'Lecture seule.' },
      { level: 'low', text: 'La touche v ouvre le fichier dans un éditeur, et ! lance une commande du shell : sous sudo, ce sont des actions root. Utiliser sudo less avec prudence.' },
    ],
    bestPractices: [
      'Chercher avec /motif, passer au suivant avec n.',
      'Aller à la fin avec G, puis F pour suivre le fichier comme tail -f (Ctrl+C pour arrêter de suivre).',
      'Ajouter -S pour ne pas replier les longues lignes, -N pour les numéros.',
    ],
    commonErrors: [
      { error: 'Le texte est rempli de codes ESC[0;31m', cause: 'La sortie contient des codes couleur que less affiche bruts.', fix: 'Utiliser less -R.' },
    ],
    parameters: [
      { flag: '-N', description: 'Affiche les numéros de ligne.', riskLevel: 'none' },
      { flag: '-S', description: 'Coupe les longues lignes au lieu de les replier.', riskLevel: 'none' },
      { flag: '-R', description: 'Interprète les couleurs.', riskLevel: 'none' },
      { flag: '+F', description: 'Ouvre directement en mode suivi (comme tail -f).', riskLevel: 'none' },
      { flag: 'v (touche)', description: 'Ouvre le fichier dans l’éditeur.', riskLevel: 'low' },
    ],
    examples: [
      { title: 'Parcourir un gros journal et sauter aux erreurs', code: 'less -N /var/log/syslog\n# puis : G (fin), ?error (recherche vers le haut), n (suivant)', explanation: 'On part de la fin, là où se trouve l’incident, et on remonte d’erreur en erreur sans charger tout le fichier.', isRealCase: true },
    ],
    alternatives: [
      { slug: 'linux-tail', note: 'Pour seulement la fin du fichier, ou le suivre.' },
      { slug: 'linux-grep', note: 'Pour extraire les lignes qui contiennent un motif.' },
    ],
    sources: [{ title: 'less(1)', url: 'https://www.greenwoodsoftware.com/less/less.1.html', publisher: 'Greenwood Software' }],
  },

  {
    slug: 'linux-uptime', name: 'uptime', platform: 'linux', shell: 'bash', difficulty: 'beginner', requiresAdmin: false,
    summary: 'Indique depuis quand la machine tourne, le nombre d’utilisateurs connectés et la charge moyenne.',
    history: 'Présente dans BSD depuis 1980 ; la version Linux fait partie de procps.',
    internals: 'uptime lit /proc/uptime et /proc/loadavg. La charge moyenne compte les processus prêts à s’exécuter ou en attente d’entrées-sorties, moyennés sur 1, 5 et 15 minutes.',
    syntax: 'uptime [-p] [-s]',
    why: 'Savoir en une seconde si une machine a redémarré récemment (panne, mise à jour) et si sa charge monte ou redescend.',
    whenToUse: 'Comme premier réflexe en arrivant sur un serveur. Pour comprendre une charge élevée, enchaîner avec top.',
    context: 'Disponible partout, sans droits.',
    riskLevel: 'none',
    risks: [{ level: 'none', text: 'Lecture seule.' }],
    bestPractices: [
      'Comparer la charge au nombre de cœurs (nproc).',
      'Lire les trois valeurs ensemble : 8, 4, 1 signifie que la charge monte ; 1, 4, 8 qu’elle redescend.',
      'Un redémarrage récent inattendu se confirme dans les journaux (journalctl --list-boots).',
    ],
    commonErrors: [
      { error: 'Charge de 20 alors que le processeur est presque inactif', cause: 'La charge Linux compte aussi les processus bloqués en attente de disque ou de réseau (état D).', fix: 'Regarder wa dans top et chercher les processus en état D (ps -eo state,pid,cmd | grep ^D).' },
    ],
    parameters: [
      { flag: '-p', description: 'Durée lisible (up 3 days, 4 hours).', riskLevel: 'none' },
      { flag: '-s', description: 'Date et heure du démarrage.', riskLevel: 'none' },
    ],
    examples: [
      { title: 'Le serveur a-t-il redémarré cette nuit ?', code: 'uptime -s\njournalctl --list-boots | tail -3', explanation: 'uptime -s donne l’heure du démarrage ; la liste des démarrages permet de lire le journal du démarrage précédent (journalctl -b -1) pour comprendre l’arrêt.', isRealCase: true },
    ],
    alternatives: [
      { slug: 'linux-top', note: 'Pour voir quels processus créent la charge.' },
      { slug: 'linux-journalctl', note: 'Pour comprendre un redémarrage.' },
    ],
    sources: [man('uptime')],
  },

  {
    slug: 'linux-watch', name: 'watch', platform: 'linux', shell: 'bash', difficulty: 'beginner', requiresAdmin: false,
    summary: 'Relance une commande à intervalle régulier et affiche le résultat en plein écran, en surlignant ce qui change.',
    history: 'Fait partie de procps depuis les années 1990.',
    internals: 'watch exécute la commande via sh -c toutes les n secondes (2 par défaut) et réaffiche sa sortie. Avec -d, il compare avec l’affichage précédent et surligne les différences.',
    syntax: 'watch [-n secondes] [-d] \'commande\'',
    why: 'Suivre l’évolution d’un état pendant une opération : espace disque qui se libère, connexions qui montent, service qui redémarre, sans relancer la commande à la main.',
    whenToUse: 'Pour observer une commande de lecture pendant quelques minutes. Pour une mesure durable, une vraie supervision ; pour suivre un fichier, tail -f.',
    context: 'Disponible partout. La commande surveillée s’exécute avec vos droits, à chaque intervalle.',
    riskLevel: 'high',
    risks: [
      { level: 'none', text: 'Avec une commande de lecture (df, ss, systemctl status), watch est sans effet.' },
      { level: 'high', text: 'Avec une commande qui modifie quelque chose, watch la répète indéfiniment : chaque intervalle relance la suppression, l’envoi ou le redémarrage.' },
    ],
    bestPractices: [
      'Ne surveiller que des commandes de lecture.',
      'Mettre la commande entre apostrophes si elle contient des tubes ou des jokers.',
      'Ajouter -d pour repérer les changements d’un coup d’œil.',
      'Éviter les intervalles très courts sur des commandes coûteuses.',
    ],
    commonErrors: [
      { error: 'Le tube s’applique à watch et non à la commande', cause: 'Sans apostrophes, watch df -h | grep sda filtre la sortie de watch elle-même.', fix: 'watch \'df -h | grep sda\'' },
    ],
    parameters: [
      { flag: '-n secondes', description: 'Intervalle entre deux exécutions.', riskLevel: 'none' },
      { flag: '-d', description: 'Surligne les différences avec l’exécution précédente.', riskLevel: 'none' },
      { flag: '-g', description: 'S’arrête dès que la sortie change.', riskLevel: 'none' },
      { flag: '-e', description: 'S’arrête si la commande échoue.', riskLevel: 'none' },
    ],
    examples: [
      { title: 'Suivre la libération d’espace pendant une purge', code: 'watch -n 5 -d \'df -h / /var\'', explanation: 'Toutes les 5 secondes, l’espace libre est réaffiché et les chiffres qui changent sont surlignés : on voit si la purge avance.', isRealCase: true },
    ],
    alternatives: [
      { slug: 'linux-tail', note: 'Pour suivre les nouvelles lignes d’un fichier.' },
      { slug: 'linux-top', note: 'Pour suivre les processus en temps réel.' },
    ],
    sources: [man('watch')],
  },

  {
    slug: 'linux-xargs', name: 'xargs', platform: 'linux', shell: 'bash', difficulty: 'advanced', requiresAdmin: false,
    summary: 'Transforme une liste reçue sur l’entrée standard en arguments d’une autre commande, éventuellement en parallèle.',
    history: 'Présente depuis Unix System V (années 1980) pour contourner la limite de longueur des lignes de commande.',
    internals: 'xargs lit des éléments séparés par des blancs (ou des caractères nuls avec -0), les regroupe en paquets qui respectent la longueur maximale autorisée, puis lance la commande pour chaque paquet. -P lance plusieurs paquets en parallèle.',
    syntax: 'commande_qui_liste | xargs [-0] [-n N] [-P N] [-r] commande [arguments]',
    why: 'Appliquer une action à une longue liste produite par find, grep -l ou un fichier, sans écrire de boucle ni dépasser la limite d’arguments.',
    whenToUse: 'Pour enchaîner une liste et une commande. Avec find, -exec … {} + fait souvent la même chose plus simplement.',
    context: 'Disponible partout. La commande lancée s’exécute avec vos droits.',
    riskLevel: 'high',
    risks: [
      { level: 'medium', text: 'Les noms de fichiers contenant des espaces sont coupés en plusieurs arguments sans -0 : la commande vise d’autres fichiers que prévu.' },
      { level: 'high', text: 'Avec rm ou une commande destructive, une liste inattendue (vide, mal filtrée) est appliquée d’un coup à tout ce qu’elle contient.' },
    ],
    bestPractices: [
      'Toujours coupler find -print0 avec xargs -0.',
      'Tester d’abord en remplaçant la commande par echo : xargs -0 echo rm.',
      'Ajouter -r pour ne rien lancer si la liste est vide.',
    ],
    commonErrors: [
      { error: 'rm: cannot remove \'Mon\': No such file or directory', cause: 'Un nom avec espace (« Mon fichier.log ») a été découpé en deux arguments.', fix: 'Utiliser find … -print0 | xargs -0 rm, ou find … -delete après vérification.' },
    ],
    parameters: [
      { flag: '-0', description: 'Éléments séparés par le caractère nul (avec find -print0).', riskLevel: 'none' },
      { flag: '-r', description: 'Ne lance rien si l’entrée est vide (GNU).', riskLevel: 'none' },
      { flag: '-n N', description: 'Au plus N arguments par exécution.', riskLevel: 'none' },
      { flag: '-P N', description: 'Lance jusqu’à N exécutions en parallèle.', riskLevel: 'low' },
      { flag: '-I {}', description: 'Remplace {} par chaque élément, une exécution par élément.', riskLevel: 'low' },
    ],
    examples: [
      { title: 'Compresser les journaux de plus de 7 jours, en parallèle', code: 'find /var/log/monapp -name \'*.log\' -mtime +7 -print0 | xargs -0 -r echo gzip\n# relire, puis :\nfind /var/log/monapp -name \'*.log\' -mtime +7 -print0 | xargs -0 -r -P 4 gzip', explanation: 'La première passe affiche les commandes sans les lancer. -0 protège les noms avec espaces, -r évite d’appeler gzip sans fichier, -P 4 utilise quatre cœurs.', isRealCase: true },
    ],
    alternatives: [
      { slug: 'linux-find', note: 'Avec -exec … {} +, souvent suffisant sans xargs.' },
    ],
    sources: [man('xargs')],
  },
];
