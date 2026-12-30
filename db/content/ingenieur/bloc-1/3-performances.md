=== cours ing-linux-performances
titre: Performances Linux : mesurer, expliquer, corriger
resume: Une méthode pour passer de « c’est lent » à une cause prouvée, puis à une correction mesurée : processeur, mémoire, disque, réseau, traçage et dimensionnement.
niveau: advanced
plateforme: linux

=== module La méthode
=== lecon methode-performance | Une méthode avant les outils | reading | atelier=40 | linux.performance
- Transformer une plainte en mesure
- Dérouler la méthode USE sur chaque ressource
- Lire des percentiles et se méfier des moyennes
---
## Pourquoi

Sans méthode, on fait ce que l'on sait faire : on regarde `top`, on redémarre, on ajoute de la mémoire. Parfois cela marche, et on n'apprend rien. Une méthode garantit deux choses : ne rien oublier, et savoir **quand s'arrêter**.

## Comment

### 1. Cadrer le problème

Avant toute commande, obtenez cinq réponses :

1. Qu'est-ce qui est lent, **exactement** ? (une page, une requête, tout)
2. Depuis quand ? Qu'est-ce qui a changé ?
3. Pour qui ? (tous, un site, un seul utilisateur)
4. De combien ? (« 8 s au lieu de 0,5 »)
5. Quelle valeur serait acceptable ?

Sans la dernière, vous ne saurez jamais si vous avez terminé.

### 2. La méthode USE

Proposée par Brendan Gregg. Pour **chaque ressource**, trois questions :

| | Utilisation | Saturation | Erreurs |
|---|---|---|---|
| Sens | part du temps occupé | travail qui attend | échecs |
| Processeur | `mpstat -P ALL 1` | `vmstat 1` (colonne r), PSI | rare |
| Mémoire | `free -m` (available) | `si`/`so`, PSI, OOM | `dmesg` |
| Disque | `iostat -xz 1` (%util) | `aqu-sz`, `await` | `dmesg`, `smartctl` |
| Réseau | `sar -n DEV 1` | pertes, retransmissions | `ip -s link` |

Commencez par les **erreurs** (rapides à voir, souvent décisives), puis la saturation. Une ressource utilisée à 100 % sans file d'attente ne gêne personne ; une ressource à 60 % avec une longue file, si.

### 3. PSI : la mesure directe de l'attente

```
$ cat /proc/pressure/io
some avg10=42.10 avg60=38.77 avg300=12.05 total=918273645
full avg10=31.02 avg60=28.40 avg300=8.91  total=612345678
```

`some` : part du temps où **au moins une** tâche attendait. `full` : où **toutes** les tâches actives attendaient, donc du temps perdu pour tout le monde. PSI existe pour `cpu`, `memory` et `io`, y compris par cgroup. C'est la meilleure réponse à « la machine souffre-t-elle, et de quoi ? ».

### 4. Côté service : RED

USE regarde les ressources, RED regarde ce que vit l'utilisateur : **R**ate (requêtes par seconde), **E**rrors, **D**uration. On commence par RED pour confirmer le problème, on continue par USE pour trouver la cause.

### 5. Moyennes et percentiles

100 requêtes : 95 en 20 ms, 5 en 4 s. Moyenne : 219 ms, valeur que **personne** n'a vécue. Médiane (p50) : 20 ms. p99 : 4 s. Si une page fait 50 appels, la probabilité d'en rencontrer au moins un parmi les 5 % lents dépasse 92 %. Voilà pourquoi des utilisateurs se plaignent alors que « la moyenne est bonne ».

On ne fait **pas la moyenne de percentiles** : le p99 de dix serveurs n'est pas la moyenne de leurs p99. Il faut agréger les histogrammes.

### 6. Une hypothèse, un changement, une mesure

Changez une seule chose, mesurez dans les mêmes conditions, revenez en arrière si le gain n'est pas là. Un réglage conservé « au cas où » est une dette.

## Les soixante premières secondes

```bash
uptime                      # charge : monte-t-elle ?
dmesg -T | tail             # erreurs, OOM, disque
vmstat 1 5                  # r, si/so, wa
mpstat -P ALL 1 3           # un seul cœur saturé ?
pidstat 1 3                 # qui consomme ?
iostat -xz 1 3              # disques
free -m                     # available
sar -n DEV 1 3              # réseau
sar -n TCP,ETCP 1 3         # retransmissions
top                         # vue d'ensemble, en dernier
```

La première ligne de `vmstat` et d'`iostat` est une moyenne **depuis le démarrage** : ignorez-la.

## Cas réel

« Le site est lent depuis lundi. » RED : p50 inchangé, p99 passé de 0,3 à 6 s, uniquement sur la recherche. USE : processeur 30 %, mémoire correcte, disque à 100 % avec 40 requêtes en attente, toutes les 10 minutes. `pidstat -d` désigne un nouvel agent d'inventaire, déployé… lundi. Durée de l'enquête : douze minutes, sans rien redémarrer.

## Risques

- **L'effet lampadaire** : chercher là où l'on a un outil, et non là où est le problème.
- Confondre corrélation et cause. « Le processeur monte quand c'est lent » peut être une conséquence.
- Mesurer après avoir redémarré : la preuve a disparu. Prenez les mesures d'abord, même si l'on vous presse ; une minute suffit.

## Atelier

1. Écrivez un script `soixante.sh` qui enregistre les dix commandes dans un fichier daté. Limitez-le à une minute au total.
2. Lancez-le à vide : c'est votre **référence**.
3. Demandez à quelqu'un (ou tirez au sort) de lancer l'une de ces charges : `stress-ng --cpu 0`, `stress-ng --hdd 2`, `stress-ng --vm 2 --vm-bytes 90%`. Identifiez-la avec votre seul fichier.

