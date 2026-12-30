=== cours ing-linux-systemd-avance
titre: systemd avancé : des services fiables et bornés
resume: Écrire des unités qui démarrent dans le bon ordre, se relancent intelligemment, tournent avec le minimum de droits et ne peuvent pas emporter la machine avec elles.
niveau: advanced
plateforme: linux

=== module Concevoir une unité
=== lecon unites-dependances | Unités, dépendances et ordre | reading | atelier=35 | linux.systemd
- Distinguer dépendance (Wants, Requires) et ordre (After)
- Modifier une unité sans toucher au fichier du paquet
- Expliquer pourquoi un service démarre trop tôt
---
## Pourquoi

« Le service échoue au démarrage, mais marche si je le relance à la main. » C'est presque toujours un problème d'**ordre**, que l'on masque souvent avec un `sleep 30`. Le masque tient jusqu'au jour où le stockage met 31 secondes.

## Comment ça marche

systemd construit un graphe d'unités et démarre **en parallèle** tout ce qui n'est pas explicitement ordonné. Deux questions indépendantes :

| Question | Directives |
|---|---|
| **Qui** faut-il démarrer avec moi ? | `Wants=`, `Requires=`, `BindsTo=` |
| **Quand**, par rapport aux autres ? | `After=`, `Before=` |

`Requires=postgresql.service` seul démarre les deux **en même temps**. Il faut presque toujours écrire aussi `After=postgresql.service`.

- `Wants=` : souhaité ; l'échec de l'autre ne m'empêche pas de démarrer. Le bon choix par défaut.
- `Requires=` : si l'autre échoue à démarrer et que je suis ordonné après lui, je ne démarre pas ; si on l'arrête, je m'arrête.
- `BindsTo=` : encore plus fort, je m'arrête si l'autre disparaît, même tout seul.

### « Démarré » ne veut pas dire « prêt »

`After=` attend que l'autre unité soit **active**. Avec `Type=simple`, une unité est active dès que son processus est lancé, donc bien avant de répondre. C'est le rôle de `Type=notify` : le programme prévient quand il est prêt. Et une application robuste réessaie sa connexion, car la base peut redémarrer à tout moment, pas seulement au démarrage de la machine.

### Le réseau

`network.target` signifie « la pile réseau est en cours de gestion », rien de plus. Pour attendre une adresse : `After=network-online.target` **et** `Wants=network-online.target`. Mieux : un service qui écoute sur `0.0.0.0` n'a pas besoin d'attendre.

### Où écrire

| Emplacement | Pour |
|---|---|
| `/usr/lib/systemd/system` (ou `/lib/…`) | le paquet ; ne jamais modifier |
| `/etc/systemd/system/nom.service.d/*.conf` | vos surcharges |
| `/etc/systemd/system/nom.service` | remplace **entièrement** l'unité du paquet |
| `/run/systemd/system` | temporaire, perdu au redémarrage |

```bash
sudo systemctl edit nginx              # crée une surcharge et recharge
systemctl cat nginx                    # l'unité et ses surcharges, dans l'ordre
systemctl show nginx -p After,Wants    # la valeur effective
systemd-analyze verify ./mon.service   # fautes de syntaxe et directives inconnues
```

Deux règles à connaître : les surcharges s'appliquent par **ordre alphabétique**, la dernière gagne ; et les directives de **liste** s'ajoutent au lieu de remplacer. Pour changer `ExecStart`, videz-la d'abord :

```ini
[Service]
ExecStart=
ExecStart=/usr/local/bin/api --port 8080
```

## Cas réel

Une application Java démarre avant le montage NFS qui contient ses modèles. L'équipe ajoute `sleep 20` dans `ExecStartPre`. Le jour où le serveur NFS est lent, panne générale. La bonne écriture tient en une ligne : `RequiresMountsFor=/srv/modeles`. Elle crée la dépendance **et** l'ordre vers l'unité de montage correspondante, quel que soit le temps nécessaire.

