# 05 — Feuille de route

La demande décrit un produit qui, dans les entreprises comparables, représente plusieurs années de travail d'équipe. Elle est découpée en **7 phases**, chacune livrable et utilisable seule. L'ordre suit une logique simple : **d'abord ce qui crée de la valeur pédagogique et différencie le produit (connaissance + diagnostic expliqué), ensuite ce qui coûte cher à opérer (IA générative, labs, mobile)**.

```mermaid
gantt
  dateFormat YYYY-MM-DD
  title Feuille de route indicative (équipe de 4 à 6 personnes)
  section Fondations
  Phase 1 Architecture et socle         :done,    p1, 2026-11-23, 2w
  section Produit
  Phase 2 Comptes, académie, gamification :        p2, after p1, 8w
  Phase 3 Assistant IA multi-agents et RAG :       p3, after p2, 8w
  Phase 4 Labs virtuels et diagnostic avancé :     p4, after p3, 10w
  Phase 5 Certifications, communauté, paiement :   p5, after p4, 8w
  section Expansion
  Phase 6 Applications mobiles et desktop :        p6, after p5, 10w
  Phase 7 Échelle internationale :                 p7, after p6, 8w
```

Les durées sont indicatives et supposent une équipe dédiée ; avec un développeur seul assisté par IA, compter environ le double.

## Phase 1 — Architecture et socle ✅ (ce livrable)

| Livrable | Statut | Emplacement |
|---|---|---|
| 1. Architecture complète | ✅ | `docs/01-architecture.md` |
| 2. Base de données complète | ✅ (schéma intégral, testé) | `db/migrations/001_initial_schema.sql`, `docs/02-base-de-donnees.md` |
| 3. Schéma UML | ✅ classes, cas d'utilisation, états | `docs/01`, `docs/03` |
| 4. Diagrammes Mermaid | ✅ | tous les documents |
| 5. Spécifications fonctionnelles | ✅ | `docs/03-specifications-fonctionnelles.md` |
| 6. Spécifications techniques | ✅ | `docs/04-specifications-techniques.md` |
| 7. UX/UI | 🟡 principes + 5 écrans | `docs/03` §4, `apps/web` |
| 8. Code source | 🟡 socle : KB en lecture, moteur de déduction v1, parcours | `apps/` |
| 9. Docker Compose | ✅ Postgres, Redis, Qdrant, API, Web | `docker-compose.yml` |
| 10. Pipeline CI/CD | ✅ CI (lint, typecheck, tests, build, migrations, chart Helm) ; CD : images GHCR par commit et déploiement de test | `.github/workflows/ci.yml`, `cd.yml` |
| 11. Documentation | ✅ pour ce périmètre | `docs/`, `README.md` |
| 12. Scripts de déploiement | 🟡 migration et seed | `infra/scripts/` |
| 13. Fichiers d'installation | 🟡 installation développeur | `README.md` |
| 14. Données de démonstration | ✅ minimales | `db/seeds/001_demo.sql` |
| 15. Guide administrateur | ✅ v1 (Phase 2) | `docs/08-guide-administrateur.md` |
| 16. Guide utilisateur | ✅ v1 (Phase 2) | `docs/07-guide-utilisateur.md` |

## Phase 2 — Comptes, académie, gamification

