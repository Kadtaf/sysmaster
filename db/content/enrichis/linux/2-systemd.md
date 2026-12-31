=== cours linux-systemd
titre: Linux : services et systemd
resume: Démarrer, activer et diagnostiquer un service, lire son journal, puis écrire sa propre unité systemd.
niveau: intermediate
plateforme: linux

=== module Gérer les services
=== lecon systemctl-bases | systemctl : démarrer, arrêter, activer | lab | atelier=40 | linux.systemd
- Distinguer start et enable
- Lire le statut d’une unité en échec
- Choisir entre reload et restart
---
## Pourquoi

Sur Debian, Ubuntu, Fedora, Rocky ou Arch, **systemd** démarre la machine, puis lance et surveille les services. Bien le piloter évite deux pannes classiques : le service « qui marchait avant le redémarrage », et le redémarrage qui coupe un site à cause d'une virgule.

## Comment

### Démarrer n'est pas activer

Ce sont deux questions indépendantes : le service tourne-t-il **maintenant** ? Démarrera-t-il **au prochain démarrage** de la machine ?

| Commande | Maintenant | Au prochain démarrage |
|---|---|---|
| `systemctl start nginx` | démarre | inchangé |
| `systemctl enable nginx` | inchangé | démarrera |
| `systemctl enable --now nginx` | démarre | démarrera |
| `systemctl disable nginx` | inchangé | ne démarrera pas |
| `systemctl mask nginx` | inchangé | impossible à démarrer, même à la main |

`mask` sert à empêcher qu'un autre service ou une personne ne relance ce que vous avez arrêté volontairement. `unmask` annule.

Autre différence à connaître : sur Debian et Ubuntu, installer un service le démarre et l'active aussitôt. Sur Rocky et Fedora, c'est à vous de le faire.

### Lire un statut

```
$ systemctl status nginx
● nginx.service - A high performance web server
     Loaded: loaded (/usr/lib/systemd/system/nginx.service; enabled; preset: enabled)
     Active: failed (Result: exit-code) since Mon 2026-11-23 10:12:31 CET; 8s ago
    Process: 1234 ExecStartPre=/usr/sbin/nginx -t (code=exited, status=1/FAILURE)
```

Trois lignes à lire dans l'ordre :

1. **Loaded** : quel fichier définit le service, et `enabled` ou `disabled` pour le prochain démarrage.
2. **Active** : l'état présent, et **depuis quand**. Un service « actif depuis 40 secondes » alors que personne n'y a touché vient de planter et d'être relancé.
3. **Process** ou **Main PID** : quelle étape a échoué. Ici `ExecStartPre … -t` : c'est la **vérification de la configuration** qui échoue, pas nginx lui-même.

| État | Sens |
|---|---|
| `active (running)` | un processus tourne |
| `active (exited)` | la tâche est finie avec succès : normal pour certaines unités |
| `inactive (dead)` | arrêté, sans erreur |
| `failed` | arrêté par une erreur |
| `activating (auto-restart)` | il plante, systemd attend avant de le relancer |

### Recharger ou redémarrer ?

- `reload` demande au service de relire sa configuration **sans s'arrêter**. Tous ne le permettent pas.
- `restart` l'arrête, puis le démarre. Si la configuration est fausse, il **reste arrêté**.
- `reload-or-restart` recharge si c'est possible, et redémarre sinon.

Validez toujours la configuration avant (`nginx -t`, `sshd -t`).

### Voir ce que systemd va exécuter

```bash
systemctl cat nginx              # l'unité, avec ses surcharges
systemctl --failed               # tout ce qui est en échec sur la machine
systemctl is-enabled nginx       # une réponse courte, utile dans un script
systemctl list-unit-files --type=service --state=enabled
```

Pour changer un réglage, `sudo systemctl edit nginx` crée une surcharge dans `/etc/systemd/system/nginx.service.d/`. Le fichier livré par le paquet, dans `/usr/lib`, reste intact. Si vous modifiez un fichier d'unité à la main, `sudo systemctl daemon-reload` est nécessaire : sans lui, systemd garde l'ancienne version en mémoire.

Voir la fiche [systemctl](/commandes/linux-systemctl).

## Risques

