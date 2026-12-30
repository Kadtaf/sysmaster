=== cours ing-linux-noyau-processus
titre: Linux en profondeur : du démarrage aux processus
resume: Expliquer ce qui se passe entre l’allumage et votre invite de commande, puis comment le noyau partage processeur, mémoire et fichiers. C’est la base de tout diagnostic sérieux.
niveau: advanced
plateforme: linux

=== module Préparer et démarrer
=== lecon laboratoire-personnel | Monter son laboratoire d’ingénieur | interactive | atelier=60 | linux.shell
- Installer une machine virtuelle Linux que l’on peut casser sans conséquence
- Revenir à un état sain en moins d’une minute grâce aux instantanés
- Tenir un journal d’expériences utilisable par quelqu’un d’autre
---
## Pourquoi

Un administrateur applique une procédure. Un ingénieur doit **prévoir** ce qu'un système fera dans une situation que la procédure ne couvre pas. Cela ne s'apprend qu'en provoquant des pannes et en vérifiant ses hypothèses. Il vous faut donc une machine à vous, sans aucune donnée utile, que vous pouvez détruire.

Les labs de SysMaster entraînent au raisonnement sur une machine simulée. Votre laboratoire sert à tout le reste : ce que l'on ne comprend vraiment qu'en le voyant sur un vrai noyau.

## Comment

### Ce qu'il faut

| Ressource | Minimum | Confortable |
|---|---|---|
| Processeur | 2 cœurs virtuels | 4 |
| Mémoire | 2 Go | 4 Go |
| Disque système | 20 Go | 40 Go |
| Disques supplémentaires | 2 × 5 Go | 3 × 10 Go |

Un hyperviseur gratuit suffit : VirtualBox (Windows, Linux, macOS), Hyper-V (Windows Pro) ou KVM avec virt-manager (Linux). Installez **Debian stable** ou **Ubuntu Server LTS**. Prévoyez plus tard une seconde machine **Rocky Linux** : SELinux, `dnf` et XFS par défaut font partie du métier.

### Les outils de la formation

```bash
sudo apt update
sudo apt install -y sysstat iotop-c strace linux-perf bpftrace fio stress-ng \
     lvm2 xfsprogs cryptsetup nftables auditd apparmor-utils curl jq tmux
```

Sur Ubuntu, `linux-perf` s'appelle `linux-tools-generic`. Sur Rocky, remplacez `apt` par `dnf` : la plupart des paquets portent le même nom, `perf` remplaçant `linux-perf`.

### L'instantané de référence

1. Terminez l'installation, mettez à jour, installez les outils.
2. Éteignez la machine et créez un instantané nommé `propre`.
3. Avant chaque atelier, vérifiez que vous savez y revenir.

Un instantané d'hyperviseur n'est **pas une sauvegarde** : il dépend du disque d'origine. Pour un laboratoire, c'est exactement ce qu'il faut.

### Le journal d'expériences

Pour chaque atelier, notez cinq lignes :

```
Date et machine  :
Hypothèse        : je pense que … parce que …
Commande / geste :
Observation      : (sortie réelle, pas un souvenir)
Conclusion       : hypothèse confirmée / infirmée, et ce que j'en retiens
```

Ce format paraît scolaire. C'est pourtant celui d'un bon compte rendu d'incident, et votre projet final sera évalué sur cette capacité à relier une décision à une observation.

## Risques

- **Se tromper de fenêtre.** Donnez à la machine un nom impossible à confondre (`labo01`) et une invite d'une autre couleur. La plupart des accidents viennent d'une commande juste, tapée au mauvais endroit.
- **Exposer le laboratoire.** Gardez le réseau en NAT ou en réseau privé hôte. Une machine volontairement affaiblie ne doit pas être joignable depuis Internet.
- **Utiliser de vraies données.** Jamais, même « juste pour tester ».

## Atelier

1. Créez la machine avec deux disques supplémentaires de 5 Go, non formatés.
2. Installez les outils, prenez l'instantané `propre`.
3. En root, supprimez volontairement un fichier du système : `rm /usr/bin/ls`. Constatez.
4. Réparez d'abord **sans** l'instantané : quel paquet fournit `ls` ? Comment le réinstaller ?
5. Revenez à l'instantané et chronométrez.

### Corrigé