## Risques

- Copier toute l'unité dans `/etc` pour changer une ligne : vous ne recevrez plus les corrections du paquet, y compris de sécurité.
- Des cycles d'ordre : systemd en casse un en supprimant une tâche, parfois la vôtre. Cherchez `ordering cycle` dans le journal.
- `Requires=` par excès de prudence : redémarrer la base arrête toutes les applications qui auraient survécu à une courte coupure.

## Atelier

1. Écrivez `base-lente.service` : `Type=oneshot`, `RemainAfterExit=yes`, `ExecStart=/bin/sleep 10`.
2. Écrivez `appli.service` qui affiche la date, avec `Requires=base-lente.service` seulement. Démarrez-la : quand la date apparaît-elle dans le journal ?
3. Ajoutez `After=`. Comparez.
4. Affichez le graphe du démarrage : `systemd-analyze critical-chain appli.service`.

### Corrigé

2. Immédiatement : dépendance sans ordre. 3. Après dix secondes : une unité `oneshot` n'est active qu'une fois sa commande terminée, ce qui en fait un bon choix pour une préparation. 4. La chaîne n'affiche que les unités liées par un ordre, et le temps que chacune a coûté.

## À retenir

- `Wants=` + `After=` : la paire à utiliser par défaut.
- Un `sleep` dans une unité est un défaut de conception qui attend son heure.
- `systemctl cat` avant toute modification.

Sources : `systemd.unit(5)`, page « Running Services After the Network Is Up » du projet systemd.

=== lecon service-robuste | Écrire un service robuste et sans privilèges | interactive | atelier=60 | linux.systemd, linux.security
- Choisir le type de service adapté au programme
- Régler la relance pour qu’elle répare sans masquer
- Réduire la surface d’attaque et la mesurer
---
## Pourquoi

Une unité de cinq lignes fait démarrer un programme. Une unité **de production** dit aussi que faire quand il plante, quand il se bloque, quand il est compromis. C'est là que se joue la différence entre une alerte et une nuit blanche.

## Comment

### Le bon type

| Type | Actif quand | Pour |
|---|---|---|
| `simple` | le processus est lancé | rarement le meilleur choix |
| `exec` | le programme a bien été exécuté | la plupart des démons modernes |
| `notify` | le programme envoie `READY=1` | tout programme qui le permet |
| `oneshot` | la commande est terminée | préparation, tâche planifiée |
| `forking` | le parent se termine | anciens démons, avec `PIDFile=` |

Avec `simple`, une faute dans le chemin d'`ExecStart` n'est pas vue par `systemctl start`, qui annonce un succès. `exec` le détecte.

### Une relance réfléchie

```ini
[Unit]
StartLimitIntervalSec=300
StartLimitBurst=5

[Service]
Restart=on-failure
RestartSec=5
WatchdogSec=30
TimeoutStopSec=60
```

- `on-failure` relance après un plantage, pas après un arrêt propre.
- `RestartSec` évite de marteler une base qui redémarre.
- Au-delà de 5 échecs en 5 minutes, systemd **abandonne** : l'unité passe en échec et votre supervision alerte. Une relance infinie cacherait la panne.
- `WatchdogSec` relance un programme **bloqué mais vivant**. Il doit envoyer un battement régulier (`WATCHDOG=1`) : ne l'activez pas sur un programme qui l'ignore.
- `TimeoutStopSec` : après l'arrêt demandé (SIGTERM), délai avant SIGKILL. Une base de données peut avoir besoin de plusieurs minutes.

Limitez aussi l'effet de foule : si 200 clients se reconnectent exactement toutes les 5 secondes, ils écrasent le serveur qui revient. Côté application, un délai croissant **avec une part de hasard** règle le problème.

### Le moindre privilège

