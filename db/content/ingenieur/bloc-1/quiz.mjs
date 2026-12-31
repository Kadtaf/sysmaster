// Quiz du bloc 1, réservés à l'entraînement : leurs questions ne servent jamais aux examens.
import { ordre, quiz, taper, un, plusieurs } from '../quiz-outils.mjs';

export default [
  quiz('ing-quiz-noyau-processus', 'Noyau et processus', 'linux', [
    un('advanced', 'Un serveur de 8 cœurs affiche une charge de 24 et un processeur libre à 90 %. Quelle explication est la plus probable ?', [
      'Des tâches bloquées en état D, en attente du stockage ou d’un partage réseau',
      'Vingt-quatre calculs intensifs qui se partagent les huit cœurs disponibles',
      'Des processus zombies que leur parent n’a pas encore récupérés',
      'Une fuite mémoire qui oblige le noyau à compter les pages dans la charge',
    ], 'Sous Linux, la charge compte les tâches en R **et** en D. Avec un processeur libre, il ne reste que les tâches en D. Des calculs intensifs occuperaient le processeur ; un zombie n’est pas compté ; la mémoire n’entre pas dans ce calcul.'),
    un('advanced', 'Dans `free`, quelle colonne répond à « combien de mémoire un nouveau programme peut-il prendre ? »', [
      'available', 'free', 'buff/cache', 'total moins used',
    ], '`available` estime ce que le noyau peut fournir, cache récupérable compris. `free` ignore ce cache et paraît toujours alarmant ; `buff/cache` compte aussi des parts non récupérables ; la soustraction ne tient compte ni de l’un ni de l’autre.'),
    un('advanced', 'Le journal du noyau contient `oom-kill:constraint=CONSTRAINT_MEMCG`. Qu’en déduisez-vous ?', [
      'Un groupe de processus a atteint sa propre limite ; la machine n’était pas forcément à court de mémoire',
      'La machine entière manquait de mémoire et le noyau a choisi le plus gros processus',
      'Le swap était plein, ce qui a empêché le noyau de déplacer des pages',
      'Un processus a demandé plus de mémoire que ne l’autorise la surréservation',
    ], '`CONSTRAINT_MEMCG` désigne la limite d’un cgroup : `MemoryMax` ou limite d’un conteneur. Un manque global s’écrit `CONSTRAINT_NONE`. Un refus de surréservation renvoie une erreur au programme, sans OOM kill.'),
    un('advanced', '`df -h` indique 40 % libres, mais toute création de fichier échoue avec « No space left on device ». Que vérifier en premier ?', [
      'Les inodes, avec `df -i`',
      'Les droits du répertoire, avec `ls -ld`',
      'Les fichiers supprimés mais ouverts, avec `lsof +L1`',
      'La table des partitions, avec `fdisk -l`',
    ], 'Sans inode libre, aucun fichier ne peut être créé, même avec de la place. Un problème de droits dirait « Permission denied ». Des fichiers supprimés mais ouverts rempliraient `df -h`, ce qui n’est pas le cas ici.'),
    plusieurs('advanced', 'Qu’est-ce qui distingue un conteneur d’une machine virtuelle ? (deux réponses)', [
      'Ses processus sont visibles dans la liste des processus de l’hôte',
      'Il partage le noyau de l’hôte',
      'Il possède son propre noyau, démarré par un chargeur minimal',
      'Il ne peut jamais être limité en mémoire',
    ], [0, 1], 'Un conteneur est un ensemble de processus ordinaires de l’hôte, isolés par des espaces de noms et limités par des cgroups : même noyau. Un noyau séparé est la définition d’une machine virtuelle, et la limite mémoire existe (`memory.max`).'),
    un('expert', 'Une API limitée à un cœur a une utilisation moyenne de 45 %, mais des à-coups de latence de 100 ms. Quel fichier consulter ?', [
      '`cpu.stat`, champ `nr_throttled`', '`memory.events`, champ `oom_kill`', '`/proc/loadavg`, première valeur', '`cpu.weight`, valeur du groupe',
    ], 'Un programme à plusieurs threads peut épuiser son quota en quelques millisecondes, puis attendre la période suivante. La moyenne reste basse ; `nr_throttled` compte ces blocages. Le poids, lui, n’impose jamais d’attente quand le processeur est libre.'),
    un('advanced', 'Après le remplacement d’un contrôleur de disque, le serveur s’arrête sur `VFS: Unable to mount root fs`. Quelle est la cause la plus probable ?', [
      'L’initramfs ne contient pas le pilote du nouveau contrôleur',
      'Une ligne de `/etc/fstab` vise un disque débranché',
      'Le service réseau n’a pas démarré avant le montage',
      'Le micrologiciel n’a pas trouvé la partition EFI',
    ], 'Le noyau a démarré, mais n’atteint pas la racine : c’est le rôle de l’initramfs, à régénérer. Une erreur de `fstab` mène au mode urgence, bien plus tard. Sans partition EFI, le noyau ne serait pas chargé.'),
    un('advanced', 'Un fichier de 20 Go a été supprimé par erreur, mais le service qui l’écrit tourne toujours. Que faire en premier ?', [
      'Laisser tourner le service et copier `/proc/<pid>/fd/<n>`',
      'Arrêter le service pour éviter toute nouvelle écriture',
      'Redémarrer la machine sur un système de secours',
      'Lancer `fsck` sur le système de fichiers monté',
    ], 'Tant qu’un descripteur est ouvert, les données existent. Arrêter le service ou la machine le ferme, et les blocs sont rendus. `fsck` sur un système monté peut l’endommager.'),
    ordre('advanced', 'Remettez dans l’ordre les étapes du démarrage.', [
      'Le micrologiciel UEFI trouve la partition EFI', 'GRUB charge le noyau et l’initramfs', 'Le noyau initialise la mémoire et ses pilotes intégrés',
      'L’initramfs monte la racine', 'systemd monte `/etc/fstab` et lance les services',
    ], 'Chaque maillon trouve et lance le suivant. Le dernier qui s’est exprimé indique où chercher.'),
    taper('advanced', 'Écrivez la commande qui affiche le journal du **démarrage précédent**.', ['journalctl -b -1', 'journalctl --boot=-1', 'journalctl -b -1 -e'],
      '`-b` seul désigne le démarrage actuel, `-b -1` le précédent. Il faut un journal persistant : le répertoire `/var/log/journal` doit exister.'),
  ]),

  quiz('ing-quiz-systemd-avance', 'systemd avancé', 'linux', [
    un('advanced', 'Une unité contient `Requires=postgresql.service`, sans `After=`. Que se passe-t-il au démarrage ?', [
      'Les deux services démarrent en parallèle', 'PostgreSQL démarre d’abord, puis le service', 'Le service attend que PostgreSQL accepte des connexions', 'systemd refuse l’unité, car l’ordre manque',
    ], '`Requires=` exprime une dépendance, pas un ordre. Il faut ajouter `After=`. Et même alors, « actif » ne garantit pas « prêt à répondre ».'),
    un('advanced', 'Votre surcharge `10-memoire.conf` semble ignorée ; `50-securite.conf` fixe la même directive. Pourquoi ?', [
      'Les surcharges s’appliquent par ordre alphabétique et la dernière gagne', 'La première surcharge lue gagne, comme dans `sshd_config`', 'Les surcharges d’un même répertoire s’annulent entre elles', 'systemd ne lit qu’une seule surcharge par unité',
    ], '`50-` est lue après `10-` et l’emporte. C’est l’inverse d’OpenSSH, qui garde la première valeur : une confusion classique. Nommez votre fichier `90-…`.'),
    plusieurs('advanced', 'Pour remplacer `ExecStart` dans une surcharge, que faut-il écrire ? (deux lignes)', [
      '`ExecStart=` vide', '`ExecStart=/chemin/complet/du/programme`', '`ExecStartReplace=yes`', '`Type=oneshot`',
    ], [0, 1], 'Les directives de liste s’ajoutent. La ligne vide efface la liste, la suivante pose la nouvelle commande. Sans la première, systemd refuse deux `ExecStart` pour un service ordinaire. `ExecStartReplace` n’existe pas.'),
    un('advanced', 'Deux services se partagent un serveur ; l’un est un traitement de fond. Quel réglage lui laisse tout le processeur quand la machine est libre ?', [
      '`CPUWeight=20`', '`CPUQuota=20%`', '`TasksMax=20`', '`MemoryHigh=20%`',
    ], 'Un poids n’agit qu’en cas de concurrence. Un quota plafonne même sur une machine inactive. `TasksMax` limite le nombre de tâches, `MemoryHigh` la mémoire.'),
    un('advanced', 'Vous modifiez `/etc/security/limits.conf` pour un service systemd, sans effet. Pourquoi ?', [
      'Ce fichier est appliqué par PAM aux sessions, pas aux services', 'Il faut redémarrer la machine pour relire ce fichier', 'La valeur doit être écrite en hexadécimal', 'Seul root est concerné par ce fichier',
    ], 'Les services ne passent pas par PAM (sauf `PAMName=`). La limite se fixe avec `LimitNOFILE=` dans l’unité, et se vérifie dans `/proc/<pid>/limits`.'),
    un('advanced', 'Quelle surveillance détecte à coup sûr une sauvegarde qui ne s’exécute **plus du tout** ?', [
      'Un contrôle externe de l’âge du dernier succès', '`OnFailure=` dans l’unité de sauvegarde', '`Restart=on-failure` dans l’unité de sauvegarde', 'La lecture du courrier local de root',
    ], 'Si le timer est désactivé ou la machine éteinte, rien n’échoue : aucune des autres solutions ne se déclenche. Seule l’absence de succès, vue de l’extérieur, le révèle.'),
    un('advanced', 'Après `ProtectSystem=strict`, un service échoue avec « Read-only file system » sur `/opt/api/cache`. Quelle est la meilleure correction ?', [
      'Déclarer `CacheDirectory=api` et y configurer le cache', 'Retirer `ProtectSystem` de l’unité', 'Exécuter le service en root', 'Donner les droits 777 à `/opt/api/cache`',
    ], 'La protection a révélé un programme qui écrit à côté de son code. On lui donne un répertoire prévu pour cela. Ni root ni les droits 777 n’y changent rien : la vue du système est montée en lecture seule.'),
    un('expert', 'À quoi sert `StartLimitBurst` associé à `Restart=on-failure` ?', [
      'À abandonner après plusieurs échecs rapprochés, pour rendre la panne visible', 'À démarrer plusieurs exemplaires du service en parallèle', 'À augmenter le délai entre deux relances', 'À limiter le processeur pendant le démarrage',
    ], 'Sans limite, un service cassé se relance sans fin et la panne reste discrète. Une fois la limite atteinte, l’unité est en échec : la supervision le voit. Le délai entre relances se règle avec `RestartSec`.'),
    ordre('advanced', 'Vous écrivez une surcharge à la main. Remettez les étapes dans l’ordre.', [
      'Lire l’unité effective avec `systemctl cat`', 'Écrire le fichier dans `/etc/systemd/system/nom.service.d/`', 'Lancer `systemctl daemon-reload`', 'Redémarrer le service', 'Vérifier la valeur avec `systemctl show`',
    ], 'Sans `daemon-reload`, systemd garde l’ancienne définition. Sans la vérification finale, vous supposez.'),
    taper('advanced', 'Écrivez la commande qui liste tous les timers, y compris inactifs.', ['systemctl list-timers --all', 'systemctl list-timers -a', 'systemctl --all list-timers'],
      'Elle montre la prochaine et la dernière exécution. Sans `--all`, un timer désactivé n’apparaît pas : c’est justement celui que vous cherchez.'),
  ]),

  quiz('ing-quiz-performances', 'Performances Linux', 'linux', [
    un('advanced', 'Un volume traite 2 000 opérations par seconde avec une latence moyenne de 5 ms. Combien d’opérations sont en cours, en moyenne ?', [
      '10', '4', '400', '2 005',
    ], 'Loi de Little : 2 000 × 0,005 = 10. Elle permet aussi de vérifier que `aqu-sz` et `await` sont cohérents.'),
    un('advanced', 'Un SSD affiche `%util` à 100 %, `r_await` à 0,3 ms et `aqu-sz` à 6. Que concluez-vous ?', [
      'Le disque est occupé, mais répond bien : ce n’est pas un goulot', 'Le disque est saturé, il faut le remplacer', 'Le système de fichiers est plein à 100 %', 'La mesure est fausse, `%util` ne peut pas atteindre 100',
    ], '`%util` indique qu’au moins une opération était en cours. Un SSD en traite beaucoup en parallèle : c’est la latence qui compte, et elle est excellente.'),
    un('advanced', 'Sur 16 cœurs, l’utilisation globale est de 6 %, et un traitement est lent. Quel outil vérifie l’hypothèse la plus probable ?', [
      '`mpstat -P ALL 1`', '`uptime`', '`free -m`', '`df -i`',
    ], '6 % de 16 cœurs, c’est un cœur entier : un programme à un seul thread. `mpstat -P ALL` montre ce cœur à 100 %. `uptime` donnerait 1, sans dire pourquoi.'),
    un('advanced', 'Dix serveurs ont chacun un p99 de latence. Comment obtenir le p99 de l’ensemble ?', [
      'En agrégeant les histogrammes, puis en calculant le percentile', 'En faisant la moyenne des dix p99', 'En prenant la médiane des dix p99', 'En pondérant chaque p99 par le nombre de cœurs',
    ], 'Un percentile n’est ni additif ni moyennable. Un serveur lent qui reçoit peu de trafic fausserait la moyenne. Il faut les distributions.'),
    un('advanced', 'Des requêtes internes prennent parfois exactement 5 secondes de plus. Que cherchez-vous ?', [
      'Une temporisation, par exemple un serveur DNS qui ne répond pas', 'Un disque saturé, dont la file d’attente s’allonge', 'Un manque de mémoire, avec échange vers le swap', 'Une fuite de descripteurs dans l’application',
    ], 'Une ressource saturée produit des délais variables. Une valeur ronde et constante est un délai d’attente programmé ; 5 secondes est celui du résolveur par défaut.'),
    un('advanced', 'Beaucoup de connexions restent en `CLOSE-WAIT`. Où est le problème ?', [
      'Dans l’application locale, qui ne ferme pas ses connexions', 'Dans le pare-feu, qui bloque les paquets de fermeture', 'Dans le client distant, qui a planté', 'Dans le noyau, dont le délai de 60 secondes est trop long',
    ], '`CLOSE-WAIT` signifie que l’autre côté a fermé et que le noyau attend que le programme local appelle `close()`. Le délai de 60 secondes concerne `TIME-WAIT`.'),
    un('advanced', 'Deux serveurs identiques se partagent la charge, chacun à 60 %. Quel est le vrai problème ?', [
      'Si l’un tombe, l’autre devrait assurer 120 %', 'La charge est mal répartie entre les deux', 'Aucun, il reste 40 % de marge sur chacun', 'La latence est déjà multipliée par dix',
    ], 'La capacité se juge avec un nœud en moins. À deux nœuds, il faut rester sous 50 % de la limite acceptable. À 60 %, la latence augmente, mais pas d’un facteur dix.'),
    un('expert', '`top` montre 60 % de temps système, sans processus responsable. Quel outil ?', [
      '`execsnoop`, qui montre chaque processus lancé', '`strace -p 1`, qui suit le processus systemd', '`free -m`, qui montre la mémoire disponible', '`lsof +L1`, qui montre les fichiers supprimés',
    ], 'Des processus qui vivent quelques millisecondes échappent aux outils par échantillonnage. `execsnoop` trace chaque lancement. Suivre le PID 1 avec strace est risqué et ne répond pas à la question.'),
    plusieurs('advanced', 'Quels signes indiquent un **vrai** manque de mémoire ? (deux réponses)', [
      '`si` et `so` durablement non nuls dans `vmstat`', '`full` élevé dans `/proc/pressure/memory`', 'La colonne `free` proche de zéro', 'Du swap occupé, mais sans mouvement',
    ], [0, 1], 'Le mouvement vers et depuis le swap, et la pression mesurée par PSI, montrent des tâches ralenties. Une colonne `free` basse est normale (cache), et du swap immobile ne coûte rien.'),
    un('expert', 'Pourquoi un test de charge en modèle fermé (chaque client attend sa réponse) peut-il rassurer à tort ?', [
      'Quand le serveur ralentit, les clients envoient moins de requêtes', 'Il ne peut simuler qu’un seul client à la fois', 'Il envoie toujours plus de requêtes que de vrais visiteurs', 'Il ne mesure que le débit, jamais la latence',
    ], 'La charge baisse juste au moment où le système souffre, et les pires attentes ne sont pas mesurées : c’est l’omission coordonnée. De vrais visiteurs continuent d’arriver.'),
  ]),

  quiz('ing-quiz-stockage-avance', 'Stockage Linux avancé', 'linux', [
    un('advanced', 'Après `lvextend -L +20G`, `df` affiche toujours l’ancienne taille. Que manque-t-il ?', [
      'L’agrandissement du système de fichiers', 'Le redémarrage du serveur', 'Un `pvresize` sur le disque', 'Un nouveau montage avec `mount -a`',
    ], 'Deux couches : le volume, puis le système de fichiers. `resize2fs`, `xfs_growfs`, ou l’option `-r` de `lvextend`. Tout se fait en service.'),
    un('advanced', 'Vous devez réduire un volume XFS de 500 à 200 Go. Comment procéder ?', [
      'Sauvegarder, recréer un volume plus petit, restaurer', 'Démonter, puis `xfs_growfs` avec une taille inférieure', 'Lancer `lvreduce -r`, qui gère XFS', 'Convertir en ext4, réduire, puis revenir en XFS',
    ], 'XFS ne se réduit pas. `lvreduce` seul détruirait la fin du système de fichiers. Conclusion pratique : commencer petit.'),
    un('advanced', 'Pourquoi un instantané LVM n’est-il pas une sauvegarde ?', [
      'Il dépend des mêmes disques que l’original', 'Il ne contient que les noms des fichiers', 'Il s’efface à chaque redémarrage', 'Il ne peut pas être monté en lecture',
    ], 'Une panne du disque, un vol ou un rançongiciel emporte l’original et l’instantané. Il se monte très bien, et il est conservé au redémarrage.'),
    un('advanced', 'Un instantané classique de 5 Go est plein à 100 %. Que se passe-t-il ?', [
      'Il devient invalide ; le volume d’origine n’est pas touché', 'Le volume d’origine passe en lecture seule', 'LVM l’agrandit toujours automatiquement', 'Les écritures les plus anciennes sont fusionnées',
    ], 'L’image est perdue, pas les données d’origine. L’agrandissement automatique existe (`snapshot_autoextend_threshold`), mais il est désactivé par défaut.'),
    un('advanced', 'Contre quoi le chiffrement LUKS protège-t-il ?', [
      'La lecture d’un disque volé ou mis au rebut', 'Un rançongiciel actif sur le serveur', 'La lecture des fichiers par un autre compte connecté', 'La corruption due à une coupure de courant',
    ], 'Une fois le volume ouvert, les données sont lisibles par les programmes autorisés : LUKS protège un disque **éteint**.'),
    plusieurs('expert', 'Pour un serveur chiffré avec LUKS, quelles précautions sont indispensables ? (deux réponses)', [
      'Sauvegarder l’en-tête, protégé, hors de la machine', 'Avoir au moins deux accès, testés régulièrement', 'Conserver la phrase dans un fichier du même disque', 'Rechiffrer tout le disque chaque mois',
    ], [0, 1], 'Un en-tête détruit ou une phrase perdue rendent les données illisibles, sans recours. Une phrase posée sur le même disque annule la protection ; un rechiffrement mensuel n’apporte rien.'),
    un('advanced', 'Quel identifiant utiliser dans `/etc/fstab` ?', [
      'L’UUID du système de fichiers', 'Le nom `/dev/sdb1`', 'Le numéro de série du disque', 'Le numéro d’inode de la racine',
    ], '`/dev/sdX` dépend de l’ordre de détection et peut changer. L’UUID appartient au système de fichiers (une étiquette unique convient aussi).'),
    un('expert', 'Une base a ses données et ses journaux de transactions sur deux volumes, photographiés à dix secondes d’écart. Peut-on restaurer ?', [
      'Non de façon fiable : l’ensemble ne correspond à aucun instant réel', 'Oui, la base rejoue toujours ce qui manque', 'Oui, si les deux volumes ont la même taille', 'Oui, à condition de lancer `fsck` sur les deux',
    ], 'La reprise après panne suppose une image **atomique** de tous les volumes. Sinon, il faut l’outil de sauvegarde de la base.'),
    ordre('advanced', 'Remplacer un disque LVM sans arrêter le service : remettez dans l’ordre.', [
      '`pvcreate` sur le nouveau disque', '`vgextend` pour l’ajouter au groupe', '`pvmove` de l’ancien vers le nouveau', '`vgreduce` pour sortir l’ancien', '`pvremove` sur l’ancien',
    ], 'On ajoute avant de retirer. `vgreduce` refuse un disque encore utilisé.'),
    taper('advanced', 'Écrivez la commande qui agrandit de 10 Gio le volume `/dev/vg_data/lv_srv` **et** son système de fichiers.', [
      'lvextend -r -L +10G /dev/vg_data/lv_srv', 'lvextend -L +10G -r /dev/vg_data/lv_srv', 'lvextend -rL +10G /dev/vg_data/lv_srv', 'lvextend --resizefs -L +10G /dev/vg_data/lv_srv', 'lvextend --resizefs --size +10G /dev/vg_data/lv_srv',
    ], 'Le `+` est essentiel : sans lui, `-L 10G` demande une taille **totale** de 10 Gio. `-r` appelle `resize2fs` ou `xfs_growfs`.'),
  ]),

  quiz('ing-quiz-durcissement', 'Durcissement Linux', 'linux', [
    un('advanced', '`sshd_config` contient `PasswordAuthentication no`, mais les mots de passe passent encore. Quelle vérification s’impose ?', [
      '`sshd -T`, qui affiche la configuration effective', '`sshd -t`, qui contrôle la syntaxe', '`systemctl status ssh`, qui montre l’état', '`cat /etc/ssh/ssh_config`, côté client',
    ], 'Un fichier inclus, lu plus tôt, peut l’emporter : OpenSSH garde la première valeur. `sshd -t` ne vérifie que la syntaxe.'),
    un('advanced', 'Quel est le risque de la règle `karim ALL=(root) /usr/bin/vim /etc/api.yml` ?', [
      'Vim peut lancer un shell, donc Karim devient root', 'Karim ne pourra pas enregistrer le fichier', 'Le fichier changera de propriétaire à chaque édition', 'Aucun, le chemin du fichier est fixé',
    ], '`:!bash` suffit. `sudoedit /etc/api.yml` fait tourner l’éditeur avec les droits de Karim.'),
    un('advanced', 'Sur Rocky, nginx renvoie 403 sur des fichiers déplacés avec `mv`, aux droits corrects. Quelle est la correction durable ?', [
      '`semanage fcontext`, puis `restorecon`', '`chcon` sur les fichiers concernés', '`setenforce 0` puis redémarrage de nginx', '`chmod -R 777` sur le répertoire',
    ], '`mv` conserve l’étiquette d’origine. `semanage` enregistre la bonne dans la politique, `restorecon` l’applique. `chcon` serait annulé au prochain réétiquetage.'),
    un('advanced', 'Un port publié par Docker est joignable d’Internet, alors que `ufw` le refuse. Pourquoi ?', [
      'Docker insère ses propres règles, que `ufw` ne contrôle pas', '`ufw` ne gère que le trafic UDP', 'Les conteneurs ignorent les règles du noyau', '`ufw` doit être redémarré après chaque conteneur',
    ], 'Le trafic redirigé passe par `forward`, pas par `input`. Publiez sur `127.0.0.1`, ou filtrez dans `DOCKER-USER`.'),
    un('advanced', 'Pourquoi filtrer les connexions **sortantes** d’un serveur de base de données ?', [
      'Pour gêner un intrus : téléchargement d’outils, fuite de données', 'Pour accélérer les requêtes des applications', 'Pour empêcher les connexions entrantes non sollicitées', 'Pour respecter une obligation du protocole TCP',
    ], 'Une base n’a pas à joindre Internet. Bloquer les sorties limite ce qu’un attaquant peut faire **après** être entré.'),
    un('advanced', 'Une faille notée 9,8 touche un module que vous ne chargez pas ; une autre, 7,5, est exploitée activement sur votre portail public. Par laquelle commencer ?', [
      'La 7,5, car elle est exposée et exploitée', 'La 9,8, car son score est plus élevé', 'Les deux au prochain cycle mensuel', 'Aucune, il faut attendre la version suivante',
    ], 'Le score CVSS mesure la gravité théorique, pas votre risque. L’exposition et l’exploitation réelle (catalogue KEV, EPSS) décident de l’urgence.'),
    un('expert', 'Dans un événement auditd, `auid=1002` et `uid=0`. Que signifie cette combinaison ?', [
      'Le compte 1002 s’est connecté, puis a agi en root', 'Root a pris l’identité du compte 1002', 'Deux personnes étaient connectées en même temps', 'L’événement vient d’un service sans session',
    ], '`auid` est fixé à la connexion et survit à `sudo`. Un service sans session aurait un `auid` non défini (`unset`, 4294967295).'),
    un('advanced', 'Vous durcissez SSH à distance. Quelle précaution protège le mieux d’un enfermement dehors ?', [
      'Un retour arrière programmé, annulé après test d’une seconde session', 'Un redémarrage du serveur juste après la modification', 'Une copie du fichier dans `/tmp`', 'Un changement du port d’écoute avant le reste',
    ], 'Si la nouvelle session échoue, la configuration précédente revient seule. Une copie sans accès ne sert à rien, et un redémarrage ferme votre dernière session.'),
    plusieurs('advanced', 'Quels éléments rendent un serveur de sauvegarde résistant à un rançongiciel ? (deux réponses)', [
      'Il va chercher les données : les serveurs n’ont aucun droit sur lui', 'Une copie est non modifiable pendant une durée fixée', 'Il est membre du même annuaire que les autres serveurs', 'Ses disques sont chiffrés avec LUKS',
    ], [0, 1], 'L’attaquant cherche à détruire les sauvegardes avec les droits volés ailleurs. L’appartenance au même annuaire les lui offre ; LUKS ne protège pas un serveur allumé.'),
    un('advanced', 'Un audit OpenSCAP signale une règle inapplicable chez vous. Quelle est la bonne suite ?', [
      'Écrire l’écart : raison, compensation, responsable, date de révision', 'Retirer la règle du profil pour obtenir 100 %', 'L’appliquer quand même, le référentiel prime', 'L’ignorer, les faux positifs sont fréquents',
    ], 'Un écart assumé et compensé se défend. Un score obtenu en retirant la règle trompe tout le monde, y compris vous dans un an.'),
  ]),
];
