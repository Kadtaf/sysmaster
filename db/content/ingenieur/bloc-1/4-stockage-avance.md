=== cours ing-linux-stockage-avance
titre: Stockage Linux avancé : LVM, systèmes de fichiers et chiffrement
resume: Choisir, agrandir, protéger et chiffrer le stockage d’un serveur sans interrompre le service et sans jamais écrire sur le mauvais disque.
niveau: advanced
plateforme: linux

=== module Construire et agrandir
=== lecon pile-stockage | La pile de stockage et le choix du système de fichiers | reading | atelier=30 | linux.storage
- Situer chaque couche, du disque au répertoire
- Choisir entre ext4, XFS et Btrfs selon le besoin
- Identifier un disque sans risque d’erreur
---
## Pourquoi

La plupart des destructions de données ne viennent pas d'une panne, mais d'une commande juste sur le **mauvais disque**. Et la plupart des agrandissements ratés viennent d'une couche oubliée.

## Comment ça marche

```
répertoire /srv
  └─ système de fichiers (XFS, ext4)
       └─ volume logique (LVM)
            └─ chiffrement (LUKS)            [facultatif]
                 └─ RAID (mdadm)             [facultatif]
                      └─ partition
                           └─ disque (/dev/sdb, /dev/nvme0n1, volume cloud)
```

Chaque couche ignore la taille de celle du dessus. Agrandir se fait donc **du bas vers le haut**, réduire du haut vers le bas.

### Identifier sans se tromper

`/dev/sdb` est un ordre d'arrivée, pas une identité : il peut changer au redémarrage.

```bash
lsblk -o NAME,SIZE,TYPE,FSTYPE,LABEL,UUID,MOUNTPOINTS,SERIAL
ls -l /dev/disk/by-id/          # modèle et numéro de série : identité stable
sudo wipefs /dev/sdc            # SANS option : liste les signatures, n'efface rien
```

Avant d'écrire sur un disque, trois vérifications : la **taille** attendue, le **numéro de série** annoncé par l'équipe qui l'a fourni, et l'**absence de signature**. S'il en manque une, arrêtez-vous.

### Choisir

| | ext4 | XFS | Btrfs |
|---|---|---|---|
| Réduire | oui, démonté | **non** | oui, en ligne |
| Agrandir en ligne | oui | oui | oui |
| Très gros volumes et accès parallèles | bon | excellent | moyen |
| Nombre d'inodes | fixé à la création | dynamique | dynamique |
| Sommes de contrôle des données | non | non (métadonnées seulement) | oui |
| Instantanés intégrés | non | non | oui |
| Par défaut chez | Debian, Ubuntu | Rocky, RHEL | Fedora Workstation, openSUSE |

Retenez une règle simple : le choix par défaut de votre distribution, sauf raison écrite. ZFS, très solide, mérite un détour pour un serveur de fichiers ; il n'est pas intégré au noyau pour des raisons de licence.

### Options de montage utiles

- `noatime` : ne pas écrire la date d'accès à chaque lecture (`relatime`, par défaut, limite déjà beaucoup).
- `nodev,nosuid,noexec` sur `/tmp`, `/var/tmp` et les partages : réduit ce qu'un attaquant peut y déposer.
- `discard` : préférez le `fstrim.timer` hebdomadaire, sauf avis contraire du fournisseur.

## Cas réel

Un serveur redémarre après l'ajout d'un disque, et monte les **archives** à la place des **données** : `fstab` utilisait `/dev/sdb1`, devenu `/dev/sdc1`. L'application a écrit une journée entière au mauvais endroit. `UUID=` aurait évité l'incident.

## Risques

- `mkfs` et `wipefs -a` ne demandent pas toujours confirmation. Avant de valider, relisez le chemin à voix haute.
- Un clonage de disque duplique les UUID : deux systèmes de fichiers identiques branchés ensemble provoquent des montages imprévisibles.
- Séparer `/var` évite qu'un journal bloque tout le système. Trop de petites partitions crée le problème inverse : de la place partout, sauf où il en faut. LVM résout les deux.

## Atelier

1. Dessinez la pile de votre laboratoire, du disque à `/`.
2. Formatez l'un des disques de 5 Go en ext4, l'autre en XFS, avec une étiquette. Montez-les par UUID dans `fstab`, avec les options adaptées à un dépôt de fichiers.
3. Vérifiez avec `findmnt --verify`, puis redémarrez.
4. Essayez de réduire chacun d'eux à 3 Go.

