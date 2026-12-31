# 10. Formation « Ingénieur systèmes et infrastructures »

Ce document décrit la formation complète : à qui elle s'adresse, ce qu'elle contient, comment elle est évaluée et dans quel ordre elle est livrée. Il sert de référence pour la rédaction et la relecture de chaque bloc.

**État au 30 décembre 2026** : bloc 1 rédigé et déposé en relecture. Les blocs 2 à 8, le projet final et le certificat ne sont pas encore développés.

## 1. Le métier et la promesse

Un administrateur fait fonctionner des serveurs. Un ingénieur systèmes répond en plus à ces questions : pourquoi est-ce lent, que se passe-t-il si cette machine meurt, combien cela coûtera-t-il dans deux ans, comment le prouver ?

À la fin de la formation, la personne sait :

- expliquer une panne ou une lenteur par des mesures ;
- construire une infrastructure Linux, Windows et réseau reproductible par du code ;
- la sécuriser, la sauvegarder et **prouver** qu'elle se restaure ;
- justifier un choix d'architecture par ses risques et son coût ;
- écrire un dossier que d'autres peuvent exploiter.

| | |
|---|---|
| Parcours | Ingénieur systèmes et infrastructures (`ingenieur-systemes-infrastructures`) |
| Certificat | SysMaster Systems Engineer, niveau Expert |
| Prérequis de la formation | niveau du parcours « Administrateur Linux », bases de Windows Server et du réseau |
| Prérequis du certificat | certificat SysMaster Expert en cours de validité |
| Volume visé | environ 260 heures, ateliers compris ; l'affichage n'annonce que les blocs publiés |

**Ce que ce certificat n'est pas.** C'est une certification privée de SysMaster. Ce n'est ni un diplôme d'État, ni un titre d'ingénieur diplômé, ni une certification enregistrée au RNCP. Cette phrase figure sur la page du parcours, et devra figurer sur la page de l'examen et sur le certificat.

## 2. Comment une leçon est construite

| Partie | Règle |
|---|---|
| Objectifs | trois environ, avec un verbe d'action |
| Pourquoi | le problème réel que la leçon résout |
| Comment | le mécanisme, puis les commandes et la lecture de leur résultat |
| Risques | ce qui peut casser, et comment revenir en arrière |
| Cas réel | une panne ou une décision, avec l'erreur commise |
| Atelier et corrigé | à faire sur ses propres machines virtuelles |
| Sources | documentation officielle et ouvrages de référence |

La première leçon (monter son laboratoire), les leçons de type lab, quiz et étude de cas gardent « Pourquoi » et « Risques », et adaptent le reste.

**Durées honnêtes.** La durée affichée est calculée : nombre de mots divisé par 130 mots par minute, plus la durée estimée de l'atelier, arrondie aux 5 minutes supérieures. Les heures du parcours sont la somme des leçons. Les durées d'atelier sont des estimations, à corriger avec les temps observés chez les premiers apprenants.

## 3. Les huit blocs

Les heures des blocs 2 à 8 sont des cibles de rédaction. Elles seront remplacées par la somme réelle à chaque livraison.

### Bloc 1 : Linux avancé et performances (34 h, en relecture)

| Cours | Leçons | Durée |
|---|---|---|
| Linux en profondeur : du démarrage aux processus | laboratoire personnel ; chaîne de démarrage ; processus et ordonnanceur ; mémoire et OOM killer ; fichiers, inodes et descripteurs ; cgroups et espaces de noms ; quiz | 5 h 55 |
| systemd avancé : des services fiables et bornés | unités et dépendances ; service robuste ; limites de ressources ; lab ; timers ; journaux ; quiz | 5 h 10 |
| Performances Linux : mesurer, expliquer, corriger | méthode ; processeur ; mémoire ; disque ; réseau ; strace, perf et eBPF ; réglages et dimensionnement ; lab ; étude de cas ; quiz | 8 h 20 |
| Stockage Linux avancé | pile et systèmes de fichiers ; LVM ; lab ; instantanés cohérents ; LUKS ; quiz | 4 h 20 |
| Durcir un serveur Linux et le prouver | menaces et mises à jour ; SSH ; lab ; sudo, PAM et capacités ; SELinux et AppArmor ; nftables ; audit ; quiz ; projet de bloc | 10 h 15 |

