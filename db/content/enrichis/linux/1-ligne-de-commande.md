=== cours linux-ligne-de-commande
titre: Linux : la ligne de commande sans danger
resume: Se déplacer, lire les droits, comprendre les processus et agir sans casser : les réflexes qui précèdent toute administration.
niveau: beginner
plateforme: linux

=== module Se repérer
=== lecon arborescence | L’arborescence Linux : où est quoi | reading | atelier=25 | linux.shell
- Situer /etc, /var, /home, /usr et /tmp
- Savoir où chercher une configuration ou un journal
- Retrouver à quel paquet appartient un fichier
---
## Pourquoi

Sur un serveur, il n'y a souvent ni bureau ni icônes : seulement une invite de commande. Pour réparer un service, il faut savoir **où** sont sa configuration, ses journaux et ses données. Sous Linux, cela ne se devine pas au hasard : chaque type de fichier a sa place, et cette place est presque la même sur toutes les distributions.

## Comment

### Un seul arbre

Windows donne une lettre à chaque disque. Linux n'a **qu'un seul arbre**, dont la racine s'appelle `/`. Un disque supplémentaire ou une clé USB vient s'accrocher à un dossier de cet arbre : on dit qu'il est **monté**.

| Dossier | Contient | Exemple |
|---|---|---|
| `/etc` | la **configuration** du système, en texte | `/etc/ssh/sshd_config` |
| `/var` | ce qui **varie** : journaux, bases, files d'attente | `/var/log`, `/var/lib/postgresql` |
| `/home` | les dossiers des utilisateurs | `/home/alice` |
| `/root` | le dossier personnel de l'administrateur | `/root/.bashrc` |
| `/usr` | les programmes installés par le système | `/usr/bin/ssh` |
| `/opt`, `/srv` | logiciels ajoutés à part, données servies | `/srv/www` |
| `/tmp` | fichiers temporaires, effacés régulièrement | à ne jamais utiliser pour garder quelque chose |
| `/run` | état du démarrage en cours, en mémoire | `/run/nginx.pid` |
| `/dev` | les périphériques | `/dev/sda` |
| `/proc`, `/sys` | une **vue du noyau**, pas de vrais fichiers | `/proc/meminfo` |

Sur les distributions récentes, `/bin` et `/sbin` sont de simples liens vers `/usr/bin` et `/usr/sbin`. Ne soyez pas surpris de voir le même programme aux deux endroits.

### Se déplacer

```bash
pwd              # où suis-je ?
cd /var/log      # chemin absolu : commence par /
cd nginx         # chemin relatif : part du dossier courant
cd ..            # remonter d'un niveau
cd -             # revenir au dossier précédent
cd               # rentrer chez soi
ls -lah          # tout voir, fichiers cachés compris, tailles lisibles
```

Deux habitudes évitent la moitié des erreurs :

- **la touche Tab** complète les noms : si elle ne complète rien, le chemin est faux ;
- **les guillemets** protègent les espaces : `cd "Mes documents"`.

Attention à la casse : `Rapport.txt` et `rapport.txt` sont deux fichiers différents.

### Lire sans risque

| Besoin | Commande |
|---|---|
| parcourir un fichier (quitter avec `q`) | `less /etc/ssh/sshd_config` |
| voir la fin et suivre en direct | `tail -f /var/log/nginx/error.log` |
| chercher un mot dans toute une configuration | `sudo grep -rn "8080" /etc/nginx` |
| trouver un fichier par son nom | `sudo find /etc -name "*.conf"` |

Aucune de ces commandes ne modifie quoi que ce soit. Voir les fiches [less](/commandes/linux-less), [grep](/commandes/linux-grep) et [find](/commandes/linux-find).

### Remonter d'un service à ses fichiers

Pour un service nommé `nginx`, cherchez dans cet ordre :

1. la configuration : `/etc/nginx` ;
2. les journaux : `/var/log/nginx`, ou `journalctl -u nginx` ;
3. les données : `/var/lib/nginx`, ou l'emplacement écrit dans la configuration.

