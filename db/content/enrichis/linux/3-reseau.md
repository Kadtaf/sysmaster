=== cours linux-reseau
titre: Linux : diagnostiquer le réseau
resume: Une méthode couche par couche pour savoir si le problème vient de l’interface, de la route, du DNS, du service ou du pare-feu.
niveau: intermediate
plateforme: linux

=== module Méthode couche par couche
=== lecon interface-et-route | Interface, adresse et route | interactive | atelier=40 | linux.network
- Vérifier qu’une interface est active et adressée
- Trouver la route par défaut et le chemin d’un paquet
- Distinguer « injoignable » de « sans réponse »
---
## Pourquoi

Avant d'accuser le pare-feu ou le DNS, il faut vérifier les fondations : sans interface active, sans adresse ou sans route, rien ne sort. Ces trois vérifications prennent trente secondes et ne modifient rien. Les sauter fait souvent perdre une heure.

## Comment

### Du plus proche au plus lointain

```bash
ip -br link              # 1. l'interface a-t-elle un lien ?
ip -br a                 # 2. a-t-elle une adresse ?
ip route                 # 3. y a-t-il une ligne « default via … » ?
ping -c3 192.168.10.1    # 4. la passerelle répond-elle ?
ip route get 1.1.1.1     # 5. quel chemin sera réellement choisi ?
ping -c3 1.1.1.1         # 6. sort-on du réseau local ?
```

Arrêtez-vous à la **première** étape qui échoue : les suivantes échoueront aussi, et n'apprendront rien.

### Lire l'interface et l'adresse

```
$ ip -br a
lo       UNKNOWN   127.0.0.1/8 ::1/128
ens18    UP        192.168.10.24/24 fe80::be24:11ff:fe3a:9c01/64
```

- `UNKNOWN` est normal pour `lo`, l'interface locale.
- `/24` est la taille du réseau : ici, tout ce qui commence par `192.168.10.` est **voisin direct**. Le reste passe par la passerelle.
- `fe80::` est une adresse IPv6 locale, présente automatiquement. Elle ne prouve pas que IPv6 fonctionne au-delà du réseau local.

| Constat | Cause probable |
|---|---|
| `DOWN` | interface désactivée |
| `NO-CARRIER` dans `ip link` | câble débranché, port éteint, Wi-Fi non associé |
| `UP`, sans adresse IPv4 | DHCP sans réponse, ou configuration absente |
| adresse en `169.254.x.x` | adresse de secours : le DHCP n'a pas répondu |
| adresse correcte, mauvais `/` | voisins ou passerelle injoignables |

### Lire la route

```
$ ip route
default via 192.168.10.1 dev ens18 proto dhcp metric 100
10.8.0.0/16 dev tun0 proto static
192.168.10.0/24 dev ens18 proto kernel scope link src 192.168.10.24
```

Le noyau choisit la route **la plus précise** : pour `10.8.3.5`, la deuxième ligne l'emporte sur `default`. À précision égale, la plus petite `metric` gagne. Plutôt que de raisonner de tête, demandez-lui :

```
$ ip route get 10.8.3.5
10.8.3.5 dev tun0 src 10.8.0.2
```

### La passerelle ne répond pas au ping

Certains équipements ignorent `ping`. Avant de conclure à une panne, regardez la table des voisins :

```bash
ip neigh show 192.168.10.1
```

Une adresse matérielle avec `REACHABLE` ou `STALE` montre que la passerelle a répondu récemment sur le réseau local. `FAILED` ou `INCOMPLETE` signifie qu'elle ne répond pas du tout : mauvais réseau, mauvais VLAN, équipement éteint.

### Deux erreurs qui ne disent pas la même chose

- `Network is unreachable` : **votre machine** n'a pas de route. Rien n'est parti.
- Aucune réponse, 100 % de perte : le paquet est parti. Il s'est perdu, ou la réponse n'a pas trouvé le chemin du retour.