- **SSH à distance.** Redémarrer le service ne coupe en général pas les sessions déjà ouvertes, mais s'il ne redémarre pas, plus personne ne pourra se connecter. Gardez votre session, et testez depuis une seconde fenêtre. Arrêter le **réseau**, lui, coupe tout de suite.
- **Le nom change selon la distribution** : `ssh` sur Debian et Ubuntu, `sshd` sur Rocky ; `apache2` ou `httpd`.
- **Oublier `enable`.** Rien ne le signale avant le prochain redémarrage, parfois des mois plus tard. Après chaque installation, vérifiez `systemctl is-enabled`.
- **`disable` ne suffit pas à interdire.** Un service désactivé peut encore être lancé par un autre qui en dépend, ou par une *socket*. C'est le rôle de `mask`.

## Cas réel

Un vendredi, un serveur de base de données est réinstallé. Tout est testé, tout fonctionne. Trois mois plus tard, une mise à jour du noyau impose un redémarrage : le serveur revient, la base non. L'application est en panne pendant deux heures, car l'équipe cherche une corruption de données.

`systemctl status` donnait la réponse en une ligne : `inactive (dead)` et `disabled`. Personne n'avait fait d'erreur visible : le service avait été démarré, jamais activé. L'équipe a ajouté une étape à sa procédure : **redémarrer la machine** avant de la déclarer prête.

## Atelier

Sur une machine de test Debian ou Ubuntu, avec nginx et `curl` installés.

1. Arrêtez nginx, puis désactivez-le. Donnez son état présent et son état au prochain démarrage.
2. Remettez les deux en une seule commande.
3. Cassez la configuration en enlevant un point-virgule :

   ```bash
   sudo sed -i 's/listen 80 default_server;/listen 80 default_server/' /etc/nginx/sites-available/default
   ```

   Lancez `sudo systemctl reload nginx`, puis `curl -I http://localhost`. Lancez ensuite `sudo systemctl restart nginx`, puis `curl` de nouveau. Expliquez la différence.
4. Réparez, puis masquez nginx et essayez de le démarrer.

### Corrigé

1. `sudo systemctl stop nginx`, puis `sudo systemctl disable nginx`. `systemctl is-active nginx` répond `inactive`, `is-enabled` répond `disabled`.
2. `sudo systemctl enable --now nginx`.
3. Le rechargement échoue, mais nginx continue avec l'ancienne configuration : le site répond. Le redémarrage l'arrête, puis la vérification échoue : le site est coupé. Même erreur, conséquence très différente.
4. Remettez le point-virgule, vérifiez avec `sudo nginx -t`, puis `sudo systemctl start nginx`. Après `sudo systemctl mask --now nginx`, un `start` répond que l'unité est masquée. Terminez par `sudo systemctl unmask nginx` et `sudo systemctl start nginx`.

## À retenir

- `start` parle de maintenant, `enable` du prochain démarrage.
- Dans un statut, lisez **depuis quand** et **quelle étape**.
- Valider, puis recharger ; redémarrer seulement si nécessaire.

Sources : `systemctl(1)`, `systemd.unit(5)`.

=== lecon journalctl-diagnostic | Comprendre pourquoi un service échoue | interactive | atelier=30 | linux.journald
- Filtrer journald par unité, priorité et démarrage
- Remonter à la première erreur, pas à la dernière
- Savoir quand un filtre cache l’information cherchée
---
## Pourquoi

`systemctl status` n'affiche que les dernières lignes du journal. Or la **cause** est souvent plus haut : les dernières lignes racontent les conséquences. Savoir filtrer le journal, c'est passer de « ça ne marche pas » à « ce fichier, cette ligne ».

## Comment

### Ce que contient le journal

`systemd-journald` rassemble les messages du noyau, de systemd et de tout ce que les services écrivent à l'écran. Chaque message porte des étiquettes : l'unité, le PID, l'heure, la priorité. C'est ce qui permet de filtrer au lieu de fouiller.

Certains services écrivent **aussi**, ou seulement, dans leurs propres fichiers. nginx, par exemple, tient ses accès et ses erreurs dans `/var/log/nginx`. Si le journal est vide, regardez là.

### Les filtres utiles

```bash
journalctl -u nginx -b --no-pager          # cette unité, depuis le démarrage
journalctl -u nginx --since "10 min ago"   # une fenêtre de temps
journalctl -u nginx --since "2026-12-31 14:00" --until "14:10"
journalctl -u nginx -f                     # suivre en direct
journalctl -k -b                           # seulement le noyau
journalctl -b -1 -e                        # la fin du démarrage précédent
journalctl --list-boots                    # les démarrages conservés
```