### Corrigé

Le processeur se reconnaît à `r` supérieur au nombre de cœurs, avec `us` élevé ; le disque à `wa`, `b` et `await` ; la mémoire à `available` proche de zéro, `si`/`so` actifs, et souvent un `wa` élevé **par ricochet**. Ce dernier cas trompe beaucoup de monde : le disque travaille, mais la cause est la mémoire.

## À retenir

- Cadrer, puis erreurs, saturation, utilisation.
- Un percentile décrit des utilisateurs, une moyenne ne décrit personne.
- Sans référence prise quand tout va bien, vous comparez à un souvenir.

Sources : Brendan Gregg, « The USE Method » (brendangregg.com) ; documentation du noyau « PSI - Pressure Stall Information ».

=== module Ressource par ressource
=== lecon analyse-processeur | Processeur : occupé, mais à quoi ? | interactive | atelier=40 | linux.performance
- Distinguer temps utilisateur, système, attente et temps volé
- Trouver la fonction qui consomme, pas seulement le processus
- Reconnaître un goulot sur un seul cœur
---
## Pourquoi

« Processeur à 100 % » peut être une excellente nouvelle (la machine travaille) ou un gaspillage. Il faut savoir **dans quel code** passe le temps.

## Comment

### Les colonnes

| Colonne | Sens | Si elle domine |
|---|---|---|
| `us` | code des programmes | profiler l'application |
| `sy` | noyau, pour le compte des programmes | trop d'appels système, de threads, de petits paquets |
| `wa` | libre, mais une entrée-sortie est attendue | voir le disque |
| `st` | volé par l'hyperviseur | hôte surchargé, ou crédits cloud épuisés |
| `si` | interruptions logicielles | trafic réseau intense |

`wa` est du temps **libre** : ajoutez un calcul, il l'utilisera. Un `wa` à zéro ne prouve donc pas que le disque va bien.

### Un cœur peut cacher les autres

Sur 16 cœurs, un programme à un seul thread qui sature affiche 6 % d'utilisation globale. `mpstat -P ALL 1` montre un cœur à 100 %. Ajouter des cœurs n'y changera rien. C'est la **loi d'Amdahl** : si 20 % d'un travail ne se parallélise pas, on n'ira jamais plus de 5 fois plus vite, quel que soit le nombre de cœurs.

### De plus près

```bash
pidstat -u -t 1 5                 # par thread
sudo perf top                     # fonctions en direct
sudo perf record -F 99 -a -g -- sleep 30
sudo perf report --stdio | head -60
```

`perf` interrompt chaque cœur 99 fois par seconde et note la pile d'appels : c'est un sondage. 99 et non 100, pour ne pas se synchroniser avec des tâches périodiques. Son coût est faible, et on l'utilise couramment en production.

Le **flame graph** représente ces piles : la **largeur** est la part de temps, la hauteur la profondeur d'appel. On cherche les plateaux larges. L'axe horizontal n'est pas le temps.

### File d'attente et latence

Quand l'utilisation approche 100 %, l'attente n'augmente pas en ligne droite, elle explose. Pour un modèle simple à un seul serveur, le temps de réponse vaut *service / (1 - utilisation)* : à 50 %, le double ; à 80 %, cinq fois ; à 95 %, vingt fois. D'où la règle de garder de la marge sur tout ce qui répond à des humains.

## Cas réel

Après une mise à jour, une API consomme deux fois plus de processeur à trafic égal. `perf report` : 41 % dans une bibliothèque d'expressions régulières. Une expression était recompilée à chaque requête. Une ligne à déplacer, trois serveurs économisés.

## Risques

- Des symboles manquants (`[unknown]`) : installez les paquets de symboles, ou compilez avec `-fno-omit-frame-pointer`.
- `perf record -a` sur une longue durée produit des gigaoctets : bornez à 30 secondes, et écrivez hors du disque surveillé.
- Changer le gouverneur de fréquence ou désactiver des protections matérielles « pour la performance » est une décision de sécurité, pas un réglage.

## Atelier

1. Lancez `python3 -c "while True: sum(i*i for i in range(1000))" &`. Quelle utilisation globale, quelle utilisation du cœur concerné ?
2. Profilez avec `perf top -p <pid>`. Que voyez-vous, et pourquoi pas le nom de votre fonction ?
3. Comparez `us` et `sy` avec `dd if=/dev/zero of=/dev/null bs=1` puis `bs=1M`. Expliquez.

### Corrigé

2. Vous voyez les fonctions internes de l'interpréteur Python, pas votre code : l'outil observe le programme natif. À partir de Python 3.12, `python3 -X perf` expose les noms Python ; sinon, utilisez `py-spy`.
3. Avec `bs=1`, chaque octet coûte deux appels système : `sy` est très élevé. Avec 1 Mio, presque tout le temps part en copie utile. La taille des blocs est souvent le réglage le plus rentable d'un programme d'entrée-sortie.

## À retenir

- Demandez « dans quel code ? », pas seulement « quel processus ? ».
- Regardez cœur par cœur.
- Au-delà de 80 % d'utilisation, la latence s'envole.

Sources : `perf(1)`, `mpstat(1)`, Brendan Gregg, « Flame Graphs ».

=== lecon analyse-memoire | Mémoire : fuite, cache ou manque réel ? | interactive | atelier=35 | linux.performance, linux.kernel
- Trancher entre un manque réel et un usage normal
- Reconnaître une fuite à sa courbe
- Relier une pression mémoire à une lenteur disque
---
## Pourquoi

