// Quiz d'entraînement des cours Linux enrichis, un par cours. Réservés à l'entraînement : leurs
// questions ne servent jamais aux examens. La bonne réponse s'écrit en premier, l'affichage mélange.
import { ordre, quiz, taper, un, plusieurs } from '../../ingenieur/quiz-outils.mjs';

export default [
  quiz('entrainement-linux-ligne-de-commande', 'Linux, la ligne de commande sans danger', 'linux', [
    un('beginner', 'Vous reprenez un serveur et cherchez les réglages du service `postfix`. Où regarder en premier ?', [
      '`/etc/postfix`', '`/usr/lib/postfix`', '`/var/spool/postfix`', '`/run/postfix`',
    ], '`/etc` contient la configuration décidée par l’administrateur. `/usr/lib` appartient au paquet, `/var/spool` contient les messages en attente, et `/run` l’état du démarrage en cours.'),
    un('beginner', 'Pourquoi ne faut-il pas modifier directement un fichier d’unité dans `/usr/lib/systemd/system` ?', [
      'La prochaine mise à jour du paquet remplacera le fichier et vos réglages disparaîtront',
      'Ce dossier est en lecture seule, même pour l’administrateur de la machine',
      'systemd ne lit pas ce dossier : la modification n’aurait aucun effet',
      'Les fichiers de ce dossier sont effacés à chaque redémarrage de la machine',
    ], '`/usr` appartient aux paquets. La modification fonctionne, ce qui rend le piège discret, puis disparaît à la mise à jour suivante. Vos réglages vont dans `/etc`.'),
    un('beginner', 'Un fichier est en `rw-r--r--`, mais un service reçoit « Permission denied » en le lisant. Quelle est la cause la plus probable ?', [
      'Un des dossiers du chemin n’est pas traversable par ce service',
      'Le fichier devrait être exécutable pour pouvoir être lu',
      'Le service n’appartient pas au groupe propriétaire du fichier',
      'Le fichier est trop volumineux pour les droits du service',
    ], 'Le fichier est lisible par tous, donc le blocage est avant lui : il manque `x` sur un dossier du chemin. `namei -l` le montre. Le groupe ne joue pas ici, puisque la case « autres » permet la lecture.'),
    un('beginner', 'Alice n’a aucun droit d’écriture sur `rapport.txt`, mais elle peut écrire dans le dossier qui le contient. Peut-elle le supprimer ?', [
      'Oui, car supprimer un fichier modifie le dossier, pas le fichier',
      'Non, car il faut le droit d’écriture sur le fichier lui-même',
      'Non, seul le propriétaire du fichier peut le supprimer',
      'Oui, mais uniquement si le fichier est vide',
    ], 'Un dossier est une liste de noms : supprimer, c’est retirer un nom de la liste. Le droit qui compte est `w` sur le dossier (avec `x`). Seul un dossier protégé par le *sticky bit*, comme `/tmp`, réserve la suppression au propriétaire.'),
    un('beginner', 'Quels droits conviennent à une clé privée utilisée par une seule personne ?', [
      '`600`', '`644`', '`755`', '`660`',
    ], '`600` : lecture et écriture pour le propriétaire, rien pour les autres. `644` la rend lisible par tous, `660` par tout un groupe. SSH refuse d’ailleurs une clé trop ouverte.'),
    taper('beginner', 'Affichez les droits de **chaque dossier** du chemin `/srv/site/index.html`, en une seule commande.', [
      'namei -l /srv/site/index.html', 'sudo namei -l /srv/site/index.html',
    ], '`namei -l` découpe le chemin et affiche le propriétaire et les droits de chaque élément. Le dossier bloquant se voit immédiatement.'),
    un('beginner', 'Dans `ps aux`, un programme affiche 2 % de processeur, mais la machine est saturée depuis une minute. Que faire ?', [
      'Regarder `top` : `ps` montre une moyenne depuis le lancement du programme',
      'Écarter ce programme : `ps` montre la consommation à l’instant présent',
      'Relancer `ps aux` avec `sudo`, pour obtenir la valeur exacte',
      'Diviser la valeur par le nombre de cœurs de la machine',
    ], 'La colonne `%CPU` de `ps` est calculée sur toute la vie du processus. Un programme calme pendant des jours puis emballé y paraît innocent. `top` mesure sur les dernières secondes.'),
    ordre('beginner', 'Un programme ne répond plus. Remettez les actions dans l’ordre.', [
      'Vérifier que le PID désigne bien le programme visé',
      'Envoyer SIGTERM avec `kill`',
      'Attendre, puis vérifier s’il est parti',
      'Envoyer SIGKILL, seulement s’il est toujours là',
    ], 'SIGTERM laisse le programme fermer ses fichiers et retirer ses verrous. SIGKILL l’arrête sans nettoyage : c’est le dernier recours. La vérification du PID évite d’arrêter un innocent.'),
    un('beginner', 'Avant de modifier un site nginx sous Debian, un collègue copie `site.conf` en `site.conf.bak` dans `sites-enabled`. Quel est le problème ?', [
      'nginx charge tout ce dossier : la copie devient un second site actif',
      'La copie ne garde ni le propriétaire ni la date du fichier d’origine',
      'nginx refuse de démarrer si un fichier ne se termine pas par `.conf`',
      'La copie sera effacée à la prochaine mise à jour de nginx',
    ], 'Sous Debian, la configuration inclut `sites-enabled/*`, sans filtre d’extension. nginx signale seulement un avertissement `conflicting server name`. Une copie se range ailleurs, par exemple dans `/root`.'),
    plusieurs('beginner', 'Vous avez archivé `/etc/nginx`, modifié deux fichiers et créé `nouveau.conf`. Vous extrayez l’archive sur `/`. Que constatez-vous ? (deux réponses)', [
      'Les deux fichiers modifiés retrouvent leur contenu d’origine',
      '`nouveau.conf` est toujours présent',
      '`nouveau.conf` a été supprimé',
      'nginx utilise aussitôt la configuration restaurée',
    ], [0, 1], '`tar` remet les fichiers de l’archive, mais n’enlève pas ceux qu’il ne connaît pas. Et nginx garde en mémoire la configuration déjà lue : il faut la valider, puis recharger le service.'),
  ]),

  quiz('entrainement-linux-systemd', 'Linux, services et systemd', 'linux', [
    un('intermediate', 'Un service installé il y a trois mois a disparu après le redémarrage de la machine. `systemctl status` indique `inactive (dead)` et `disabled`. Que s’est-il passé ?', [
      'Il avait été démarré, mais jamais activé',
      'Il a planté au démarrage de la machine',
      'Il a été masqué par une mise à jour du système',
      'Sa configuration est invalide et bloque le lancement',
    ], '`start` agit maintenant, `enable` prépare le prochain démarrage. Un plantage afficherait `failed`, un masquage `masked`, et une configuration invalide un échec, pas `inactive`.'),
    taper('intermediate', 'Démarrez `nginx` et faites en sorte qu’il redémarre avec la machine, en une seule commande.', [
      'sudo systemctl enable --now nginx', 'systemctl enable --now nginx', 'sudo systemctl enable --now nginx.service', 'systemctl enable --now nginx.service', 'sudo systemctl --now enable nginx', 'systemctl --now enable nginx',
    ], '`--now` ajoute le démarrage immédiat à l’activation. Sans cette option, `enable` ne change rien à l’état présent.'),
    un('intermediate', 'La configuration de nginx contient une erreur. Quelle action coupe le site ?', [
      '`systemctl restart nginx`', '`systemctl reload nginx`', '`nginx -t`', '`systemctl status nginx`',
    ], '`restart` arrête nginx, puis échoue à le démarrer. `reload` échoue aussi, mais nginx continue avec l’ancienne configuration. Les deux autres commandes ne font que lire.'),
    un('intermediate', 'Le service `cups` est désactivé, mais il redémarre tout seul. Comment l’empêcher de démarrer, quelle que soit la demande ?', [
      '`systemctl mask --now cups`', '`systemctl disable --now cups`', '`systemctl stop cups`', '`systemctl reset-failed cups`',
    ], 'Un service désactivé peut encore être lancé par une autre unité ou par une *socket*. `mask` le rend impossible à démarrer, jusqu’à `unmask`.'),
    un('intermediate', '`journalctl -u api -p err` n’affiche rien, pourtant l’API vient de tomber. Quelle est l’explication la plus probable ?', [
      'L’API écrit ses erreurs à l’écran, et elles sont enregistrées en priorité `info`',
      'Le journal n’enregistre jamais les messages d’un service qui a échoué',
      'L’option `-p err` n’affiche que les messages du noyau',
      'Il faut redémarrer `systemd-journald` pour voir les messages récents',
    ], 'Sans priorité annoncée, tout ce qu’un programme écrit est classé en `info`, même le mot « ERREUR ». Refaites la recherche sans `-p`, autour de l’heure de l’échec.'),
    un('intermediate', 'La dernière ligne du journal est `Start request repeated too quickly`. Que faire ?', [
      'Remonter au premier échec, qui explique les suivants',
      'Augmenter `StartLimitBurst` pour autoriser plus d’essais',
      'Redémarrer la machine pour remettre le compteur à zéro',
      'Remplacer `Restart=on-failure` par `Restart=always`',
    ], 'Ce message constate que systemd a abandonné après plusieurs échecs. La cause est dans le premier échec. Autoriser plus d’essais répéterait seulement la panne.'),
    un('intermediate', 'Le journal indique `status=203/EXEC`. Que vérifier en premier ?', [
      'Le chemin du programme dans `ExecStart` et son droit d’exécution',
      'Le port d’écoute du programme, peut-être déjà occupé',
      'La mémoire disponible sur la machine au moment du lancement',
      'La présence de la ligne `WantedBy` dans la section `[Install]`',
    ], '`203/EXEC` signifie que systemd n’a pas réussi à exécuter le programme : chemin faux, fichier non exécutable, interpréteur introuvable. Le programme n’a donc jamais commencé, et n’a pas pu ouvrir de port.'),
    un('intermediate', 'Une unité contient `ExecStart=/opt/app/run > /var/log/app.log`. Pourquoi le fichier reste-t-il vide ?', [
      '`ExecStart` n’est pas interprété par un shell : `>` est transmis au programme comme un argument',
      'Le service n’a jamais le droit d’écrire dans `/var/log`',
      'systemd supprime les fichiers de sortie quand le service s’arrête',
      'La redirection ne fonctionne qu’après `systemctl daemon-reload`',
    ], 'Pas de shell, donc pas de `>`, `|`, `&&` ni `~`. La sortie du programme va déjà dans le journal : `journalctl -u app` la montre, sans redirection.'),
    un('intermediate', 'Avec `Restart=on-failure` et `RestartSec=5`, sans autre réglage, un service qui plante au lancement redémarre sans fin. Pourquoi systemd n’abandonne-t-il pas ?', [
      'La limite par défaut est de 5 démarrages en 10 secondes, jamais atteinte avec une pause de 5 secondes',
      '`on-failure` désactive toute limite sur le nombre de démarrages',
      'La limite ne s’applique qu’aux services lancés par `root`',
      'systemd ne compte que les échecs survenus pendant le démarrage de la machine',
    ], 'La limite compte les démarrages dans une fenêtre courte. Il faut l’élargir, par exemple `StartLimitIntervalSec=120` et `StartLimitBurst=5` : le service finit alors en `failed`, ce qu’une supervision peut voir.'),
    ordre('intermediate', 'Vous créez un service à partir d’un programme maison. Remettez les étapes dans l’ordre.', [
      'Créer un compte système sans privilèges',
      'Écrire l’unité dans `/etc/systemd/system`',
      'Vérifier l’unité avec `systemd-analyze verify`',
      'Lancer `systemctl enable --now`',
      'Redémarrer la machine et vérifier que le service est actif',
    ], 'L’unité cite le compte : il doit exister. La vérification précède la mise en route. Et seul un vrai redémarrage prouve que l’activation fonctionne.'),
  ]),

  quiz('entrainement-linux-reseau', 'Linux, diagnostiquer le réseau', 'linux', [
    ordre('intermediate', 'Un serveur ne joint plus Internet. Remettez les vérifications dans l’ordre.', [
      'L’interface a-t-elle un lien et une adresse ?',
      'Y a-t-il une route par défaut ?',
      'La passerelle répond-elle ?',
      'Une adresse publique répond-elle ?',
      'Un nom se résout-il ?',
    ], 'Du plus proche au plus lointain : chaque étape dépend de la précédente. On s’arrête à la première qui échoue.'),
    un('intermediate', '`ping 10.4.0.8` répond `Network is unreachable`. Qu’en déduisez-vous ?', [
      'Votre machine n’a aucune route vers cette adresse : rien n’est parti',
      'La machine distante est éteinte ou débranchée du réseau',
      'Un pare-feu a jeté le paquet sur le trajet',
      'Le serveur DNS ne connaît pas cette adresse',
    ], 'Le message vient de votre propre noyau. Une machine éteinte ou un pare-feu silencieux donneraient une absence de réponse. Le DNS n’intervient pas : vous avez utilisé une adresse.'),
    un('intermediate', 'La table contient `default via 192.168.1.1 dev eth0` et `172.16.0.0/12 dev tun0`. Par où passe un paquet pour `172.20.5.9` ?', [
      'Par `tun0`, car cette route est plus précise que la route par défaut',
      'Par `eth0`, car la route par défaut est toujours utilisée en premier',
      'Par les deux interfaces, à tour de rôle',
      'Nulle part, car `172.20.5.9` n’est dans aucun des deux réseaux',
    ], '`172.16.0.0/12` couvre de `172.16.0.0` à `172.31.255.255`, donc `172.20.5.9`. La route la plus précise gagne. `ip route get 172.20.5.9` le confirme.'),
    taper('intermediate', 'Demandez au noyau quel chemin il choisira **réellement** pour joindre `10.8.3.5`.', [
      'ip route get 10.8.3.5', 'ip r get 10.8.3.5', 'ip ro get 10.8.3.5', 'sudo ip route get 10.8.3.5',
    ], '`ip route get` applique toutes les règles et donne l’interface, la passerelle et l’adresse source. C’est plus sûr que de lire la table et de raisonner de tête.'),
    un('intermediate', 'Une interface affiche l’adresse `169.254.12.7`. Que s’est-il passé ?', [
      'Le serveur DHCP n’a pas répondu et la machine a pris une adresse de secours',
      'La machine a reçu une adresse publique de son fournisseur d’accès',
      'Le câble réseau est débranché depuis le démarrage',
      'Deux machines utilisent la même adresse sur le réseau',
    ], 'La plage `169.254.0.0/16` est réservée à l’adressage automatique local. Le lien existe, mais personne n’a attribué d’adresse : cherchez du côté du DHCP ou du VLAN.'),
    un('intermediate', '`dig intranet.exemple.fr` donne la bonne adresse, mais l’application se connecte à une ancienne. Que vérifier en premier ?', [
      '`/etc/hosts`, que l’application consulte et que `dig` ignore',
      'Le TTL de l’enregistrement sur le serveur du domaine',
      'La route par défaut de la machine, sans doute ancienne',
      'Le certificat TLS présenté par le nouveau serveur',
    ], '`dig` parle directement au résolveur. Les applications suivent `/etc/nsswitch.conf`, qui lit en général `/etc/hosts` d’abord. `getent ahosts` suit le même chemin que l’application et révèle l’écart.'),
    un('intermediate', 'Une requête DNS répond `NXDOMAIN`. Que faut-il comprendre ?', [
      'Le nom n’existe pas, et le système DNS l’a clairement répondu',
      'Le résolveur est éteint ou le port 53 est filtré',
      'Le nom existe, mais il n’a pas d’adresse IPv6',
      'La signature DNSSEC du domaine est invalide',
    ], '`NXDOMAIN` est une vraie réponse : faute de frappe ou enregistrement jamais créé. Un résolveur éteint ne répond rien, une absence d’IPv6 donne `NOERROR` sans adresse, et une signature invalide donne `SERVFAIL`.'),
    un('intermediate', 'Depuis un poste, `curl -v` affiche `Connection refused`. Sur le serveur, `ss -tlnp` montre `127.0.0.1:3000`. Quelle est la bonne correction, si l’accès distant est voulu ?', [
      'Changer l’adresse d’écoute du service, puis limiter les postes autorisés dans le pare-feu',
      'Désactiver le pare-feu du serveur, le temps de vérifier',
      'Ajouter une route vers `127.0.0.1` sur le poste client',
      'Redémarrer le service sans changer sa configuration',
    ], 'Le service n’écoute que pour la machine elle-même. Ouvrir le pare-feu ne change rien. Une fois l’écoute élargie, le pare-feu doit réserver l’accès à ceux qui en ont besoin.'),
    un('intermediate', 'Un client obtient `Connection timed out`. Sur le serveur, `tcpdump` ne montre **aucun** paquet venant de lui. Où chercher ?', [
      'Avant le serveur : route, pare-feu du réseau ou groupe de sécurité du cloud',
      'Dans la configuration du service, qui a mal interprété la demande',
      'Dans le pare-feu du serveur, qui a jeté le paquet à l’arrivée',
      'Dans le certificat du serveur, refusé par le client',
    ], '`tcpdump` voit les paquets **avant** le pare-feu de la machine. S’il ne voit rien, le paquet n’est pas arrivé. Le service et le certificat n’interviennent que plus tard.'),
    plusieurs('intermediate', 'Quelles actions risquent de couper votre propre session SSH ? (deux réponses)', [
      '`ip link set ens18 down` sur l’interface de votre session',
      '`ufw enable` sans avoir autorisé SSH',
      '`ip route get 1.1.1.1`',
      '`ss -tlnp`',
    ], [0, 1], 'Les deux premières modifient l’état du réseau. `ip route get` et `ss` ne font que lire. Avant de modifier à distance, prévoyez un accès de secours ou un retour automatique, comme `netplan try`.'),
  ]),

  quiz('entrainement-linux-stockage', 'Linux, disque plein et stockage', 'linux', [
    ordre('intermediate', '« No space left on device ». Remettez la recherche dans l’ordre.', [
      'Trouver le système de fichiers plein avec `df -h`',
      'Vérifier les inodes avec `df -i`',
      'Descendre dans les dossiers avec `du -x`',
      'Identifier le fichier et le programme qui l’écrit',
      'Nettoyer avec l’outil prévu pour cette donnée',
    ], 'Chercher un gros dossier avant de savoir **quel** système de fichiers est plein, ou s’il manque des inodes, fait perdre du temps. On ne nettoie qu’après avoir identifié.'),
    un('intermediate', 'Vous supprimez un journal de 30 Go avec `rm`, mais `df` ne change pas. Pourquoi ?', [
      'Un programme tient encore le fichier ouvert : la place sera rendue à sa fermeture',
      '`df` ne met ses valeurs à jour qu’au prochain démarrage de la machine',
      'Le fichier a été déplacé dans une corbeille du système',
      'Les 5 % réservés à `root` ont absorbé la place libérée',
    ], '`rm` retire le nom ; les données restent tant qu’un programme les utilise. `lsof +L1` le désigne. Il suffit de redémarrer ou de recharger ce programme.'),
    taper('intermediate', 'Trouvez les fichiers supprimés mais encore ouverts, en une commande.', [
      'sudo lsof +L1', 'lsof +L1',
    ], '`+L1` affiche les fichiers ouverts qui ont moins d’un lien, donc plus aucun nom. La sortie donne le programme, le PID et la taille retenue.'),
    un('intermediate', '`df -h` indique 60 % d’occupation, mais il est impossible de créer un fichier. `df -i` affiche 100 %. Que chercher ?', [
      'Un dossier contenant un très grand nombre de petits fichiers',
      'Le plus gros fichier du système de fichiers concerné',
      'Un disque défectueux, à remplacer rapidement',
      'Un fichier supprimé mais encore ouvert par un service',
    ], 'Chaque fichier consomme un inode, quelle que soit sa taille. `du --inodes -x` trouve le dossier : souvent un cache, des sessions ou une file de messages. Supprimer un seul gros fichier ne rendrait qu’un inode.'),
    un('intermediate', 'Un disque `ext4` de 40 Go contient 38 Go et affiche 0 octet disponible. Pourquoi ?', [
      'Une part, 5 % par défaut, est réservée à `root`',
      'Deux gigaoctets sont perdus à cause de secteurs défectueux',
      'Le système a créé un fichier d’échange caché',
      '`df` arrondit toujours l’espace disponible à zéro au-delà de 90 %',
    ], 'Cette réserve permet aux services du système et à l’administrateur d’agir encore quand le disque est plein. C’est une protection, pas une anomalie.'),
    un('intermediate', '`df` annonce 35 Go sur `/`, `sudo du -x /` seulement 12 Go, et `lsof +L1` ne montre rien. Quelle piste reste probable ?', [
      'Des fichiers cachés sous un point de montage',
      'Des journaux compressés, que `du` compte moins',
      'Une erreur de `du`, qui ignore les fichiers cachés',
      'Des fichiers très récents, que `du` ne voit pas encore',
    ], 'Des données écrites dans un dossier **avant** qu’un disque n’y soit monté restent sur `/`, invisibles. Un montage `--bind` de `/` dans un autre dossier permet de les voir. `du` compte bien les fichiers dont le nom commence par un point.'),
    un('intermediate', 'Un journal de 38 Go est encore utilisé par nginx, qui sert un site. Quelle action rend la place immédiatement, sans arrêter le site ?', [
      'Vider le fichier avec `truncate -s 0`, après avoir copié ce qui doit être gardé',
      'Supprimer le fichier avec `rm`, puis attendre quelques minutes',
      'Compresser le fichier sur place avec `gzip`',
      'Déplacer le fichier dans un autre dossier du même disque',
    ], '`rm` ne libère rien tant que nginx tient le fichier. `gzip` a besoin de place supplémentaire et laisse nginx écrire dans l’ancien fichier. Un déplacement sur le même disque ne libère rien.'),
    un('intermediate', 'Un forum conseille `docker system prune -a --volumes` pour gagner de la place sur un serveur de production. Quel est le danger principal ?', [
      'La commande peut supprimer des volumes, donc des données',
      'La commande redémarre tous les conteneurs en cours',
      'La commande désinstalle Docker et ses réglages',
      'La commande ne libère de la place qu’au prochain démarrage',
    ], 'Les volumes inutilisés au moment de la commande peuvent contenir les données d’un conteneur simplement arrêté ou recréé. Commencez par `docker system df`, puis `docker image prune`.'),
    un('intermediate', 'Quelle commande `find` est dangereuse ?', [
      '`find /srv/exports -delete -name "*.csv" -mtime +30`',
      '`find /srv/exports -name "*.csv" -mtime +30 -print`',
      '`find /srv/exports -name "*.csv" -mtime +30 -delete`',
      '`find /srv/exports -name "*.csv" -mtime +30 -ls`',
    ], '`find` lit de gauche à droite : placé avant les filtres, `-delete` s’applique à tout le dossier. Affichez d’abord avec `-print`, puis remplacez ce seul mot.'),
    plusieurs('intermediate', 'Le disque est nettoyé et le site fonctionne. Que faut-il encore faire pour éviter la récidive ? (deux réponses)', [
      'Remettre une rotation des journaux et la vérifier avec `logrotate -d`',
      'Poser une alerte avant que le disque ne soit plein',
      'Programmer un redémarrage du serveur chaque nuit',
      'Donner à tous les administrateurs le droit d’effacer les journaux',
    ], [0, 1], 'La rotation traite la cause, l’alerte évite d’apprendre la panne par les clients. Un redémarrage quotidien ne vide pas un journal, et des droits plus larges ajoutent un risque.'),
  ]),
];