Pour lire tous les messages, il faut `sudo` ou appartenir au groupe `systemd-journal` (ou `adm` sur Debian). Sans ce droit, `journalctl` ne montre que **vos** messages, avec un simple avertissement.

### Les priorités, et leur piège

| Niveau | Nom | Sens |
|---|---|---|
| 0 à 2 | `emerg`, `alert`, `crit` | système inutilisable ou presque |
| 3 | `err` | erreur |
| 4 | `warning` | avertissement |
| 5, 6 | `notice`, `info` | vie normale |
| 7 | `debug` | détail |

`-p err` affiche le niveau 3 **et** les plus graves. Mais ce filtre ne vaut que si le programme annonce ses priorités. Tout ce qu'un script ou une application écrit simplement à l'écran est enregistré en `info`, même le mot « ERREUR ». Une recherche `-p err` vide ne prouve donc **pas** qu'il n'y a pas d'erreur : refaites-la sans le filtre.

### La méthode

1. **Trouver l'heure** de l'échec dans `systemctl status`.
2. **Lire autour**, dans l'ordre du temps, sans filtre de priorité.
3. **Chercher la première anomalie** : les suivantes en sont souvent des conséquences.
4. **La lire en entier** : chemin, numéro de ligne, « permission denied », « address already in use ».
5. **Formuler une hypothèse**, puis la vérifier avec une commande qui ne modifie rien.

| Message | Première vérification |
|---|---|
| `Address already in use` | `sudo ss -tlnp` : qui occupe le port ? |
| `Permission denied` | `namei -l` sur le chemin, et l'utilisateur du service |
| `No such file or directory` | le chemin exact, faute de frappe comprise |
| `status=203/EXEC` | le programme d'`ExecStart` est introuvable ou non exécutable |
| `Start request repeated too quickly` | conséquence : le premier échec est plus haut |

### Garder les journaux après un redémarrage

Selon la distribution, le journal est écrit sur le disque ou seulement en mémoire. S'il est en mémoire, `journalctl -b -1` ne trouve rien, justement quand on en a besoin.

```bash
ls -d /var/log/journal                    # existe : le journal est conservé
sudo mkdir -p /var/log/journal            # sinon, le créer
sudo systemd-tmpfiles --create --prefix /var/log/journal
sudo journalctl --flush
```

Voir la fiche [journalctl](/commandes/linux-journalctl).

## Risques

- **Les données personnelles.** Un journal contient des adresses IP, des noms de comptes, parfois un mot de passe tapé au mauvais endroit. Relisez avant de copier un extrait dans un ticket ou un forum.
- **Croire un journal muet.** Un service trop bavard est limité : `Suppressed 2540 messages` signale que des lignes manquent.
- **Corriger la dernière ligne.** Augmenter une limite de redémarrage parce que le journal dit « repeated too quickly » ne règle pas la panne : cela la répète plus longtemps.

## Cas réel

Après une mise à jour, nginx refuse de démarrer. La dernière ligne dit `Failed to start A high performance web server`. L'équipe réinstalle le paquet, sans effet.

En remontant de six lignes : `bind() to 0.0.0.0:80 failed (98: Address already in use)`. La mise à jour avait installé Apache comme dépendance d'un autre outil, et Apache avait pris le port 80. nginx n'avait jamais été en cause. Entraînez-vous sur ce cas : [nginx refuse de démarrer : port 80 déjà pris](/labs/linux-port-80-occupe).

## Atelier

Fabriquez un service qui échoue, sans rien installer :

```bash
sudo systemd-run --unit=essai-panne bash -c '
  echo "lecture de la configuration"
  echo "ERREUR : /etc/essai.conf introuvable"
  echo "arret : dependance manquante"
  exit 3'
```

1. Quel est son état ? Quel code de sortie a-t-il rendu ?
2. Quelle ligne donne la cause ? Laquelle est une conséquence ?
3. Lancez `sudo journalctl -u essai-panne -p err`. Voyez-vous « ERREUR » ? Pourquoi ?
4. Écrivez un message avec une vraie priorité : `logger -t essai -p user.err "disque introuvable"`. Retrouvez-le avec un filtre de priorité.
5. Votre journal survivra-t-il à un redémarrage ? Prouvez-le.