La mémoire est la ressource dont les symptômes se déguisent le mieux. Elle manque, et c'est le **disque** qui sature. Elle fuit, et c'est un **autre** programme qui meurt.

## Comment

### Trois questions, dans l'ordre

1. **Manque-t-elle ?** `available` dans `free -m`, puis `cat /proc/pressure/memory`. Si `some` est proche de zéro, la mémoire n'est pas votre problème : passez à la suite.
2. **Le système en reprend-il de force ?** `vmstat 1` : `si`/`so`. `sar -B 1` : `pgmajfault/s`, les défauts majeurs, ceux qui obligent à lire le disque.
3. **Qui l'utilise ?**

```bash
systemd-cgtop -m
ps -eo pid,rss,cmd --sort=-rss | head
grep -E 'Rss|Pss|Private_Dirty|Swap' /proc/4120/smaps_rollup
grep -E 'Slab|SReclaimable|SUnreclaim|AnonPages|Shmem' /proc/meminfo
```

Si la somme des processus n'explique pas l'occupation, regardez `Shmem` (dont `/dev/shm` et les `tmpfs`) et `SUnreclaim` (le noyau lui-même : `slabtop`).

### Reconnaître une fuite

Un instantané ne suffit jamais. Relevez la mémoire du service toutes les minutes pendant plusieurs heures :

| Forme de la courbe | Interprétation |
|---|---|
| monte puis se stabilise | cache interne ou régime établi : normal |
| monte et descend en dents de scie | ramasse-miettes : regardez les **creux** |
| les creux montent aussi | fuite |
| escalier, corrélé au trafic | connexions ou sessions non libérées |

Un programme qui libère sa mémoire ne la rend pas toujours au système : l'allocateur la garde pour la suite. Un RSS stable et élevé n'est pas une fuite.

### L'emballement

Quand la mémoire manque vraiment, le noyau jette les pages de code des programmes, puis les relit aussitôt. Le disque sature, tout se fige, et l'OOM killer n'intervient pas, puisqu'il reste « quelque chose à récupérer ». C'est le *thrashing*. `systemd-oomd` s'appuie sur PSI pour agir **avant** ce stade.

## Cas réel

Un serveur se fige dix minutes chaque après-midi. Disque à 100 % en **lecture**. On soupçonne le stockage ; il est remplacé. Rien ne change. `sar -B` montrait 4 000 défauts majeurs par seconde, et `/proc/pressure/memory` un `full` à 60 %. Le tas Java avait été porté à 90 % de la mémoire, sans rien laisser au système. En le **réduisant**, le serveur est devenu plus rapide.

## Risques

- Donner à une base de données tout ce qui est libre : elle prive le cache du système, dont elle dépend aussi.
- Mesurer une fuite juste après un redémarrage : la montée initiale est normale.
- Un vidage mémoire (`gcore`) fige le processus et contient les données et secrets des utilisateurs : protégez-le et supprimez-le.

## Atelier

1. Simulez une fuite bornée : `systemd-run --unit=fuite -p MemoryMax=300M -p MemorySwapMax=0 python3 -c "import time; a=[]
while True: a.append(bytearray(10**6)); time.sleep(0.2)"`.
2. Relevez `memory.current` toutes les 5 secondes, et tracez la courbe (un tableur suffit).
3. Prévoyez l'heure de la mort **avant** qu'elle arrive. Vérifiez.
4. Remplacez `MemoryMax` par `MemoryHigh=200M`. Qu'observez-vous dans `memory.pressure` ?

### Corrigé

3. 1 Mo toutes les 0,2 s, soit 5 Mo/s : la limite est atteinte en une minute environ, en comptant la mémoire de Python. Savoir extrapoler une fuite permet de dire « nous avons jusqu'à jeudi » plutôt que « c'est urgent ».
4. Le programme n'est pas tué : il est freiné de plus en plus. La pression du groupe monte, sans gêner les voisins. C'est un signal d'alerte idéal avant la limite stricte.

## À retenir

- `available`, puis PSI, puis défauts majeurs.
- Une fuite se lit sur les creux d'une courbe.
- Un disque saturé en lecture peut être un manque de mémoire.

Sources : `proc_meminfo(5)`, `systemd-oomd.service(8)`, documentation du noyau « PSI ».

=== lecon analyse-disque | Disque : latence, débit et files d’attente | interactive | atelier=45 | linux.performance, linux.storage
- Lire iostat -x colonne par colonne
- Relier IOPS, débit et latence
- Mesurer un disque avec fio sans se mentir
---
## Pourquoi

Le disque est souvent la ressource la plus lente de la chaîne : une lecture en mémoire prend environ 100 nanosecondes, sur un NVMe environ 100 **micro**secondes, sur un disque mécanique environ 10 **milli**secondes. Un rapport de 1 à 100 000.

## Comment

### Lire `iostat -xz 1`

| Colonne | Sens | Repère |
|---|---|---|
| `r/s`, `w/s` | opérations par seconde (IOPS) | à comparer aux capacités du disque |
| `rkB/s`, `wkB/s` | débit | |
| `rareq-sz`, `wareq-sz` | taille moyenne d'une opération, en Kio | petite = accès aléatoires |
| `r_await`, `w_await` | temps moyen de réponse, file comprise, en ms | SSD : moins de 1 à 2 ; mécanique : 5 à 15 |
| `aqu-sz` | opérations en attente ou en cours | |
| `%util` | part du temps avec au moins une opération | voir ci-dessous |