```ini
[Service]
User=api
NoNewPrivileges=yes
ProtectSystem=strict
ProtectHome=yes
PrivateTmp=yes
PrivateDevices=yes
ProtectKernelTunables=yes
ProtectKernelModules=yes
ProtectControlGroups=yes
RestrictAddressFamilies=AF_INET AF_INET6 AF_UNIX
CapabilityBoundingSet=
SystemCallFilter=@system-service
StateDirectory=api
```

`ProtectSystem=strict` rend tout le système en lecture seule ; `StateDirectory=api` crée `/var/lib/api`, avec le bon propriétaire, et l'ouvre en écriture. Pour écouter sur un port inférieur à 1024 sans être root : `AmbientCapabilities=CAP_NET_BIND_SERVICE`, avec la même valeur dans `CapabilityBoundingSet=`.

Mesurez : `systemd-analyze security api.service` donne une note d'exposition de 0 (très protégé) à 10. Ce n'est pas un objectif en soi, mais une liste de questions à se poser.

### Les secrets

Une variable d'environnement se lit dans `/proc/<pid>/environ`, et fuit dans les rapports d'erreur. Préférez `LoadCredential=cle:/etc/api/cle` : le programme lit le fichier dans `$CREDENTIALS_DIRECTORY`, inaccessible aux autres comptes.

## Cas réel

Après l'ajout de `ProtectSystem=strict`, un service échoue avec « Read-only file system ». L'équipe retire la protection. La bonne réponse était dans le message : il écrivait dans `/opt/api/cache`. `CacheDirectory=api` et un paramètre de l'application ont suffi. Le durcissement avait révélé qu'un programme écrivait dans son propre code, ce qu'exploite tout attaquant pour s'installer durablement.

## Risques

- Tout activer d'un coup : si le service tombe, vous ne saurez pas quelle ligne est en cause. Ajoutez par groupes de trois, testez, y compris les fonctions rares (export mensuel, rechargement).
- `SystemCallFilter` tue le programme au premier appel interdit ; le journal du noyau l'indique par `SECCOMP`. Testez avec `SystemCallErrorNumber=EPERM`.
- `Restart=always` sur un service qui corrompt des données aggrave la corruption à chaque tour.

## Atelier

Écrivez l'unité complète d'un petit serveur, `python3 -m http.server 8080 --directory /srv/demo`.

1. Commencez par l'unité minimale. Notez la note de `systemd-analyze security`.
2. Ajoutez un utilisateur dédié et le durcissement, par étapes. Visez une note inférieure à 3.
3. Tuez le processus avec `kill -9` six fois rapidement. Que devient l'unité ? Comment la remettre en route ?
4. Prouvez que le service ne peut pas écrire dans `/etc` ni lire `/home`.

### Corrigé

2. `DynamicUser=yes` crée un compte éphémère et active d'office plusieurs protections ; il convient bien à un service sans données permanentes.
3. Après avoir dépassé `StartLimitBurst`, l'unité reste en échec (`start-limit-hit`). `systemctl reset-failed` remet le compteur à zéro, puis `start`. En incident, comprenez la cause **avant**.
4. `sudo systemd-run --pty -p ProtectSystem=strict -p ProtectHome=yes -p DynamicUser=yes bash` ouvre un shell dans les mêmes conditions : `touch /etc/x` et `ls /home` échouent. C'est aussi la meilleure façon de déboguer un durcissement.

## À retenir

- Une relance doit être limitée, sinon elle masque la panne.
- Durcissez par étapes et mesurez.
- « Read-only file system » est un renseignement, pas un obstacle à supprimer.

Sources : `systemd.service(5)`, `systemd.exec(5)`, `systemd-analyze(1)`.

=== module Borner et planifier
=== lecon limites-ressources | Borner la mémoire, le processeur et les disques | reading | atelier=40 | linux.systemd, linux.kernel
- Fixer une limite à partir d’une mesure, et non d’une intuition
- Protéger un service critique de ses voisins
- Vérifier qu’une limite est réellement en vigueur
---
## Pourquoi