### Corrigé

1. `systemctl status essai-panne` : `failed (Result: exit-code)`, avec `status=3`. systemd ajoute parfois un nom convenu à côté du chiffre ; seul le programme sait ce que **son** code 3 veut dire.
2. La cause est « /etc/essai.conf introuvable ». « Dépendance manquante » en découle, et `Failed with result 'exit-code'` ne fait que constater.
3. Non. Le texte écrit par `echo` est enregistré en `info`. C'est le piège du filtre `-p err`.
4. `journalctl -t essai -p err`. Un programme bien écrit fait la même chose, et devient bien plus facile à surveiller.
5. `ls -d /var/log/journal`, puis un redémarrage et `journalctl --list-boots`, qui doit montrer au moins deux lignes.

Nettoyage : `sudo systemctl reset-failed essai-panne`.

## À retenir

- La première erreur explique, la dernière constate.
- `-p err` vide ne veut pas dire « pas d'erreur ».
- Vérifiez **aujourd'hui** que le journal survit au redémarrage.

Sources : `journalctl(1)`, `systemd-journald.service(8)`, `journald.conf(5)`, `syslog(3)`.

=== lecon unite-personnalisee | Écrire sa première unité systemd | lab | atelier=45 | linux.systemd
- Écrire une unité de service minimale
- Choisir une politique de redémarrage adaptée
- Vérifier le service après un plantage et après un redémarrage
---
## Pourquoi

Lancer un programme avec `nohup … &` ne survit ni à un plantage, ni à un redémarrage, et personne d'autre ne sait qu'il existe. Une **unité** apporte le démarrage automatique, la relance, les journaux et un compte dédié, dans un fichier de quinze lignes.

## Comment

### Préparer un compte sans privilèges

```bash
sudo useradd --system --no-create-home --shell /usr/sbin/nologin monapp
```

Ce compte ne peut pas ouvrir de session. Si l'application est compromise, l'attaquant n'hérite que de ses droits, pas de ceux de `root`.

### Écrire l'unité

`sudo systemctl edit --force --full monapp.service` ouvre un éditeur, enregistre dans `/etc/systemd/system`, puis recharge systemd :

```ini
[Unit]
Description=Mon application
Wants=network-online.target
After=network-online.target
StartLimitIntervalSec=120
StartLimitBurst=5

[Service]
Type=exec
User=monapp
WorkingDirectory=/opt/monapp
ExecStart=/opt/monapp/bin/serveur --port 8080
Restart=on-failure
RestartSec=5

[Install]
WantedBy=multi-user.target
```

```bash
systemd-analyze verify /etc/systemd/system/monapp.service
sudo systemctl enable --now monapp
systemctl status monapp
```

### Chaque ligne a une raison

| Ligne | Pourquoi |
|---|---|
| `After=` et `Wants=` | `After` donne l'**ordre**, `Wants` demande que l'autre unité soit **lancée**. Il faut les deux |
| `Type=exec` | `systemctl start` signale une erreur si le programme est introuvable |
| `User=` | sans cette ligne, le service tourne en `root` |
| `ExecStart=` | un chemin **absolu** ; ce n'est pas un shell |
| `Restart=on-failure` | relance après un plantage |
| `RestartSec=5` | laisse respirer la machine entre deux essais |
| `StartLimit…` | abandonne après 5 échecs en 2 minutes, au lieu de boucler sans fin |
| `WantedBy=` | ce que `enable` utilise pour le démarrage de la machine |

**« Ce n'est pas un shell »** : `|`, `>`, `&&` et `~` ne fonctionnent pas dans `ExecStart`. Écrivez un petit script et lancez-le, ou réglez l'unité : la sortie du programme va déjà dans le journal, sans redirection.

### Quelle relance choisir ?

| Valeur | Après un plantage | Après une fin normale (code 0) | Pour |
|---|---|---|---|
| `no` (par défaut) | rien | rien | une tâche ponctuelle |
| `on-failure` | relance | rien | la plupart des services |
| `always` | relance | relance | un service qui ne doit jamais se terminer |

Dans tous les cas, `systemctl stop` reste respecté : systemd ne relance pas ce que vous avez arrêté.