`%util` à 100 % signifie saturation **pour un disque mécanique**, qui traite une opération à la fois. Un SSD ou une baie en traitent des dizaines en parallèle : ils peuvent afficher 100 % en étant loin de leur limite. Pour eux, seul `await` tranche.

### La loi de Little

*Opérations en cours = IOPS × latence.* À 2 000 IOPS et 5 ms, il y a en moyenne 10 opérations en cours. Cette relation, toujours vraie en régime stable, permet de vérifier une mesure ou d'en déduire une troisième. Elle vaut aussi pour les requêtes web et les connexions à une base.

### Qui, et sur quoi ?

```bash
pidstat -d 1                         # lectures et écritures par processus
sudo iotop -oPa                      # cumul, processus actifs seulement
sudo biosnoop-bpfcc                  # chaque opération, sa latence et son auteur
sudo filetop-bpfcc                   # quels fichiers
```

Une écriture passe d'abord par le cache : le processus qui a écrit n'est pas toujours celui qui écrit sur le disque. Vous verrez alors `kworker/flush` : le noyau, pour le compte d'un autre.

### Le nuage

Un volume cloud est limité par **contrat** : IOPS, débit, et souvent un crédit de rafale. Signature typique : tout va bien pendant 30 minutes, puis la latence passe de 1 à 50 ms à charge constante. Regardez les métriques de crédit du fournisseur avant de chercher plus loin.

### Mesurer avec fio

```bash
fio --name=essai --filename=/mnt/test/fio.dat --size=2G --direct=1 \
    --rw=randread --bs=4k --iodepth=16 --ioengine=libaio \
    --runtime=30 --time_based --group_reporting
```

- `--direct=1` contourne le cache : sans lui, vous mesurez la mémoire.
- Le motif doit ressembler à l'usage réel : 4 à 16 Kio aléatoires pour une base, 1 Mio séquentiel pour une sauvegarde.
- Lisez les **percentiles** (`clat percentiles`), pas seulement la moyenne.
- Pour une base, testez aussi `--rw=write --bs=8k --fsync=1` : c'est la latence de validation.

## Cas réel

Une base migrée vers un stockage « deux fois plus rapide » devient deux fois plus lente. Le nouveau volume offrait un meilleur débit, mais 4 ms par écriture synchronisée au lieu de 0,5 : le réseau de stockage traversait un site de plus. Or une transaction attend `fsync`. Avec une seule connexion, 4 ms donnent au mieux 250 validations par seconde, quel que soit le débit annoncé.

## Risques

- `fio` avec `--filename=/dev/sdb` et une écriture **détruit** le contenu du disque. Utilisez un fichier dans un répertoire de test.
- Un test de performance en production est une panne que l'on s'inflige : planifiez-le, bornez-le.
- `barrier=0`, `nobarrier` ou `fsync=off` donnent des chiffres magnifiques, et une base corrompue à la première coupure de courant.

## Atelier

1. Mesurez votre disque en lecture aléatoire 4k avec `iodepth` 1, 4, 16 et 64. Notez IOPS et p99.
2. Tracez les deux courbes. Où est le « genou », au-delà duquel seule la latence augmente ?
3. Vérifiez la loi de Little sur chaque point.
4. Refaites la mesure à 16 sans `--direct=1`. Que mesurez-vous ?

### Corrigé

Les IOPS montent avec la profondeur, puis plafonnent ; ensuite, la latence augmente en proportion. Le genou est le bon point de fonctionnement. Sur chaque point, IOPS × latence moyenne (en secondes) redonne à peu près la profondeur demandée. Sans `--direct=1`, une partie des lectures vient de la mémoire : chiffres dix à cent fois meilleurs, et sans aucun sens pour comparer des disques.

## À retenir

- Pour un SSD, `await` ; pour un disque mécanique, `%util` et `await`.
- Une base dépend de la latence de `fsync`, pas du débit.
- Un test sans `--direct=1` mesure votre mémoire.

Sources : `iostat(1)`, documentation de fio (fio.readthedocs.io).

=== lecon analyse-reseau | Réseau : pertes, latence et connexions | interactive | atelier=40 | linux.performance, linux.network
- Distinguer un problème de bande passante d’un problème de latence
- Lire l’état des connexions et des files d’attente
- Calculer le débit maximal d’une liaison lointaine
---
## Pourquoi

« C'est le réseau » est l'accusation la plus fréquente, et la moins prouvée. En quelques commandes, vous pouvez soit l'établir, soit rendre l'enquête à l'équipe concernée avec des éléments.

## Comment

### Erreurs d'abord

```bash
ip -s link show eth0          # errors, dropped, overrun
ethtool -S eth0 | grep -iE 'drop|err|miss'
nstat -az TcpRetransSegs TcpOutSegs TcpExtListenDrops TcpExtListenOverflows
```

Le rapport `TcpRetransSegs / TcpOutSegs` doit rester très inférieur à 1 %. Même faible, la perte coûte cher : TCP l'interprète comme un encombrement et réduit son débit.

### L'état des connexions

```bash
ss -s                              # résumé
ss -tan state established | wc -l
ss -tin dst 10.0.4.20              # par connexion : rtt, cwnd, retrans, débit estimé
ss -tln                            # Recv-Q et Send-Q des sockets en écoute
```

Pour un socket **en écoute**, `Send-Q` est la taille maximale de la file d'attente et `Recv-Q` le nombre de connexions qui attendent d'être acceptées. `Recv-Q` proche de `Send-Q` : l'application n'accepte pas assez vite, et des clients sont refusés. La taille est le plus petit de deux nombres : celui demandé par le programme (`listen(backlog)`) et `net.core.somaxconn`.