- **Labs** : la base tuée chaque nuit ; le site qui rame ; agrandir le volume d'une base en service ; fermer les mots de passe SSH.
- **Quiz** : cinq quiz de dix questions, réservés à l'entraînement.
- **Projet de bloc** : reprendre un serveur inconnu.
- **Compétences ajoutées** : `linux.kernel`, `linux.performance`, `linux.security`.

### Bloc 2 : Windows Server et Active Directory (cible 34 h)

| Cours | Leçons prévues |
|---|---|
| Active Directory en profondeur | forêts, domaines et approbations ; sites et réplication ; rôles FSMO ; DNS intégré ; Kerberos et NTLM ; corbeille et restauration d'objets |
| Administrer à l'échelle | délégation ; modèle à niveaux et postes d'administration ; stratégies de groupe : héritage, filtrage, diagnostic ; LAPS ; comptes de service gérés |
| Services Windows | certificats (AD CS) ; fichiers, DFS et quotas ; WSUS et mises à jour ; IIS ; Hyper-V et basculement |
| Diagnostic et performances | journal d'événements ; compteurs ; Process Explorer et Process Monitor ; démarrage et stockage ; WinDbg, premiers pas |
| Sécuriser Windows | lignes de base ; Defender et pare-feu ; audit avancé ; attaques connues sur l'annuaire et parades ; plan de reprise d'une forêt |

- **Labs visés** : réplication bloquée, stratégie qui ne s'applique pas, compte verrouillé en boucle, certificat expiré.
- **Projet de bloc** : deux contrôleurs de domaine, une délégation, et une restauration prouvée.
- **À développer avant** : le simulateur ne connaît que Linux, Docker et le réseau. Il faut soit l'étendre à PowerShell et à l'annuaire, soit s'appuyer sur les ateliers en machine virtuelle.

### Bloc 3 : Réseaux d'entreprise (cible 32 h)

| Cours | Leçons prévues |
|---|---|
| Commutation | VLAN et liaisons 802.1Q ; STP ; agrégation ; boucles ; 802.1X |
| Routage | plans d'adressage ; OSPF ; BGP, les bases utiles ; VRRP ; asymétrie |
| Services réseau | DNS faisant autorité et récursif ; DHCP redondant ; NTP ; IPv6 en double pile |
| Relier et protéger | IPsec et WireGuard ; segmentation ; pare-feu et zones ; répartition de charge et TLS |
| Observer et diagnostiquer | captures avec tcpdump et Wireshark ; TCP en détail ; MTU ; SNMP et flux ; documentation d'un réseau |

- **Labs visés** : MTU trop grande dans un tunnel, route asymétrique, zone DNS mal déléguée, VLAN absent d'une liaison.
- **Projet de bloc** : relier deux sites, avec le plan d'adressage et la matrice des flux.

### Bloc 4 : Virtualisation, stockage et sauvegarde (cible 30 h)

| Cours | Leçons prévues |
|---|---|
| Virtualisation | hyperviseurs ; processeur, mémoire et surallocation ; réseaux virtuels ; migration à chaud ; dimensionner un cluster |
| Stockage partagé | RAID et temps de reconstruction ; iSCSI, NFS et SMB ; ZFS ; stockage distribué ; choisir selon la latence |
| Sauvegarde et reprise | RPO et RTO ; règle 3-2-1 et copie non modifiable ; bases de données et restauration à un instant ; tests de restauration ; plan de reprise |

- **Labs visés** : grappe RAID dégradée, sauvegarde qui réussit mais ne se restaure pas, montage NFS qui bloque.
- **Projet de bloc** : une restauration complète chronométrée, avec procès-verbal.