Un détail important : par défaut, systemd abandonne après 5 démarrages en **10 secondes**. Avec `RestartSec=5`, cette limite n'est jamais atteinte, et un service cassé redémarre indéfiniment. C'est pourquoi l'exemple élargit la fenêtre à 120 secondes : le service finit en `failed`, et votre supervision peut le voir.

### Les réglages et les secrets

Placez les réglages dans un fichier à part, `/etc/monapp/env`, lu par `EnvironmentFile=/etc/monapp/env`. Protégez-le (`root`, `600`) : systemd le lit avant de changer de compte. N'écrivez jamais un mot de passe dans l'unité elle-même : tout le monde peut l'afficher avec `systemctl cat`.

### Et pour une tâche planifiée ?

Une sauvegarde nocturne n'est pas un service permanent : c'est un service `Type=oneshot`, lancé par un **timer**. Il remplace `cron`, avec les journaux et le rattrapage d'une exécution manquée (`Persistent=true`).

## Risques

- **Oublier `daemon-reload`** après avoir modifié le fichier avec un autre éditeur : systemd applique l'ancienne version, et vous cherchez une erreur dans la nouvelle.
- **`Restart=always` pour cacher un plantage.** Le service paraît vert, alors qu'il tombe toutes les dix minutes. Surveillez le nombre de relances : `systemctl show monapp -p NRestarts`.
- **Tourner en `root` « pour que ça marche ».** Cherchez plutôt quel fichier manque de droits.

## Cas réel

Une application est lancée depuis deux ans par `@reboot` dans la crontab d'un ancien salarié. Son compte est supprimé, comme le veut la procédure de départ. Au redémarrage suivant, l'application ne revient pas, et personne ne sait comment elle démarrait.

La reprise a pris une journée ; l'unité, vingt minutes. Une unité systemd est aussi une **documentation** : `systemctl cat` dit quoi, avec quel compte, dans quel dossier.

## Atelier

Transformez un petit serveur web en service.

```bash
sudo mkdir -p /srv/bonjour
echo "bonjour" | sudo tee /srv/bonjour/index.html
sudo useradd --system --no-create-home --shell /usr/sbin/nologin bonjour
```

La commande à lancer est `/usr/bin/python3 -m http.server 8080 --directory /srv/bonjour`.

1. Écrivez `bonjour.service`, activez-le et vérifiez avec `curl http://localhost:8080`.
2. Prouvez qu'il ne tourne pas en `root`.
3. Tuez-le avec `kill -9`. Revient-il ? Au bout de combien de temps ?
4. Remplacez le port 8080 par 80 et redémarrez. Que dit le journal ? Que devient le service après une minute ?
5. Revenez à 8080, redémarrez la **machine**, et vérifiez.

### Corrigé

1. Reprenez l'unité de la leçon, avec `User=bonjour` et la commande ci-dessus ; `WorkingDirectory` est inutile ici.
2. `ps -o user,cmd -C python3` affiche le compte `bonjour`.
3. Oui, environ 5 secondes plus tard, avec un nouveau PID. `systemctl show bonjour -p NRestarts` indique 1.
4. Le journal montre `PermissionError` : un compte ordinaire ne peut pas ouvrir un port inférieur à 1024. Après 5 essais, systemd abandonne avec `Start request repeated too quickly`, et l'unité reste en `failed`. La cause est la première erreur, pas cette dernière ligne.
5. Corrigez le port, puis `sudo systemctl daemon-reload` si besoin, `sudo systemctl reset-failed bonjour` et `sudo systemctl restart bonjour`. Après le redémarrage de la machine, `systemctl is-active bonjour` doit répondre `active`. C'est la seule vraie preuve que `enable` a été fait.

Nettoyage : `sudo systemctl disable --now bonjour`, puis supprimez `/etc/systemd/system/bonjour.service`, `/srv/bonjour` et le compte `bonjour`.

Faites maintenant le point avec le [quiz d'entraînement du cours](/quiz/entrainement-linux-systemd).

## À retenir

- Un compte dédié, un chemin absolu, une relance limitée.
- `After` ordonne, `Wants` demande : l'un ne remplace pas l'autre.
- Un service n'est terminé qu'après un redémarrage de la machine réussi.

Sources : `systemd.service(5)`, `systemd.unit(5)`, `systemd.timer(5)`, `systemd.exec(5)`.
