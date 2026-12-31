=== cours linux-stockage
titre: Linux : disque plein et stockage
resume: Trouver ce qui remplit un disque, libérer de la place sans rien casser, et éviter que cela recommence.
niveau: intermediate
plateforme: linux

=== module Disque plein
=== lecon disque-plein-methode | Disque plein : la méthode df puis du | interactive | atelier=40 | linux.storage
- Identifier la partition pleine
- Descendre jusqu’au dossier responsable
- Expliquer pourquoi df et du ne sont pas d’accord
---
## Pourquoi

Un disque plein ne s'annonce pas clairement. Les services échouent avec des messages trompeurs : une base refuse d'écrire, une connexion est rejetée, une mise à jour s'arrête au milieu. Le réflexe de supprimer « ce qui est gros » a détruit plus de bases de données que bien des pannes. Une méthode en trois étapes trouve la cause en quelques minutes.

## Comment

### Étape 1 : quel système de fichiers ?

```bash
df -hT -x tmpfs -x squashfs
```

```
Filesystem     Type  Size  Used Avail Use% Mounted on
/dev/sda2      ext4   40G   38G     0 100% /
/dev/sdb1      xfs   200G   61G  140G  31% /srv
```

Ici, seul `/` est plein : libérer de la place dans `/srv` n'aiderait en rien. Deux détails :

- les lignes `squashfs` des paquets *snap* sont toujours à 100 %, c'est normal : l'option `-x` les masque ;
- 38 Go sur 40, et pourtant **0** disponible : `ext4` garde par défaut 5 % pour `root`. C'est ce qui vous permet encore d'intervenir.

### Étape 2 : de la place, ou des inodes ?

Chaque fichier consomme un **inode**, une fiche d'identité dont le nombre est limité sur `ext4`. Des millions de petits fichiers épuisent les inodes alors qu'il reste de la place.

```bash
df -i
```

Si `IUse%` est à 100 %, cherchez le **nombre** de fichiers, pas leur taille :

```bash
sudo du --inodes -x --max-depth=1 /var | sort -n | tail
```

### Étape 3 : quel dossier ?

```bash
sudo du -xh --max-depth=1 / | sort -h | tail
```

Recommencez sur le plus gros dossier, jusqu'à la cause. L'option `-x` reste sur le même système de fichiers : sans elle, vous compteriez aussi `/srv`. Et sans `sudo`, les dossiers illisibles sont ignorés.

Pour aller droit aux gros fichiers :

```bash
sudo find / -xdev -type f -size +500M -exec ls -lh {} +
```

Les coupables habituels :

| Emplacement | Contenu |
|---|---|
| `/var/log` | journaux sans rotation |
| `/var/lib/docker` | images, conteneurs arrêtés, journaux de conteneurs |
| `/var/cache` | paquets téléchargés |
| `/var/lib/systemd/coredump` | copies mémoire de programmes plantés |
| `/home`, `/root`, `/tmp` | sauvegarde ou archive « provisoire » |

`ncdu -x /` fait la même recherche avec des menus.

### Quand `df` et `du` ne sont pas d'accord

`df` interroge le système de fichiers. `du` additionne les fichiers **qu'il peut voir**. Si `df` annonce 38 Go et `du` 12 Go, deux causes dominent.

**1. Un fichier supprimé mais encore ouvert.** Le nom a disparu, mais un programme tient toujours le fichier : la place n'est pas rendue.

```bash
sudo lsof +L1
```

La colonne `NLINK` à 0 désigne ces fichiers, avec le programme et son PID. Redémarrez ou rechargez ce programme proprement : la place revient aussitôt.

**2. Des fichiers cachés sous un point de montage.** Si `/srv` contenait des données avant qu'un disque n'y soit monté, elles occupent toujours `/`, mais restent invisibles.

```bash
sudo mkdir -p /mnt/racine
sudo mount --bind / /mnt/racine
sudo du -xh --max-depth=1 /mnt/racine/srv
sudo umount /mnt/racine
```