`dpkg -S /usr/bin/ls` répond `coreutils` (ou `dpkg -S /bin/ls` sur un système plus ancien, où `/bin` n'est pas encore fusionné avec `/usr/bin`). La base de paquets connaît le fichier même s'il a disparu. `apt install --reinstall coreutils` le restaure. Sur Rocky : `rpm -qf /usr/bin/ls` puis `dnf reinstall coreutils`.

L'intérêt n'est pas `ls`. C'est de constater qu'un système sait décrire ce qu'il **devrait** contenir : `dpkg --verify` et `rpm -Va` comparent tous les fichiers à leur paquet. Vous vous en servirez pour enquêter sur une machine suspecte.

## À retenir

- Un laboratoire que l'on n'ose pas casser ne sert à rien.
- Une expérience sans hypothèse écrite est une manipulation, pas un apprentissage.
- Nommez vos machines pour qu'une erreur de fenêtre soit improbable.

=== lecon demarrage-complet | De l’allumage à l’invite : la chaîne de démarrage | reading | atelier=45 | linux.kernel, linux.systemd
- Nommer les cinq étapes du démarrage et ce que chacune exige de la précédente
- Associer un symptôme à l’étape en panne
- Reprendre la main sur une machine qui ne démarre plus
---
## Pourquoi

« Le serveur ne redémarre pas » est l'un des incidents les plus stressants : plus de SSH, plus de journaux distants, une simple console. Pourtant, le démarrage est une **chaîne** : chaque maillon ne fait que trouver et lancer le suivant. Savoir lequel a parlé en dernier donne presque toujours la cause.

## Comment ça marche

| Étape | Rôle | Trouve la suite grâce à |
|---|---|---|
| 1. Micrologiciel (UEFI) | initialise le matériel | ses entrées de démarrage et la partition EFI (`/boot/efi`) |
| 2. Chargeur (GRUB) | charge noyau et initramfs en mémoire | `/boot/grub/grub.cfg` |
| 3. Noyau | initialise processeur, mémoire, pilotes intégrés | l'initramfs reçu et le paramètre `root=` |
| 4. Initramfs | charge les pilotes de disque, assemble RAID et LVM, déverrouille le chiffrement, monte la racine | `root=UUID=…` |
| 5. systemd (PID 1) | monte `/etc/fstab`, lance les services jusqu'à la cible par défaut | `default.target` |

### Pourquoi un initramfs ?

Le noyau doit lire la racine pour y trouver ses modules. Mais si la racine est sur LVM chiffré, il lui faut des modules **pour lire la racine**. L'initramfs brise ce cercle : une petite archive en mémoire, avec juste assez d'outils pour atteindre le vrai disque.

Conséquence pratique : après avoir changé de contrôleur de disque ou touché à la configuration du chiffrement, il faut **régénérer l'initramfs** (`update-initramfs -u` sur Debian, `dracut -f` sur Rocky). L'oublier ne se voit qu'au redémarrage suivant, parfois des mois plus tard.

### Lire ce qui s'est passé

```bash
cat /proc/cmdline                 # paramètres réellement reçus par le noyau
journalctl -b -k -p warning       # avertissements du noyau, ce démarrage
journalctl --list-boots           # démarrages conservés
journalctl -b -1 -e               # fin du démarrage précédent : que disait-il avant de mourir ?
systemd-analyze critical-chain    # ce qui a retardé la cible finale
```

`journalctl -b -1` suppose un journal **persistant** : le dossier `/var/log/journal` doit exister. Vérifiez-le aujourd'hui, pas le jour de la panne.

## Quel symptôme pour quelle étape ?

| Ce que montre la console | Étape | Piste |
|---|---|---|
| Menu du micrologiciel, « no bootable device » | 1 | partition EFI, ordre de démarrage |
| Invite `grub>` ou `grub rescue>` | 2 | `/boot` introuvable, partition renumérotée |
| `Kernel panic - not syncing: VFS: Unable to mount root fs` | 3 → 4 | initramfs absent ou sans le bon pilote |
| Invite `(initramfs)` | 4 | `root=` faux, LVM ou chiffrement non activé |
| « You are in emergency mode » | 5 | montage en échec dans `/etc/fstab`, système de fichiers à réparer |
| Tout démarre, mais très lentement | 5 | service qui attend le réseau, délai de 90 secondes |

## Reprendre la main

1. **Un noyau précédent.** Le menu GRUB (touche Maj ou Échap au démarrage) les propose. C'est pour cela qu'on ne supprime jamais l'ancien noyau juste après une mise à jour.
2. **Un paramètre ponctuel.** Dans GRUB, la touche `e` modifie la ligne `linux` pour ce démarrage seulement : `systemd.unit=rescue.target`, ou `emergency.target` pour encore moins de services.
3. **Une racine de secours.** Démarrez sur une image d'installation, montez la racine, puis :

```bash
mount /dev/vg0/racine /mnt
mount /dev/sda1 /mnt/boot
for d in dev proc sys run; do mount --rbind /$d /mnt/$d; done
chroot /mnt
```

Vous êtes « dans » le système malade, avec un noyau sain : vous pouvez corriger `fstab`, réinstaller un noyau ou GRUB.

## Cas réel

Un serveur redémarre après huit mois et s'arrête en mode urgence. `systemctl --failed` montre `mnt-archives.mount`. Dans `/etc/fstab`, une ligne vise un disque USB débranché depuis longtemps. Personne n'avait redémarré depuis. Correction : l'option `nofail` et un délai court, `x-systemd.device-timeout=10s`, pour tout ce qui n'est pas indispensable. Leçon : **un serveur jamais redémarré est un serveur dont on ignore s'il redémarre.** Les redémarrages planifiés sont un test.

## Risques

- `grub-install` sur le mauvais disque remplace son chargeur. Identifiez-le avec `lsblk -f` d'abord.
- `emergency.target` monte la racine en lecture seule : `mount -o remount,rw /` avant de corriger, et seulement si le système de fichiers est sain.
- Quiconque accède à la console peut modifier les paramètres du noyau et obtenir un accès root. Sur une machine exposée physiquement, protégez GRUB par mot de passe et chiffrez le disque.

## Atelier

Sur votre laboratoire, après un instantané :

1. Ajoutez à `/etc/fstab` : `UUID=00000000-dead-beef-0000-000000000000 /mnt/fantome ext4 defaults 0 2`, créez `/mnt/fantome` et redémarrez.
2. Notez le temps d'attente et l'état atteint. Réparez depuis la console.
3. Recommencez avec `defaults,nofail,x-systemd.device-timeout=5s`. Que change chaque option ?
4. Avant de redémarrer, quelle commande aurait détecté l'erreur ?

### Corrigé

Sans `nofail`, systemd attend le périphérique 90 secondes, puis abandonne `local-fs.target` et passe en mode urgence. Avec `nofail`, l'échec n'est plus bloquant ; le délai évite l'attente. `findmnt --verify` signale la ligne fautive **avant** le redémarrage, et `mount -a` la teste réellement. Prenez l'habitude de lancer les deux après chaque modification de `fstab`.

## À retenir

- Demandez-vous toujours : quel maillon a parlé en dernier ?
- `nofail` pour tout montage dont le serveur peut se passer.
- Journal persistant, ancien noyau conservé et redémarrages planifiés : trois assurances gratuites.

Sources : pages de manuel `bootup(7)`, `systemd.mount(5)`, `kernel-command-line(7)`.

=== module Comment le noyau partage la machine
=== lecon processus-ordonnanceur | Processus, threads et ordonnanceur | reading | atelier=40 | linux.kernel, linux.processes
- Décrire la vie d’un processus, de fork à la récupération par son parent
- Interpréter la charge moyenne sans se tromper
- Répartir le processeur entre plusieurs programmes
---
## Pourquoi

« La charge est à 12, il faut plus de processeurs. » Cette phrase est fausse une fois sur deux. Pour la vérifier, il faut savoir ce que le noyau compte dans la charge, et comment il choisit qui s'exécute.

## Comment ça marche

### Naissance et mort

1. Un processus se duplique avec `fork()` (en réalité `clone()`). La mémoire n'est pas copiée : elle est partagée jusqu'à la première écriture (**copy-on-write**).
2. L'enfant remplace son programme avec `execve()`.
3. À la fin, il laisse un code de retour et devient **zombie** jusqu'à ce que son parent le lise avec `wait()`.
4. Si le parent meurt avant, l'orphelin est adopté par le PID 1 (ou par un « subreaper »), qui se charge de le récupérer.

Un **thread** est créé par le même appel, mais partage la mémoire du processus. Pour l'ordonnanceur, il n'y a que des **tâches** : un programme de 8 threads est vu comme 8 candidats au processeur. `ps -eLf` les affiche.

### Les états

| État | Sens | Compte dans la charge ? |
|---|---|---|
| R | s'exécute, ou attend un cœur | oui |
| D | attend une entrée-sortie, non interruptible | **oui** |
| S | dort, attend un événement | non |
| T | arrêté (SIGSTOP, débogueur) | non |
| Z | terminé, non récupéré | non |

### La charge moyenne, enfin

La charge est la moyenne amortie du nombre de tâches en **R ou D** sur 1, 5 et 15 minutes. Particularité de Linux : les tâches en D comptent. D'où la règle :

- charge élevée **et** processeur occupé → manque de processeur ;
- charge élevée **et** processeur libre → des tâches bloquées sur le stockage ou un partage réseau.

Comparez-la au nombre de cœurs (`nproc`). Une charge de 12 sur 32 cœurs est tranquille ; sur 2 cœurs, dix tâches attendent. Enfin, la charge dit combien de tâches attendent, jamais **combien de temps**. Pour cela, le noyau fournit PSI (`/proc/pressure/cpu`), que vous étudierez dans le cours sur les performances.

### Qui passe en premier ?

L'ordonnanceur ordinaire vise l'**équité** : chaque tâche prête reçoit une part proportionnelle à son poids. (Il s'appelait CFS ; depuis le noyau 6.6, son successeur EEVDF garde ce principe et traite mieux les tâches sensibles à la latence.) On agit sur le poids :

```bash
nice -n 10 tar -czf /srv/sauvegarde.tgz /data   # lancer en étant « gentil »
renice -n 5 -p 4120                             # changer un processus en cours
systemctl set-property rapport.service CPUWeight=20   # peser sur un service entier
```

`nice` va de -20 (prioritaire) à 19. Il ne s'exprime que s'il y a **concurrence** : seul sur la machine, un processus à 19 utilise tout le processeur. C'est ce qui le rend si sûr.

Les politiques temps réel (`SCHED_FIFO`, `SCHED_RR`) passent, elles, avant toute tâche ordinaire. Une boucle infinie en `SCHED_FIFO` peut geler un cœur. À réserver à l'audio, à l'industriel, ou à la demande expresse d'un éditeur.

## Cas réel

Un serveur de fichiers à 4 cœurs affiche une charge de 40, processeur occupé à 3 %. `ps -eo state,pid,wchan:30,cmd | grep '^D'` montre 38 processus bloqués dans une fonction dont le nom commence par `nfs`. Le serveur NFS distant ne répond plus. Ajouter des cœurs n'aurait rien changé ; `kill -9` non plus, car une tâche en D ne traite pas les signaux avant la fin de l'appel. Seul le retour du serveur NFS, ou un démontage forcé, débloque la situation.

## Risques

- `kill -9` sur un parent transforme ses enfants en orphelins : ils continuent, parfois en gardant un port ou un verrou. Pour un service, `systemctl stop` traite tout le groupe.
- Une priorité négative donnée « pour aller plus vite » affame les autres, y compris votre session SSH.
- Un zombie ne consomme ni mémoire ni processeur, seulement un numéro de processus. Le problème est le **parent** qui ne les lit pas, et finit par épuiser `pid_max` ou la limite `TasksMax` du service.

## Atelier

1. Relevez `nproc`. Lancez deux fois plus de boucles de calcul que de cœurs : `stress-ng --cpu $(( $(nproc) * 2 )) --timeout 120s &`. Suivez `uptime` toutes les 20 secondes. Vers quelle valeur la charge tend-elle ? Pourquoi pas immédiatement ?
2. Pendant ce temps, lancez deux calculs identiques, `nice -n 0` et `nice -n 19`, sur le même cœur grâce à `taskset -c 0`. Comparez leur part avec `top`.
3. Créez un zombie : `bash -c 'sleep 1 & exec sleep 60' &`, puis observez avec `ps -o pid,ppid,state,cmd --ppid …` après deux secondes. Pourquoi existe-t-il ? Quand disparaît-il ?

### Corrigé

1. La charge tend vers le nombre de tâches prêtes, soit deux fois `nproc`. La moyenne est amortie : il faut plusieurs minutes pour s'en approcher, et autant pour redescendre. Une charge « à 1 minute » très supérieure à celle « à 15 minutes » signale donc un problème récent.
2. Le processus à 0 reçoit l'essentiel du cœur (le rapport des poids entre 0 et 19 est d'environ 68 pour 1).
3. `exec` remplace le shell par `sleep 60`, qui n'appelle jamais `wait()` : l'enfant terminé reste en Z. À la fin des 60 secondes, le parent meurt, le zombie est adopté et récupéré.

## À retenir

- Charge = tâches qui s'exécutent, attendent un cœur, **ou** attendent un disque.
- `nice` et `CPUWeight` n'agissent qu'en cas de concurrence : ce sont des réglages sans danger.
- On ne tue pas un zombie, on corrige son parent.

Sources : `proc_loadavg(5)`, `sched(7)`, documentation du noyau « EEVDF Scheduler ».

=== lecon memoire-virtuelle | La mémoire : cache, swap et OOM killer | reading | atelier=45 | linux.kernel
- Lire free et /proc/meminfo sans confondre cache et mémoire perdue
- Expliquer quand et pourquoi le noyau tue un processus
- Choisir une politique de swap et de surréservation
---
## Pourquoi

Deux erreurs opposées coûtent cher. La première : « il ne reste que 200 Mo libres, achetons de la mémoire », alors que tout va bien. La seconde : ne rien voir venir, puis découvrir que le noyau a tué la base de données à 3 heures du matin.

## Comment ça marche

### Des adresses virtuelles

Chaque processus voit un espace d'adresses privé, découpé en **pages** de 4 Kio. Le processeur traduit ces adresses grâce à des tables tenues par le noyau. Réserver de la mémoire ne coûte rien : la page physique n'est attribuée qu'au premier accès (**défaut de page**).

| Mesure | Ce qu'elle compte | Usage |
|---|---|---|
| VSZ | tout ce qui est réservé | presque inutile |
| RSS | ce qui est en mémoire, parts communes comprises | ordre de grandeur |
| PSS | RSS avec les parts communes divisées entre leurs utilisateurs | pour additionner |

Additionner les RSS de 50 processus PHP compte 50 fois les mêmes bibliothèques. Pour un vrai total : `systemctl status` du service (mémoire du cgroup) ou `smem`.

### Le cache de pages

Tout fichier lu reste en mémoire tant qu'elle ne sert pas à autre chose. C'est pourquoi `free` montre peu de mémoire « free » sur un serveur en bonne santé :

```
               total        used        free      shared  buff/cache   available
Mem:            15Gi       4.2Gi       310Mi       120Mi        11Gi        11Gi
```

La seule colonne qui répond à « combien de mémoire un nouveau programme peut-il prendre ? » est **available**. Ici, 11 Gio : tout va bien.

Une page de cache est **propre** (identique au disque, jetable) ou **sale** (modifiée, à écrire d'abord). Une page **anonyme** (la mémoire d'un programme) n'a pas de fichier d'origine : pour la libérer, il faut du swap.

### Le swap n'est pas l'ennemi

Sans swap, le noyau ne peut reprendre que du cache, y compris le code des programmes en cours, qu'il relira aussitôt. Avec un peu de swap, il y range les pages anonymes jamais utilisées. Le problème n'est donc pas le swap **occupé**, mais le swap **en mouvement** : colonnes `si` et `so` de `vmstat 1` durablement non nulles.

`vm.swappiness` règle la préférence entre reprendre du cache et swapper. Pour une base de données dédiée, une valeur basse (1 à 10) est courante. La mettre à 0 ne désactive pas le swap.

### Surréservation et OOM killer

Linux promet plus de mémoire qu'il n'en a, car les programmes en réservent bien plus qu'ils n'en utilisent. Quand tout le monde réclame son dû et que plus rien n'est récupérable, l'**OOM killer** choisit une victime : surtout le plus gros consommateur, corrigé par `oom_score_adj` (de -1000, intouchable, à 1000).

```bash
journalctl -k | grep -i -E 'out of memory|oom-kill'
cat /proc/4120/oom_score
```

La ligne du journal distingue deux cas très différents :

- `constraint=CONSTRAINT_NONE` : la **machine** entière manquait de mémoire ;
- `constraint=CONSTRAINT_MEMCG` : un **cgroup** a atteint sa propre limite (conteneur, `MemoryMax`).

| `vm.overcommit_memory` | Effet |
|---|---|
| 0 (défaut) | refuse seulement les demandes déraisonnables |
| 1 | accepte tout |
| 2 | plafonne les promesses : les programmes reçoivent une erreur au lieu d'être tués |

PostgreSQL recommande 2 sur un serveur dédié, car il sait traiter proprement un refus d'allocation. En revanche, beaucoup de programmes ne le savent pas : testez.

## Cas réel

Chaque nuit, PostgreSQL est tué. L'équipe augmente la mémoire de 16 à 32 Go ; deux semaines plus tard, cela recommence. Le journal du noyau montrait pourtant la liste des processus au moment du drame : un script de rapport, à 21 Go. PostgreSQL n'était que la victime, choisie pour sa taille. Correction : une limite sur le **coupable** (`MemoryMax` sur le service du rapport), puis la correction de sa fuite. Vous rejouerez cette situation dans le lab du cours suivant.

## Risques

- `echo 3 > /proc/sys/vm/drop_caches` ne « libère » rien d'utile : le serveur relit tout sur disque et ralentit. Réservé aux mesures.
- Mettre `oom_score_adj=-1000` partout déplace le problème : le noyau tuera autre chose, peut-être `sshd`.
- `swapoff -a` sur une machine chargée force le retour en mémoire de tout le swap : c'est une façon classique de déclencher l'OOM killer.

## Atelier

1. Notez `free -m`. Lisez un gros fichier : `dd if=/dev/zero of=/tmp/gros bs=1M count=1000`, puis `cat /tmp/gros > /dev/null`. Quelles colonnes ont bougé ? Et `available` ?
2. Lancez un consommateur borné : `systemd-run --scope -p MemoryMax=200M -p MemorySwapMax=0 stress-ng --vm 1 --vm-bytes 400M --timeout 20s`. Trouvez la trace dans le journal du noyau et la contrainte indiquée.
3. Refaites-le sans `MemorySwapMax=0`, si votre machine a du swap. Que se passe-t-il ?

### Corrigé

1. `buff/cache` augmente d'environ 1 Go et `free` baisse d'autant ; `available` bouge à peine, car ce cache est récupérable.
2. Le journal contient `CONSTRAINT_MEMCG` : la machine avait de la mémoire, c'est le groupe qui a atteint sa limite. `stress-ng` relance son processus tué, d'où plusieurs lignes.
3. Le groupe déborde dans le swap au lieu d'être tué : il survit, très lentement. Limiter la mémoire sans penser au swap peut remplacer une panne franche par une lenteur inexplicable.

## À retenir

- Regardez `available`, jamais `free`.
- Swap occupé : normal. Swap qui bouge sans cesse : manque de mémoire.
- Le processus tué est souvent la victime, pas le coupable.

Sources : documentation du noyau « Overcommit Accounting », `proc_meminfo(5)`, documentation PostgreSQL « Linux Memory Overcommit ».

=== lecon fichiers-inodes-descripteurs | Fichiers, inodes et descripteurs | reading | atelier=35 | linux.kernel, linux.storage
- Expliquer pourquoi un fichier supprimé peut encore occuper le disque
- Diagnostiquer « No space left on device » quand df montre de la place
- Dimensionner les limites de descripteurs d’un service
---
## Pourquoi

Trois messages trompeurs, une seule cause de confusion : « No space left on device » alors que `df` montre 40 % libres, « Too many open files », et un disque plein que `du` n'explique pas. Tous se comprennent dès que l'on distingue le **nom**, l'**inode** et le **descripteur**.

## Comment ça marche

```
nom (dans un répertoire)  ──►  inode (métadonnées)  ──►  blocs de données
                                   ▲
descripteur (dans un processus) ───┘
```

- L'**inode** porte tout sauf le nom : taille, droits, propriétaire, dates, emplacement des blocs, nombre de liens.
- Un **répertoire** est une table de correspondance nom → numéro d'inode.
- Un **descripteur** est un numéro, propre à un processus, qui désigne un fichier ouvert. 0, 1 et 2 sont l'entrée, la sortie et l'erreur standard.

### Ce qui en découle

**Supprimer, c'est retirer un nom.** `rm` appelle `unlink()`. Les blocs ne sont rendus que lorsque le nombre de liens **et** le nombre de descripteurs ouverts tombent à zéro. D'où le disque plein inexpliqué : `lsof +L1` liste les fichiers sans nom, encore ouverts.

**Renommer est atomique.** Dans un même système de fichiers, `rename()` remplace un nom d'un coup : un lecteur voit l'ancien fichier ou le nouveau, jamais un mélange. C'est la bonne façon d'écrire une configuration : écrire dans un fichier temporaire **du même répertoire**, `fsync`, puis renommer.

**Les droits de suppression sont ceux du répertoire.** Effacer un fichier modifie la table du répertoire : il faut `w` et `x` sur lui, peu importe les droits du fichier. Le bit « sticky » de `/tmp` limite cette possibilité au propriétaire.

**Les inodes s'épuisent.** ext4 en fixe le nombre à la création, environ un pour 16 Kio. Des millions de petits fichiers (sessions PHP, files d'attente de courrier) l'atteignent avant la capacité : `df -i`. XFS les alloue à la demande et souffre rarement de ce problème.