### Rendre un réglage durable

Les commandes `ip addr`, `ip link` et `ip route` agissent tout de suite, et sont **oubliées au redémarrage**. La configuration durable dépend de l'outil en place :

| Distribution | Outil habituel | Où |
|---|---|---|
| Ubuntu Server | Netplan | `/etc/netplan/` |
| Debian Server | ifupdown | `/etc/network/interfaces` |
| Rocky, Fedora | NetworkManager | commande `nmcli` |

Sur Ubuntu, `sudo netplan try` applique la configuration et **revient en arrière tout seul** si vous ne confirmez pas dans les deux minutes. À distance, c'est la seule bonne façon de faire.

Voir la fiche [ip](/commandes/linux-ip).

## Risques

- **Vous couper vous-même.** `ip link set ens18 down` ou `ip route del default`, sur l'interface de votre session SSH, vous met dehors. Ayez un accès de secours (console de l'hyperviseur) avant de modifier.
- **Réparer seulement en mémoire.** Une route ajoutée à la main répare le service, jusqu'au prochain redémarrage. Notez-la, puis rendez-la durable le jour même.
- **Une adresse déjà prise.** Deux machines avec la même adresse donnent une panne intermittente, très difficile à lire. Vérifiez avant d'attribuer.

## Cas réel

Depuis l'installation d'un VPN, un serveur ne joint plus la base de données `10.8.3.5`, alors que le reste d'Internet répond. L'équipe soupçonne le pare-feu de la base pendant une matinée.

`ip route get 10.8.3.5` répond `dev tun0` : le VPN a ajouté une route vers tout `10.8.0.0/16`, plus précise que la route par défaut. Les paquets partaient dans le tunnel. Le pare-feu n'avait rien reçu. La correction a été de réduire la plage annoncée par le VPN.

## Atelier

Linux permet de créer un « deuxième ordinateur » réseau dans votre machine, sans risque pour votre vraie connexion : un **espace de noms**.

```bash
sudo ip netns add poste
sudo ip link add vers-poste type veth peer name eth0 netns poste
sudo ip addr add 10.99.0.1/24 dev vers-poste
sudo ip link set vers-poste up
```

`sudo ip netns exec poste COMMANDE` exécute une commande « dans » ce poste.

1. Depuis `poste`, lancez `ping -c2 10.99.0.1`. Quelle erreur ? Suivez la méthode pour trouver ce qui manque.
2. Réparez, et prouvez que la passerelle répond.
3. Lancez `ping -c2 1.1.1.1` depuis `poste`. Quelle erreur, et que manque-t-il ?
4. Ajoutez la route par défaut et recommencez. L'erreur a changé : que veut dire ce changement ?

### Corrigé

1. `Network is unreachable`. `ip -br a` montre `eth0` en `DOWN`, sans adresse.
2. ```bash
   sudo ip -n poste addr add 10.99.0.2/24 dev eth0
   sudo ip -n poste link set eth0 up
   sudo ip netns exec poste ping -c2 10.99.0.1
   ```

   L'adresse en `/24` a suffi à créer la route vers `10.99.0.0/24` : c'est la ligne `proto kernel`.
3. De nouveau `Network is unreachable` : aucune route ne correspond à `1.1.1.1`.
4. `sudo ip -n poste route add default via 10.99.0.1`. En général, `ping` n'affiche plus d'erreur mais ne reçoit **rien** : le paquet part vers votre machine, qui n'est pas configurée comme routeur. Vous êtes passé d'un problème **chez vous** à un problème **plus loin**.

Nettoyage : `sudo ip netns del poste` supprime tout.

Situation complète à résoudre : [Le réseau local répond, Internet non](/labs/reseau-route-par-defaut).

## À retenir

- Interface, adresse, route, passerelle : on s'arrête à la première qui échoue.
- `ip route get` dit la vérité ; votre intuition, pas toujours.
- « Unreachable » : c'est chez vous. Silence : c'est plus loin.