| État abondant | Sens |
|---|---|
| `TIME-WAIT` | normal côté qui ferme ; dure 60 s ; gênant seulement si les ports sortants manquent |
| `CLOSE-WAIT` | **bogue de l'application** : l'autre a fermé, elle non |
| `SYN-RECV` | connexions en attente : filtrage, ou attaque par inondation |

### Débit et latence sont liés

Une connexion TCP ne peut avoir « en vol » que la taille de sa fenêtre. *Débit maximal = fenêtre / temps d'aller-retour.* Avec 64 Kio et 100 ms : 5 Mbit/s, même sur un lien à 10 Gbit/s. Linux agrandit la fenêtre automatiquement, dans les limites de `net.ipv4.tcp_rmem` et `tcp_wmem`.

La latence, elle, a une limite physique : la lumière parcourt environ 200 km par milliseconde dans une fibre. Paris–New York : au moins 55 ms aller-retour, en pratique 70 à 80. Aucun achat ne la fera descendre ; il faut réduire le **nombre** d'allers-retours, ou rapprocher les données.

### Où passe le temps ?

```bash
curl -s -o /dev/null -w 'dns %{time_namelookup}  tcp %{time_connect}  tls %{time_appconnect}  1er octet %{time_starttransfer}  total %{time_total}\n' https://exemple.fr/
```

Les valeurs sont cumulées : la différence entre deux colonnes donne l'étape. Un écart important entre `tls` et `1er octet` désigne l'application, pas le réseau.

### Voir les paquets

```bash
sudo tcpdump -ni eth0 -c 2000 -w /tmp/capture.pcap host 10.0.4.20 and port 5432
```

Bornez toujours une capture (`-c`, ou `-W` et `-C`), et ouvrez-la dans Wireshark. Le MTU mérite un réflexe : si les petits échanges passent et que les gros se figent, notamment à travers un VPN, testez `ping -M do -s 1472 cible`.

## Cas réel

Des appels internes prennent exactement 5 secondes de temps en temps. Un délai aussi rond n'est jamais le hasard : c'est une **temporisation**. Ici, celle du résolveur DNS, dont le premier serveur configuré avait été arrêté. `curl -w` montrait 5,00 s dans la première colonne. Autres nombres à reconnaître : 1 s, 3 s, 7 s (nouvelles tentatives d'ouverture TCP), 60 s (délai d'un mandataire).

## Risques

- Une capture contient des données personnelles et parfois des mots de passe : durée minimale, accès restreint, suppression.
- Recopier un bloc de 30 `sysctl` réseau trouvé en ligne : beaucoup datent d'anciens noyaux. `tcp_tw_recycle`, retiré en 4.12, cassait les clients derrière un NAT.
- `iperf3` sature le lien : jamais sans prévenir, en production.

## Atelier

1. Ajoutez 100 ms à votre interface : `sudo tc qdisc add dev eth0 root netem delay 100ms`. Mesurez un site avec `curl -w`. Combien d'allers-retours pour une première connexion HTTPS ?
2. Remplacez par `netem loss 2%`. Comparez le débit d'un gros téléchargement.
3. Retirez : `sudo tc qdisc del dev eth0 root`.

### Corrigé

1. Un pour TCP, un pour TLS 1.3 (deux pour TLS 1.2), un pour la requête : 300 à 400 ms avant le premier octet, plus le DNS. C'est l'intérêt de garder les connexions ouvertes.
2. Avec 2 % de pertes, l'algorithme classique (CUBIC) peut perdre l'essentiel de son débit, alors que 98 % des paquets passent. Attention : ne lancez pas cet atelier par SSH sur une machine que vous ne pouvez pas atteindre autrement.

## À retenir

- `CLOSE-WAIT` en nombre : c'est l'application.
- Un délai rond est une temporisation.
- Débit maximal = fenêtre / temps d'aller-retour.

Sources : `ss(8)`, `tcp(7)`, `tc-netem(8)`.

=== module Approfondir et décider
=== lecon tracer-strace-perf-ebpf | Tracer : strace, perf et eBPF | interactive | atelier=45 | linux.performance, linux.kernel
- Choisir l’outil de traçage selon la question et le risque
- Expliquer un programme bloqué sans son code source
- Écrire une première requête bpftrace
---
## Pourquoi

Les compteurs disent **combien**. Le traçage dit **quoi, quand et dans quel ordre**. C'est le dernier recours quand un programme reste muet : on regarde ce qu'il demande au noyau.

## Comment

| Outil | Répond à | Coût en production |
|---|---|---|
| `strace` | quels appels système, avec quels arguments ? | **élevé** : peut ralentir de 10 à 100 fois |
| `perf` | où passe le temps processeur ? | faible (échantillonnage) |
| eBPF (`bpftrace`, outils bcc) | toute question sur le noyau, agrégée sur place | faible si l'événement n'est pas trop fréquent |
| `ltrace`, `gdb` | bibliothèques, état interne | élevé, peut figer |

### strace, avec parcimonie

```bash
strace -f -tt -T -e trace=openat,connect,read -p 4120 -o /tmp/trace.txt
strace -c -f ./programme          # résumé : appels, durées, erreurs
```

`-T` ajoute la durée de chaque appel, `-f` suit les enfants. Lisez d'abord les **erreurs** (`ENOENT`, `EACCES`, `ETIMEDOUT`) et les longues durées. Un programme immobile sur `futex(` attend un verrou, sur `epoll_wait(` du travail, sur `connect(` un serveur qui ne répond pas.

### eBPF