Sur un serveur partagé, le comportement du pire programme devient celui de tous. Borner chaque service transforme « le serveur est tombé » en « le rapport nocturne a été interrompu ».

## Comment

### Mesurer d'abord

```bash
systemctl show rapport -p MemoryPeak,MemoryCurrent,CPUUsageNSec
systemd-cgtop -m
```

`MemoryPeak` (systemd 255 et suivants, noyau 5.19 au moins) garde le maximum atteint depuis le démarrage. Observez une période **complète** : fin de mois, soldes, sauvegarde. Puis prenez une marge, par exemple 30 %, et écrivez d'où vient le chiffre.

### Choisir la bonne directive

| Besoin | Directive | Nature |
|---|---|---|
| Freiner une dérive | `MemoryHigh=` | souple : ralentit et récupère |
| Arrêter une fuite | `MemoryMax=` | stricte : OOM kill dans le service |
| Garantir de la mémoire | `MemoryLow=`, `MemoryMin=` | protège de la reprise |
| Partager le processeur | `CPUWeight=` | relatif, sans gaspillage |
| Plafonner le processeur | `CPUQuota=` | absolu, crée de la latence |
| Partager le disque | `IOWeight=` | relatif, selon l'ordonnanceur |
| Plafonner le disque | `IOReadBandwidthMax=`, `IOWriteIOPSMax=` | absolu |
| Limiter les processus | `TasksMax=` | strict |

**Préférez les poids aux quotas.** Un poids laisse la machine pleinement utilisable quand le voisin dort. Un quota bride même quand rien d'autre ne tourne ; il se justifie pour facturer, ou pour que les performances d'aujourd'hui soient celles de demain.

`IOWeight` a une condition souvent oubliée : il lui faut l'ordonnanceur `bfq`, ou le contrôleur `io.cost` du noyau configuré pour ce disque. Sur un disque NVMe sans ordonnanceur (`none`), il est simplement sans effet. Vérifiez : `cat /sys/block/sda/queue/scheduler`. Les plafonds absolus fonctionnent, eux, partout.

### Raisonner par tranches

Une *slice* regroupe des services. Donner `MemoryMax=4G` à `lots.slice`, puis `Slice=lots.slice` à chaque traitement, borne l'ensemble sans borner chacun.

### Appliquer et vérifier

```bash
sudo systemctl edit rapport     # [Service] MemoryHigh=1G, MemoryMax=1500M, CPUWeight=20
systemctl show rapport -p MemoryMax,CPUWeight
cat /sys/fs/cgroup/system.slice/rapport.service/memory.max
```

Après une écriture à la main dans `/etc`, `systemctl daemon-reload` est indispensable. `systemctl set-property` applique et enregistre en une fois, sans redémarrer ; avec `--runtime`, le réglage disparaît au redémarrage, ce qui est idéal en plein incident.

## Cas réel

Un outil d'indexation rend un site inutilisable chaque matin. Première réaction : le déplacer à 3 h, ce qui le met en conflit avec la sauvegarde. Deuxième : `CPUQuota=20%`, et l'indexation déborde sur la journée. Bonne réponse : `CPUWeight=20` et `IOWeight=20`. L'indexation prend tout ce qui est libre, et cède dès qu'un visiteur arrive. Le lab du cours sur les performances vous fait mener cette enquête.

## Risques

- Un `MemoryMax` trop serré provoque des redémarrages en boucle qui ressemblent à un bogue. Surveillez `memory.events`.
- Une limite sans propriétaire ni justification devient un piège dans deux ans. Commentez la surcharge : date, mesure, auteur.
- `MemoryMin` sur plusieurs services peut dépasser la mémoire réelle : le noyau ne pourra plus rien reprendre, et l'OOM killer interviendra plus tôt.

## Atelier