### Écrire n'est pas enregistrer

`write()` rend la main quand les données sont dans le cache, pas sur le disque. Une coupure de courant perd ce qui n'a pas été synchronisé. Les bases de données appellent `fsync()` à chaque validation : c'est ce qui rend leurs garanties possibles, et leurs performances si dépendantes de la latence du disque.

## Les limites de descripteurs

Trois étages, à vérifier dans cet ordre :

```bash
cat /proc/4120/limits | grep 'open files'   # la limite RÉELLE du processus
ls /proc/4120/fd | wc -l                    # ce qu'il utilise maintenant
cat /proc/sys/fs/file-nr                    # total du système : alloués, inutilisés, maximum
```

Pour un service, la limite se fixe dans l'unité, avec `LimitNOFILE=`. Le fichier `/etc/security/limits.conf` ne concerne que les **sessions** ouvertes par PAM : le modifier pour un service systemd est sans effet. C'est l'une des erreurs les plus répandues sur les forums.

Avant d'augmenter, demandez-vous si le nombre se stabilise. S'il grimpe sans fin, c'est une **fuite** : relever la limite ne fait que retarder la panne.

## Cas réel

Un serveur web renvoie des erreurs 500 ; `df -h` annonce 35 % libres. `df -i` : 100 %. La recherche du répertoire coupable :