### Corrigé

2. `mkfs.ext4 -L donnees /dev/sdb`, `mkfs.xfs -L medias /dev/sdc`, puis `UUID=… /srv/donnees ext4 defaults,nodev,nosuid,noexec,nofail 0 2` (0 0 pour XFS, qui n'utilise pas `fsck` au démarrage).
4. ext4 : `umount`, `e2fsck -f`, `resize2fs /dev/sdb 3G`. XFS : impossible ; il faut sauvegarder, recréer et restaurer. C'est à savoir **avant** de choisir sa taille.

## À retenir

- Agrandir du bas vers le haut, réduire du haut vers le bas.
- UUID ou étiquette, jamais `/dev/sdX`.
- XFS ne se réduit pas : voyez petit, puis agrandissez.

Sources : `lsblk(8)`, `fstab(5)`, `xfs(5)`, `ext4(5)`.

=== lecon lvm-en-profondeur | LVM : la souplesse sans l’improvisation | interactive | atelier=50 | linux.storage
- Expliquer volumes physiques, groupes et volumes logiques
- Agrandir un système de fichiers en service
- Remplacer un disque sans interruption
---
## Pourquoi

Une partition a une taille et une place fixes. LVM intercale une couche d'indirection : un volume peut grandir, déménager d'un disque à l'autre et être photographié, **pendant que l'application tourne**.

## Comment ça marche

| Objet | Rôle | Voir | Créer |
|---|---|---|---|
| Volume physique (PV) | un disque confié à LVM | `pvs` | `pvcreate` |
| Groupe (VG) | une réserve d'espace | `vgs` | `vgcreate` |
| Volume logique (LV) | ce que l'on formate et monte | `lvs` | `lvcreate` |

L'espace est découpé en **extents** de 4 Mio. Un LV est une liste d'extents, qui peuvent se trouver n'importe où dans le groupe.

### Agrandir à chaud

```bash
sudo vgs vg_data                              # reste-t-il de la place ?
sudo pvcreate /dev/sdd && sudo vgextend vg_data /dev/sdd   # sinon, ajouter un disque
sudo lvextend -r -L +20G /dev/vg_data/lv_srv  # -r agrandit aussi le système de fichiers
df -h /srv
```

Sans `-r`, le volume grandit, mais `df` ne bouge pas : il manque `resize2fs` (ext4, sur le **volume**) ou `xfs_growfs` (XFS, sur le **point de montage**).

Si c'est le **disque** d'une machine virtuelle qui a grandi : `growpart /dev/sda 3` pour la partition, `pvresize /dev/sda3` pour LVM, puis `lvextend -r`.

### Garder une réserve

N'allouez jamais 100 % du groupe. L'espace libre sert aux instantanés, et surtout à répondre en une minute à un volume plein. Une bonne pratique : des volumes modestes, 15 à 20 % du groupe libres, et une alerte sur `vg_free`.

### Déménager

`pvmove /dev/sdb /dev/sdd` déplace les extents pendant que le service continue. Puis `vgreduce vg_data /dev/sdb` et `pvremove /dev/sdb` libèrent l'ancien disque. L'opération reprend après une interruption.

### Provisionnement fin

Un *thin pool* permet de promettre plus d'espace qu'il n'en existe. Pratique, mais si le pool se remplit, **tous** ses volumes reçoivent des erreurs d'écriture. Surveillez `data_percent` **et** `metadata_percent` : la saturation des métadonnées est pire que celle des données.

### Le filet de sécurité

LVM archive sa configuration avant chaque modification dans `/etc/lvm/archive`. `vgcfgrestore --list vg_data` montre les versions. Si l'on a supprimé un volume par erreur, et que rien n'a été écrit depuis, on peut souvent le retrouver.

## Cas réel

À 23 h, `/var` atteint 98 %. Sans réserve, il aurait fallu supprimer des fichiers dans l'urgence. Avec 40 Gio libres dans le groupe, `lvextend -r -L +10G` a pris quatre secondes, sans coupure. La **cause**, elle, a été traitée le lendemain, à tête reposée. La réserve n'avait pas réglé le problème : elle avait acheté du temps.

## Risques

- `lvreduce` avant d'avoir réduit le système de fichiers détruit la fin de celui-ci. Utilisez `-r`, et une sauvegarde.
- Un groupe réparti sur plusieurs disques **sans redondance** multiplie le risque : la perte d'un seul disque peut emporter tous les volumes.
- `pvcreate` sur un disque qui porte déjà une signature pose une question. Répondre « y » par réflexe efface des données. Lisez.

## Atelier

1. Créez `vg_labo` sur votre premier disque de 5 Go, un volume `lv_app` de 2 Go en ext4, monté sur `/srv/app`.
2. Lancez une écriture continue : `while true; do date >> /srv/app/temoin; sleep 0.2; done &`.
3. Agrandissez de 1 Go sans l'arrêter. Vérifiez qu'il ne manque aucune ligne.
4. Ajoutez le second disque, puis déménagez tout dessus et retirez le premier, toujours sans arrêter l'écriture.
5. Supprimez `lv_app` « par erreur » et récupérez-le.

### Corrigé

3. `lvextend -r -L +1G /dev/vg_labo/lv_app`.
4. `vgextend`, `pvmove /dev/sdb /dev/sdc`, `vgreduce vg_labo /dev/sdb`, `pvremove /dev/sdb`.
5. Arrêtez l'écriture, démontez, `lvremove`. Puis `vgcfgrestore --list vg_labo` : choisissez l'archive « avant » la suppression, `vgcfgrestore -f <fichier> vg_labo`, `lvchange -ay vg_labo/lv_app`, montez. Cela fonctionne parce que seul le **plan** avait été effacé. Un `discard` activé à la suppression (`issue_discards`) rendrait la récupération impossible.

## À retenir

- `lvextend -r` : une commande, deux couches.
- Une réserve dans le groupe est une assurance, pas un gaspillage.
- LVM n'est ni un RAID ni une sauvegarde.

Sources : `lvm(8)`, `lvmthin(7)`, `pvmove(8)`.

=== lecon lab-agrandir-ext4 | Lab : le disque de la base est presque plein | lab | atelier=35 | linux.storage
- Agrandir un volume en service, en gardant la réserve demandée
---
## Pourquoi

Agrandir est un geste courant. Le faire **sans se tromper de volume, sans coupure et sans épuiser la réserve** est un geste d'ingénieur.

## Comment

Ouvrez le lab [« Agrandir le volume d'une base en service »](/labs/ing-linux-lvm-agrandir-ext4).

Écrivez d'abord votre calcul : taille actuelle, occupation visée, taille à ajouter, réserve restante. Exécutez ensuite.

Il prépare au lab d'examen « Volume saturé », de la certification Linux Server Expert, plus difficile : là, il faut d'abord identifier le bon disque.

## Risques

S'arrêter après `lvextend` : le volume a grandi, la base ne le voit pas.

=== module Protéger
=== lecon instantanes-coherence | Instantanés et sauvegardes cohérentes | reading | atelier=40 | linux.storage
- Expliquer la copie à l’écriture et ce qu’elle coûte
- Distinguer cohérence après panne et cohérence applicative
- Utiliser un instantané comme étape d’une sauvegarde, jamais comme sauvegarde
---
## Pourquoi

Copier des fichiers pendant qu'une application les modifie donne un mélange d'instants différents. Un instantané fige une image **en une fraction de seconde**, que l'on copie ensuite tranquillement.

## Comment ça marche

```bash
sudo lvcreate -s -n avant_maj -L 5G /dev/vg_data/lv_app   # instantané classique
sudo mount -o ro /dev/vg_data/avant_maj /mnt/instantane   # ajouter nouuid pour XFS
# … copier vers un AUTRE système …
sudo umount /mnt/instantane && sudo lvremove /dev/vg_data/avant_maj
```

À la création, rien n'est copié. Quand un bloc d'origine est modifié, son ancienne version est d'abord recopiée dans l'espace de l'instantané. Deux conséquences :

- les écritures sur l'original **ralentissent** tant que l'instantané existe ;
- si les 5 Go se remplissent, l'instantané devient **invalide**. L'original n'est pas touché, mais votre retour arrière a disparu. Suivez `data_percent` dans `lvs`.

Les instantanés *thin* n'ont pas ces défauts, et conviennent mieux si l'on en garde plusieurs.

### Trois niveaux de cohérence

| Niveau | L'image ressemble à | Obtenu par |
|---|---|---|
| Aucune | un mélange de plusieurs instants | copie de fichiers ouverts |
| Après panne | une coupure de courant à l'instant T | instantané **atomique** |
| Applicative | un arrêt propre | l'application se met en pause ou coopère |

Une base sérieuse sait redémarrer après une coupure : un instantané atomique de **tous** ses volumes ensemble est donc restaurable. Mais si les données et les journaux de transactions sont sur deux volumes photographiés l'un après l'autre, l'image est inutilisable. Dans ce cas, utilisez l'outil de la base (`pg_basebackup`, `mariadb-backup`).

`fsfreeze -f /srv` vide le cache et suspend les écritures le temps de l'instantané. LVM le fait déjà pour un système monté ; c'est utile pour un instantané pris par la baie ou l'hyperviseur.

### Retour arrière

`lvconvert --merge /dev/vg_data/avant_maj` ramène le volume à son état photographié. Si le volume est monté, la fusion commence à la prochaine activation. Tout ce qui a été écrit depuis est perdu : pour une base en service, cela inclut les commandes des clients.

## Cas réel

Avant une mise à jour, une équipe prend un instantané de 2 Go. La migration réécrit 9 Go de tables et échoue. L'instantané était invalide depuis longtemps ; personne n'avait regardé `lvs`. La sauvegarde de la veille a été restaurée : quatre heures d'arrêt au lieu de deux minutes. Règle adoptée : taille de l'instantané **égale** au volume pour une migration, et vérification juste avant de décider.

## Risques

- Un instantané vit sur les **mêmes disques** que l'original. Une panne, un vol ou un rançongiciel emporte les deux.
- Un instantané oublié ralentit les écritures pendant des mois. Mettez sa date et son motif dans son nom.
- Une sauvegarde jamais restaurée n'est qu'un espoir. Le bloc 4 y est consacré.

## Atelier

1. Sur `lv_app`, écrivez un fichier de 200 Mo de données aléatoires, notez sa somme SHA-256, puis créez un instantané de 300 Mo.
2. Modifiez le fichier, vérifiez que l'instantané contient encore la version d'origine.
3. Écrivez 500 Mo de plus. Suivez `lvs -o +data_percent` toutes les secondes. Que se passe-t-il à 100 % ?
4. Recommencez avec une taille suffisante, puis revenez en arrière avec `lvconvert --merge`.

### Corrigé

3. L'instantané passe à l'état invalide (attribut `I`), et sa lecture échoue. Attention : écrire dans des blocs jamais utilisés du système de fichiers consomme **aussi** l'instantané, car LVM travaille au niveau des blocs et ignore ce qui est libre.
4. Démontez, fusionnez, remontez : la somme SHA-256 d'origine est de retour.

## À retenir

- Instantané = filet de courte durée, sur le même support.
- La cohérence se décide **avant** la copie.
- Surveillez `data_percent`, ou votre filet disparaîtra sans bruit.

Sources : `lvcreate(8)`, `lvconvert(8)`, `fsfreeze(8)`, documentation PostgreSQL « File System Level Backup ».

=== lecon chiffrement-luks | Chiffrer un disque avec LUKS | interactive | atelier=45 | linux.storage, linux.security
- Dire contre quoi le chiffrement protège, et contre quoi il ne protège pas
- Créer, ouvrir et sauvegarder un volume LUKS2
- Prévoir le redémarrage d’un serveur chiffré sans personne devant
---
## Pourquoi

Un disque retiré, un serveur volé, un portable oublié dans un train : le chiffrement au repos rend les données illisibles. C'est aussi l'une des mesures attendues par le RGPD pour des données sensibles, et la fin de vie d'un disque devient simple : il suffit de détruire la clé.

## Ce qu'il ne fait pas

Une fois le volume ouvert, les données sont lisibles par tout programme autorisé. Le chiffrement du disque ne protège **ni** d'une intrusion sur le serveur allumé, **ni** d'un rançongiciel, **ni** d'une sauvegarde laissée en clair.

## Comment

```bash
sudo cryptsetup luksFormat --type luks2 /dev/sdc        # EFFACE le contenu
sudo cryptsetup open /dev/sdc coffre                    # crée /dev/mapper/coffre
sudo mkfs.ext4 /dev/mapper/coffre
sudo cryptsetup luksDump /dev/sdc                       # emplacements de clés, algorithme
```

Une **clé maîtresse** aléatoire chiffre les données. Votre phrase secrète ne chiffre que cette clé, dans l'un des 32 emplacements de LUKS2. D'où deux propriétés précieuses : on change de phrase sans rechiffrer le disque, et plusieurs personnes peuvent avoir chacune la leur.

```bash
sudo cryptsetup luksAddKey /dev/sdc        # ajouter
sudo cryptsetup luksRemoveKey /dev/sdc     # révoquer (demande la phrase à retirer)
sudo cryptsetup luksHeaderBackup /dev/sdc --header-backup-file entete-sdc.img
```

**L'en-tête est un point de défaillance unique.** S'il est abîmé, tout est perdu, même avec la bonne phrase. Sauvegardez-le hors de la machine, protégé comme une clé : une ancienne copie permet d'ouvrir le disque avec une phrase révoquée depuis.

### Le démarrage

| Solution | Principe | Convient à |
|---|---|---|
| Phrase à la console | une personne la tape | portable, petit parc |
| Dropbear dans l'initramfs | on la tape par SSH | serveur isolé |
| TPM 2.0 (`systemd-cryptenroll`) | le matériel libère la clé si le démarrage est intact | serveurs physiques |
| Tang et Clevis | la clé se reconstitue si le serveur est sur **son** réseau | parc en centre de données |

Avec Tang, un serveur volé ne démarre plus ailleurs, et les redémarrages restent automatiques dans la salle.

### Le coût

Les processeurs récents ont des instructions AES : `cryptsetup benchmark` affiche plusieurs Go/s. L'effet est faible sur la plupart des charges ; mesurez sur les disques NVMe très rapides.

## Cas réel

Une administratrice quitte l'entreprise. Elle était la seule à connaître la phrase du serveur de paie. Celui-ci redémarre six mois plus tard, après une coupure de courant. Il n'y a rien à faire : LUKS fonctionne exactement comme prévu. Depuis, deux emplacements sont obligatoires : une phrase dans le coffre-fort partagé, une clé de secours sous enveloppe, et un **test annuel** des deux.

## Risques

- `luksFormat` détruit irrémédiablement : vérifiez le disque comme pour `mkfs`.
- Supprimer le dernier emplacement de clé rend le volume définitivement illisible au prochain redémarrage. `cryptsetup` avertit ; lisez.
- Un fichier de clé posé en clair sur le même disque annule la protection.
- `discard` sur un volume chiffré révèle quels blocs sont libres. Acceptable en général, à décider consciemment.

## Atelier

1. Chiffrez un disque de 5 Go avec deux phrases différentes. Vérifiez que chacune l'ouvre.
2. Sauvegardez l'en-tête, puis écrasez le début du disque : `dd if=/dev/zero of=/dev/sdc bs=1M count=1`. Que se passe-t-il à l'ouverture ?
3. Restaurez l'en-tête. Vos données sont-elles intactes ?
4. Changez l'une des phrases « compromise ». Pourquoi la sauvegarde de l'étape 2 est-elle devenue dangereuse ?

### Corrigé

2. L'en-tête principal est détruit. LUKS2 garde une seconde copie des métadonnées, qui permet parfois une réparation (`cryptsetup repair`), mais 1 Mio peut toucher aussi les emplacements de clés, et ceux-ci n'ont **aucune** copie.
3. `cryptsetup luksHeaderRestore` : oui, les données commencent plus loin (16 Mio par défaut).
4. L'ancienne sauvegarde contient encore l'emplacement de la phrase compromise, et la clé maîtresse n'a pas changé. Il faut la détruire et en refaire une. Si la clé maîtresse elle-même a pu fuiter, seule `cryptsetup reencrypt` protège vraiment.

## À retenir

- Le chiffrement protège un disque éteint, pas un serveur allumé.
- Deux accès, testés chaque année, et l'en-tête sauvegardé.
- Pensez au redémarrage à 3 heures du matin **avant** de chiffrer.

Sources : `cryptsetup(8)`, FAQ du projet cryptsetup, `systemd-cryptenroll(1)`.

=== lecon quiz-stockage | Quiz : stockage avancé | quiz | atelier=20 | linux.storage
- Reconnaître les gestes irréversibles avant de les faire
---
## Pourquoi

Sur le stockage, il n'y a pas toujours de seconde chance. Ce quiz insiste sur les décisions qui ne se rattrapent pas.

## Comment

Ouvrez le [quiz « Stockage Linux avancé »](/quiz/ing-quiz-stockage-avance). Visez 80 %.

## Risques

Confondre « je connais la commande » et « je sais ce qu'elle détruit ».