Voir les fiches [df](/commandes/linux-df), [du](/commandes/linux-du) et [lsof](/commandes/linux-lsof).

## Risques

- **Toucher aux fichiers d'une base** : jamais de `rm` dans `/var/lib/postgresql` ou `/var/lib/mysql`. Même un dossier nommé `pg_wal`, qui ressemble à des journaux, est indispensable.
- **Remplir encore plus le disque** : compresser un fichier de 30 Go demande de la place pour l'archive **avant** de libérer l'original. Écrivez-la sur un autre système de fichiers.
- **Charger un serveur déjà en difficulté** : `du` et `find` lisent tout le disque. Aux heures de pointe, préfixez avec `ionice -c3 nice`.

## Cas réel

Un serveur passe à 100 %. L'administrateur trouve un journal de 30 Go et le supprime avec `rm`. `df` ne bouge pas. Il supprime alors d'anciennes sauvegardes : 4 Go de gagnés, reperdus dans l'heure.

`lsof +L1` montrait l'application, toujours en train d'écrire dans le journal supprimé. Un simple redémarrage du service a rendu les 30 Go. Les sauvegardes, elles, n'ont pas pu être rendues : elles avaient été sacrifiées pour rien.

## Atelier

Travaillez sur un petit disque fabriqué dans un fichier. Votre système ne risque rien.

```bash
truncate -s 200M ~/disque.img
sudo mkfs.ext4 -q -N 2000 ~/disque.img
sudo mkdir -p /mnt/atelier
sudo mount -o loop ~/disque.img /mnt/atelier
sudo mkdir /mnt/atelier/journaux /mnt/atelier/archives
sudo dd if=/dev/zero of=/mnt/atelier/journaux/app.log bs=1M count=120 status=none
sudo dd if=/dev/zero of=/mnt/atelier/archives/vieux.tar bs=1M count=30 status=none
```

1. Appliquez la méthode. Quel dossier est responsable ?
2. Dans une seconde fenêtre, gardez le journal ouvert : `sudo tail -f /mnt/atelier/journaux/app.log > /dev/null`. Supprimez-le ensuite avec `sudo rm`. Comparez `df -h /mnt/atelier` et `sudo du -sh /mnt/atelier`.
3. Trouvez le programme en cause et récupérez la place.
4. Créez des fichiers vides jusqu'à l'échec :

   ```bash
   sudo bash -c 'for i in $(seq 1 3000); do : > /mnt/atelier/archives/$i || break; done'
   ```

   Reste-t-il de la place ? Alors pourquoi l'erreur ?

### Corrigé

1. `sudo du -xh --max-depth=1 /mnt/atelier | sort -h` désigne `journaux`, avec 120 Mo.
2. `df` n'a pas changé ; `du` ne voit plus que 30 Mo environ.
3. `sudo lsof +L1 /mnt/atelier` cite `tail`. Arrêtez-le avec `Ctrl+C` : `df` baisse immédiatement.
4. Le message est `No space left on device`, alors que `df -h` montre de la place. `df -i /mnt/atelier` est à 100 % : ce sont les inodes qui manquent. Supprimer un gros fichier n'aurait servi à rien.

Nettoyage : `sudo umount /mnt/atelier`, puis `rm ~/disque.img`.

## À retenir

- `df` dit où, `du` dit quoi, `lsof +L1` explique leur désaccord.
- « No space left » peut parler d'inodes : pensez à `df -i`.
- On ne supprime rien avant de savoir ce que c'est.

Sources : `df(1)`, `du(1)`, `lsof(8)`, `mke2fs(8)`.

=== lecon liberer-sans-casser | Libérer de la place sans rien casser | case_study | atelier=40 | linux.storage, linux.journald
- Nettoyer journaux, caches et images avec les outils prévus
- Choisir entre vider, déplacer, supprimer et agrandir
- Mettre en place une limite pour éviter la récidive
---
## Pourquoi

Trouver le coupable ne suffit pas. Il faut rendre de la place **sans perdre de données**, puis empêcher que la panne revienne. Chaque type de données a son outil de nettoyage, qui sait ce qui est sûr à enlever. `rm` ne le sait pas.