```bash
sudo du --inodes -x -d 3 / 2>/dev/null | sort -n | tail
```

désigne `/var/lib/php/sessions`, 6 millions de fichiers : la tâche de nettoyage avait été désactivée lors d'une migration. Attention, `rm *` y échoue (« Argument list too long »). `find … -type f -mmin +1440 -delete` supprime au fil de l'eau.

## Risques

- `find … -delete` avec un chemin erroné ne pardonne pas. Lancez toujours la même commande avec `-print | head` avant.
- Vider un journal ouvert avec `truncate -s 0` est sûr si le programme écrit en mode ajout. Sinon, il continue à son ancienne position et crée un fichier à trous.
- Ne copiez pas à chaud les fichiers d'une base : vous obtenez un mélange d'instants différents. Utilisez son outil de sauvegarde, ou un instantané cohérent.

## Atelier

1. Créez un petit système de fichiers dans un fichier : `dd if=/dev/zero of=/tmp/petit.img bs=1M count=50`, `mkfs.ext4 -N 200 /tmp/petit.img`, `sudo mount -o loop /tmp/petit.img /mnt`.
2. Créez des fichiers vides jusqu'à l'erreur. Comparez `df -h /mnt` et `df -i /mnt`.
3. Libérez, puis écrivez 30 Mo dans `/mnt/journal`, gardez-le ouvert avec `sleep 300 < /mnt/journal &`, supprimez-le. Comparez `df` et `du`.
4. Récupérez le contenu du fichier supprimé, sans outil spécial.