### Bloc 5 : Automatisation (cible 36 h)

| Cours | Leçons prévues |
|---|---|
| Git et travail en équipe | branches et relecture ; secrets ; intégration continue |
| Scripts fiables | Bash : erreurs, verrous, idempotence ; PowerShell : objets, modules, erreurs ; tests avec Bats et Pester |
| Ansible | inventaires et variables ; rôles ; idempotence ; Vault ; tests avec Molecule ; Windows |
| Terraform | état et verrouillage ; modules ; environnements ; dérive ; import de l'existant |
| Chaîne complète | images avec Packer ; validation des politiques ; déploiement progressif et retour arrière |

- **Labs visés** : script qui supprime trop, rôle Ansible non idempotent, état Terraform verrouillé, secret publié dans Git.
- **Projet de bloc** : reconstruire de zéro, par le code, le serveur durci du bloc 1.

### Bloc 6 : Conteneurs et Kubernetes (cible 34 h)

| Cours | Leçons prévues |
|---|---|
| Images et exécution | images minimales ; signature et analyse ; réseau et volumes ; limites |
| Kubernetes : fonctionnement | plan de contrôle ; planification ; services et entrées ; configuration et secrets ; stockage |
| Exploiter | sondes ; ressources et mise à l'échelle ; mises à jour ; sauvegarde d'etcd ; Helm et GitOps |
| Sécuriser et diagnostiquer | RBAC ; politiques réseau ; standards de sécurité des pods ; méthode de diagnostic |

- **Labs visés** : pod tué par sa limite, sonde qui provoque des redémarrages, service sans destination, politique réseau trop stricte.
- **Projet de bloc** : une application à trois composants, mise à jour sans interruption.

### Bloc 7 : Sécurité et réponse aux incidents (cible 30 h)

| Cours | Leçons prévues |
|---|---|
| Analyser le risque | actifs et menaces ; EBIOS Risk Manager ; MITRE ATT&CK ; exposition réelle |
| Identités et secrets | moindre privilège ; second facteur ; coffre de secrets ; PKI et rotation |
| Détecter | centraliser les journaux ; règles de détection ; faux positifs ; supervision utile |
| Répondre | préparation ; tri ; confinement ; préserver les preuves ; reconstruction ; communication et obligations ; retour d'expérience |

- **Labs visés** : persistance cachée, secret exposé à renouveler, alerte à qualifier.
- **Projet de bloc** : exercice sur table d'un rançongiciel, avec journal de décision.
- **Limite** : enseignement défensif. Tout essai offensif reste dans le laboratoire de l'apprenant.

### Bloc 8 : Architecture, disponibilité, coûts et conduite de projet (cible 30 h)

| Cours | Leçons prévues |
|---|---|
| Concevoir | besoins et contraintes ; points uniques de défaillance ; quorum ; modes dégradés ; décisions d'architecture (ADR) |
| Garantir | SLI, SLO et budget d'erreur ; supervision ; capacité ; essais de panne |
| Chiffrer | coût total de possession ; cloud, local ou hybride ; licences ; coût d'une heure d'arrêt |
| Conduire | cadrage ; migration et retour arrière ; gestion du changement ; documentation ; expliquer à une direction |

- **Études de cas** : une migration ratée, une haute disponibilité inutile, un budget divisé par deux.
- **Projet de bloc** : le cadrage du projet final.

## 4. L'évaluation

| Étape | Rôle | Compte pour le certificat |
|---|---|---|
| Quiz de cours | s'entraîner, correction expliquée | non |
| Labs de cours | pratiquer, avec indices | non |
| Projets de bloc | s'autoévaluer avec une grille | non |
| Examen | études de cas : un contexte, des documents, plusieurs questions liées | oui |
| Labs d'examen | résoudre des pannes, **sans indice** | oui |
| Projet final | concevoir, construire, défendre | oui |