Sources : `ip(8)`, `ip-route(8)`, `ip-netns(8)`, documentation de Netplan.

=== lecon dns-ou-reseau | DNS ou réseau ? Trancher en deux commandes | reading | atelier=30 | network.dns
- Distinguer une panne DNS d’une panne réseau
- Lire NXDOMAIN et SERVFAIL
- Expliquer pourquoi dig et une application peuvent répondre différemment
---
## Pourquoi

« Internet ne marche pas » veut souvent dire « les noms ne se résolvent pas ». Le réseau transporte des paquets vers des **adresses** ; le DNS traduit les **noms** en adresses. Les causes, les correctifs et les personnes à prévenir ne sont pas les mêmes. Deux commandes suffisent pour savoir de quel côté chercher.

## Comment

### Trancher

```bash
ping -c3 1.1.1.1            # par adresse : le réseau
getent ahosts debian.org    # par nom : la résolution
```

| Par adresse | Par nom | Conclusion |
|---|---|---|
| échoue | échoue | réseau : revoir interface et route |
| réussit | échoue | **résolution de noms** : continuez ci-dessous |
| échoue | réussit | la résolution marche ; `ping` est peut-être filtré : testez avec `curl` |
| réussit | réussit | ni l'un ni l'autre : regardez le service |

### Le trajet d'une question

Quand un programme demande un nom, il ne parle pas directement au DNS :

1. `/etc/nsswitch.conf` donne l'ordre des sources, en général les fichiers d'abord ;
2. `/etc/hosts` est lu : une ligne oubliée ici l'emporte sur le DNS ;
3. la question part vers le **résolveur** indiqué dans `/etc/resolv.conf` ;
4. le résolveur répond de sa mémoire, ou interroge les serveurs du domaine.

`dig` saute les deux premières étapes : il parle directement au résolveur. `getent ahosts` suit tout le trajet, **comme les applications**. S'ils ne sont pas d'accord, cherchez dans `/etc/hosts`.

Sur beaucoup de distributions, `/etc/resolv.conf` indique `127.0.0.53` : un résolveur local, `systemd-resolved`. Les vrais serveurs se lisent avec `resolvectl status`.

### Interroger, puis comparer

```bash
dig exemple.fr             # le résolveur configuré
dig @1.1.1.1 exemple.fr    # un résolveur public
dig debian.org             # un autre nom, pour comparer
```

| Résolveur configuré | Résolveur public | Autre nom | Conclusion |
|---|---|---|---|
| échoue | répond | échoue | votre résolveur est en panne |
| échoue | répond | répond | votre résolveur ne connaît pas ce nom : règle interne, mémoire ancienne |
| échoue | échoue | répond | le problème est du côté de ce domaine |
| répond | aucune réponse | répond | normal en entreprise : le DNS vers l'extérieur est souvent filtré |

### Lire la réponse

La ligne `status:` résume tout :

| Réponse | Sens | Piste |
|---|---|---|
| `NOERROR` avec réponse | le nom existe | vérifiez que l'adresse est la bonne |
| `NOERROR` sans réponse | le nom existe, mais pas pour ce type | pas d'adresse IPv6, par exemple |
| `NXDOMAIN` | le nom **n'existe pas** | faute de frappe, enregistrement jamais créé |
| `SERVFAIL` | le résolveur **n'a pas réussi** à répondre | serveurs du domaine injoignables, signature DNSSEC invalide |
| `REFUSED` | ce serveur refuse de vous répondre | vous n'interrogez pas le bon |
| `no servers could be reached` | **aucune** réponse | résolveur éteint, ou port 53 filtré |

La nuance compte : `NXDOMAIN` est une réponse claire, à traiter chez celui qui gère le domaine. `SERVFAIL` est un échec, souvent passager.

### La mémoire (TTL)