### Corrigé

2. « No space left on device » avec presque toute la capacité libre : les 200 inodes sont pris (dont une dizaine réservée au système).
3. `df` compte toujours 30 Mo, `du` non.
4. `/proc/<pid>/fd/0` désigne encore le fichier : `cp /proc/<pid>/fd/0 /tmp/sauve`. Cette technique a sauvé plus d'une base de données effacée par erreur, à condition de **ne pas arrêter le processus**.

## À retenir

- Un fichier vit tant qu'il a un nom ou un descripteur.
- « No space left » : vérifiez `df -h`, puis `df -i`, puis `lsof +L1`.
- `limits.conf` pour les sessions, `LimitNOFILE` pour les services.

Sources : `inode(7)`, `unlink(2)`, `rename(2)`, `systemd.exec(5)`.

=== lecon cgroups-namespaces | Cgroups et espaces de noms : ce qu’est vraiment un conteneur | reading | atelier=50 | linux.kernel
- Distinguer isoler (namespaces) et limiter (cgroups)
- Lire et modifier les limites d’un cgroup v2
- Construire un conteneur minimal à la main
---
## Pourquoi

Il n'existe pas d'objet « conteneur » dans le noyau. Un conteneur est un **processus ordinaire**, dont on a restreint la vue et les ressources. Qui l'a compris sait diagnostiquer Docker et Kubernetes avec les outils Linux habituels, et sait aussi ce qu'un conteneur **ne protège pas**.