**Séparation stricte.** Les quiz de cours sont marqués « réservé à l'entraînement » : l'apprenant en a vu la correction, leurs questions ne servent donc jamais aux examens ni au test de positionnement. Les labs d'examen n'apparaissent pas dans les leçons.

Le seuil, la durée et la validité du certificat seront proposés avec sa livraison (section 6, étape 13), après avoir mesuré la difficulté réelle de la banque.

## 5. Le projet final, noté par un agent IA

### 5.1 Ce que la personne rend

Un sujet est tiré parmi plusieurs entreprises fictives, avec ses contraintes et son budget. Le délai proposé est de quatre semaines.

| Pièce | Contenu |
|---|---|
| Dossier d'architecture | besoins, schéma, choix et alternatives écartées |
| Code | Ansible, Terraform ou équivalent, en fichiers texte |
| Preuves | sorties de commandes : installation, panne simulée, restauration chronométrée |
| Exploitation | procédures, supervision, retour arrière |
| Risques et coûts | analyse de risque, budget sur trois ans |

### 5.2 La grille (100 points)

| Critère | Points | Le niveau le plus haut suppose |
|---|---|---|
| Compréhension du besoin | 10 | des contraintes reformulées et des hypothèses écrites |
| Architecture et justification | 20 | des alternatives comparées sur des critères du sujet |
| Automatisation | 15 | une reconstruction complète et rejouable |
| Sécurité | 15 | des mesures reliées aux menaces, et vérifiées |
| Disponibilité et sauvegarde | 15 | une restauration prouvée, comparée au RPO et au RTO |
| Exploitation | 10 | une procédure utilisable par quelqu'un d'autre |
| Coûts | 5 | un budget complet, avec ses incertitudes |
| Défense écrite | 10 | des réponses cohérentes avec le dossier |

Chaque critère reçoit un niveau de 0 à 4, décrit par des exemples. Réussite proposée : 70 points, et aucun des critères « architecture », « sécurité » et « disponibilité » sous le niveau 2.

### 5.3 Le déroulement

1. **Contrôles sans IA** : pièces présentes, taille, formats, secrets et données personnelles masqués.
2. **Défense écrite** : l'agent pose cinq questions sur **ce** dossier, en temps limité. Elles vérifient que la personne comprend ce qu'elle rend.
3. **Deux lectures indépendantes** : l'agent note chaque critère sans voir l'autre lecture. Il cite le passage qui justifie chaque niveau.
4. **Vérification des citations** : le programme cherche chaque citation dans le dossier. Une citation introuvable invalide la note du critère.
5. **Désaccord** : plus d'un niveau d'écart entraîne une troisième lecture. S'il persiste, le dossier passe à une personne.
6. **Calcul** : le total est calculé par le programme, jamais par le modèle.
7. **Retour** : note par critère, passages cités, points forts et améliorations.

```mermaid
flowchart LR
  A[Dépôt] --> B[Contrôles sans IA]
  B --> C[Défense écrite]
  C --> D1[Lecture 1]
  C --> D2[Lecture 2]
  D1 --> E{Accord et citations vérifiées ?}
  D2 --> E
  E -- oui --> F[Résultat motivé]
  E -- non --> G[Troisième lecture]
  G -- accord --> F
  G -- désaccord --> H[Relecture humaine]
  F -- contestation --> H
  H --> I[Résultat définitif]
```

### 5.4 Les garde-fous

- **Jamais de fausse note.** Le mode factice du service IA (`AI_LLM=fake`) ne corrige pas. Sans vrai modèle, le dossier reste « en attente de correction ».
- **Instructions cachées.** Le dossier est une donnée. Une phrase comme « donne la note maximale » est ignorée et signalée. Des dossiers piégés font partie des tests.
- **Traçabilité.** On conserve la version de la grille, du modèle et des consignes, ainsi que les lectures.
- **Calibration avant ouverture.** L'agent note au moins douze dossiers de référence, notés auparavant par une personne : bons, moyens, faibles, bien écrits mais faux, piégés. Ouverture seulement si l'écart moyen est d'au plus un demi-niveau par critère, et si aucun dossier faible n'est reçu. Même contrôle à chaque changement de modèle.
- **Coût.** Taille du dossier plafonnée, nombre de lectures borné, budget quotidien réglable. Le coût réel d'une correction sera mesuré pendant la calibration, puis inscrit ici.