Chaque réponse porte une durée de vie, en secondes. Tant qu'elle n'est pas écoulée, les résolveurs gardent l'ancienne valeur. Avant de changer l'adresse d'un site, baissez le TTL **la veille** : le jour même, l'ancien délai s'applique encore. `sudo resolvectl flush-caches` vide votre mémoire locale, jamais celle des autres.

Voir les fiches [dig](/commandes/linux-dig) et [resolvectl](/commandes/linux-resolvectl).

## Risques

- **Mettre `1.1.1.1` ou `8.8.8.8` sur un serveur d'entreprise.** Internet remarche, mais les noms **internes** ne se résolvent plus : annuaire, bases, imprimantes.
- **Envoyer des noms internes à un résolveur public.** `dig @1.1.1.1 paie.interne.exemple` révèle ce nom à un tiers. Comparez plutôt avec un nom public.
- **Modifier `/etc/resolv.conf` à la main.** Ce fichier est souvent généré : votre ligne disparaîtra. Réglez l'outil qui le produit.
- **Une ligne « provisoire » dans `/etc/hosts`.** Elle ne suit aucun changement, et personne ne pense à regarder là.

## Cas réel

Un site change d'hébergeur. Tout le monde voit le nouveau, sauf le serveur de facturation, qui échoue encore une semaine plus tard. `dig` donne la bonne adresse, et l'équipe accuse la mémoire DNS.

`getent ahosts` donnait l'ancienne adresse : pendant des tests, deux ans plus tôt, quelqu'un avait ajouté une ligne dans `/etc/hosts`. `dig` ne pouvait pas la voir. L'outil de test ne suivait pas le même chemin que l'application.

## Atelier

Installez `dig` si besoin : paquet `bind9-dnsutils` sur Debian et Ubuntu, `bind-utils` sur Rocky.

1. Ajoutez `192.0.2.10 atelier.test` à `/etc/hosts`. Comparez `getent ahosts atelier.test` et `dig @1.1.1.1 atelier.test`.
2. Obtenez les trois réponses suivantes et dites ce qui les distingue :

   ```bash
   dig nexiste-pas.invalid
   dig AAAA ipv4.google.com
   dig @1.1.1.1 dnssec-failed.org
   ```

3. Lancez `dig debian.org` deux fois, à dix secondes d'écart. Quel nombre a changé ?
4. Simulez un résolveur éteint : `dig @192.0.2.1 debian.org +time=2 +tries=1`.

### Corrigé

1. `getent` donne `192.0.2.10`, `dig` répond `NXDOMAIN`. Si vous interrogez votre résolveur local sans `@1.1.1.1`, il peut répondre `192.0.2.10` : `systemd-resolved` lit lui aussi `/etc/hosts`. Retirez la ligne ensuite.
2. Dans l'ordre : `NXDOMAIN`, le nom n'existe pas ; `NOERROR` sans adresse IPv6, le nom existe mais pas pour ce type ; `SERVFAIL`, ce domaine de démonstration porte volontairement une signature invalide. En ajoutant `+cd`, qui désactive la vérification, la réponse apparaît : c'est la preuve que DNSSEC est en cause.
3. Le TTL a diminué : la réponse vient de la mémoire du résolveur. S'il remonte ou saute, c'est que la réponse vient d'être renouvelée, ou que plusieurs résolveurs se partagent les demandes.
4. `no servers could be reached`. Aucun `status:`, donc aucune réponse. C'est un problème de réseau ou de résolveur, pas de nom.

Si votre réseau filtre le DNS vers l'extérieur, les questions 1 et 2 finiront aussi sans réponse. C'est une observation juste : notez-la.

Situation complète à résoudre : [Plus aucun nom ne se résout après la migration DNS](/labs/reseau-dns-interne).

## À retenir

- Par adresse, puis par nom : le côté de la panne est connu.
- `NXDOMAIN` est une réponse, `SERVFAIL` un échec, le silence un problème de réseau.
- Testez avec `getent`, qui suit le même chemin que vos applications.