Et dans l'autre sens, pour savoir d'où vient un fichier :

```bash
dpkg -S /usr/bin/ssh     # Debian, Ubuntu
rpm -qf /usr/bin/ssh     # Rocky, Fedora
```

Une réponse négative veut dire que le fichier n'a pas été installé par un paquet : quelqu'un l'a ajouté à la main. C'est une information précieuse quand on reprend un serveur.

## Risques

- **Modifier un fichier de `/usr` à la main.** Le gestionnaire de paquets l'écrasera à la prochaine mise à jour. Vos réglages vont dans `/etc`.
- **Ranger un fichier utile dans `/tmp`.** Selon la distribution, ce dossier est vidé au redémarrage ou après quelques jours.
- **Confondre `/` et `./`.** Le premier est la racine du système, le second le dossier courant. Avant toute commande qui supprime, tapez `pwd`.

## Cas réel

Une administratrice corrige le port d'écoute d'un outil directement dans `/usr/lib/systemd/system/outil.service`. Tout fonctionne pendant deux mois. Un dimanche, une mise à jour automatique réinstalle le fichier d'origine et le service revient sur l'ancien port. Le lundi, personne ne fait le lien.

La même correction, placée dans `/etc/systemd/system`, aurait survécu : `/etc` appartient à l'administrateur, `/usr` appartient aux paquets.

## Atelier

Utilisez une machine virtuelle de test, Debian ou Ubuntu de préférence.

1. Sans moteur de recherche, trouvez le fichier de configuration du serveur SSH.
2. Affichez les cinq plus gros éléments de `/var/log`.
3. Quel paquet a installé `/usr/bin/ssh` ? Et quels autres fichiers ce paquet a-t-il posés ?
4. Listez les fichiers de `/etc` modifiés pendant les dernières 24 heures.
5. Affichez la taille de `/proc/meminfo` avec `ls -l`, puis son contenu avec `cat`. Qu'est-ce qui est étrange ?

### Corrigé

1. `/etc/ssh/sshd_config`. Ne le confondez pas avec `ssh_config`, sans « d », qui règle le **client**.
2. `sudo du -ah /var/log | sort -h | tail -5`. Sans `sudo`, certains dossiers sont illisibles et le total est faux.
3. `dpkg -S /usr/bin/ssh` répond `openssh-client` ; `dpkg -L openssh-client` liste ses fichiers. Sur Rocky : `rpm -qf`, puis `rpm -ql openssh-clients`.
4. `sudo find /etc -type f -mtime -1`. C'est l'une des premières questions à se poser devant une panne : qu'est-ce qui a changé ?
5. La taille affichée est 0, et pourtant il y a du texte. `/proc` n'est pas sur le disque : le noyau fabrique la réponse au moment où vous lisez.

## À retenir

- `/etc` : la configuration. `/var` : ce qui bouge. `/usr` : aux paquets, pas à vous.
- Tab et `pwd` évitent plus d'accidents que n'importe quel outil.
- Un fichier sans paquet a été posé par quelqu'un : cherchez qui, et pourquoi.

Sources : `hier(7)`, `file-hierarchy(7)`, Filesystem Hierarchy Standard 3.0.

=== lecon lire-les-droits | Lire et corriger les droits | interactive | atelier=35 | linux.permissions
- Lire une ligne de ls -l
- Choisir entre chmod et chown pour corriger un « Permission denied »
- Trouver le dossier du chemin qui bloque l’accès
---
## Pourquoi

« Permission denied » est l'une des erreurs les plus fréquentes sous Linux. Elle a une explication précise, que l'on peut lire. La tentation est de taper `chmod 777` jusqu'à ce que ça marche : l'erreur disparaît, et le fichier devient modifiable par n'importe quel programme de la machine.

## Comment

### Lire `ls -l`