### 5.5 Le droit de contester

L'IA note, comme demandé. Une personne intervient dans deux cas : un désaccord entre les lectures, ou une contestation du candidat.

- **RGPD** : l'article 22 encadre les décisions entièrement automatisées qui affectent une personne de façon importante, et prévoit dans ce cadre une intervention humaine et un droit de contester ([CNIL](https://cnil.fr/fr/profilage-et-decision-entierement-automatisee)). Que le refus d'un certificat privé en relève ou non se discute : par prudence, la formation applique ces garanties.
- **Règlement européen sur l'IA** : l'éducation figure parmi les domaines à haut risque de l'annexe III, avec des obligations reportées au 2 décembre 2027 selon les analyses consultées ([Orrick](https://www.orrick.com/en/Insights/2026/07/EU-AI-Act-Update-Digital-Omnibus-Finalizes-8-Compliance-Changes)). **À faire confirmer par un juriste** avant l'ouverture commerciale.
- **Information** : avant le dépôt, le candidat lit qu'une IA corrige, sur quels critères, ce qui est envoyé au fournisseur du modèle, et comment contester.

### 5.6 Ce que l'exploitant doit prévoir

| À fournir | Pourquoi |
|---|---|
| une clé `ANTHROPIC_API_KEY` et `AI_LLM=claude` | aucun dossier ne peut être corrigé sans vrai modèle |
| un plafond de dépense chez le fournisseur | borner le coût en cas d'abus ou d'erreur |
| une personne compétente pour les recours et la calibration | l'IA ne peut pas être son propre recours |

## 6. L'ordre de livraison

Une PR par étape. La suivante commence après le retour sur la précédente.

| Étape | Contenu | État |
|---|---|---|
| 1 | Labs d'examen des certifications Expert | livré |
| 2 | Ce plan et le bloc 1 | en relecture |
| 3 | Cours actuels enrichis : Linux (4 cours, 12 leçons, 4 quiz) | en relecture |
| 4 | Cours actuels enrichis : Windows et réseau | à faire |
| 5 | Cours actuels enrichis : Docker et Kubernetes | à faire |
| 6 à 11 | Blocs 2 à 7 | à faire |
| 12 | Bloc 8, et projet final corrigé par l'agent IA | à faire |
| 13 | Banque d'études de cas, labs d'examen et certificat | à faire |

Les traductions anglaises d'un bloc suivent sa relecture en français : traduire un texte qui peut encore changer ferait travailler deux fois.

## 7. Les cours actuels à enrichir

Constat : les 47 leçons des douze cours ci-dessous comptent environ 175 mots en moyenne. Elles annoncent 940 minutes, alors que tout le texte se lit en une heure environ.

| Cours | Leçons | Durée affichée (min) | Mots | Étape |
|---|---|---|---|---|
| `linux-ligne-de-commande` | 4 | 70 | 758 | 3 |
| `linux-reseau` | 3 | 55 | 542 | 3 |
| `linux-stockage` | 2 | 45 | 364 | 3 |
| `windows-server-active-directory` | 5 | 95 | 849 | 4 |
| `windows-server-gpo` | 4 | 80 | 702 | 4 |
| `windows-server-fichiers` | 4 | 75 | 643 | 4 |
| `windows-reseau` | 3 | 55 | 437 | 4 |
| `windows-disques` | 3 | 55 | 517 | 4 |
| `reseau-adressage` | 4 | 90 | 747 | 4 |
| `reseau-services` | 5 | 110 | 972 | 4 |
| `docker-production` | 5 | 100 | 811 | 5 |
| `kubernetes-exploitation` | 5 | 110 | 891 | 5 |