- ✅ Keycloak : e-mail, Google, Microsoft, GitHub (Apple via extension), 2FA, passkeys ; rôles synchronisés, garde API « fermé par défaut », page Mon compte ([06-authentification.md](06-authentification.md)). Organisations et SSO par organisation (SAML, OpenID Connect) : avec les licences (Phase 5).
- ✅ Académie : parcours, cours, leçons (24 leçons rédigées), inscription, validation dans l'ordre, progression. ✅ Test de positionnement (`/positionnement`) : questions relues de difficulté croissante, niveau estimé par domaine, parcours, cours et certification conseillés, repris par le tableau de bord. ✅ Prérequis entre cours déduits du graphe de compétences (conseil affiché sur le cours, graphe réglable par les relecteurs, boucles refusées).
- ✅ Back-office éditorial des fiches commandes : révisions, brouillon → relecture → publication, règle P-1 vérifiée avant soumission, quatre yeux, audit et événement `kb.command.published.v1`. ✅ Même circuit pour les cours (leçons, modules, compétences ; progression des apprenants conservée), les parcours et les causes de diagnostic (règles, motifs, plan d'action), avec simulation sur des cas de référence avant publication.
- ✅ Relais outbox (lots, idempotence, reprise avec attente exponentielle, lettre morte) ; gamification (XP, niveaux, badges, séries, classement avec retrait possible). ⏳ Bus NATS avec le service IA (Phase 3, ADR-013) ; classement en cache Redis si le volume l'exige.
- ✅ Tableau de bord apprenant (niveau, série, badges, compétences, points forts et faibles, recommandations). ✅ Tableau de bord d'organisation (livré avec les licences, Phase 5).
- ✅ Décisions documentées (ADR-012 à 014) : recherche PostgreSQL rendue insensible aux accents (OpenSearch reporté à des seuils mesurables), NATS avec le service IA en Phase 3, pas de BFF GraphQL avant l'application mobile.
- Maquettes UX/UI complètes (Figma) et design system documenté.
- ✅ CD vers l'environnement de test (images GHCR versionnées par commit, chart Helm, migrations avant déploiement, annulation automatique, test de fumée) ; observabilité de base (journaux JSON, identifiant de requête, métriques Prometheus, alertes). Traces OpenTelemetry de bout en bout, API et service IA (désactivées sans collecteur, données personnelles masquées). ✅ Mise en production (18 décembre 2026) : promotion manuelle, validée par une personne, des images déjà testées (commit dans `main`, déploiement de test et test de fumée réussis), remplacement pod par pod, test de fumée et retour automatique à la version précédente en cas d'échec. ⏳ Clusters de test et de production à fournir (voir docs/08 §7).
- 🟡 **Contenu** : parcours « Administrateur Linux » (ligne de commande, systemd, réseau, stockage) et « Technicien informatique » (fondamentaux, réseau, disques et démarrage) complets, soit 24 leçons ; 150 fiches commandes, objectif atteint (Linux, Windows, Docker, Kubernetes, PostgreSQL), avec filtre par plateforme sur le site et l’application. Le contenu initial est rédigé dans `db/content/` (seed généré), puis il évolue dans le back-office avec relecture.
- ✅ Guides utilisateur et administrateur v1.

## Phase 3 — Assistant IA multi-agents et RAG

- ✅ Socle de l'assistant : `services/ai` (FastAPI) avec routeur tuteur / diagnosticien et domaines, profils d'agents, sortie structurée validée, garde-fous (risque relevé par motifs destructifs, citations limitées aux documents fournis, réponse « non vérifiée » sans source), mode factice sans clé ; module API (quota sur 24 h, conversations, historique, avis) ; page `/assistant` (commande masquée tant que les risques ne sont pas lus, copie interdite si critique) ; image, Helm (service interne, `NetworkPolicy`), CI Python. ✅ Profils (missions et domaines) modifiables dans le back-office, réservés aux administrateurs, lus par le service IA avec un cache d'une minute ; le socle de sécurité reste dans le code. ✅ Streaming (texte au fil de l'eau, étapes et commandes après les garde-fous). ✅ Filtre RAG du domaine : une question qui nomme Windows ou Linux cherche d'abord dans les fiches de cette plateforme, avec repli sur toutes. ✅ Outils autorisés par profil (fiches, documentation officielle, moteur de diagnostic), documentation prioritaire par domaine et gamme de modèle, réglés dans le back-office (migration 030) ; le diagnosticien s'appuie sur le classement du moteur de diagnostic.
- ✅ Pipeline RAG : fiches SysMaster lues en direct par l'API cœur, plus documentation officielle (Microsoft Learn, Ubuntu Server, PostgreSQL, Kubernetes, Docker) collectée dans le respect des licences et de `robots.txt`, indexée dans Qdrant (vecteurs denses multilingues locaux + vecteurs creux), recherche hybride filtrée par plateforme, citations avec attribution. ✅ Évaluation sur la vraie recherche avec les 150 fiches (1er décembre 2026) : la fiche attendue n'était retrouvée que dans 61 % des cas, 78 % après l'ajout de « quand l'utiliser » à l'index (migration 029) et du filtre de domaine. ✅ Index sémantique des fiches (Qdrant, synchronisé depuis l'API, fusionné à la recherche par mots), mesuré à chaque PR avec le modèle de l'image : 78 % seul ou fusionné, sans gain sur la recherche par mots, donc désactivé par défaut (`KB_SEMANTIC`). Les quatre questions encore manquées le sont par toutes les méthodes (« nginx ne démarre plus », « plus d'internet », « Windows ne démarre plus après Linux », « erreur 502 ») : elles demandent de raisonner sur la panne, pas de reconnaître des mots. ✅ Réécriture de la question par le modèle avant la recherche (une à trois requêtes, fusionnées à la question d'origine par RRF, coût compté dans celui de la question), livrée désactivée (`AI_QUERY_REWRITE`). ⏳ Mesure avec le vrai modèle, prête en une commande (`evals.run --llm claude --rewrite`, ou la case « rewrite » du workflow « Évaluation IA ») : à lancer quand la clé Anthropic sera en place, puis activer si la fiche attendue est retrouvée plus souvent.
- ⏸ NATS JetStream (ADR-013, mis à jour) : pas encore nécessaire, les fiches étant lues en direct par le service IA ; il arrivera avec le premier consommateur hors processus réel.
- ✅ Diagnostic : repérage des symptômes par LLM dans la description et le journal (catalogue fermé, citations vérifiées, le moteur bayésien décide), lignes de journal significatives expliquées, repli sur les synonymes. ✅ Lecture d'une capture d'écran sur `/diagnostic` : le texte est lu dans le navigateur (Tesseract en WebAssembly, français et anglais, fichiers servis par le site), les e-mails, secrets et numéros sont masqués, puis le texte est ajouté au journal où l'apprenant le relit ; l'image n'est jamais envoyée. ✅ Lecture par le modèle de vision, à la demande de la personne connectée et après avertissement (« Faire lire la capture par l'IA ») : le modèle recopie le texte et décrit ce qui n'en est pas (écran bleu, icône), sans conclure ; image réduite à 1568 px et réencodée sans métadonnées dans le navigateur, format vérifié sur le contenu par l'API et le service, réponse masquée, quota IA commun, rien de conservé. Validé avec le modèle factice ; à essayer avec Claude quand la clé sera en place. ✅ Capture depuis l'application mobile (onglet Dépanner) : lecture par l'IA seulement, faute de reconnaissance de texte locale dans Expo, avec le même avertissement, l'image réduite et réenregistrée sans métadonnées, et rien d'envoyé au simple choix de la photo.
- ✅ Suivi des coûts : chaque appel au modèle est tracé par utilisateur avec ses jetons (cache compris) ; quota quotidien commun à toutes les fonctions IA. ✅ Quota selon l'offre (livré avec la monétisation, Phase 5).
- ✅ Génération de quiz relue avant publication : brouillon rédigé par l'IA depuis une fiche publiée (forme vérifiée par le service, quota commun), corrigé par l'auteur, relu par une autre personne, publié et lié à la fiche. ✅ Passage des quiz par les apprenants depuis la fiche (`/quiz/:slug`) : réponses révélées seulement après la tentative, correction expliquée question par question, tentative enregistrée si l'apprenant est connecté. ✅ Exercices dans les quiz : remettre une démarche dans l'ordre (étapes mélangées, au clavier ou aux flèches) et écrire la commande (comparée, jamais exécutée), dans le back-office et sur `/quiz` ; exemple « Exercices : disque plein » lié à la fiche df. ✅ Exercices proposés par l'IA dans les brouillons de quiz (au plus un de chaque type ; commande d'observation seulement, toute commande à risque est écartée), toujours relus.
- ✅ Évaluation continue : jeux de référence (assistant, extraction), contrôles déterministes en CI, évaluation avec le vrai modèle et juge par modèle via un workflow manuel.