1. Lancez deux charges : `systemd-run --unit=gentil -p CPUWeight=20 stress-ng --cpu 0 --timeout 90s` et la même, `--unit=normal`, sans réglage.
2. Observez avec `systemd-cgtop`. Arrêtez `normal`. Que fait `gentil` ?
3. Refaites avec `CPUQuota=20%`. Quelle différence quand il est seul ?
4. Pendant l'exécution, changez le poids avec `systemctl set-property --runtime`.

### Corrigé

2. Avec 20 contre 100 (valeur par défaut), `gentil` reçoit environ un sixième, puis tout dès qu'il est seul. 3. Avec le quota, il reste à 20 % d'un cœur, machine vide ou non. `CPUQuota` se compte par cœur : 200 % signifie deux cœurs.

## À retenir

- Mesurer, ajouter une marge, écrire pourquoi.
- Des poids pour cohabiter, des plafonds pour protéger.
- Une limite non vérifiée dans le cgroup est une intention, pas une limite.

Sources : `systemd.resource-control(5)`, documentation du noyau « Control Group v2 ».

=== lecon lab-memoire-voisin | Lab : la base tuée chaque nuit | lab | atelier=45 | linux.systemd, linux.kernel, linux.journald
- Distinguer la victime du coupable dans une trace de l’OOM killer
- Protéger une base de données en bornant son voisin
---
## Pourquoi

Vous avez vu qu'en manque de mémoire, le noyau tue souvent la mauvaise cible. Ici, vous intervenez pour de vrai, avec les traces, les mesures et la pression d'une base arrêtée.

## Comment