## Comment

### Dans quel ordre agir

1. **Gagner un peu d'air, sans rien perdre** : caches de paquets, anciens journaux de `journald`. Quelques centaines de mégaoctets suffisent à relancer les services.
2. **Traiter la cause**, avec l'outil prévu.
3. **Vérifier** que les services repartent : certains ne se relancent pas seuls après un disque plein.
4. **Poser une limite**, et une alerte.

Si rien n'est supprimable sans risque, la bonne réponse est de **déplacer** ou d'**agrandir**, pas de choisir la donnée la moins importante.

### L'outil de chaque donnée

| Coupable | Nettoyage sûr | Prévention |
|---|---|---|
| `journald` | `sudo journalctl --vacuum-size=500M` | `SystemMaxUse=500M` dans `/etc/systemd/journald.conf` |
| journaux d'application | `logrotate` | rotation, compression, taille maximale |
| cache de paquets | `sudo apt clean` ou `sudo dnf clean packages` | rien : il se reconstruit |
| anciens noyaux | `sudo apt autoremove` (lisez la liste) | mises à jour automatiques bien réglées |
| Docker | `docker system df`, puis `docker image prune` | taille maximale des journaux de conteneurs |
| vidages mémoire | `sudo coredumpctl list` (paquet `systemd-coredump`), puis garder l'utile | `MaxUse=` dans `/etc/systemd/coredump.conf` |

### Un journal énorme : `truncate`, pas `rm`

Si un programme écrit encore dans le fichier, `rm` ne libère rien. Videz-le :

```bash
sudo cp /var/log/app/app.log /srv/preuves/     # si vous en avez besoin
sudo truncate -s 0 /var/log/app/app.log
```

Un journal qui grossit d'un coup contient souvent **la cause** : gardez-en au moins la fin (`tail -n 10000`) avant de le vider.

### La rotation, en clair

`/etc/logrotate.d/app` :

```
/var/log/app/*.log {
    daily
    maxsize 200M
    rotate 14
    compress
    delaycompress
    missingok
    notifempty
    copytruncate
}
```

- `rotate 14` garde quatorze fichiers, `compress` les réduit fortement.
- `maxsize` déclenche une rotation avant la fin de la journée, mais seulement quand `logrotate` passe : une fois par jour, en général.
- `copytruncate` copie puis vide le fichier. C'est utile pour un programme qui ne sait pas rouvrir son journal ; quelques lignes peuvent se perdre. nginx, lui, sait le rouvrir : son paquet le demande dans `postrotate`.

`sudo logrotate -d /etc/logrotate.d/app` montre ce qui se passerait, **sans rien faire**.

### Docker

`docker system df` montre d'abord ce qui occupe la place. `docker image prune` n'enlève que les images sans étiquette et inutilisées. Pour limiter les journaux, dans `/etc/docker/daemon.json` :

```json
{ "log-driver": "json-file", "log-opts": { "max-size": "10m", "max-file": "3" } }
```

Ce réglage ne s'applique qu'aux conteneurs **créés après** le redémarrage de Docker.

### Supprimer des fichiers anciens

Affichez d'abord, supprimez ensuite, avec exactement le même filtre :

```bash
sudo find /srv/exports -type f -name "*.csv" -mtime +30 -print
sudo find /srv/exports -type f -name "*.csv" -mtime +30 -delete
```

La place de `-delete` compte : écrit **avant** les filtres, il efface tout.

Voir la fiche [logrotate](/commandes/linux-logrotate).

## Risques

- **`docker system prune -a --volumes`** enlève toutes les images inutilisées **et des volumes**, donc parfois des données. Cette commande est souvent copiée depuis un forum : ne la lancez pas sans avoir lu la liste.
- **Vider un journal dont la loi ou un contrat impose la conservation.** Déplacez-le.
- **Supprimer la seule sauvegarde.** Avant d'effacer une archive, vérifiez qu'il en existe une autre, ailleurs, et qu'elle s'ouvre.