## Phase 4 — Labs virtuels et diagnostic avancé

**En cours.** ✅ Premier incrément : labs simulés (machine Linux en JSON, commandes interprétées par le domaine, aucune exécution réelle), terminal web `/labs/:slug`, indices qui coûtent des points, validation sur l'état final, solution après réussite, XP et badges. Labs « disque plein » et « port 80 occupé ». ✅ Rédaction des labs dans le back-office, relue, avec démarche de référence rejouée avant publication. ✅ Labs réseau simulés (interfaces, routes, DNS, `ping`, `ip`, `dig`, `curl`, écriture de fichiers avec `echo >` et `sed -i`) : « DNS après migration » et « route par défaut absente ». ✅ Labs Docker simulés (conteneurs, journaux, politiques de redémarrage, fichier compose lu et appliqué par `docker compose up -d`) : « variable renommée après mise à jour » et « port déjà alloué ». ✅ Labs Cyber simulés (droits Unix avec `ls -l`, `chmod`, `chown`, `stat` ; pare-feu `ufw` ordonné ; filtres `grep`, `cut`, `sort`, `uniq -c`, `wc -l` pour lire les journaux) : « force brute sur SSH » et « secrets lisibles par tous ». ✅ Générateur de labs (agent 11) : brouillon complet proposé par l'IA, démarche rejouée sur le simulateur avec une passe de correction, puis relecture humaine. ✅ Labs sur machine réelle (4 décembre 2026) : un pod Kubernetes par session sous runtime isolant (gVisor ou Kata), namespace sans réseau, quota, pod non privilégié détruit à la réussite ou à l'expiration ; scripts de panne et vérifications joués dans la machine ; image `sysmaster-lab-linux` construite par la CD ; premier lab « secret lisible par tous » ; fermé sans `labs.real`. ✅ Rédaction de ces labs dans le back-office (7 décembre 2026), répétés sur une vraie machine avant soumission et publication. ⏳ Labs Windows (VM) et microVM.