Ouvrez le lab [« La base est tuée chaque nuit, mais ce n'est pas elle »](/labs/ing-linux-memoire-voisin-bruyant).

Avant de taper une commande qui modifie quelque chose, écrivez votre hypothèse en une phrase. Les commandes `free`, `dmesg` et `top` y sont disponibles.

Utilisez les indices s'il le faut : ce lab est un entraînement. Réussissez-le ensuite **sans aide**, car c'est la règle des certifications Expert.

## Ce que vous devez savoir expliquer ensuite

1. Pourquoi le noyau a-t-il choisi PostgreSQL ?
2. Pourquoi augmenter la mémoire du serveur n'aurait fait que retarder l'incident ?
3. Pourquoi votre limite protège-t-elle aussi les autres services ?

## Risques

Relancer la base sans traiter la cause : le ticket se ferme, et se rouvre la nuit suivante.

=== lecon timers | Planifier avec les timers | reading | atelier=30 | linux.systemd
- Remplacer une tâche cron par un timer fiable
- Garantir qu’une exécution manquée est rattrapée et qu’un échec se voit
- Éviter que tout le parc démarre à la même seconde
---
## Pourquoi

La panne la plus coûteuse d'une tâche planifiée n'est pas l'échec : c'est l'échec **silencieux**. On découvre que la sauvegarde ne tourne plus le jour où l'on en a besoin.

## Comment

Un timer déclenche un service du même nom.

```ini
# /etc/systemd/system/sauvegarde.service
[Unit]
Description=Sauvegarde quotidienne
OnFailure=alerte@%n.service

[Service]
Type=oneshot
User=sauvegarde
ExecStart=/usr/local/bin/sauvegarde
IOSchedulingClass=idle
CPUWeight=20
TimeoutStartSec=4h
```

```ini
# /etc/systemd/system/sauvegarde.timer
[Timer]
OnCalendar=*-*-* 02:30:00
RandomizedDelaySec=20min
Persistent=true

[Install]
WantedBy=timers.target
```

C'est le **timer** que l'on active : `systemctl enable --now sauvegarde.timer`.

| Besoin | cron | timer |
|---|---|---|
| Rattraper une exécution manquée | non (anacron à part) | `Persistent=true` |
| Éviter deux exécutions simultanées | à écrire (`flock`) | intégré |
| Voir la sortie | courrier local, souvent perdu | `journalctl -u sauvegarde` |
| Limiter les ressources | non | oui |
| Alerter en cas d'échec | à écrire | `OnFailure=` |
| Étaler sur un parc | à écrire | `RandomizedDelaySec=` |

```bash
systemctl list-timers --all                          # prochaine et dernière exécution
systemd-analyze calendar 'Mon..Fri 08:00' --iterations=3   # vérifier l'expression
systemctl start sauvegarde.service                   # tester tout de suite, dans les vraies conditions
```

### Superviser l'absence

`OnFailure=` prévient d'un échec. Il ne dit rien si le timer a été désactivé ou si la machine est éteinte. La seule surveillance sûre est **inversée** : la tâche réussie envoie un signal à un système externe, et c'est son **absence** qui déclenche l'alerte. Exigez-la pour toute sauvegarde.

## Cas réel

Une entreprise perd son serveur de fichiers. La tâche cron de sauvegarde existait. Depuis la rotation d'un mot de passe, quatre mois plus tôt, elle échouait. La sortie partait dans `/var/mail/root`, que personne ne lisait. Un simple contrôle « date de la dernière sauvegarde réussie : moins de 26 heures » aurait suffi.

## Risques

- `OnCalendar` suit le fuseau de la machine. Le passage à l'heure d'été saute ou répète une heure : évitez 2 h–3 h pour ce qui ne doit pas être doublé, ou ajoutez `UTC` à l'expression.
- `Persistent=true` déclenche au démarrage toutes les tâches manquées : avec `RandomizedDelaySec`, elles ne se bousculent pas.
- Un environnement différent du vôtre : pas de `.bashrc`, un `PATH` court. Écrivez des chemins complets.

## Atelier

1. Transformez cette ligne cron en timer : `0 */6 * * 1-5 /usr/local/bin/export`.
2. Écrivez `alerte@.service`, qui note l'unité en échec dans un fichier. Provoquez un échec.
3. Désactivez le timer. Votre alerte le voit-elle ? Que proposez-vous ?

### Corrigé

1. `OnCalendar=Mon..Fri 00/6:00`. Vérifiez avec `systemd-analyze calendar`.
2. `ExecStart=/bin/sh -c 'echo "$(date -Is) échec de %i" >> /var/log/alertes'`. Le `%n` de `OnFailure=alerte@%n.service` transmet le nom complet.
3. Non, et c'est le point essentiel : il faut un contrôle externe de l'âge du dernier succès.

## À retenir

- Un timer : journal, limites, rattrapage et alerte, sans rien écrire.
- Surveillez l'**absence de succès**, pas seulement l'échec.

Sources : `systemd.timer(5)`, `systemd.time(7)`.

=== lecon journald-exploitation | Journaux : chercher vite, garder juste ce qu’il faut | interactive | atelier=35 | linux.journald
- Interroger le journal par champ plutôt qu’avec grep
- Fixer une rétention adaptée et vérifiable
- Centraliser sans perdre de messages
---
## Pourquoi

En incident, la question n'est pas « y a-t-il des journaux ? » mais « combien de temps faut-il pour y trouver la réponse ? ». Et après un piratage, les journaux **locaux** ne prouvent rien : l'attaquant les a peut-être modifiés.

## Comment

### Des champs, pas du texte

Chaque entrée porte des champs fiables, ajoutés par journald et non par le programme : `_PID`, `_UID`, `_SYSTEMD_UNIT`, `_BOOT_ID`, `PRIORITY`.

```bash
journalctl -u api -p err --since '1 hour ago'
journalctl _UID=1001 --since today
journalctl _SYSTEMD_UNIT=ssh.service + SYSLOG_IDENTIFIER=sudo   # + signifie OU
journalctl -u api -o json | jq -r '.MESSAGE' | sort | uniq -c | sort -rn | head
journalctl --since '03:10' --until '03:25'    # tout, de tous les services, autour de l'incident
```

La dernière est souvent la plus utile : regardez ce qui se passait **ailleurs** à la même minute. Pour cela, les horloges doivent être synchronisées : `timedatectl`, `chronyc tracking`.

### Rétention

```ini
# /etc/systemd/journald.conf.d/retention.conf
[Journal]
Storage=persistent
SystemMaxUse=2G
SystemKeepFree=5G
MaxRetentionSec=30day
```

Par défaut, journald limite aussi le débit : 10 000 messages en 30 secondes et par service, puis il en **écarte**, et le signale par « Suppressed N messages ». Ce réglage protège la machine ; ne le supprimez pas, corrigez le programme bavard.

La durée de conservation n'est pas qu'une question de place. Les journaux contiennent des adresses IP et des identifiants : ce sont des données personnelles. La CNIL recommande de conserver les journaux de sécurité entre six mois et un an dans le cas général. Écrivez votre durée, et la raison.

### Centraliser

Un collecteur sur chaque serveur (rsyslog, Vector, Fluent Bit, Alloy) envoie vers un dépôt commun (Loki, OpenSearch, SIEM). Quatre exigences :

1. **Chiffrement et authentification** du transport : des journaux en clair sur le réseau sont une fuite.
2. **Tampon sur disque** côté émetteur : sinon, une coupure de cinq minutes perd précisément les cinq minutes intéressantes.
3. **Droits séparés** : un administrateur de serveur ne doit pas pouvoir effacer le dépôt.
4. **Format structuré** (JSON), avec un identifiant de requête qui traverse tous les services.

## Cas réel

Une panne de paiement a duré 40 minutes, dont 35 à chercher sur six serveurs. Après centralisation, avec un identifiant de requête commun, la même classe d'incident se diagnostique en deux minutes. Le gain ne vient pas de l'outil, mais de cet identifiant.

## Risques

- Journaliser un mot de passe, un jeton ou un numéro de carte : il est copié partout, y compris dans les sauvegardes. Filtrez à la **source**.
- Un niveau `debug` oublié en production peut remplir un disque en une nuit.
- `journalctl --vacuum-time` ne nettoie que les fichiers archivés. Et n'effacez rien pendant une enquête.

## Atelier

1. Vérifiez que votre journal est persistant, puis retrouvez toutes les commandes `sudo` d'hier.
2. Créez la configuration de rétention ci-dessus. Prouvez qu'elle est active.
3. Écrivez un service qui produit 50 000 lignes d'un coup. Combien sont enregistrées ? Où est-ce signalé ?

### Corrigé

1. `ls -d /var/log/journal`, puis `journalctl _COMM=sudo --since yesterday --until today`.
2. `systemctl restart systemd-journald`, puis `journalctl --disk-usage` et `systemd-analyze cat-config systemd/journald.conf`, qui montre tous les fichiers lus.
3. Environ 10 000, plus selon l'espace libre, et une ligne « Suppressed … messages from … » dans le journal de `systemd-journald`.

## À retenir

- Filtrez par champ et par heure, pas par mot.
- Des horloges synchronisées valent mieux qu'un outil de plus.
- Un journal que l'attaquant peut effacer n'est pas une preuve.

Sources : `journalctl(1)`, `journald.conf(5)`, recommandation de la CNIL relative à la journalisation (2021).

=== lecon quiz-systemd | Quiz : systemd avancé | quiz | atelier=20 | linux.systemd
- Vérifier vos réflexes sur l’ordre, la relance et les limites
---
## Pourquoi

Les erreurs sur systemd ont un point commun : elles ne se voient qu'au redémarrage, ou la nuit. Ce quiz vérifie que vous les repérez **à la lecture** d'une unité.

## Comment

Ouvrez le [quiz « systemd avancé »](/quiz/ing-quiz-systemd-avance). Visez 80 %.

## Risques

Une bonne réponse par élimination ne compte pas : assurez-vous de pouvoir expliquer pourquoi les autres sont fausses.