eBPF exécute de petits programmes **vérifiés** dans le noyau : le vérificateur refuse les accès mémoire illicites et les boucles sans fin. Le calcul se fait sur place, et seul le résultat remonte ; c'est la raison de son faible coût.

```bash
# Qui ouvre quels fichiers ?
sudo bpftrace -e 'tracepoint:syscalls:sys_enter_openat { printf("%s %s\n", comm, str(args.filename)); }'
# Répartition des tailles de lecture, par programme
sudo bpftrace -e 'tracepoint:syscalls:sys_exit_read /args.ret > 0/ { @[comm] = hist(args.ret); }'
# Latence des opérations disque, prête à l'emploi
sudo biolatency-bpfcc 10 1
```

`hist()` donne la **distribution**, et révèle ce qu'une moyenne cache : deux bosses, par exemple 100 µs (cache du contrôleur) et 8 ms (disque).

Apprenez d'abord les outils tout faits : `execsnoop` (processus lancés, même très brefs), `opensnoop`, `tcpconnect`, `tcpretrans`, `runqlat` (attente d'un cœur), `offcputime` (temps passé à **attendre**, que `perf` ne voit pas).

## Cas réel

Un serveur montre 60 % de processeur système, mais aucun processus n'apparaît dans `top`. `execsnoop` affiche 400 lancements par seconde : un script de supervision en boucle appelait `awk` et `grep` sur chaque fichier. Chaque processus vivait 2 ms, trop peu pour que `top` le voie. **Les processus éphémères sont invisibles aux outils qui échantillonnent.**

## Risques

- `strace -p` sur une base ou un mandataire en charge peut provoquer la panne que l'on cherche. Préférez eBPF ; sinon, quelques secondes, avec un filtre.
- Les traces contiennent des données : le contenu des lectures peut inclure des mots de passe. `strace` tronque à 32 caractères par défaut, ce qui ne suffit pas à protéger.
- `bpftrace` demande des droits root : un accès de diagnostic est un accès total. Journalisez-le.

## Atelier

1. Pourquoi `ls /inexistant` échoue-t-il ? Retrouvez l'appel et le code d'erreur avec `strace`.
2. Quels fichiers de configuration `ssh` lit-il, dans quel ordre ? `strace -e trace=openat ssh -G exemple.fr`.
3. Lancez `execsnoop-bpfcc`, puis ouvrez une nouvelle session SSH. Combien de processus une simple connexion crée-t-elle ?
4. Mesurez le coût : `time dd if=/dev/zero of=/dev/null bs=1 count=500000`, avec et sans `strace -c`.

### Corrigé

1. `statx(…, "/inexistant", …) = -1 ENOENT` (selon la version, `stat` ou `lstat`).
2. `~/.ssh/config` avant `/etc/ssh/ssh_config` : la première valeur trouvée gagne, ce que confirme `ssh_config(5)`.
3. Souvent plusieurs dizaines : le message d'accueil dynamique de certaines distributions lance de nombreux scripts.
4. Le facteur de ralentissement dépasse souvent 20. Gardez ce chiffre en tête avant de taper `strace -p` en production.

## À retenir

- strace : précis mais coûteux. eBPF : peu coûteux et agrégé.
- `offcputime` pour les programmes lents qui ne consomment rien.
- Des processus invisibles dans `top` ? `execsnoop`.

Sources : `strace(1)`, documentation bpftrace (bpftrace.org), dépôt iovisor/bcc.

=== lecon reglages-dimensionnement | Régler le noyau et dimensionner | reading | atelier=45 | linux.performance
- Appliquer un sysctl justifié, durable et réversible
- Estimer la capacité nécessaire et la date de saturation
- Mener un test de charge qui prouve quelque chose
---
## Pourquoi

Les valeurs par défaut de Linux sont bonnes. Un ingénieur change **peu** de réglages, mais sait pourquoi, et sait aussi quand la réponse n'est pas un réglage : il faut plus de capacité, ou moins de travail.

## Comment

### Modifier un paramètre

```bash
sysctl vm.swappiness                                   # lire
sudo sysctl -w vm.swappiness=10                        # essayer, jusqu'au redémarrage
echo 'vm.swappiness = 10' | sudo tee /etc/sysctl.d/60-base.conf   # conserver
sudo sysctl --system                                   # recharger tous les fichiers, dans l'ordre
```

| Paramètre | Quand y toucher | Effet indésirable |
|---|---|---|
| `vm.swappiness` | base de données dédiée | moins de cache réclamé, OOM plus proche |
| `vm.dirty_bytes`, `vm.dirty_background_bytes` | à-coups d'écriture sur une grosse mémoire | plus d'écritures, plus régulières |
| `net.core.somaxconn` | `ListenOverflows` augmente | masque une application trop lente |
| `net.ipv4.ip_local_port_range` | nombreuses connexions sortantes | peut empiéter sur des ports de service |
| `fs.file-max` | presque jamais aujourd'hui | |

Exemple parlant : avec `vm.dirty_ratio` à 20 % et 256 Go de mémoire, le noyau peut accumuler près de 50 Go d'écritures en attente, puis figer les programmes le temps de les vider. Fixer des **octets** plutôt qu'un pourcentage règle le problème.

`tuned` (Rocky, RHEL) regroupe ces réglages en profils éprouvés : `tuned-adm recommend`. C'est souvent mieux que votre propre liste.

### Dimensionner

1. **Mesurer** le besoin actuel, au pic, avec le percentile 95 et non la moyenne.
2. **Relier** à une grandeur métier : « 1 000 commandes par heure coûtent 0,8 cœur ».
3. **Projeter** avec la croissance prévue par le métier.
4. **Ajouter** la marge : rester sous 70 % au pic, et supporter la perte d'un nœud.

