// Cours du parcours « Technicien réseau » : adressage, commutation, services et filtrage.
// Même format que ./courses-linux.mjs.
export default [
  {
    slug: 'reseau-adressage', title: 'Réseaux : adressage, VLAN et routage', platform: 'network', difficulty: 'beginner', isPremium: false,
    summary: 'Découper un réseau en sous-réseaux, comprendre par où part un paquet, et séparer les usages avec des VLAN sans créer de boucle.',
    modules: [
      {
        title: 'Adresser et router',
        lessons: [
          {
            slug: 'sous-reseaux', title: 'Calculer un sous-réseau sans calculatrice', type: 'interactive', estMinutes: 25, skills: ['network.addressing'],
            objectives: ['Trouver l’adresse de réseau, la diffusion et le nombre d’hôtes d’un préfixe', 'Dire si deux adresses sont dans le même réseau'],
            contentMd: `## Pourquoi

Deux machines du même réseau se parlent directement ; sinon elles passent par la passerelle. Se tromper de masque, c’est envoyer le trafic au mauvais endroit, et obtenir des pannes qui ne touchent que certaines destinations.

## Comment

Un préfixe /n laisse 32 − n bits pour les hôtes : **2^(32−n) − 2** adresses utilisables.

| Préfixe | Masque | Taille du bloc | Hôtes |
|---|---|---|---|
| /24 | 255.255.255.0 | 256 | 254 |
| /25 | 255.255.255.128 | 128 | 126 |
| /26 | 255.255.255.192 | 64 | 62 |
| /27 | 255.255.255.224 | 32 | 30 |

Exemple : 192.168.10.77/26. Blocs de 64 : 0, 64, 128… 77 tombe dans le bloc **64**. Réseau 192.168.10.64, diffusion .127, hôtes .65 à .126.

## Quand

À la conception d’un plan d’adressage, et dès qu’un poste joint certaines machines locales mais pas d’autres.

## Risques

Un masque trop large sur un poste (/16 au lieu de /24) lui fait croire que des machines distantes sont locales : il ne les joint plus du tout.

## Alternatives

\`ipcalc 192.168.10.77/26\` sous Linux, ou un tableur, confirment le calcul ; savoir le faire de tête reste utile devant un équipement.`,
          },
          {
            slug: 'passerelle-et-routes', title: 'Passerelle et table de routage', type: 'reading', estMinutes: 20, skills: ['network.addressing', 'linux.network'],
            objectives: ['Appliquer la règle du préfixe le plus long', 'Lire une table de routage Linux et Windows'],
            contentMd: `## Pourquoi

Un hôte choisit la sortie de chaque paquet dans sa table de routage. Quand une route manque ou se trompe, le symptôme est trompeur : « Internet marche mais pas le VPN », ou l’inverse.

## Comment

Règle : parmi les routes qui contiennent la destination, **la plus précise (préfixe le plus long) l’emporte** ; la route par défaut (0.0.0.0/0) ne sert qu’en dernier recours.

\`\`\`
ip route                       (Linux)
ip route get 10.20.5.9         (quelle route pour cette adresse ?)
route print -4                 (Windows)
Find-NetRoute -RemoteIPAddress 10.20.5.9
\`\`\`

Avec \`10.0.0.0/8 via 10.1.1.1\` et \`10.20.0.0/16 via 10.1.1.254\`, un paquet vers 10.20.5.9 part par 10.1.1.254.

## Quand

Dès qu’une destination précise est injoignable alors que le reste fonctionne.

## Risques

Ajouter une route par défaut en double (deux cartes, deux passerelles) rend le routage imprévisible. Une route ajoutée à la main disparaît au redémarrage si elle n’est pas rendue persistante.

## Alternatives

\`traceroute\` (ou \`tracert\`) montre le chemin réellement suivi, ce qui confirme la lecture de la table.`,
          },
        ],
      },
      {
        title: 'Segmenter le réseau local',
        lessons: [
          {
            slug: 'vlan-et-trunk', title: 'VLAN : séparer sans recâbler', type: 'interactive', estMinutes: 25, skills: ['network.switching'],
            objectives: ['Distinguer port d’accès et port trunk', 'Expliquer pourquoi deux VLAN ont besoin d’un routeur pour se parler'],
            contentMd: `## Pourquoi

Postes, téléphones, invités et serveurs n’ont pas les mêmes besoins de sécurité. Les VLAN les séparent sur les mêmes commutateurs : chaque VLAN est un réseau local distinct, avec sa propre diffusion.

## Comment

| Port | Rôle | Étiquette 802.1Q |
|---|---|---|
| Accès | branche un poste dans **un** VLAN | aucune côté poste |
| Trunk | relie deux commutateurs ou un routeur, transporte **plusieurs** VLAN | oui, sauf le VLAN natif |

Pour qu’un poste du VLAN 10 joigne un serveur du VLAN 20, il faut un routage entre VLAN (routeur, pare-feu ou commutateur de niveau 3), qui devient aussi l’endroit où l’on filtre.

## Quand

Pour séparer des usages : invités, téléphonie, administration, serveurs.

## Risques

Un trunk qui autorise tous les VLAN par défaut les propage partout. Le VLAN natif non étiqueté est une source classique d’erreurs et d’attaques : on le fixe sur un VLAN inutilisé et on limite la liste des VLAN autorisés.

## Alternatives

Pour un petit site, un réseau Wi-Fi invité isolé par la box rend un service proche, sans VLAN à administrer.`,
          },
          {
            slug: 'boucles-et-stp', title: 'Boucles et Spanning Tree', type: 'case_study', estMinutes: 20, skills: ['network.switching'],
            objectives: ['Reconnaître une tempête de diffusion', 'Protéger les ports d’accès avec BPDU Guard'],
            contentMd: `## Pourquoi

Un câble branché entre deux prises d’un même bureau peut arrêter tout un étage : les trames de diffusion tournent sans fin, les commutateurs saturent, plus rien ne passe.

## Comment

Symptômes : voyants qui clignotent tous ensemble, processeur des commutateurs à 100 %, tables d’adresses MAC qui changent sans cesse.

**Spanning Tree** (RSTP de préférence) élit un commutateur racine et bloque les chemins en trop ; un port bloqué reprend le relais si un lien tombe.

Sur les ports destinés aux postes :

\`\`\`
spanning-tree portfast
spanning-tree bpduguard enable
\`\`\`

Un port qui reçoit une trame Spanning Tree (donc un commutateur ou une boucle) se coupe aussitôt, au lieu de bloquer tout le réseau.

## Quand

Sur tout réseau avec plus d’un commutateur, et dès qu’un lien de secours est ajouté.

## Risques

Désactiver Spanning Tree « pour gagner du temps au démarrage des postes » rend le réseau vulnérable à la première erreur de câblage. Choisir soi-même la racine (le commutateur central), sinon c’est le plus vieux qui risque de l’être.

## Alternatives

L’agrégation de liens (LACP) utilise plusieurs câbles entre deux équipements comme un seul lien, sans boucle.`,
          },
        ],
      },
    ],
  },
  {
    slug: 'reseau-services', title: 'Réseaux : DHCP, DNS et pare-feu', platform: 'network', difficulty: 'intermediate', isPremium: true,
    summary: 'Faire fonctionner et dépanner les services dont tout le reste dépend, filtrer sans se couper, et lire une capture de paquets.',
    modules: [
      {
        title: 'Services de base',
        lessons: [
          {
            slug: 'dhcp-et-relais', title: 'DHCP : l’échange, les étendues et le relais', type: 'reading', estMinutes: 20, skills: ['network.services'],
            objectives: ['Décrire les quatre étapes DORA', 'Configurer un relais DHCP pour un nouveau VLAN'],
            contentMd: `## Pourquoi

Un poste sans réponse DHCP prend une adresse 169.254.x.x et ne joint plus rien. Les causes sont peu nombreuses et se vérifient vite.

## Comment

Échange **DORA** : Discover (diffusion), Offer, Request, Ack. La diffusion ne traverse pas les routeurs : pour un VLAN sans serveur DHCP, le routeur doit **relayer** vers le serveur.

\`\`\`
interface Vlan30
 ip helper-address 10.0.0.10
\`\`\`

Sur le serveur, une **étendue** par réseau, avec passerelle et DNS. Le serveur choisit l’étendue d’après l’adresse du relais.

Checklist quand un VLAN ne reçoit rien : relais configuré ? étendue créée et activée ? adresses libres ? pare-feu entre le relais et le serveur (UDP 67/68) ?

## Quand

À la création de chaque VLAN, et pour toute adresse 169.254.x.x.

## Risques

Un serveur DHCP pirate (une box branchée par erreur) distribue de mauvaises passerelles : le DHCP snooping des commutateurs l’empêche.

## Alternatives

Les serveurs et équipements réseau gardent des adresses fixes, ou des réservations DHCP, pour ne pas dépendre du service au démarrage.`,
          },
          {
            slug: 'dns-zones-ttl', title: 'DNS : zones, enregistrements et TTL', type: 'interactive', estMinutes: 20, skills: ['network.dns', 'network.services'],
            objectives: ['Choisir le bon type d’enregistrement', 'Préparer un changement d’adresse avec le TTL'],
            contentMd: `## Pourquoi

Un changement DNS mal préparé laisse une partie des clients sur l’ancienne adresse pendant des heures : celle du **TTL**, la durée pendant laquelle les résolveurs gardent la réponse.

## Comment

| Type | Rôle |
|---|---|
| A / AAAA | nom → adresse IPv4 / IPv6 |
| CNAME | alias vers un autre nom (jamais à l’apex du domaine) |
| MX | serveurs de messagerie |
| TXT | preuves de propriété, SPF, DMARC |
| PTR | adresse → nom (zone inverse) |

Avant une migration : baisser le TTL (par exemple à 300 s) **au moins un ancien TTL à l’avance**, changer l’adresse, vérifier, puis remonter le TTL.

\`\`\`bash
dig +noall +answer www.exemple.fr          # le TTL restant est affiché
dig @ns1.exemple.fr www.exemple.fr         # réponse du serveur faisant autorité
\`\`\`

## Quand

Avant toute migration de serveur ou de fournisseur.

## Risques

Comparer la réponse de son propre résolveur à celle du serveur faisant autorité évite de conclure trop vite qu’« le DNS n’est pas à jour ».

## Alternatives

Pour une bascule instantanée, un répartiteur de charge ou une adresse IP flottante évitent de dépendre des caches DNS.`,
          },
        ],
      },
      {
        title: 'Filtrer et observer',
        lessons: [
          {
            slug: 'pare-feu-a-etats', title: 'Écrire des règles de pare-feu sans se couper', type: 'interactive', estMinutes: 25, skills: ['network.firewall'],
            objectives: ['Expliquer le suivi de connexion d’un pare-feu à états', 'Modifier des règles à distance avec un retour arrière automatique'],
            contentMd: `## Pourquoi

Une règle de trop et le service est exposé ; une règle de moins et l’administrateur perd sa connexion SSH au serveur distant.

## Comment

Un pare-feu **à états** autorise automatiquement les réponses d’une connexion qu’il a laissée s’ouvrir : on n’écrit que le sens « ouverture ».

\`\`\`bash
# nftables : politique par défaut « drop », on n’ouvre que le nécessaire
nft add rule inet filter input ct state established,related accept
nft add rule inet filter input tcp dport 22 ip saddr 10.0.0.0/24 accept
nft add rule inet filter input tcp dport 443 accept
\`\`\`

À distance, prévoir le retour arrière **avant** d’appliquer :

\`\`\`bash
nft list ruleset > /root/regles-ok.nft
echo 'nft -f /root/regles-ok.nft' | at now + 5 minutes   # annulé si tout va bien
\`\`\`

## Quand

À chaque ouverture de service, et lors de la revue trimestrielle des règles.

## Risques

Appliquer une politique « drop » avant d’avoir autorisé SSH coupe la session. Une règle « any any » ajoutée pour tester reste souvent des années.

## Alternatives

Sous Windows, \`New-NetFirewallRule\` avec un profil et une adresse distante précise ; sur un pare-feu d’entreprise, les règles passent par une demande relue.`,
          },
          {
            slug: 'capture-tcpdump', title: 'Lire une capture de paquets', type: 'interactive', estMinutes: 25, skills: ['network.firewall', 'linux.network'],
            objectives: ['Capturer seulement le trafic utile', 'Distinguer filtrage silencieux, refus et absence de service'],
            contentMd: `## Pourquoi

Quand chacun accuse l’autre (« c’est le réseau », « c’est l’application »), une capture tranche : on voit ce qui part, ce qui revient, et ce qui ne revient pas.

## Comment

\`\`\`bash
sudo tcpdump -ni eth0 host 10.0.2.15 and tcp port 5432 -c 50
\`\`\`

| On voit | Conclusion |
|---|---|
| SYN, puis rien | paquet filtré en silence (pare-feu « drop ») ou route de retour absente |
| SYN, puis RST | la machine répond : aucun service sur ce port, ou refus explicite |
| SYN, SYN-ACK, ACK puis données | le réseau va bien : regarder l’application |
| Retransmissions répétées | pertes sur le chemin |

Capturer **des deux côtés** si possible : un paquet qui part d’un côté et n’arrive pas de l’autre localise le problème.

## Quand

Quand les tests simples (ping, port ouvert) ne suffisent pas à conclure.

## Risques

Une capture contient des données des utilisateurs (mots de passe en clair, cookies) : la limiter au trafic utile, la garder peu de temps, ne pas la partager sans précaution.

## Alternatives

Wireshark lit le fichier enregistré (\`-w capture.pcap\`) et décode les protocoles ; \`ss -tni\` donne les compteurs de retransmission sans capture.`,
          },
          {
            slug: 'mtu-tunnel', title: 'Cas : le VPN marche, sauf les grosses pages', type: 'case_study', estMinutes: 20, skills: ['network.firewall', 'network.addressing'],
            objectives: ['Reconnaître un problème de MTU', 'Choisir entre baisser la MTU et ajuster le MSS'],
            contentMd: `## Pourquoi

Le ping passe, les petites pages s’affichent, mais les gros transferts et certaines connexions HTTPS se figent. Le premier réflexe (redémarrer, accuser le DNS) ne mène à rien.

## Comment

Un tunnel ajoute des en-têtes : la taille utile descend sous 1 500 octets. Les gros paquets marqués « ne pas fragmenter » sont perdus si les messages ICMP « fragmentation nécessaire » sont filtrés en chemin.

Mesurer la taille qui passe :

\`\`\`
ping -M do -s 1472 10.20.0.5     (Linux : 1472 + 28 = 1500)
ping -f -l 1472 10.20.0.5        (Windows)
\`\`\`

Réduire jusqu’à ce que ça passe, puis corriger :

- abaisser la MTU de l’interface du tunnel ;
- ou ajuster le MSS TCP sur le routeur (\`tcp adjust-mss 1360\`, ou en nftables \`tcp option maxseg size set rt mtu\`).

## Quand

Pour tout symptôme « les petits échanges passent, les gros non », surtout à travers un VPN.

## Risques

Bloquer tout ICMP « par sécurité » casse la découverte de MTU : laissez passer au moins les messages « destination injoignable ».

## Alternatives

Les VPN récents (WireGuard) fixent une MTU prudente par défaut ; le problème réapparaît surtout avec des tunnels empilés.`,
          },
        ],
      },
    ],
  },
];