## Comment ça marche

### Les espaces de noms : ce que l'on voit

| Espace | Isole | Effet visible |
|---|---|---|
| mnt | points de montage | une autre racine |
| pid | numéros de processus | le programme se croit PID 1 |
| net | interfaces, routes, ports, pare-feu | son propre `localhost` |
| uts | nom de machine | |
| ipc | mémoire partagée, sémaphores | |
| user | identités | root dedans, simple utilisateur dehors |
| cgroup | vue de la hiérarchie des cgroups | |

`lsns` les liste, `nsenter -t <pid> -n` entre dans celui d'un processus. Ce dernier est précieux : il permet de lancer `ss` ou `tcpdump` **de l'hôte** dans le réseau d'un conteneur qui n'a aucun outil.

### Les cgroups : ce que l'on consomme

Les cgroups v2 forment une seule arborescence sous `/sys/fs/cgroup`. systemd y crée un groupe par service, d'où cette découverte agréable : **vos services sont déjà dans des cgroups**.

```bash
systemd-cgls                         # l'arbre
systemd-cgtop                        # consommation en direct, par service
cd /sys/fs/cgroup/system.slice/nginx.service
cat memory.current memory.max memory.events
cat cpu.max cpu.stat
```

| Fichier | Rôle |
|---|---|
| `memory.high` | au-delà, le groupe est **freiné** et sa mémoire reprise |
| `memory.max` | au-delà, OOM kill **dans** le groupe |
| `memory.events` | compteurs : `high`, `max`, `oom_kill` |
| `cpu.weight` | part relative, seulement en cas de concurrence |
| `cpu.max` | quota absolu, ex. `50000 100000` = un demi-cœur |
| `cpu.stat` | `nr_throttled` : combien de fois le quota a bloqué |
| `io.max`, `pids.max` | débit disque, nombre de tâches |