La dernière condition est la plus souvent oubliée. Avec 2 serveurs à 60 % chacun, la perte de l'un envoie 120 % sur l'autre. Avec N nœuds, l'utilisation maximale est *(N − 1) / N* de la cible : 50 % pour deux nœuds, 75 % pour quatre.

### Tester la charge

- Un modèle **ouvert** envoie des requêtes à un rythme fixé, comme de vrais visiteurs. Un modèle **fermé** attend chaque réponse avant d'envoyer la suivante : quand le serveur ralentit, la charge baisse, et le test cache le problème. C'est l'*omission coordonnée*.
- Montez par paliers de plusieurs minutes, jusqu'au genou, puis au-delà : comment le système se comporte-t-il **quand il est dépassé** ? Refuse-t-il proprement, ou s'effondre-t-il ?
- Faites durer un test plusieurs heures : les fuites ne se voient pas en cinq minutes.
- Utilisez un volume de données réaliste. Tout est rapide sur une table vide.

## Cas réel

Une boutique prépare les soldes : 3 fois le trafic habituel, donc 3 fois plus de serveurs web. Le jour venu, tout s'arrête : 3 fois plus de serveurs ont ouvert 3 fois plus de connexions vers la même base, limitée à 200. Un test de charge sur la chaîne **complète** l'aurait montré. Augmenter une capacité déplace le goulot ; il faut savoir où il ira.

## Risques

- Un `sysctl` sans commentaire devient intouchable : personne n'ose le retirer. Notez la date, la mesure avant, la mesure après.
- Tester en production sans accord ni moyen d'arrêt immédiat.
- Viser 90 % d'utilisation « pour ne pas gaspiller » : la latence explose et il n'y a plus de place pour une panne.

## Atelier

Un service tient sur 3 serveurs de 8 cœurs. Au pic : 900 requêtes par seconde, 45 % de processeur sur chacun. Le métier prévoit +10 % par mois.

1. Combien de millisecondes de processeur coûte une requête ?
2. Quelle est l'utilisation si un serveur tombe aujourd'hui ?
3. En fixant une limite de 70 % **avec un serveur en panne**, dans combien de mois faut-il agir ?
4. Quelles sont les deux hypothèses les plus fragiles de votre calcul ?

### Corrigé

1. 3 × 8 × 0,45 = 10,8 cœurs pour 900 req/s, soit 12 ms par requête.
2. 10,8 / 16 = 67,5 %.
3. La limite est 0,70 × 16 = 11,2 cœurs, soit une croissance permise de 11,2 / 10,8 = 1,037. À +10 % par mois, on la dépasse en moins de deux semaines (ln 1,037 / ln 1,10 ≈ 0,4 mois). Pourtant, les serveurs n'affichent « que » 45 % : c'est tout l'intérêt du raisonnement.
4. Que le coût par requête reste constant quand la charge monte, et que le processeur soit bien la première ressource à saturer. Un test de charge vérifie les deux.

## À retenir

- Peu de réglages, chacun daté, mesuré et réversible.
- Dimensionnez pour le pic **avec une panne**.
- Un test de charge en modèle fermé rassure à tort.

Sources : `sysctl.d(5)`, documentation du noyau « /proc/sys/vm », site Red Hat « Monitoring and managing system status and performance ».

=== lecon lab-lenteur-methode | Lab : le site rame, mais pourquoi ? | lab | atelier=50 | linux.performance, linux.systemd
- Mener une enquête USE complète sur une machine lente
- Corriger sans arrêter le service responsable
---
## Pourquoi

Vous avez la méthode et les outils. Ici, tout le monde a déjà un avis (« il faut plus de processeurs »), et vous devez prouver le vôtre.

## Comment

Ouvrez le lab [« Le site rame depuis ce matin »](/labs/ing-linux-lenteur-methode-use).

Déroulez USE dans l'ordre et remplissez ce tableau **avant** toute modification :

| Ressource | Erreurs | Saturation | Utilisation | Verdict |
|---|---|---|---|---|
| Processeur | | | | |
| Mémoire | | | | |
| Disque | | | | |

Après votre correction, **refaites les mêmes mesures**. Une correction sans mesure « après » est une opinion.

## Risques

Arrêter le service gourmand rend le site rapide, et casse autre chose. Relisez les contraintes de l'énoncé.

=== lecon etude-de-cas-performance | Étude de cas : la réunion de 14 heures | case_study | atelier=60 | linux.performance
- Raisonner sur des mesures incomplètes et contradictoires
- Rédiger une recommandation que l’on peut défendre devant une direction
---
## Pourquoi

En lab, la réponse existe. En entreprise, on vous demande une **décision** à partir de mesures partielles, avec un budget et des avis opposés. C'est l'exercice le plus proche de votre projet final.

## La situation

*Boréal Santé* gère les rendez-vous de 60 cliniques. L'application tourne sur deux serveurs web (4 cœurs, 16 Go) et un serveur PostgreSQL (8 cœurs, 64 Go). Depuis trois semaines, l'accueil des cliniques se plaint de lenteurs entre 8 h et 10 h. Une réunion a lieu à 14 h.

**Ce que vous avez relevé ce matin, à 9 h, sur la base :**