## Cas réel

Dimanche, 3 h. Le site d'une boutique ne répond plus. Voici ce que voit la personne d'astreinte :

```
/dev/sda2   40G   40G   0 100% /

38G   /var/log/nginx/access.log
640M  /var/cache/apt
410M  /var/lib/postgresql
```

La rotation avait été désactivée pendant un test, six mois plus tôt.

**À vous de décider**, avant de lire la suite :

1. Quelle est votre première action, et pourquoi pas `rm access.log` ?
2. Le service juridique demande de conserver les accès des 30 derniers jours. Que changez-vous ?
3. Un collègue propose de supprimer aussi `/var/lib/postgresql`, « seulement 410 Mo ». Que répondez-vous ?
4. Le site est revenu. Que reste-t-il à faire le lundi ?

### Ce qui a été fait

1. `sudo apt clean` a rendu 640 Mo, sans aucun risque. nginx tenait toujours le journal ouvert : `rm` n'aurait rien libéré.
2. Le journal a d'abord été compressé **vers un autre disque** (`gzip -c access.log > /srv/preuves/access.log.gz`), l'archive vérifiée avec `gzip -t`, puis l'original vidé avec `truncate`.
3. Non : ce sont les commandes et les clients. La taille ne dit rien de la valeur.
4. Réactiver la rotation, la vérifier avec `logrotate -d`, poser une alerte à 80 %, et chercher pourquoi personne n'avait vu le disque monter pendant six mois. La vraie cause n'est pas le journal : c'est l'absence d'alerte.

## Atelier

```bash
sudo mkdir -p /var/log/atelier
yes "une ligne de journal" | head -c 50M | sudo tee /var/log/atelier/app.log > /dev/null
```

1. Écrivez `/etc/logrotate.d/atelier` pour garder trois fichiers compressés. Vérifiez sans rien exécuter.
2. Forcez une rotation, regardez le dossier, ajoutez une ligne au journal, puis forcez-en une seconde. Que fait `delaycompress` ?
3. Combien de place occupe `journald` ? Quelle limite lui donneriez-vous sur un disque de 40 Go ?
4. Écrivez une commande qui affiche uniquement les systèmes de fichiers remplis à plus de 80 %.

### Corrigé

1. Reprenez l'exemple avec `/var/log/atelier/*.log` et `rotate 3`, puis `sudo logrotate -d /etc/logrotate.d/atelier`.
2. `sudo logrotate -f /etc/logrotate.d/atelier` crée `app.log.1`, non compressé, et vide `app.log`. Après `echo "suite" | sudo tee -a /var/log/atelier/app.log` et une seconde rotation, l'ancien fichier devient `app.log.2.gz`. `delaycompress` garde donc toujours le plus récent lisible directement, et protège un programme qui y écrirait encore.
3. `journalctl --disk-usage`. Entre 500 Mo et 1 Go est un choix raisonnable : assez pour enquêter sur plusieurs jours, trop peu pour remplir le disque. Vérifiez que cela couvre votre durée de conservation.
4. `df --output=pcent,target -x tmpfs -x squashfs | awk 'NR>1 && $1+0 > 80'`. Une supervision fait mieux : elle regarde aussi la **vitesse** de remplissage. 70 % qui gagnent 5 points par jour sont plus urgents que 85 % stables depuis un an.

Nettoyage : `sudo rm -r /var/log/atelier /etc/logrotate.d/atelier`.

Pour vous mesurer à une panne complète : [Le site ne répond plus : disque plein](/labs/linux-disque-plein-nginx). Puis faites le point avec le [quiz d'entraînement du cours](/quiz/entrainement-linux-stockage).

## À retenir

- De l'air d'abord, la cause ensuite, une limite toujours.
- Fichier ouvert : `truncate`. Donnée inconnue : on déplace.
- Un disque plein est presque toujours une alerte manquante.

Sources : `logrotate(8)`, `journald.conf(5)`, `truncate(1)`, documentation de Docker (« Prune unused Docker objects », « Configure logging drivers »).