```
-rw-r----- 1 postgres postgres 4096 mars 3 10:12 pg_hba.conf
│└┬┘└┬┘└┬┘   └──┬───┘ └──┬───┘
│ │  │  │      │        └ groupe
│ │  │  │      └ propriétaire
│ │  │  └ autres : aucun droit
│ │  └ groupe : lecture
│ └ propriétaire : lecture, écriture
└ type : - fichier, d répertoire, l lien
```

Le noyau regarde **une seule** des trois cases : propriétaire si c'est vous, sinon groupe si vous en faites partie, sinon autres. Les cases ne s'additionnent pas.

### Fichier ou dossier : les lettres changent de sens

| Lettre | Sur un fichier | Sur un dossier |
|---|---|---|
| `r` | lire le contenu | lister les noms |
| `w` | modifier le contenu | créer, renommer et **supprimer** des entrées |
| `x` | exécuter | **traverser** : atteindre ce qui est dedans |

Deux conséquences surprennent toujours :

- un fichier lisible par tous reste inaccessible si **un seul** dossier du chemin n'est pas traversable ;
- pour supprimer un fichier, il faut le droit d'écrire dans le **dossier**, pas dans le fichier.

### Les chiffres

Chaque case est une somme : lecture 4, écriture 2, exécution 1.

| Valeur | Droits | Usage courant |
|---|---|---|
| `644` | `rw-r--r--` | fichier public en lecture |
| `640` | `rw-r-----` | configuration lisible par un service |
| `600` | `rw-------` | clé privée, mot de passe |
| `755` | `rwxr-xr-x` | dossier ou programme public |
| `750` | `rwxr-x---` | dossier réservé à un groupe |

### La méthode

1. **Qui** exécute ? `id` pour vous, `ps -o user= -p PID` pour un service.
2. **Que** demande-t-il : lire, écrire, traverser ?
3. **Où** cela bloque-t-il ? `namei -l /chemin/complet/fichier` affiche les droits de chaque dossier du chemin, d'un seul coup.
4. **Corriger le plus petit élément fautif** :
   - le fichier appartient à la mauvaise personne : `chown` ;
   - la bonne personne n'a pas le bon droit : `chmod`.
5. **Vérifier en se mettant à sa place** : `sudo -u www-data cat /srv/site/index.html`.

L'étape 5 compte : tester avec `root` ne prouve rien, puisque `root` passe outre presque tous les droits.

### Corriger tout un dossier

```bash
sudo chown -R www-data:www-data /srv/site
sudo chmod -R u=rwX,g=rX,o= /srv/site
```

Le `X` majuscule ne donne le droit d'exécution **qu'aux dossiers** et aux fichiers déjà exécutables. Avec un `x` minuscule, toutes vos images et vos pages deviendraient des programmes.

### Une personne de plus : les ACL

Pour ouvrir un fichier à une seule personne sans changer son groupe :

```bash
sudo setfacl -m u:alice:r /srv/rapports/bilan.txt
getfacl /srv/rapports/bilan.txt
```

Un `+` apparaît alors à la fin des droits dans `ls -l`. Si vous le voyez, `ls` ne dit pas tout : lisez `getfacl`.

Voir les fiches [chmod](/commandes/linux-chmod) et [chown](/commandes/linux-chown).

## Risques

- **`chmod 777`** : tout programme compromis peut modifier le fichier. S'il s'agit d'un script lancé par `root`, l'attaquant devient administrateur.
- **`chown -R` ou `chmod -R` sur un mauvais chemin** : un espace de trop, `chmod -R 755 / srv/site`, et tout le système est touché. Aucune commande n'annule l'opération. Tapez d'abord `ls -ld` sur le chemin exact.
- **Une clé SSH trop ouverte** est refusée par le client : c'est voulu. Remettez `600`.
- **Un groupe ajouté ne s'applique qu'aux nouvelles sessions** : après `usermod -aG`, déconnectez-vous et reconnectez-vous. Et n'oubliez pas le `a` : `usermod -G` seul retire les autres groupes.

## Cas réel

Un site affiche « 403 Forbidden » après un déploiement. Les fichiers sont en `644` : tout le monde peut les lire. Le développeur passe tout le site en `777`, sans effet.