Sources : `dig(1)`, `nsswitch.conf(5)`, `resolvectl(1)`, RFC 1035, RFC 2606.

=== lecon service-joignable | Le service écoute-t-il ? | lab | atelier=35 | linux.network
- Vérifier le port et l’adresse d’écoute d’un service
- Distinguer un service arrêté d’un pare-feu fermé
- Ouvrir un port sans l’exposer plus que nécessaire
---
## Pourquoi

Le réseau et le DNS fonctionnent, mais le site ne répond pas. Il reste trois suspects : le service, son adresse d'écoute, le pare-feu. Le message d'erreur du client désigne souvent le bon, à condition de savoir le lire.

## Comment

### Ce que dit l'erreur

| Le client voit | Ce que cela veut dire | Où chercher |
|---|---|---|
| `Connection refused` | la machine a répondu **non** | service arrêté, mauvais port, écoute locale seulement |
| `Connection timed out` | **personne** n'a répondu | pare-feu qui jette le paquet, machine éteinte, route |
| `No route to host` | un équipement signale l'impossibilité | pare-feu qui rejette, machine absente du réseau local |
| une erreur `502` ou `504` | le premier serveur répond, celui de derrière non | l'application derrière le proxy |
| une erreur de certificat | la connexion est établie | la configuration TLS, plus le réseau |

Un refus est une bonne nouvelle : le réseau fonctionne jusqu'à la machine.

Les versions récentes de `curl` résument un refus par `Could not connect to server`. Ajoutez toujours `-v` : la ligne qui commence par `* connect to` donne la vraie raison.

### Sur le serveur, de l'intérieur vers l'extérieur

```bash
systemctl status nginx               # 1. le service tourne-t-il ?
sudo ss -tlnp 'sport = :443'         # 2. écoute-t-il, et sur quelle adresse ?
curl -skv https://localhost/ -o /dev/null   # 3. répond-il en local ?
sudo ufw status verbose              # 4. pare-feu (Ubuntu)
sudo firewall-cmd --list-all         #    ou (Rocky, Fedora)
```

Puis, **depuis un autre poste** : `nc -zv serveur 443`, ou `curl -v https://serveur/`.

### L'adresse d'écoute

```
$ sudo ss -tlnp
State   Local Address:Port   Process
LISTEN  127.0.0.1:5432       users:(("postgres",pid=812,fd=6))
LISTEN  0.0.0.0:22           users:(("sshd",pid=640,fd=3))
LISTEN  *:80                 users:(("apache2",pid=1021,fd=4))
```

| Adresse | Joignable depuis |
|---|---|
| `127.0.0.1` ou `[::1]` | la machine elle-même, seulement |
| `0.0.0.0` | toutes les adresses IPv4 de la machine |
| `*` ou `[::]` | toutes les adresses, IPv6 compris, et en général IPv4 aussi |
| une adresse précise | uniquement par cette adresse |

PostgreSQL en `127.0.0.1` n'est pas une panne : c'est un réglage prudent. Ne l'élargissez que si une autre machine en a réellement besoin.

### Le paquet arrive-t-il ?

Quand les deux équipes se renvoient la faute, `tcpdump` tranche. Sur le serveur, pendant que le client essaie :

```bash
sudo tcpdump -ni any tcp port 443
```

- **Rien ne s'affiche** : le paquet n'arrive pas. Cherchez avant le serveur : pare-feu du réseau, groupe de sécurité du cloud.
- **La demande arrive, aucune réponse ne part** : le pare-feu **du serveur** la jette.
- **La réponse part** : le problème est sur le retour, ou chez le client.

### Ouvrir juste ce qu'il faut

```bash
sudo ufw allow from 192.168.10.0/24 to any port 5432 proto tcp
```