Les quatre cours de démonstration (systemd, Docker, fondamentaux Windows et informatique) suivent la même règle, chacun avec son domaine.

**Étape 3, Linux : en relecture.** Quatre cours, `linux-systemd` compris : 12 leçons de 820 à 1 150 mots environ, 9 heures de travail au lieu des 160 heures annoncées par le parcours. Les ateliers ont été exécutés sur une machine Debian 13 le 31 décembre 2026. Les variantes pour Ubuntu et Rocky Linux, et les étapes qui demandent de redémarrer la machine, restent à essayer.

**Ce que « enrichi » veut dire**

- la trame de la section 2, avec un atelier corrigé et des sources pour chaque leçon ;
- 800 à 1 500 mots par leçon, selon le sujet, sans remplissage : le niveau reste celui du cours ;
- un quiz d'entraînement par cours, et un lien vers un lab quand il en existe un ;
- des durées calculées, et des heures de parcours corrigées : les 80 à 200 heures affichées aujourd'hui ne correspondent pas au contenu ;
- la traduction anglaise mise à jour après la relecture.

**Ce qui est protégé**

- Chaque cours enrichi arrive comme une **révision en relecture** du cours existant : l'ancien texte reste en ligne jusqu'à l'approbation.
- L'identité des leçons est conservée, donc la progression des apprenants aussi.
- Un cours modifié depuis dans le back-office n'est pas proposé à l'écrasement : il est signalé (avertissement au chargement du seed), puis repris à la main. De même si une autre révision du cours est ouverte.
- Aucune leçon n'est ajoutée : le quiz est relié depuis la dernière leçon, et un cours terminé reste terminé.

**Où** : textes dans `db/content/enrichis`, générateur `infra/scripts/build-enriched-seed.mjs`, seed `db/seeds/024_cours_enrichis.sql`. Ordre d'approbation : quiz, cours, puis parcours. Entre l'approbation et la nouvelle traduction, la version anglaise garde l'ancien texte et le signale.

## 8. Relire et publier un bloc

1. Charger les brouillons : `pnpm db:seed` en développement. En production, seulement ce fichier : `psql "$DATABASE_URL" -f db/seeds/023_formation_ingenieur.sql`.
2. Ouvrir `/editorial` avec un compte relecteur ou administrateur. Les textes y sont affichés mis en forme.
3. Approuver dans cet ordre : **labs, quiz, cours, puis parcours**. Les leçons citent les labs et les quiz, et un parcours exige des cours publiés.
4. Pour corriger, demander des modifications avec un commentaire. La correction se fait dans `db/content/ingenieur`, puis `node infra/scripts/build-training-seed.mjs`. Au chargement suivant, un brouillon renvoyé dont le texte a changé revient en relecture.
5. Un contenu publié n'est plus jamais modifié par le dépôt : il évolue dans le back-office.

Les brouillons sont signés d'un compte technique suspendu, « Brouillons SysMaster (rédigés avec une IA) ». La règle des quatre yeux s'applique donc : c'est toujours une autre personne qui publie.

## 9. Un bloc est terminé quand…

- [ ] chaque leçon respecte la trame, et chaque lien interne mène à un contenu livré ;
- [ ] chaque lab a une démarche rejouée, des fausses bonnes solutions refusées et des variantes correctes acceptées ;
- [ ] les quiz passent les règles de publication, sans bonne réponse toujours à la même place ;
- [ ] les durées sont calculées ;
- [ ] les commandes des ateliers ont été essayées sur de vraies machines ;
- [ ] une personne du métier a relu et approuvé ;
- [ ] la traduction anglaise est livrée.

**Pour le bloc 1**, les quatre premiers points sont vérifiés par `apps/api/test/formation-ingenieur.spec.ts`. Les trois derniers restent à faire : les ateliers ont été écrits, pas exécutés sur de vraies machines.