`namei -l` montre la cause en une seconde : le site a été déposé dans `/home/karim/site`, et `/home/karim` est en `700`. Le serveur web ne peut pas traverser ce dossier. Ouvrir le dossier personnel aurait exposé ses clés SSH ; la bonne correction a été de déplacer le site dans `/srv`, puis de remettre `644`.

## Atelier

```bash
sudo useradd -m lecteur
sudo mkdir -p /srv/atelier/docs
echo "bonjour" | sudo tee /srv/atelier/docs/note.txt
sudo chmod 750 /srv/atelier
```

1. Lancez `sudo -u lecteur cat /srv/atelier/docs/note.txt`. Le fichier est pourtant lisible par tous. Qu'est-ce qui bloque ?
2. Donnez l'accès à `lecteur` **sans** l'ouvrir aux autres comptes.
3. `lecteur` peut-il supprimer `note.txt` ? Pourquoi ?
4. Exécutez `sudo chown lecteur:docs /srv/atelier/docs/note.txt`, puis `sudo chmod 040` sur ce fichier. `lecteur` fait partie du groupe `docs`, qui a le droit de lire. Que se passe-t-il ?

### Corrigé

1. `sudo namei -l /srv/atelier/docs/note.txt` : le dossier `atelier` est en `rwxr-x---` et appartient à `root:root`. Pour `lecteur`, c'est la case « autres », vide : il ne peut pas traverser.
2. Avec un groupe :

   ```bash
   sudo groupadd docs
   sudo usermod -aG docs lecteur
   sudo chgrp docs /srv/atelier
   ```

   Vérifiez que `lecteur` lit la note, et que `sudo -u nobody cat …` échoue toujours.
3. Non. Il faudrait le droit `w` sur le dossier `docs`, qui appartient à `root`. Les droits du fichier n'entrent pas en compte.
4. L'accès est refusé. `lecteur` est devenu propriétaire : le noyau ne regarde que la première case, qui est vide, et ne consulte jamais celle du groupe.

Nettoyage : `sudo rm -r /srv/atelier`, `sudo userdel -r lecteur`, `sudo groupdel docs`.

Pour vous entraîner sur une situation complète : [Audit : mot de passe et clé lisibles par tous les comptes](/labs/cyber-secrets-lisibles).

## À retenir

- Une seule case s'applique, et chaque dossier du chemin compte.
- `namei -l` trouve le blocage, `sudo -u` prouve la correction.
- Si `777` « répare », c'est que vous n'avez pas encore trouvé la cause.

Sources : `chmod(1)`, `path_resolution(7)`, `namei(1)`, `acl(5)`.

=== module Processus et sauvegardes
=== lecon processus-et-signaux | Processus et signaux : arrêter proprement | reading | atelier=30 | linux.processes
- Identifier le processus qui consomme une ressource
- Expliquer la différence entre SIGTERM et SIGKILL
- Reconnaître un processus bloqué ou zombie
---
## Pourquoi

Une machine lente ou un programme bloqué se traite en identifiant **le** processus en cause, pas en redémarrant tout. Et l'arrêter brutalement peut abîmer ce qu'il était en train d'écrire.

## Comment

### Ce qu'est un processus

Un **processus** est un programme en cours d'exécution. Il a un numéro unique (**PID**), un propriétaire, et un parent (**PPID**) : le processus qui l'a lancé. Tous descendent du processus 1, `systemd` sur la plupart des distributions.

```bash
ps -ef --forest | less                  # l'arbre complet
pgrep -a nginx                          # les PID d'un programme, avec sa commande
ps -o pid,ppid,user,stat,etime,cmd -p 1234   # tout sur un processus
```

### Trouver le coupable

```bash
ps aux --sort=-%cpu | head -6
ps aux --sort=-%mem | head -6
```

Un piège : dans `ps`, la colonne `%CPU` est une **moyenne depuis le lancement** du processus. Un programme calme depuis trois jours, puis emballé depuis une minute, y paraît innocent. Pour l'instant présent, utilisez `top` (`P` trie par processeur, `M` par mémoire, `q` quitte).

