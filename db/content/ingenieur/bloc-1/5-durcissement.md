=== cours ing-linux-durcissement
titre: Durcir un serveur Linux et le prouver
resume: Réduire ce qui est exposé, limiter ce qu’un attaquant pourrait faire, et garder des preuves : mises à jour, SSH, sudo, SELinux et AppArmor, pare-feu, audit.
niveau: advanced
plateforme: linux

=== module Réduire l’exposition
=== lecon menaces-mises-a-jour | Raisonner par menaces et tenir ses mises à jour | reading | atelier=40 | linux.security
- Dresser la surface d’attaque d’un serveur en dix minutes
- Classer les mesures selon le risque qu’elles réduisent
- Organiser des mises à jour rapides et réversibles
---
## Pourquoi

Une liste de 300 règles de durcissement, appliquée sans réfléchir, donne un serveur conforme, cassé, et parfois toujours vulnérable. La question utile est : **qui pourrait faire quoi, par où, et qu'est-ce que cela coûterait ?**

## Comment

### Le modèle de menace en quatre lignes

1. **Actifs** : que protège-t-on ? (données de santé, disponibilité de la caisse)
2. **Portes** : par où entre-t-on ? (ports ouverts, comptes, dépendances, sauvegardes)
3. **Acteurs** : robots qui balaient Internet, ancien salarié, fournisseur compromis.
4. **Conséquences** : que peut-on atteindre **depuis** cette machine ?

La quatrième question est la plus négligée. Un serveur sans donnée sensible, mais qui possède une clé SSH vers toute la production, est un actif critique.

### L'inventaire

```bash
ss -tulpn                                          # ce qui écoute, et sur quelle adresse
systemctl list-units --type=service --state=running
awk -F: '$3==0 {print $1}' /etc/passwd             # comptes UID 0 : root, et personne d'autre
find / -xdev -perm -4000 -type f 2>/dev/null       # programmes setuid
getcap -r / 2>/dev/null                            # programmes avec capacités
```

Pour chaque ligne : à quoi sert-elle ? Si personne ne sait, on désactive, on observe, puis on supprime. **Ce qui n'est pas installé n'a pas de faille.**

### Les mises à jour

C'est la mesure la plus rentable, et la plus repoussée, par peur de casser. On traite la peur avec un processus, pas avec du courage :

| Étape | Contenu |
|---|---|
| Source | dépôts officiels signés ; chaque dépôt tiers est une confiance accordée, à écrire |
| Priorité | faille exploitée activement (catalogue KEV de la CISA) : heures ; critique exposée : jours ; le reste : cycle mensuel |
| Paliers | test, puis un serveur, puis 10 %, puis tous |
| Automatisation | `unattended-upgrades` ou `dnf-automatic`, correctifs de sécurité seulement |
| Redémarrage | planifié, sinon l'ancien code continue de tourner |
| Retour arrière | instantané, ou `apt install paquet=version`, ou `dnf history undo` |

Une bibliothèque mise à jour ne sert à rien tant que les programmes gardent l'ancienne en mémoire. `needrestart` (Debian, Ubuntu) ou `needs-restarting` (Rocky) les listent.

**Le score CVSS n'est pas le risque.** Un 9,8 dans un module que vous ne chargez pas compte moins qu'un 7,5 sur votre portail public, déjà exploité ailleurs. Regardez aussi l'EPSS, probabilité d'exploitation.

**Le numéro de version trompe.** Les distributions stables **rétroportent** les correctifs : `openssh 9.2` de Debian peut être corrigé d'une faille que le site du projet dit réparée en 9.8. Fiez-vous au suivi de la distribution : `apt changelog`, `dnf updateinfo`.

## Cas réel

En décembre 2021, la faille Log4Shell touche une bibliothèque Java présente partout. Les équipes qui ont répondu en quelques heures n'étaient pas les plus nombreuses : elles savaient **où** se trouvait Log4j. Les autres ont passé des semaines à chercher. L'inventaire logiciel (SBOM) n'est pas un document administratif, c'est un délai de réaction.

## Risques

- Un système en fin de vie ne reçoit plus rien. Notez ces dates au budget, deux ans à l'avance.
- `curl … | sudo bash` : vous donnez root à un site, aujourd'hui et à chaque relance.
- Tout automatiser, redémarrages compris, sur les deux nœuds d'une grappe à la même heure.

## Atelier

1. Faites l'inventaire de votre laboratoire. Pour chaque port, écrivez : utile ou non, exposé à qui, justification.
2. Rédigez le modèle de menace d'un serveur de sauvegarde. Pourquoi est-il souvent **la** cible prioritaire ?
3. Activez les mises à jour de sécurité automatiques. Simulez : `unattended-upgrade --dry-run --debug`.