Le piège du quota processeur mérite qu'on s'y arrête. Avec `50000 100000`, le groupe reçoit 50 ms par période de 100 ms. Un programme de 8 threads les consomme en 6 ms, puis **tout le groupe attend 94 ms**. L'utilisation moyenne paraît faible, mais les requêtes prennent 100 ms de plus. Seul `nr_throttled` le montre.

### Ce qui reste partagé

Le noyau. Une faille du noyau exploitée depuis un conteneur atteint l'hôte. C'est pourquoi on y ajoute d'autres couches : moins de **capacités**, un filtre d'appels système (**seccomp**), AppArmor ou SELinux, un utilisateur non root. Quand on héberge du code de tiers, on préfère souvent une machine virtuelle légère.

## Cas réel

Une API en conteneur, limitée à un cœur, a des temps de réponse qui passent de 20 à 120 ms par à-coups. Processeur moyen : 45 %. L'équipe cherche du côté du réseau pendant deux jours. `cpu.stat` indiquait `nr_throttled 48211`. L'environnement d'exécution avait détecté les 32 cœurs de l'hôte et créé 32 threads. Correction : limiter le nombre de threads à la part réellement disponible.

## Risques

- Écrire à la main dans `/sys/fs/cgroup` pour un service géré par systemd : il réécrira ses valeurs. Passez par `systemctl set-property` ou une surcharge d'unité.
- `memory.max` sans `memory.high` : le programme passe sans avertissement de « tout va bien » à « tué ».
- `--privileged` avec Docker retire presque toutes les protections. Ce n'est pas une option de dépannage.