### Comprendre avant d'agir

Demandez à qui appartient le processus. `systemctl status 1234` accepte un PID et répond par le nom du service, s'il y en a un.

- C'est un **service** : passez par `systemctl restart nom`. Le tuer à la main est inutile : systemd peut le relancer aussitôt.
- C'est un **programme lancé par quelqu'un** : prévenez cette personne, puis envoyez un signal.

### Les signaux

Un signal est un petit message envoyé à un processus. `kill` porte mal son nom : il **envoie un signal**, qui n'est pas toujours mortel.

| Signal | Effet habituel | Quand |
|---|---|---|
| `SIGTERM` (15), par défaut | « termine-toi » : le programme range, puis sort | toujours en premier |
| `SIGINT` (2) | comme `Ctrl+C` | programme au premier plan |
| `SIGHUP` (1) | terminal fermé ; beaucoup de services relisent leur configuration | selon la documentation du service |
| `SIGSTOP` / `SIGCONT` | mettre en pause, reprendre | libérer la machine sans perdre le travail |
| `SIGKILL` (9) | le **noyau** supprime le processus, sans le prévenir | dernier recours |

La bonne séquence :

```bash
ps -p 1234 -o pid,user,cmd    # est-ce toujours le bon ?
kill 1234                     # SIGTERM
sleep 10; ps -p 1234          # est-il parti ?
kill -9 1234                  # seulement si le reste a échoué
```

### Lire l'état

La colonne `STAT` de `ps` dit ce que fait le processus :

| État | Sens | Que faire |
|---|---|---|
| `R` | il calcule, ou attend un processeur | normal, sauf si cela dure |
| `S` | il attend un événement | normal : c'est l'état le plus courant |
| `D` | il attend le noyau, souvent un disque ou un partage réseau | chercher le disque ou le partage en panne |
| `T` | en pause | `kill -CONT` le reprend |
| `Z` | **zombie** : mort, mais son parent n'a pas lu son code de sortie | s'occuper du parent |

Un processus en `D` ne réagit en général pas, même à `-9` : il n'obéira que lorsque le noyau aura fini. Un zombie ne consomme ni mémoire ni processeur, et on ne peut pas tuer un mort. Quelques-uns sont sans gravité ; des centaines signalent un parent défectueux.

Voir les fiches [ps](/commandes/linux-ps), [top](/commandes/linux-top) et [kill](/commandes/linux-kill).

## Risques

- **`kill -9` sur une base de données** : elle devra rejouer ses journaux au redémarrage, et des fichiers de verrou peuvent rester. Utilisez son service, et laissez-lui le temps.
- **`pkill` ou `killall` avec un nom trop court** : `pkill -f python` arrête **tous** les programmes Python, y compris des outils du système. Remplacez d'abord `pkill` par `pgrep -a` pour voir la liste.
- **Un PID réutilisé** : les numéros sont recyclés. Celui que vous avez noté il y a une heure désigne peut-être un autre programme.
- **`kill -1`** est une option (le signal 1), mais `kill -9 -1` vise tous vos processus. Écrivez les signaux par leur nom, `kill -TERM 1234`, pour lever le doute.

## Cas réel

Une sauvegarde nocturne ne se termine plus. L'équipe envoie `kill -9` chaque matin, sans effet : le processus reste en état `D`. Un redémarrage règle le problème, qui revient le lendemain.

`ps -o stat,wchan:30,cmd -p PID` indique une attente liée à `nfs`. Le programme écrivait sur un partage réseau dont le serveur avait été éteint. La sauvegarde n'était pas en panne : sa destination l'était. L'état `D` donnait la direction dès le premier jour.

## Atelier

Créez un programme qui sait se ranger :

```bash
cat > ~/propre.sh <<'EOF'
#!/bin/bash
trap 'echo "je range, puis je sors"; rm -f /tmp/propre.lock; exit 0' TERM
touch /tmp/propre.lock
while true; do sleep 1; done
EOF
chmod +x ~/propre.sh
```