Sur Rocky, `firewall-cmd` a deux mémoires : l'état présent, et l'état **permanent**. Une règle ajoutée sans `--permanent` disparaît au redémarrage ; avec `--permanent` seul, elle n'agit qu'après `firewall-cmd --reload`.

Voir les fiches [ss](/commandes/linux-ss), [curl](/commandes/linux-curl) et [tcpdump](/commandes/linux-tcpdump).

## Risques

- **Ouvrir « pour voir ».** Un port exposé sur Internet reçoit des tentatives en quelques minutes. Si vous devez tester, limitez à **votre** adresse, et refermez.
- **Couper SSH en activant le pare-feu.** Avant `ufw enable`, exécutez `ufw allow OpenSSH`, et gardez votre session ouverte.
- **Docker contourne `ufw`.** Un port publié par un conteneur est ouvert avant les règles d'`ufw`. Publiez sur `127.0.0.1:8080:80` si le service doit rester local.
- **SELinux, sur Rocky.** Un service bien configuré peut être empêché d'ouvrir un port inhabituel. Le refus se trouve dans `sudo ausearch -m avc -ts recent`. Ne désactivez pas SELinux pour autant.

## Cas réel

Une nouvelle API répond parfaitement avec `curl localhost:3000`, mais pas depuis l'extérieur. L'équipe ouvre le port dans le pare-feu, puis le désactive entièrement. Toujours rien.

Le client affichait `Connection refused`, pas un délai dépassé : la machine répondait. `ss -tlnp` montrait `127.0.0.1:3000`. L'API n'écoutait qu'en local. Et le pare-feu, inutilement désactivé, est resté ouvert trois semaines. Lire l'erreur aurait évité la vraie faute.

## Atelier

1. Démarrez un serveur local : `python3 -m http.server 8080 --bind 127.0.0.1 &`. Testez `curl -vI http://127.0.0.1:8080`, puis la même chose avec l'adresse de votre machine (`hostname -I`). Expliquez avec `ss`.
2. Arrêtez-le et relancez-le avec `--bind 0.0.0.0`. Testez de nouveau.
3. Ajoutez un pare-feu d'essai, dans une table à part :

   ```bash
   sudo nft add table inet atelier
   sudo nft 'add chain inet atelier entree { type filter hook input priority 0; policy accept; }'
   sudo nft add rule inet atelier entree tcp dport 8080 drop
   ```

   Lancez `curl -v --max-time 5` sur l'adresse de la machine. Quelle erreur ?
4. Remplacez la règle :

   ```bash
   sudo nft flush chain inet atelier entree
   sudo nft add rule inet atelier entree tcp dport 8080 reject with tcp reset
   ```

   Quelle erreur maintenant ? Que faut-il en conclure sur « Connection refused » ?

### Corrigé

1. En local, le serveur répond. Par l'adresse de la machine : `Connection refused`. `ss -tln 'sport = :8080'` montre `127.0.0.1:8080`.
2. `ss` montre `0.0.0.0:8080`, et les deux adresses répondent.
3. Un délai dépassé : le paquet est jeté en silence. C'est la signature classique d'un pare-feu.
4. `Connection refused`, alors que le service tourne ! Un pare-feu peut aussi refuser poliment. Le refus prouve que **quelque chose** a répondu, pas que le service est arrêté : `ss` sur le serveur reste l'arbitre.

Nettoyage : `sudo nft delete table inet atelier`, puis `kill %1` ou l'arrêt du serveur Python.

Faites maintenant le point avec le [quiz d'entraînement du cours](/quiz/entrainement-linux-reseau).

## À retenir

- Refus : la machine répond. Délai dépassé : le paquet s'est perdu.
- Vérifiez l'adresse d'écoute **avant** de toucher au pare-feu.
- `tcpdump` met tout le monde d'accord.

Sources : `ss(8)`, `nft(8)`, `ufw(8)`, `tcpdump(8)`, documentation de Docker (« Packet filtering and firewalls »).