## Atelier : un conteneur en dix lignes

```bash
sudo apt install -y debootstrap
sudo debootstrap stable /srv/mini http://deb.debian.org/debian
sudo systemd-run --pty -p MemoryMax=200M -p TasksMax=50 \
  unshare --mount --uts --ipc --net --pid --fork \
  chroot /srv/mini /bin/bash
# puis, à l'intérieur :
mount -t proc proc /proc
hostname mini
ps aux
ip a
```

1. Combien de processus voyez-vous ? Quel est le PID de votre shell, dedans et dehors ?
2. Pourquoi le réseau est-il vide ? Que faudrait-il pour y accéder ?
3. Dépassez la limite de tâches : `for i in $(seq 60); do sleep 100 & done`. Que se passe-t-il, et que voit l'hôte ?
4. Retrouvez le cgroup de votre « conteneur » depuis l'hôte.

### Corrigé

1. Deux ou trois processus, et le shell est PID 1 (ou proche) dedans ; `ps` sur l'hôte montre le même processus avec un numéro ordinaire. C'est bien un processus de l'hôte.
2. L'espace réseau neuf ne contient que `lo`, éteint. Il faudrait une paire `veth`, une adresse de chaque côté et du NAT : c'est ce que fait Docker avec son pont.
3. `fork: Resource temporarily unavailable`. L'hôte n'est pas affecté : c'est la protection contre les « bombes fork ».
4. `systemctl status` affiche une unité `run-….service` ; `cat /proc/<pid>/cgroup` donne son chemin.

Pour un usage sérieux, `chroot` se contourne quand on est root : les vrais moteurs utilisent `pivot_root`, et retirent des capacités.

## À retenir

- Namespaces = ce que l'on voit. Cgroups = ce que l'on consomme.
- Des à-coups avec un processeur moyen faible : regardez `nr_throttled`.
- Le noyau est partagé : un conteneur isole moins qu'une machine virtuelle.

Sources : `namespaces(7)`, `cgroups(7)`, documentation du noyau « Control Group v2 ».

=== lecon quiz-noyau-processus | Quiz : noyau et processus | quiz | atelier=20 | linux.kernel, linux.processes
- Vérifier que vous savez expliquer, et pas seulement reconnaître
---
## Pourquoi

Dix questions sur ce cours. Répondez d'abord **de mémoire**, puis relisez les explications, y compris pour les bonnes réponses : une réponse juste pour une mauvaise raison ne vous aidera pas en incident.

## Comment

Ouvrez le [quiz « Noyau et processus »](/quiz/ing-quiz-noyau-processus). Visez 80 %. En dessous, reprenez la leçon concernée et refaites son atelier avant de réessayer.

## Risques

Refaire le quiz aussitôt mesure votre mémoire à court terme, pas votre compétence. Attendez le lendemain.