1. Lancez `~/propre.sh &`, puis `kill` avec son PID. Le fichier `/tmp/propre.lock` existe-t-il encore ?
2. Recommencez avec `kill -9`. Comparez.
3. Lancez `sha256sum /dev/zero &`, qui occupe un cœur. Trouvez-le avec `top`, mettez-le en pause, vérifiez son état, reprenez-le, puis arrêtez-le.
4. Fabriquez un zombie : `bash -c 'sleep 1 & exec sleep 60' &`. Attendez deux secondes et cherchez-le. Essayez de le tuer.

### Corrigé

1. Non : le programme a reçu SIGTERM et exécuté son nettoyage. Le message apparaît après une seconde au plus, le temps que le `sleep` en cours se termine.
2. Le fichier est toujours là, sans aucun message. C'est ainsi que des verrous orphelins empêchent ensuite un service de redémarrer. Supprimez-le : `rm /tmp/propre.lock`.
3. `kill -STOP PID` : l'état devient `T` et le processeur se libère. `kill -CONT PID` le relance, `kill PID` l'arrête.
4. `ps -eo pid,ppid,stat,cmd | grep defunct` montre l'état `Z`. `kill -9` ne change rien. Le zombie disparaît quand son parent se termine, au bout de 60 secondes : le processus 1 l'adopte et lit son code de sortie.

## À retenir

- `ps` montre une moyenne, `top` montre l'instant.
- SIGTERM d'abord, une vérification, SIGKILL en dernier.
- `D` : cherchez le disque ou le réseau. `Z` : cherchez le parent.

Sources : `ps(1)`, `signal(7)`, `kill(1)`, `proc(5)`.

=== lecon sauvegarder-avant-modifier | Sauvegarder avant de modifier | lab | atelier=35 | linux.shell
- Archiver une configuration avec tar avant une modification
- Valider une configuration avant de l’appliquer
- Revenir en arrière, et vérifier que le retour est complet
---
## Pourquoi

Beaucoup d'incidents suivent une modification. Le problème n'est pas de modifier : c'est de ne plus savoir **ce qu'il y avait avant**. Une copie de dix secondes transforme une nuit de recherche en retour arrière immédiat.

## Comment

### Le cycle à répéter chaque fois

1. **Copier** l'état actuel.
2. **Modifier** une seule chose.
3. **Valider** avec l'outil du service.
4. **Appliquer**, en rechargeant plutôt qu'en redémarrant.
5. **Constater** que le service rend toujours son service.
6. En cas de doute, **revenir en arrière**, puis réfléchir.

### Copier

Pour un seul fichier, `cp -a` garde le propriétaire, les droits et la date :

```bash
sudo cp -a /etc/ssh/sshd_config /root/sshd_config.$(date +%F-%H%M)
```

Pour un dossier entier, une archive :

```bash
A=/root/nginx-$(date +%F-%H%M).tar.gz
sudo tar -czf "$A" /etc/nginx
sudo tar -tzf "$A" | head          # vérifier le contenu
```

Le message `Removing leading '/' from member names` est normal : `tar` enregistre des chemins relatifs, pour que l'archive puisse s'extraire ailleurs.

**Où** ranger la copie ? Hors du dossier modifié, et à l'abri des regards : une configuration contient souvent des mots de passe. `/root` convient bien.

### Valider

| Service | Vérifier sans appliquer |
|---|---|
| nginx | `sudo nginx -t` |
| Apache | `sudo apachectl configtest` |
| SSH | `sudo sshd -t` |
| sudo | `sudo visudo -c` |
| montages (`/etc/fstab`) | `sudo findmnt --verify` |
| unité systemd | `systemd-analyze verify /etc/systemd/system/nom.service` |

Puis `sudo systemctl reload nginx`. Un rechargement garde les connexions en cours ; un redémarrage les coupe.

### Revenir en arrière