### Corrigé

2. Il contient une copie de toutes les données et souvent les accès à tous les serveurs. Un rançongiciel le détruit en premier, pour rendre la rançon inévitable. Il doit donc **aller chercher** les données (les serveurs n'ont aucun droit sur lui), ne pas appartenir au même annuaire, et garder une copie non modifiable.

## À retenir

- Menace, porte, conséquence, puis mesure.
- Moins de logiciels, moins de failles.
- Le bon délai de mise à jour dépend de l'exploitation réelle, pas du score seul.

Sources : guide de l'ANSSI « Recommandations de configuration d'un système GNU/Linux », catalogue KEV de la CISA, first.org (EPSS).

=== lecon ssh-en-profondeur | SSH : fermer sans s’enfermer dehors | interactive | atelier=45 | linux.security, linux.network
- Vérifier la configuration effective, et non le fichier écrit
- Choisir entre clés, certificats et rebond
- Appliquer un changement SSH avec un retour arrière automatique
---
## Pourquoi

SSH est la porte de tous vos serveurs. Elle est attaquée en continu, et c'est aussi celle que vous risquez de fermer derrière vous.

## Comment

### Ce qui compte vraiment

```
# /etc/ssh/sshd_config.d/10-durcissement.conf
PasswordAuthentication no
KbdInteractiveAuthentication no
PermitRootLogin no
AllowGroups acces-ssh
MaxAuthTries 3
AllowAgentForwarding no
X11Forwarding no
```

Changer le port 22 réduit le bruit dans les journaux, pas le risque. Interdire les mots de passe supprime, lui, toute une classe d'attaques. Mais attention : si votre organisation exige un second facteur via PAM, `KbdInteractiveAuthentication` doit rester actif, avec `AuthenticationMethods publickey,keyboard-interactive`.

**La première valeur lue gagne.** OpenSSH lit ses fichiers dans l'ordre et retient la première occurrence d'un mot-clé, à l'inverse de systemd. Sur Debian et Ubuntu, `sshd_config` inclut le répertoire `sshd_config.d` dès ses premières lignes : un fichier `50-cloud-init.conf` l'emporte donc, sans rien dire, sur un réglage écrit plus bas dans `sshd_config`, ou dans un fichier au numéro plus élevé comme `90-durcissement.conf`. C'est pourquoi le vôtre porte un petit numéro. D'où la seule vérification qui vaille :

```bash
sudo sshd -t                         # syntaxe
sudo sshd -T | grep -Ei 'passwordauth|permitroot|allowgroups'      # valeurs effectives
sudo sshd -T -C user=claire,host=x,addr=10.8.0.5                   # avec les blocs Match
```

### Les clés

- `ssh-keygen -t ed25519`, avec une phrase secrète, ou mieux, une clé matérielle (`ed25519-sk`).
- `authorized_keys` et son répertoire ne doivent pas être modifiables par d'autres, sinon `sshd` ignore le fichier. Le motif est dans le journal du **serveur**, jamais chez le client.
- Une clé pour une tâche automatique se restreint : `restrict,command="/usr/local/bin/recevoir",from="10.0.0.9" ssh-ed25519 …`

### Au-delà de vingt serveurs

Les clés copiées partout deviennent ingérables : qui a accès à quoi, et qui retire celles d'un départ ? Les **certificats SSH** répondent : une autorité signe la clé publique d'une personne pour quelques heures ; les serveurs ne connaissent que l'autorité (`TrustedUserCAKeys`). Une révocation est une expiration.

### Le rebond

`ssh -J bastion serveur` traverse le bastion **sans y déposer** votre clé ni votre agent. Le transfert d'agent (`-A`), lui, permet à l'administrateur du bastion d'utiliser votre identité tant que vous êtes connecté. Préférez toujours `ProxyJump`.

### Le changement sans peur

1. Gardez votre session ouverte : `systemctl reload ssh` ne la coupe pas.
2. Armez un retour arrière automatique :

```bash
sudo cp -a /etc/ssh /root/ssh.avant
sudo systemd-run --on-active=5min --unit=retour-ssh \
  /bin/sh -c 'rm -rf /etc/ssh && cp -a /root/ssh.avant /etc/ssh && systemctl reload ssh'
```

3. Appliquez, rechargez, ouvrez une **seconde** session depuis un autre terminal.
4. Si elle fonctionne : `sudo systemctl stop retour-ssh.timer`. Sinon, attendez cinq minutes.

## Cas réel

Un audit exige l'arrêt des mots de passe. L'administrateur modifie `sshd_config`, recharge, et clôt le ticket. Six mois plus tard, un serveur est compromis par un mot de passe faible : `50-cloud-init.conf` contenait `PasswordAuthentication yes`. Le contrôle avait porté sur le **fichier modifié**, pas sur l'**effet**. Testez l'effet : `ssh -o PreferredAuthentications=password -o PubkeyAuthentication=no serveur` doit être refusé.

## Risques

- Interdire les mots de passe avant d'avoir vérifié que **chaque** personne se connecte par clé.
- Oublier les comptes de service, qui échoueront cette nuit.
- `StrictHostKeyChecking no` dans les scripts : vous acceptez n'importe quel serveur, donc un intermédiaire malveillant.

## Atelier

1. Appliquez le durcissement avec le retour arrière armé. Laissez-le se déclencher une première fois, volontairement, pour vérifier qu'il fonctionne.
2. Créez `05-piege.conf` avec `PasswordAuthentication yes`. Lequel gagne ? Montrez-le.
3. Rendez `authorized_keys` modifiable par le groupe. Quel message voit le client ? Et le serveur ?

### Corrigé

2. `05-` est lu avant `10-`, il gagne : `sshd -T` affiche `passwordauthentication yes`.
3. Le client voit seulement `Permission denied (publickey)`. Le journal du serveur dit `Authentication refused: bad ownership or modes for file …`. C'est voulu : on n'aide pas un attaquant.

Le lab suivant vous fait pratiquer sans risque, puis le lab d'examen « Bastion SSH » va plus loin.

## À retenir

- `sshd -T`, pas `cat sshd_config`.
- Une seconde session ouverte avant de fermer la première.
- Un contrôle de sécurité teste un effet, pas un fichier.

Sources : `sshd_config(5)`, `ssh-keygen(1)`, guide de l'ANSSI « Recommandations pour un usage sécurisé d'(Open)SSH ».

=== lecon lab-durcir-ssh | Lab : durcir SSH sans couper l’équipe | lab | atelier=35 | linux.security
- Fermer l’accès par mot de passe en gardant chaque accès légitime
---
## Pourquoi

Lire la bonne procédure est facile. La suivre quand un collègue dépend de l'accès que vous allez fermer l'est moins.

## Comment

Ouvrez le lab [« Fermer les mots de passe SSH »](/labs/ing-linux-durcir-ssh).

Avant de modifier quoi que ce soit, listez **qui** se connecte aujourd'hui, et **comment**. Le journal vous le dit.

## Risques

Valider sur la foi du fichier que vous venez d'écrire. Demandez à `sshd` ce qu'il a retenu.

=== module Limiter et contenir
=== lecon sudo-pam-capacites | Sudo, PAM et capacités : le juste privilège | interactive | atelier=40 | linux.security, linux.permissions
- Écrire une règle sudo qui ne donne pas root par accident
- Expliquer l’ordre et les effets d’une pile PAM
- Remplacer setuid par une capacité
---
## Pourquoi

Donner « juste le droit d'éditer un fichier » avec `sudo vim` revient à donner un shell root : `:!bash` suffit. La plupart des règles sudo trop larges le sont sans que leur auteur le sache.

## Comment

### sudo

```
# /etc/sudoers.d/exploitation   (toujours avec : visudo -f)
Cmnd_Alias REDEMARRER = /usr/bin/systemctl restart api.service, /usr/bin/systemctl status api.service
%exploitation ALL=(root) NOPASSWD: REDEMARRER
Defaults:%exploitation use_pty, log_output
```

| Règle dangereuse | Pourquoi |
|---|---|
| `NOPASSWD: /usr/bin/vim`, `less`, `find`, `tar`, `awk` | tous savent lancer un shell (voir le projet GTFOBins) |
| `/usr/bin/systemctl *` | peut démarrer un service que l'on a écrit |
| `/home/claire/deploie.sh` | Claire peut modifier le script |
| `/usr/bin/cat /var/log/*` | `*` accepte aussi `/var/log/../../etc/shadow` |
| `ALL, !/bin/bash` | les exclusions se contournent : copiez `bash` sous un autre nom |

Pour éditer un fichier précis : `sudoedit /etc/api.yml`. L'éditeur tourne avec **vos** droits, sur une copie. Vérifiez une règle avec `sudo -l -U karim`.

### PAM

PAM est une pile de modules, lue de haut en bas, pour quatre questions : `auth` (qui êtes-vous ?), `account` (le compte est-il valide ?), `password` (changement), `session` (préparation).

| Contrôle | En cas d'échec |
|---|---|
| `required` | échec final, mais on continue, pour ne pas dire où |
| `requisite` | échec immédiat |
| `sufficient` | on ignore ; en cas de **succès**, on s'arrête et on accepte |
| `optional` | sans effet, en général |

Une ligne `sufficient` mal placée ouvre la porte. Gardez une session root ouverte pendant toute modification, et passez par `pam-auth-update` (Debian) ou `authselect` (Rocky), qui évitent les erreurs d'ordre. `pam_faillock` ralentit les essais de mots de passe ; mais un verrouillage définitif offre à n'importe qui le moyen de bloquer vos comptes.

### Capacités

Le pouvoir de root est découpé en une quarantaine de **capacités**. `ping` ou un serveur web n'ont besoin que d'une seule :

```bash
sudo setcap cap_net_bind_service=+ep /usr/local/bin/api   # ports < 1024
getcap /usr/local/bin/api
```

Certaines équivalent à root : `CAP_SYS_ADMIN`, `CAP_DAC_OVERRIDE` (ignorer les droits), `CAP_SYS_PTRACE` (lire la mémoire des autres), `CAP_SETUID`. Dans un service, préférez `AmbientCapabilities=` dans l'unité : une mise à jour du paquet efface une capacité posée sur le fichier.

## Cas réel

Un technicien dispose de `NOPASSWD: /usr/bin/rsync` pour les sauvegardes. Un attaquant qui prend son compte tape `sudo rsync -e 'sh -c "sh 0<&2 1>&2"' 127.0.0.1:/dev/null`, et obtient root. La correction n'est pas une option de plus : un service systemd dédié, démarré par `sudo systemctl start sauvegarde`, sans aucun argument à contrôler.

## Risques

- Une faute de syntaxe dans `/etc/sudoers` bloque **tout** sudo. `visudo` la refuse ; un éditeur ordinaire, non.
- `NOPASSWD: ALL` pour l'outil d'automatisation : son compte vaut root partout. Protégez-le comme tel.
- Se croire protégé parce que l'on journalise `sudo` : après `sudo -i`, les commandes suivantes n'y sont plus.

## Atelier

1. Écrivez la règle permettant au groupe `support` de consulter le journal de `api` seulement. Essayez de la contourner.
2. `sudo journalctl -u api` ouvre un paginateur. Quel est le problème ? Corrigez.
3. Lancez `python3 -m http.server 80` sans root, de deux façons.

### Corrigé

2. `less` permet `!sh`. `journalctl` neutralise en principe cette possibilité avec `sudo` sur les versions récentes (`LESSSECURE`), mais ne vous y fiez pas : autorisez exactement `/usr/bin/journalctl -u api.service --no-pager`. Encore mieux : ajoutez les personnes au groupe `systemd-journal`, sans sudo, si elles peuvent lire tous les journaux.
3. `systemd-run --pty -p AmbientCapabilities=CAP_NET_BIND_SERVICE -p User=$USER python3 -m http.server 80`, ou `sysctl net.ipv4.ip_unprivileged_port_start=80`, qui vaut pour **toute** la machine. Poser une capacité sur `/usr/bin/python3` la donnerait à **tous** les scripts : c'est la mauvaise réponse.

## À retenir

- Une commande sudo qui peut lancer un shell donne root.
- Pas de `*`, pas d'exclusion, pas de script modifiable.
- Une session root ouverte pendant tout changement de sudo ou de PAM.

Sources : `sudoers(5)`, `pam.d(5)`, `capabilities(7)`, gtfobins.github.io.

=== lecon selinux-apparmor | SELinux et AppArmor : travailler avec, pas contre | interactive | atelier=45 | linux.security
- Expliquer ce que le contrôle d’accès obligatoire ajoute aux droits classiques
- Diagnostiquer un refus et choisir la bonne correction
- Éviter la solution « setenforce 0 »
---
## Pourquoi

Avec les droits classiques, un serveur web compromis peut lire tout ce que son compte peut lire, et ouvrir n'importe quelle connexion. Un contrôle **obligatoire** ajoute une politique que ni le programme ni root (dans ce contexte) ne changent : « un serveur web lit le contenu web, et rien d'autre ».

## Comment

| | SELinux | AppArmor |
|---|---|---|
| Par défaut | Rocky, RHEL, Fedora | Ubuntu, Debian, SUSE |
| Repose sur | des **étiquettes** posées sur tout | des **chemins** dans un profil |
| Confiné par défaut | la plupart des services | ceux qui ont un profil |
| État | `getenforce`, `sestatus` | `aa-status` |
| Mode d'essai | *permissive*, global ou par domaine | *complain*, par profil |

### SELinux en pratique

Chaque processus et chaque fichier porte un contexte : `system_u:object_r:httpd_sys_content_t:s0`. La partie utile est le **type** : `httpd_t` peut lire `httpd_sys_content_t`.

```bash
ls -Z /srv/site ; ps -eZ | grep nginx
sudo ausearch -m AVC -ts recent                 # les refus
sudo ausearch -m AVC -ts recent | audit2why     # l'explication
```

Trois corrections, à essayer **dans cet ordre** :

1. **La mauvaise étiquette** (le cas le plus fréquent : des fichiers déplacés avec `mv`, qui conserve l'ancienne). Déclarez la bonne, puis appliquez :

```bash
sudo semanage fcontext -a -t httpd_sys_content_t '/srv/site(/.*)?'
sudo restorecon -Rv /srv/site
```

2. **Un comportement prévu mais désactivé**, ou un port inhabituel :

```bash
getsebool -a | grep httpd
sudo setsebool -P httpd_can_network_connect_db on
sudo semanage port -a -t http_port_t -p tcp 8444
```

3. **Un besoin vraiment particulier** : un module local, `audit2allow -M monmodule`. **Lisez** le fichier `.te` produit : l'outil autorise tout ce qui a été refusé, attaque éventuelle comprise.

`chcon` ne sert qu'à tester : `restorecon`, ou un réétiquetage, annule son effet.

### AppArmor en pratique

```bash
sudo aa-status
sudo journalctl -k | grep 'apparmor="DENIED"'
sudo aa-complain /etc/apparmor.d/usr.sbin.mysqld      # observer sans bloquer
sudo aa-logprof                                       # proposer des règles
sudo aa-enforce /etc/apparmor.d/usr.sbin.mysqld
```

Vos ajouts vont dans `/etc/apparmor.d/local/`, que les mises à jour ne remplacent pas. Rechargez avec `apparmor_parser -r`.

## Cas réel

On déplace les données de MariaDB vers `/data/mysql`. Le service refuse de démarrer : « Permission denied », alors que les droits sont corrects. Sous Ubuntu, le profil AppArmor n'autorise que `/var/lib/mysql`. Une ligne dans `/etc/apparmor.d/tunables/alias` ou dans le profil local suffit. Des milliers de réponses en ligne conseillent de désinstaller AppArmor. Retenez l'indice : **« Permission denied » avec de bons droits Unix, c'est le contrôle obligatoire.**

## Risques

- `setenforce 0` en production « en attendant » : l'attente dure des années. Limitez-vous à un domaine : `semanage permissive -a httpd_t`, avec une date de fin.
- `SELINUX=disabled` puis retour : tous les fichiers créés entre-temps sont sans étiquette. Il faut un réétiquetage complet (`touch /.autorelabel`), long, au redémarrage.
- Autoriser sans comprendre. Un refus inattendu peut être votre première alerte d'intrusion.

## Atelier (machine Rocky conseillée)

1. Servez `/srv/site` avec nginx. Créez la page dans `/root`, puis `mv` vers `/srv/site`. Constatez l'erreur 403, droits corrects.
2. Trouvez la preuve, corrigez durablement.
3. Faites écouter nginx sur 8444. Que dit le journal ? Corrigez.
4. Vérifiez que vos corrections survivent à `restorecon -Rv /srv`.

### Corrigé

1. `mv` a conservé le type `admin_home_t`. `cp` aurait donné celui du répertoire de destination.
2. `ausearch` montre `denied { read }` (ou `getattr`) avec `tcontext=…admin_home_t`. `semanage fcontext`, puis `restorecon`.
3. `bind() … (13: Permission denied)` : `semanage port -a`.
4. Oui, car `semanage` a modifié la **politique** ; avec `chcon`, non.

## À retenir

- Droits corrects et accès refusé : cherchez `AVC` ou `apparmor="DENIED"`.
- Étiquette, booléen ou port, puis module, dans cet ordre.
- Jamais de désactivation globale pour un problème local.

Sources : documentation Red Hat « Using SELinux », `apparmor.d(5)`, wiki du projet AppArmor.

=== lecon pare-feu-nftables | Pare-feu avec nftables | interactive | atelier=40 | linux.security, linux.network
- Lire et écrire un jeu de règles avec état
- Filtrer aussi les sorties
- Appliquer sans se couper l’accès
---
## Pourquoi

`ufw` et `firewalld` conviennent à beaucoup de serveurs. Sous eux, le noyau n'a qu'un moteur, **nftables**. Le connaître permet de comprendre ce qu'ils ont écrit, et ce que Docker ajoute à côté.

## Comment

```
#!/usr/sbin/nft -f
flush ruleset

table inet filtre {
  set admins { type ipv4_addr; flags interval; elements = { 10.8.0.0/24 } }

  chain entree {
    type filter hook input priority filter; policy drop;
    ct state established,related accept
    ct state invalid drop
    iif "lo" accept
    meta l4proto { icmp, ipv6-icmp } limit rate 20/second accept
    tcp dport 22 ip saddr @admins accept
    tcp dport { 80, 443 } accept
    limit rate 5/minute log prefix "nft-refus " counter
  }

  chain sortie {
    type filter hook output priority filter; policy drop;
    ct state established,related accept
    oif "lo" accept
    udp dport { 53, 123 } accept
    tcp dport { 53, 443 } accept
    log prefix "nft-sortie " counter
  }
}
```

À lire ainsi :

- `inet` couvre IPv4 **et** IPv6. Un pare-feu qui oublie IPv6 laisse souvent la porte grande ouverte.
- `ct state established` accepte les réponses : on n'a donc besoin de règles que pour les **ouvertures** de connexion. En première position, elle traite l'essentiel du trafic.
- La politique `drop` refuse tout ce qui n'est pas écrit.
- **Ne bloquez pas tout ICMP** : la découverte du MTU en dépend, et IPv6 ne fonctionne pas sans ICMPv6.

**`drop` ou `reject` ?** `drop` laisse l'autre attendre ; `reject` répond tout de suite. Vers Internet, `drop` ; à l'intérieur, `reject` évite des heures de recherche à vos collègues.

### Filtrer les sorties

C'est la mesure la plus efficace contre ce qui se passe **après** une intrusion : télécharger des outils, envoyer les données, recevoir des ordres. Un serveur de base de données n'a aucune raison d'ouvrir une connexion vers Internet. Commencez par **journaliser** sans bloquer, deux semaines, puis fermez.

### Appliquer sans se couper

```bash
sudo nft -c -f /etc/nftables.conf                     # vérifier sans appliquer
sudo nft list ruleset > /root/avant.nft
sudo systemd-run --on-active=2min --unit=retour-nft \
  /bin/sh -c 'nft flush ruleset; nft -f /root/avant.nft'
sudo nft -f /etc/nftables.conf                        # atomique : tout ou rien
# nouvelle session SSH : si elle s'ouvre
sudo systemctl stop retour-nft.timer
```

### Docker

Docker insère ses propres règles, évaluées dans la chaîne `forward`, **avant** que votre chaîne `input` n'entre en jeu : un port publié avec `-p 5432:5432` est joignable de partout, même si `ufw` dit le contraire. Publiez sur une adresse précise (`-p 127.0.0.1:5432:5432`), ou placez vos règles dans la chaîne `DOCKER-USER`.

## Cas réel

Une base Redis de développement, publiée par Docker sur une machine « protégée par ufw », est vidée en moins d'une heure par un robot. `ufw status` n'affichait aucune ouverture. Seul un contrôle **depuis l'extérieur** (`nmap -Pn -p- adresse`) aurait montré la vérité. Testez toujours un pare-feu depuis l'autre côté.

## Risques

- `flush ruleset` efface aussi les règles de Docker, de Kubernetes et de fail2ban. Sur ces machines, ne videz que votre table : `delete table inet filtre`.
- Mélanger `iptables` ancien et `nft` : des règles actives invisibles dans l'un des deux. `iptables -V` indique `nf_tables` ou `legacy`.
- Journaliser chaque paquet refusé remplit le disque : gardez `limit rate`.

## Atelier

1. Appliquez ce jeu de règles à votre laboratoire, avec le retour arrière armé, en adaptant `admins`.
2. Depuis une autre machine, vérifiez avec `nmap` ce qui est visible, en IPv4 et en IPv6.
3. Fermez les sorties. `apt update` fonctionne-t-il encore ? Pourquoi ?
4. Ajoutez une limite : 10 nouvelles connexions SSH par minute et par adresse.

### Corrigé

3. Souvent non : beaucoup de miroirs utilisent encore le port 80 (l'intégrité vient de la **signature** des paquets, pas du transport). Ouvrez 80 vers le miroir seulement, ou passez par un miroir interne.
4. Remplacez la règle SSH par un ensemble dynamique :

```
set essais { type ipv4_addr; flags dynamic; timeout 1m; }
tcp dport 22 ip saddr @admins ct state new update @essais { ip saddr limit rate 10/minute } accept
```

## À retenir

- État établi d'abord, puis ouvertures explicites, puis refus.
- IPv6 et sorties : les deux grands oubliés.
- La vérité d'un pare-feu se mesure de l'extérieur.

Sources : `nft(8)`, wiki nftables, documentation Docker « Packet filtering and firewalls ».

=== lecon audit-preuves | Auditer, détecter et prouver | reading | atelier=40 | linux.security, linux.journald
- Tracer les actions sensibles avec auditd
- Détecter une modification inattendue
- Présenter une conformité avec ses écarts assumés
---
## Pourquoi

Trois questions reviendront toujours : « Qui a modifié ce fichier ? », « Comment savez-vous que rien n'a changé ? », « Pouvez-vous le prouver à l'auditeur ? ». Elles se préparent **avant**.

## Comment

### auditd

Le noyau lui-même enregistre les événements choisis, avec l'identité de connexion d'origine (`auid`), qui **survit à sudo**.

```
# /etc/audit/rules.d/50-sensible.rules
-w /etc/passwd -p wa -k identites
-w /etc/shadow -p wa -k identites
-w /etc/sudoers.d/ -p wa -k privileges
-w /etc/ssh/ -p wa -k ssh
-a always,exit -F arch=b64 -S execve -F euid=0 -F auid>=1000 -F auid!=unset -k commandes-root
```

```bash
sudo augenrules --load
sudo ausearch -k privileges -i --start today
sudo aureport --auth --summary
```

La dernière règle enregistre toute commande exécutée en root par une personne connectée. Mesurez son volume avant de la généraliser.

### L'intégrité des fichiers

AIDE calcule des empreintes de référence, puis signale les écarts. Deux conditions pour qu'il ait une valeur : la base de référence doit être **hors de portée** du serveur surveillé, et les mises à jour légitimes doivent la rafraîchir, sinon l'alerte quotidienne devient du bruit que plus personne ne lit.

### Les référentiels

| Référentiel | Nature |
|---|---|
| ANSSI-BP-028 | guide français, quatre niveaux d'exigence (minimal à élevé) |
| CIS Benchmarks | règles détaillées, par distribution |
| DISA STIG | exigences de la défense américaine |

OpenSCAP les vérifie automatiquement :

```bash
sudo oscap xccdf eval --profile xccdf_org.ssgproject.content_profile_anssi_bp28_minimal \
  --report rapport.html /usr/share/xml/scap/ssg/content/ssg-rl9-ds.xml
```

Un score de 100 % n'est pas le but. Chaque écart doit être soit corrigé, soit **accepté par écrit** : la règle, la raison, la mesure de compensation, le responsable, la date de révision. Un auditeur préfère un écart assumé à un vert inexpliqué.

### Durcir une seule fois

Un durcissement fait à la main disparaît à la prochaine installation. Écrivez-le en code (Ansible, image de base), et vérifiez-le à chaque passage. Le bloc 5 y est consacré.

## Cas réel

Un fichier de configuration est modifié un dimanche. `ausearch -k ssh -i` montre `auid=karim`, `uid=root`, `exe=/usr/bin/vim`, depuis une session ouverte à 23 h 14. Karim n'a rien fait : son poste était compromis. La trace n'a pas désigné un coupable ; elle a donné un **point de départ** : quelle session, quelle adresse, quoi d'autre. Une trace dit quel **compte** a agi, jamais quelle personne.

## Risques

- Trop de règles : des gigaoctets, un serveur ralenti et des événements perdus (`auditctl -s`, champ `lost`).
- `disk_full_action = halt` arrête le serveur quand le journal est plein. Exigé dans certains milieux, désastreux ailleurs.
- Des traces de commandes peuvent contenir des mots de passe passés en argument, et concernent des salariés : informez-les, limitez la durée et l'accès.

## Atelier

1. Posez les règles ci-dessus. Modifiez `/etc/sudoers.d/test` avec `sudo`. Retrouvez qui, quand et avec quel programme.
2. Recommencez après `sudo -i`. L'identité d'origine est-elle encore visible ?
3. Lancez OpenSCAP avec le profil ANSSI minimal. Choisissez un écart que vous **n'appliquerez pas**, et rédigez sa fiche d'acceptation en cinq lignes.

### Corrigé

2. Oui : `auid` est fixé à la connexion et ne change plus, alors que `uid` vaut 0. C'est la supériorité d'auditd sur le journal de sudo.
3. Exemple : « Règle : partition séparée pour `/var/log/audit`. Non appliquée sur les machines de test. Raison : durée de vie inférieure à 30 jours, journaux envoyés en direct. Compensation : collecte centralisée, alerte si un serveur se tait. Responsable : équipe plateforme. Révision : dans 12 mois. »

## À retenir

- `auid` répond à « quel compte s'est connecté au départ ? ».
- Une preuve se conserve ailleurs que sur la machine concernée.
- Un écart écrit et compensé vaut mieux qu'une conformité supposée.

Sources : `auditctl(8)`, guide ANSSI-BP-028, projet ComplianceAsCode, `aide(1)`.

=== module Bilan du bloc 1
=== lecon quiz-durcissement | Quiz : durcissement | quiz | atelier=20 | linux.security
- Repérer une fausse sécurité à la lecture d’une configuration
---
## Pourquoi

Une mesure de sécurité qui ne marche pas est pire que son absence : on cesse de se méfier. Ce quiz vous montre des configurations rassurantes, et fausses.

## Comment

Ouvrez le [quiz « Durcissement Linux »](/quiz/ing-quiz-durcissement). Visez 80 %.

## Risques

Retenir des réglages par cœur. Retenez la question à poser : « comment vérifier l'effet ? ».

=== lecon projet-bloc-1 | Projet de bloc : reprendre un serveur inconnu | case_study | atelier=240 | linux.performance, linux.security, linux.storage, linux.systemd
- Auditer un serveur complet, puis hiérarchiser les actions
- Mettre en œuvre et prouver chaque amélioration
- Rédiger un dossier lisible par un responsable et par un technicien
---
## Pourquoi

Ce projet rassemble tout le bloc. Il a la forme du **projet final** de la formation, en plus petit : un contexte, des contraintes, des choix à justifier, des preuves. Conservez-le, il vous servira de base.

## La situation

*Atelier Lunaire*, 35 personnes, fabrique des luminaires. Un prestataire disparu a laissé un unique serveur Linux : boutique en ligne (nginx, PHP), base MariaDB, partage de plans techniques, sauvegardes locales. Personne ne connaît sa configuration. La direction demande : « Est-ce fiable ? Que faut-il faire, dans quel ordre, et combien de temps ? »

**Contraintes**

- La boutique réalise 70 % du chiffre d'affaires. Arrêt toléré : 15 minutes, la nuit.
- Aucun budget matériel ce trimestre.
- Deux personnes se connectent en SSH, dont une graphiste, par mot de passe.
- Le serveur a 4 cœurs, 8 Go, un disque de 200 Go rempli à 81 %, sans LVM.

## Préparer le terrain

Sur votre laboratoire, installez nginx, MariaDB et un site d'exemple, puis introduisez **au moins six** de ces défauts :

1. connexion root par mot de passe autorisée, avec un fichier inclus qui contredit le principal ;
2. règle `sudo` avec un éditeur de texte ;
3. service maison lancé en root, sans limite ni relance ;
4. tâche de sauvegarde qui échoue en silence ;
5. journal qui grossit sans rotation ;
6. montage inutile sans `nofail` dans `fstab` ;
7. base joignable depuis tout le réseau ;
8. traitement nocturne sans borne de mémoire ;
9. mises à jour de sécurité en retard ;
10. sauvegarde sur le même disque que les données.

Idéalement, demandez à quelqu'un d'autre de les choisir.

## Livrables

1. **Synthèse pour la direction** (une page, sans jargon) : état, trois risques principaux, plan et durée.
2. **Rapport d'audit** : pour chaque constat, la preuve (commande et sortie), le risque, la gravité, la recommandation.
3. **Plan d'action** ordonné : urgence, effort, dépendances, retour arrière.
4. **Mise en œuvre** d'au moins cinq actions, avec mesure avant et après.
5. **Ce que vous n'avez pas fait**, et pourquoi.

## Grille d'évaluation

| Critère | Insuffisant | Attendu | Remarquable | Points |
|---|---|---|---|---|
| Diagnostic | affirmations sans preuve | chaque constat a sa preuve | causes profondes reliées entre elles | /20 |
| Priorités | liste sans ordre | ordre justifié par le risque | tient compte des contraintes et des dépendances | /20 |
| Mise en œuvre | casse le service | fonctionne et survit à un redémarrage | automatisée et rejouable | /20 |
| Sécurité et données | nouvelle faille ou perte possible | moindre privilège, sauvegarde testée | risques restants chiffrés | /20 |
| Communication | illisible pour la direction | deux niveaux de lecture | permet de décider sans vous | /20 |

Pour valider le bloc : 70 sur 100, et au moins 10 sur chaque ligne. Pour l'instant, vous vous évaluez **vous-même**, ou avec un pair ou un mentor SysMaster. La notation par l'agent IA arrivera avec le projet final.

## Pistes de correction

Lisez-les après avoir terminé.

- **Le premier geste est une sauvegarde hors du serveur, restaurée pour preuve.** Toute autre action, même excellente, vient après. C'est l'erreur la plus fréquente dans ce projet.
- Le disque à 81 % n'est pas urgent si sa croissance est lente : **calculez** la date de saturation.
- Avant de fermer les mots de passe SSH, équipez la graphiste d'une clé et montrez-lui comment s'en servir. Une mesure de sécurité contournée par ses utilisateurs a échoué.
- Un seul serveur reste un point de défaillance unique, qu'aucun réglage ne supprimera. Votre synthèse doit le **dire**, avec le délai de reprise réaliste.
- « Je recommande de ne pas migrer vers Kubernetes » est une réponse d'ingénieur parfaitement acceptable, si elle est argumentée.

## Risques

Vouloir tout corriger. Un plan de trente actions ne sera pas suivi ; cinq actions choisies, prouvées et terminées changent la situation.