```
$ uptime
 09:04:11 up 212 days, load average: 22.40, 19.85, 11.02

$ vmstat 1 4        (première ligne ignorée)
 r  b   swpd   free   buff  cache   si   so    bi    bo   us sy id wa
 2 17      0 1.1g   90m   51g    0    0 92160  1800   14  4 31 51
 1 19      0 1.1g   90m   51g    0    0 95232  2100   13  4 30 53
 3 16      0 1.0g   90m   51g    0    0 90112  1650   15  5 32 48

$ iostat -xz 1      (volume de données)
Device   r/s     rkB/s   r_await  rareq-sz  w/s   w_await  aqu-sz  %util
nvme1n1  2998.0  92160   6.1      30.7      110   0.9      18.4    100.0

$ free -g
        total  used  free  shared  buff/cache  available
Mem:       62     9     1      17          51         34
```

- Volume cloud : plafond contractuel de **3 000 IOPS**.
- Avant l'été, la base pesait 48 Go. Elle en fait 131 aujourd'hui.
- Les requêtes lentes journalisées visent presque toutes `rendez_vous`, 41 millions de lignes, dont 38 de plus de deux ans.
- Le dernier déploiement date de trois semaines : « recherche d'un patient par nom ».

**Les avis avant la réunion :**

- Le directeur technique : « La charge est à 22 sur 8 cœurs : il faut une machine deux fois plus grosse, 640 € de plus par mois. »
- L'hébergeur : « Passez le volume à 12 000 IOPS, 210 € par mois. »
- La développeuse : « Chez moi, la recherche répond en 5 ms. »

## Votre travail

1. Le directeur technique a-t-il raison ? Justifiez avec deux mesures.
2. Quelle ressource limite, et quelle limite exactement est atteinte ?
3. Retrouvez `aqu-sz` par la loi de Little.
4. Proposez deux explications compatibles avec « depuis trois semaines ». Quelle vérification les départage ?
5. Pourquoi la développeuse ne voit-elle rien ?
6. Rédigez votre recommandation : **aujourd'hui, ce mois-ci, ce trimestre**, avec coût, risque et retour arrière. Une page au plus.

Faites-le par écrit avant de lire la suite. Comptez une heure.

## Éléments de correction

1. Non. Le processeur est libre à 30 % et n'attend que le disque (`wa` autour de 50 %) : la colonne `r` vaut 1 à 3 pour 8 cœurs. La charge de 22 vient des tâches bloquées en D (`b` = 16 à 19). Doubler les cœurs ne changerait rien. En revanche, une machine plus grosse apporterait de la **mémoire**, ce qui pourrait aider, mais pour une autre raison que celle avancée.
2. Le disque, en lectures : 2 998 r/s, plus 110 écritures, pour un plafond de 3 000 (certains fournisseurs regroupent les petites opérations contiguës, d'où un léger dépassement). La latence de 6 ms est celle de la file imposée par ce plafond, et non celle du matériel : les écritures répondent en 0,9 ms.
3. 2 998 × 0,0061 = 18,3 ; plus 110 × 0,0009 = 0,1. Total : 18,4. Les mesures sont cohérentes.
4. *a)* La nouvelle recherche par nom parcourt toute la table, faute d'index. *b)* La base a dépassé la taille du cache : 131 Go pour 62 Go de mémoire, donc davantage de lectures réelles. `EXPLAIN (ANALYZE, BUFFERS)` sur la requête de recherche les départage : un `Seq Scan` sur `rendez_vous` avec des millions de lignes écartées confirme *a*. Les deux peuvent se cumuler : la croissance était une fragilité, le déploiement le déclencheur.
5. Sa base de test est petite et tient entièrement en mémoire. Ses 5 ms sont exactes, et sans rapport avec la production.
6. Une réponse défendable :

| Quand | Action | Coût | Risque et retour arrière |
|---|---|---|---|
| Aujourd'hui | désactiver la recherche par nom de 8 h à 10 h, si elle est confirmée comme cause | gêne pour l'accueil | immédiat, réversible |
| Cette semaine | `CREATE INDEX CONCURRENTLY` adapté à la recherche, testé sur une copie | quelques heures | index invalide si l'opération échoue : le supprimer |
| Ce mois-ci | augmenter les IOPS à titre **temporaire**, si les mesures restent hautes | 210 €/mois | réversible |
| Ce trimestre | archiver ou partitionner les rendez-vous de plus de deux ans, avec le métier et le délégué à la protection des données | projet | sauvegarde testée avant toute suppression |

Notez ce que la recommandation **ne** promet pas : tant que la requête n'est pas analysée, l'index reste une hypothèse. Dites-le en réunion, c'est ce qui rend le reste crédible.

## Évaluez-vous

| Critère | Points |
|---|---|
| J'ai réfuté l'hypothèse du processeur avec des mesures, sans attaquer la personne | 4 |
| J'ai identifié le plafond d'IOPS, et pas seulement « le disque » | 4 |
| J'ai donné deux causes et le test qui les départage | 4 |
| Chaque action a un coût, un risque et un retour arrière | 5 |
| J'ai distingué ce que je sais de ce que je suppose | 3 |

En dessous de 14 sur 20, reprenez les leçons sur la méthode et sur le disque.

## Risques

Présenter une hypothèse comme une certitude. Si l'index n'améliore rien, votre prochaine recommandation ne sera plus écoutée.

=== lecon quiz-performances | Quiz : performances | quiz | atelier=20 | linux.performance
- Interpréter une mesure sans l’aide d’un outil
---
## Pourquoi

En incident, vous lirez des chiffres sous pression. Ce quiz entraîne ce réflexe : que dit cette ligne, et surtout que **ne** dit-elle pas ?

## Comment

Ouvrez le [quiz « Performances Linux »](/quiz/ing-quiz-performances). Prenez une calculatrice. Visez 80 %.

## Risques

Répondre par habitude (« charge élevée, donc processeur »). Vérifiez chaque fois quelle mesure le prouve.