- Orchestrateur de labs (Kubernetes + Kata/Firecracker), terminal web, injection de pannes, validateurs.
- Labs Linux, Docker, Réseau, Cyber en premier ; Windows (pool de VM) ensuite ; macOS/iOS en simulation.
- 🟡 Agent de collecte (Windows, Linux, macOS), en lecture seule : ✅ intégré à l'application de bureau, à la demande. ⏳ Agent permanent rattaché à un appareil, pour la collecte à distance.
- Calibration du moteur de déduction à partir des retours utilisateurs.
- Générateur de labs (agent 11) avec validation humaine.

## Phase 5 — Certifications, communauté, monétisation

- ✅ Examens tirés au sort dans la banque relue, chronométrés, intégrité légère ; certificats signés (Ed25519), imprimables avec QR code, page publique `/verify/<numéro>`, révocation. Les dix examens sont ouverts (banques relues, propositions mélangées, niveaux tirés par certification ; SysMaster Expert tire les questions avancées et expertes de Windows, Linux et réseau). ✅ Paiement des examens (Stripe, remise de l'offre), fermé sans clé. ✅ PDF du certificat généré côté serveur (QR code vers la vérification). ✅ Relecture des banques (4 décembre 2026) : choisir la proposition la plus longue donnait la bonne réponse à 96 % des questions à choix unique ; les propositions de 164 questions ont été réécrites (et 107 explications ajustées) (erreurs plausibles, longueurs comparables), la banque Linux Administrator est passée de 12 à 20 questions, et un audit bloque en CI tout retour de ces défauts. ⏳ Relecture du fond par une personne du métier, et banques plus larges pour Linux Server Expert, DevOps, PostgreSQL et SysMaster Expert (moins de 1,5 fois les questions servies).
- ✅ Forum par catégorie, questions-réponses avec réponse acceptée (XP d'entraide), votes, recherche sans accents, questions similaires avant publication, signalements, masquage automatique, file de modération, verrouillage. ✅ Mentorat (profils, demandes, échanges privés) et groupes d'étude (publics ou sur invitation). ✅ Partage de scripts (explication et risque obligatoires, risque relevé automatiquement, relecture) et de démarches de lab (visibles une fois le lab résolu). ✅ Notifications dans l'application (réponses, réponse acceptée, mentorat, certificat, relecture), avec préférences par type. ✅ Notifications par e-mail (SMTP, fermé sans configuration, désabonnement en un clic).
- ✅ Stripe, abonnements Free/Premium/Pro : page `/tarifs`, paiement par Stripe Checkout, portail client, webhooks signés et idempotents, factures dans `/abonnement`, quota IA selon l'offre, TVA par Stripe Tax en option. Fermé tant que les clés ne sont pas fournies. ✅ Paiement des examens avec remise. ✅ Licences Entreprise/Centre/École/Université sur devis : sièges, invitations, droits Pro, tableau de bord d'organisation avec progression et export CSV. ✅ Achat en ligne des sièges (Stripe, 1 à 50 sièges, ajout au prorata, renouvellement), devis au-delà. ✅ Domaines vérifiés et SSO par organisation (18 décembre 2026) : domaine prouvé par un enregistrement DNS TXT, adhésion sans invitation des adresses vérifiées du domaine (au choix du gestionnaire), connexion par le fournisseur d'identité de l'établissement (SAML ou OpenID Connect, déclaré dans Keycloak) proposée d'après l'adresse, SSO obligatoire en option. ✅ Codes promo propres (abonnement et examens, examen offert à 100 %, gestion dans `/admin/codes-promo`). ✅ Affiliation (lien d'invitation, commissions sur les abonnements des filleuls, versements par Stripe Connect, administration). ✅ Marketplace de cours (vente par les auteurs, validation, aperçu, paiement, versements Stripe Connect, rapport DAC7). ✅ Vente de labs (énoncé public, machine réservée, hors des labs de certification et des plafonds de l'offre). ✅ Packs d'exercices (quiz vendus : première question en aperçu, hors banques d'examen).

## Phase 6 — Applications

- 🟡 Mobile Android, iOS, iPadOS (React Native + Expo) : ✅ connexion Keycloak (PKCE, trousseau), tableau de bord, académie (parcours, cours, leçons, validation, prérequis, test de positionnement), fiches commandes, hors ligne partiel, diagnostic et assistant, notifications push (service Expo, fermé sans configuration). ⏳ Binaires signés et publication sur les stores (comptes Apple et Google à fournir).
- 🟡 Desktop macOS, Windows et Linux (Tauri) : ✅ site dans une fenêtre, lecture de l'état de la machine dans le diagnostic (lecture seule, confirmation du système, relecture avant envoi), paquets construits par la CI à la demande. ✅ Chaîne de signature prête (4 décembre 2026) : signature et notarisation Apple (identifiant Apple ou clé API), signature Windows par Azure Trusted Signing ou certificat `.pfx` horodaté, configuration incomplète refusée, signature contrôlée après construction, option « Exiger des paquets signés ». ✅ Mises à jour automatiques (18 décembre 2026) : paquets signés par une clé dédiée, vérifiés par l'application (signature et version), proposés au lancement, publiés en release GitHub par le workflow « Bureau ». ⏳ Certificats Apple et Windows et clé de mise à jour à fournir (README, réglage 6).

## Phase 7 — Échelle internationale

- Multi-région, résidence des données UE, CDN, Citus si nécessaire. ✅ Test de charge (21 décembre 2026) : scénario k6 d'un apprenant (`infra/load/visite.js`, profils fumée, charge et pic, objectifs p95 < 500 ms et moins de 1 % d'erreurs), workflow « Test de charge » limité à l'environnement de test. ⏳ Mesure de référence sur l'environnement de test, puis paliers jusqu'à l'objectif de 50 000 simultanés.
- Internationalisation (en, es, de, ar avec RTL, pt), contenu traduit et relu.
- Terraform pour toute l'infrastructure (le déploiement en production est livré, Phase 2). ✅ Plan de reprise d'activité (21 décembre 2026, [09](09-plan-reprise-activite.md)) : objectifs RPO 24 h (5 min avec le PITR de l'hébergeur) et RTO 4 h, sauvegarde chaque nuit des bases (pg_dump relu, chiffré, envoyé hors du cluster par rclone, rétention 35 jours), test de restauration automatique chaque semaine, alertes, scénarios de reprise. ⏳ Stockage et exercices à mettre en place par l'exploitant.
- Conformité : ✅ RGPD (export, effacement après 7 jours de grâce avec résiliation des abonnements, durées de conservation appliquées, pièces comptables gardées dix ans, politique de confidentialité) ; ✅ accessibilité WCAG 2.2 AA vérifiée automatiquement à chaque CI (axe en thèmes clair et sombre, parcours clavier, [04 §7](04-specifications-techniques.md#accessibilité-wcag-22-aa)), relecture au lecteur d'écran à faire avant l'ouverture ; audit de sécurité externe, SOC 2 si clientèle entreprise.

## Risques principaux

| Risque | Impact | Atténuation |
|---|---|---|
| Coût des labs (VM Windows surtout) | Élevé | Pool pré-chauffé, quotas, labs Windows réservés aux plans payants |
| Coût et qualité de l'IA | Élevé | Moteur de déduction déterministe, cache, modèles plus petits pour les tâches simples, évaluation continue |
| Licences des documentations (Apple notamment) | Moyen | Citations courtes + liens, pas de republication ; vérification par source |
| Virtualisation macOS/iOS impossible à grande échelle | Moyen | Labs simulés (ADR-010) |
| Volume de contenu pédagogique à produire | Élevé | Outils auteurs + génération IA relue par des experts + marketplace |
| Réponses IA dangereuses (commande destructive) | Critique | Principe P-1/P-2, validateur de sortie, masquage des commandes critiques |