```bash
sudo tar -dzf "$A" -C /        # 1. qu'est-ce qui a changé depuis la copie ?
sudo tar -xzf "$A" -C /        # 2. remettre les fichiers d'origine
sudo nginx -t && sudo systemctl reload nginx
```

L'extraction **remet** les anciens fichiers, mais n'**enlève pas** ceux que vous avez ajoutés. Si votre modification a créé un fichier, supprimez-le vous-même.

### Aller plus loin

- `etckeeper` versionne tout `/etc` avec Git : chaque changement devient consultable et comparable.
- Un **instantané** de machine virtuelle, avant une mise à jour majeure, couvre aussi les paquets et les données.

Aucune de ces copies ne remplace une vraie sauvegarde : si le disque meurt, elles meurent avec lui.

Voir la fiche [tar](/commandes/linux-tar).

## Risques

- **Une copie laissée dans un dossier lu automatiquement.** Sur Debian, nginx charge **tout** ce qui se trouve dans `sites-enabled` : `site.conf.bak` y devient un second site.
- **Une extraction au mauvais endroit.** `-C /` écrase sans demander. Listez toujours l'archive avant.
- **Une archive de secrets lisible par tous.** Dans `/tmp` ou un dossier partagé, elle expose clés et mots de passe.
- **Modifier SSH à distance.** Gardez votre session ouverte, et testez la connexion depuis une **seconde** fenêtre avant de fermer la première.

## Cas réel

Avant de modifier un site, un technicien copie `boutique.conf` en `boutique.conf.old`, dans le même dossier `sites-enabled`. Il change le certificat, recharge : aucune erreur, mais l'ancien certificat est toujours servi par moments.

nginx avait chargé les deux fichiers et signalé `conflicting server name`, un simple **avertissement**, que personne n'a lu. La copie de sécurité était devenue la panne. Depuis, les copies vont dans `/root`, et l'équipe lit la sortie de `nginx -t` jusqu'au bout.

## Atelier

Sur une machine de test Debian ou Ubuntu : `sudo apt install -y nginx curl`.

1. Archivez `/etc/nginx` dans `/root` et vérifiez le contenu de l'archive.
2. Cassez la configuration :

   ```bash
   sudo sed -i 's/listen 80 default_server;/listen 80 default_server/' /etc/nginx/sites-available/default
   ```

3. Lancez `sudo nginx -t`, puis `curl -I http://localhost`. Le site est-il en panne ? Pourquoi ?
4. Demandez à `tar` ce qui a changé, puis revenez en arrière.
5. Créez un fichier vide `/etc/nginx/conf.d/essai.conf`, puis extrayez de nouveau l'archive. Le fichier a-t-il disparu ?

### Corrigé

1. Reprenez les trois lignes de la section « Copier ». Gardez la variable `A` dans la même fenêtre, sinon elle sera vide.
2. Le point-virgule manque à la fin de la ligne.
3. `nginx -t` signale une erreur, avec le fichier et la ligne. Le site répond pourtant : nginx tourne encore avec la configuration lue à son démarrage. C'est l'intérêt de valider **avant** de recharger. Le danger est de repartir sans corriger : la panne attendrait le prochain redémarrage.
4. `sudo tar -dzf "$A" -C /` cite `sites-available/default`, dont la taille ou la date diffère. Après l'extraction, `sudo nginx -t` réussit.
5. Il est toujours là. Un retour arrière complet demande de supprimer aussi ce que l'on a ajouté : `sudo rm /etc/nginx/conf.d/essai.conf`.

Faites maintenant le point avec le [quiz d'entraînement du cours](/quiz/entrainement-linux-ligne-de-commande).

## À retenir

- Copier, modifier, valider, appliquer, constater : dans cet ordre.
- Une copie se range hors du dossier de configuration, et hors de portée des autres comptes.
- Extraire une archive ne supprime pas les fichiers ajoutés depuis.

Sources : `tar(1)`, `cp(1)`, documentation de nginx (« Controlling nginx »), `etckeeper(8)`.
