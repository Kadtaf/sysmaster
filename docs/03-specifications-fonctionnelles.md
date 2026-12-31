# 03 — Spécifications fonctionnelles

Chaque fonctionnalité est décrite par : objectif, acteurs, règles métier, critères d'acceptation. La colonne **Phase** renvoie à la [feuille de route](05-feuille-de-route.md).

## 0. Principe transversal : « comprendre avant d'exécuter »

Règle qui s'applique à **toutes** les fonctionnalités affichant une commande, un script ou une action corrective :

| ID | Règle |
|---|---|
| P-1 | Toute commande affichée est accompagnée de : **pourquoi**, **comment**, **quand**, **contexte**, **risques**, **alternatives**. Le composant UI `CommandCard` refuse de s'afficher sans ces champs. |
| P-2 | Les commandes de risque `high` ou `critical` sont masquées par défaut ; l'utilisateur doit déplier les risques avant de voir la commande complète. Aucun bouton « copier » sur `critical`. |
| P-3 | En mode apprentissage, une commande `high`/`critical` peut exiger une question de compréhension réussie avant affichage. |
| P-4 | Toute réponse IA cite ses sources ; sans source, elle est étiquetée « non vérifiée ». |
| P-5 | Les scripts partagés dans la communauté doivent contenir une explication et un niveau de risque ; ils sont relus avant d'être mis en avant. |

## 1. Personas

| Persona | Besoin principal |
|---|---|
| **Débutant complet** (reconversion, lycéen) | Un parcours guidé, sans jargon, avec de la pratique sans risque |
| **Technicien en poste** | Résoudre une panne vite *et* comprendre pour la prochaine fois |
| **Administrateur / ingénieur** | Approfondir, se certifier, pratiquer des scénarios avancés |
| **Formateur / école** | Gérer des cohortes, suivre la progression, créer du contenu |
| **Entreprise** | Monter en compétence ses équipes, diagnostic assisté pour le support |
| **Auteur / vendeur** | Publier et vendre des labs et cours sur la marketplace |

## 2. Modules

### 2.1 Comptes et accès (IAM) — Phase 2

- Inscription par e-mail (vérification obligatoire), Google, Microsoft, GitHub, Apple.
- 2FA TOTP, codes de secours, **passkeys** (WebAuthn) comme méthode principale possible.
- Organisations : invitation par e-mail ou domaine, SSO SAML/OIDC (Entreprise et licences).
- Rôles globaux et rôles d'organisation (voir architecture §11).
- RGPD : export complet des données (JSON + fichiers), suppression du compte sous 30 jours.

**Critères** : un utilisateur peut se connecter avec un passkey seul ; un admin d'organisation ne voit jamais les conversations IA privées de ses membres, seulement la progression.

> **Livré (licences, Phase 5)** : organisations ouvertes sur devis par un administrateur SysMaster (sièges, période de licence, invitation du propriétaire), invitations par e-mail à l'adresse exacte (lien à usage unique, valable 14 jours, réservant un siège), rôles propriétaire, gestionnaire, formateur et membre, départ libre. Reste à faire : invitation par domaine, SSO SAML/OIDC par organisation.

### 2.2 Académie (Learning) — Phase 2

> **Livré (PR académie)** : parcours, cours, leçons Markdown, inscription, validation **dans l'ordre** (une leçon verrouillée indique laquelle faire d'abord), progression par parcours, événement `learning.lesson.completed.v1`. Les leçons restent **lisibles sans compte** ; seule la validation exige une connexion. **Livré ensuite** : test de positionnement (`/positionnement`, voir ci-dessous) et recommandations du tableau de bord. Prérequis entre cours livrés eux aussi : déduits du graphe de compétences (`skills.prerequisites`), affichés en tête de chaque cours (web et mobile) comme un conseil, réglables par les relecteurs dans `/editorial/competences`.

- 6 carrières cibles : technicien, administrateur système, ingénieur systèmes, cloud, cybersécurité, DevOps.
- Parcours → cours → modules → leçons (lecture, vidéo, interactif, lab, quiz, étude de cas).
- Progression **progressive** : une leçon peut exiger des compétences préalables (graphe `skills.prerequisites`). Un test de positionnement permet de sauter ce qui est déjà maîtrisé.
- **Test de positionnement** (livré) : l'apprenant choisit un domaine (Linux, Windows, réseau…) ; 3 questions relues par niveau de difficulté, du débutant à l'expert, tirées au hasard dans la banque des quiz et examens, 30 minutes pour répondre. Un niveau est acquis à 60 % de bonnes réponses, et seulement si les niveaux en dessous le sont aussi. Le résultat donne le niveau à travailler, jusqu'à 3 parcours, les cours du domaine (ceux d'un niveau acquis sont signalés « à survoler ») et 2 certifications. Les corrections ne sont pas montrées, car les questions servent aussi aux examens. Le dernier résultat de chaque domaine est conservé ; un domaine n'est proposé qu'avec au moins 4 questions sur 2 niveaux.
- Recommandations : après un diagnostic, un quiz raté ou un lab échoué, la plateforme propose les leçons qui comblent la lacune.

**Critères** : un débutant qui termine le parcours technicien a validé toutes les compétences du référentiel WIN-TECH.

### 2.3 Base de connaissances — **Phase 1 (lecture)**, Phase 2 (édition)

Chaque fiche commande contient : nom, utilité, historique, fonctionnement interne, architecture interne, syntaxe, paramètres (avec risque par paramètre), exemples expliqués, cas réels, erreurs fréquentes (erreur → cause → correction), bonnes pratiques, alternatives (et quand les préférer), risques, niveau technique, droits requis, sources, quiz et TP liés.

- Recherche plein texte et tolérante aux fautes (`pg_trgm` puis Elasticsearch).
- Filtres : plateforme, niveau, risque.
- Workflow éditorial : brouillon → relecture technique → publié.

> **Livré (PR back-office)** : édition par révisions (la fiche en ligne ne change qu'à l'approbation), soumission refusée tant que la fiche ne respecte pas P-1 (pourquoi, quand, contexte, risques, exemple, alternative, source ; niveau de risque cohérent avec les paramètres), relecture par une autre personne que l'auteur, demande de changements commentée, historique. Écrans `/editorial` et `/editorial/<id>`.

**Critères (Phase 1)** : `/commandes` liste les fiches ; `/commandes/linux-rm-rf` affiche la commande masquée tant que les risques ne sont pas lus.

### 2.4 Diagnostic universel — **Phase 1 (moteur v1)**, Phase 3–4 (IA, logs, agent)

Entrées possibles : description libre, sélection de symptômes, capture d'écran (OCR), fichier de logs, collecte par l'agent `sysmaster-probe`.

> **Livré (capture d'écran)** : sur `/diagnostic`, le texte d'une capture est lu dans le navigateur (OCR Tesseract en WebAssembly, français et anglais) ; l'image ne quitte jamais l'appareil. Le texte est masqué (e-mails, secrets, cartes, IBAN, téléphones), puis ajouté à l'extrait de journal où l'apprenant le relit et le corrige avant l'analyse ; un avertissement signale une lecture incertaine. Ensuite, à la demande de la personne connectée et après un avertissement, la capture peut être lue par le modèle de vision (texte recopié, éléments visuels décrits, aucune cause proposée), avec le quota IA commun. Sur mobile (onglet Dépanner), la capture choisie dans les photos n'est lue que par l'IA, à la demande et après le même avertissement.

Sortie :
1. Liste de causes probables triées, chacune avec **probabilité**, **explication** (pourquoi ce symptôme pointe vers cette cause), **plan d'action** ordonné (étape, pourquoi, risque).
2. **Score de confiance** global (dépend de l'écart entre la 1re et la 2e hypothèse et du nombre de preuves).
3. Questions de clarification proposées pour départager les hypothèses (« Voyez-vous un écran bleu avant le redémarrage ? »).
4. Leçons liées pour comprendre la panne.

Règles :
- Le moteur ne propose jamais une action destructive en première étape.
- L'utilisateur indique à la fin, ou plus tard dans « Mes diagnostics » (30 jours), si une piste a résolu le problème. Les relecteurs en tirent un rapport de calibration ; les ajustements passent par une révision relue.

**Critères (Phase 1)** : pour « Mon PC redémarre seul, surtout en jeu, et il chauffe », la surchauffe arrive en tête avec une probabilité affichée et un plan d'action expliqué ; l'ajout de la preuve « Event ID 41 Kernel-Power » fait remonter l'alimentation.

### 2.5 Assistant IA multi-agents — Phase 3

- Chat contextuel (dans une leçon, un lab, un diagnostic ou libre).
- Routage automatique vers le bon expert ; l'utilisateur voit quel expert répond.
- Réponses structurées (P-1) et citées (P-4), en streaming.
- Mode « socratique » en apprentissage : l'assistant pose des questions plutôt que de donner la solution d'un lab.
- Quotas par plan.

### 2.6 Laboratoires virtuels — Phase 4

> **Livré (premier incrément)** : labs **simulés** (machine Linux décrite en JSON, commandes interprétées sans rien exécuter), terminal web, panne injectée, indices progressifs qui réduisent score et XP, validation automatique sur l'état final, explication après réussite, XP et badges. Labs : disque plein, port 80 occupé, DNS après migration, route par défaut absente (réseau simulé : interfaces, routes, DNS, serveurs web), conteneur en boucle après mise à jour, port déjà alloué (Docker simulé : conteneurs, compose, politiques de redémarrage), force brute SSH et secrets lisibles par tous (Cyber simulé : droits Unix, propriétaires et groupes, pare-feu ufw qui applique la première règle qui correspond). Générateur de labs (agent 11) : l'auteur décrit un incident, l'IA propose le lab complet, la démarche est rejouée sur le simulateur (une passe de correction au plus) et le brouillon suit la relecture habituelle. Reste à faire : runtimes réels isolés (conteneur, micro-VM, VM Windows), autres catégories. Rédaction des labs dans le back-office livrée ensuite (démarche de référence rejouée avant publication).

> **Livré (labs Expert)** : six labs à causes multiples, exigés par les certifications Expert. Linux Server Expert : disque plein dû à un fichier supprimé encore ouvert, volume LVM à agrandir à chaud, durcissement systemd qui empêche un service de démarrer, bastion SSH à verrouiller sans perdre l'accès. SysMaster Expert : liaison entre sites coupée après un changement de VPN, serveur compromis à assainir en préservant les preuves. Le simulateur gère pour cela LVM, les surcharges systemd, la configuration SSH effective, les fichiers supprimés encore ouverts et les routes après redémarrage. Reste à faire : labs Windows pour SysMaster Expert et Windows Administrator (le simulateur ne joue que Linux).

- Catégories : Windows, Linux, macOS (simulé), Docker, Réseau, Cyber, Cloud, Bases de données.
- Chaque lab : énoncé, objectifs, panne injectée réaliste, indices progressifs (coûtent de l'XP), validation automatique, explication de la solution après réussite.
- Terminal web ; durée de vie limitée ; sauvegarde de l'état non garantie (pédagogique).
- Le Générateur de labs (agent 11) propose des variantes ; un humain valide avant publication.

### 2.7 Évaluation et certifications — Phase 5

> **Livré (premier incrément)** : pages `/certifications`. Chaque certification affiche ses conditions : prérequis, labs pratiques à réussir et examen. L'examen tire ses questions au sort dans la banque **relue** des plateformes de la certification. Il est chronométré et remis automatiquement à l'échéance (une minute de grâce). Il est corrigé côté serveur, sans révéler les bonnes réponses. Après un échec, un délai s'impose avant de repasser (24 h par défaut). La surveillance reste légère : changements d'onglet et collages sont notés, jamais éliminatoires à eux seuls. Le certificat est signé en Ed25519 sur un contenu canonique (numéro, certification, titulaire, dates). Il se télécharge en PDF généré par le serveur (A4 paysage, police couvrant les alphabets latins, grec et cyrillique, QR code vectoriel vers `/verify/<numéro>`), seulement s'il est valide et bien signé, et reste imprimable depuis le navigateur. La page `/verify/<numéro>`, publique, fait foi : elle revérifie statut et signature à chaque consultation. Un administrateur peut le révoquer, avec un motif affiché, et l'ajouter à LinkedIn est possible. Une banque Linux de départ ouvre l'examen Linux Administrator ; les autres examens ouvriront quand leur banque relue sera assez fournie. Paiement des examens livré avec Stripe (voir §2.11). Reste à faire : banques des autres certifications, examens à questions de commande ou de lab.

- Quiz d'entraînement (illimités, explication de chaque réponse) et examens (chronométrés, banque tirée au sort).
- 10 certifications : Windows Technician, Windows Administrator, Linux Administrator, Linux Server Expert, Network Specialist, DevOps Specialist, Docker Specialist, PostgreSQL Specialist, Cybersecurity Specialist, SysMaster Expert.
- Une certification = examen théorique + labs pratiques obligatoires + prérequis éventuels. Pour les certifications Expert, un lab ne compte que s'il est réussi **sans indice**.
- Certificat PDF avec **QR code** vers `/verify/<serial>` ; signature numérique ; révocation possible ; partage LinkedIn.
- Intégrité : surveillance légère (changement d'onglet, copier-coller), questions randomisées.

### 2.8 Gamification — Phase 2

> **Livré (PR gamification)** : XP sur leçons, diagnostics et parcours terminés, niveaux, badges, séries, classement anonymisé avec retrait, page `/classement`. XP des labs livrée en Phase 4 (60 XP sans indice, 30 avec un indice, puis 10 de moins par indice, jamais moins de 10 ; badges « Les mains dans le système » et « Sans filet »). Reste à faire : défis hebdomadaires, classements amis et organisation, XP communauté.

XP (leçons, labs, diagnostics clos, aide en communauté), niveaux (Curieux → Maître système), badges (dont « Lire avant d'exécuter »), séries quotidiennes, défis hebdomadaires, classements (global, amis, organisation). **Règle** : l'XP ne récompense jamais la vitesse de copie ; un lab résolu sans indice rapporte plus.

### 2.9 Communauté — Phase 5

> **Livré (premier incrément)** : `/communaute`. Forum par catégorie, avec des questions et des discussions. Le Markdown des membres est rendu sans HTML brut, sans image distante, et ses liens sont en `nofollow ugc`. La recherche ignore les accents. Avant de publier, les questions proches du titre sont proposées (recherche plein texte, sans appel payant à l'IA). Les votes utiles ou pas utiles sont interdits sur ses propres messages. L'auteur d'une question accepte une réponse : elle remonte en tête et son auteur gagne 25 XP d'entraide, une seule fois par sujet, jamais pour sa propre réponse. Les badges associés sont « Coup de main » et « Pilier de la communauté ». Le nom public est le pseudonyme, à défaut le nom affiché, jamais l'e-mail. Les signalements sont limités à un seul ouvert par personne et par contenu. Trois signalements de personnes différentes masquent le contenu en attendant un modérateur. Les modérateurs disposent d'une file (`/communaute/moderation`) pour masquer avec un motif, rétablir, écarter les signalements ou verrouiller un sujet. Masquer ne supprime rien : l'auteur voit le motif. Plafonds anti-spam : 5 sujets et 30 réponses par heure. Reste à faire : suggestion par l'IA, notifications de réponse.

> **Livré (partage de scripts et de labs, P-5)** :
> - **Script partagé** : il contient toujours le code, une explication (40 caractères au moins) et un niveau de risque. Le niveau déclaré est relevé automatiquement si le code contient une commande plus risquée, et la page dit pourquoi. Les motifs reconnus incluent `rm -rf` sur la racine ou en général, `mkfs`, `dd` vers un disque, un script téléchargé puis exécuté (`curl … | sh`, `iex (iwr …)`), `chmod 777`, `DROP`, un `DELETE` sans `WHERE` et la désactivation d'un pare-feu ou d'un antivirus. Cette détection ne remplace pas la relecture.
> - **Affichage (P-2)** : l'explication s'affiche avant le code. Un script à risque élevé ou critique reste replié tant qu'on n'a pas lu ses risques. Il n'y a pas de bouton copier sur un script critique, ni sur un script à risque élevé non relu.
> - **Relecture** : elle est faite par un relecteur, un modérateur ou un administrateur, jamais par l'auteur. Modifier le code, l'explication ou le niveau retire la relecture.
> - **Démarche de lab** : on ne la partage que pour un lab publié qu'on a résolu. Elle et ses réponses restent cachées, dans le sujet comme dans la liste, tant qu'on n'a pas résolu le lab soi-même.

> **Livré (mentorat et groupes d'étude)** :
> - **Mentorat** (`/communaute/mentorat`) : les personnes qui ont le rôle `mentor` publient un profil (présentation, sujets, nombre d'apprenants suivis, disponibilité). Un apprenant envoie une demande avec un sujet et un message, et peut avoir au plus 3 demandes en attente. Le mentor accepte dans la limite qu'il a fixée, ou refuse. L'apprenant peut retirer sa demande, et l'un ou l'autre met fin au mentorat.
> - **Groupes d'étude** (`/communaute/groupes`) : un groupe est public ou privé, sur code d'invitation, et a un objectif et un nombre de places. Si le responsable part, le membre le plus ancien reprend le groupe. Une personne anime au plus 5 groupes.
> - **Échanges privés** : un groupe ou un binôme a ses propres messages, lus par ses seuls membres. Un non-membre reçoit une erreur 404. Un message se masque, sans être effacé, par son auteur, le responsable du groupe ou un modérateur. Au plus 60 messages par heure.

> **Livré (notifications dans l'application)** : une cloche dans l'en-tête affiche le nombre de notifications non lues, et la page `/notifications` les liste et règle ce qu'on reçoit.
> - **Déclencheurs** : une réponse à un de mes sujets, ma réponse acceptée, une demande de mentorat (pour le mentor), puis son acceptation, son refus ou sa fin (pour l'autre personne), un certificat obtenu, la relecture d'une de mes contributions éditoriales (publiée, ou modifications demandées).
> - **Jamais soi-même** : on n'est pas prévenu de sa propre action.
> - **Contenu minimal** : une notification reprend un titre de sujet ou le sujet d'un mentorat, jamais le texte d'un message. Elle renvoie vers la page concernée, par un lien interne seulement.
> - **Préférences** : chaque type se règle dans `/notifications`, dans l'application et par e-mail. Dans l'application, tout est actif par défaut. Par e-mail, seuls le mentorat, les certificats et la relecture le sont : les réponses du forum, plus nombreuses, ne partent par e-mail que si on le demande.
> - **E-mail** : il part par le serveur SMTP configuré (fermé sans lui), en texte et HTML, sans image ni pisteur. Il n'est préparé que si l'envoi est configuré : rien ne s'accumule avant. Chaque e-mail contient un lien signé pour ne plus recevoir ce type d'e-mail, sans connexion (un clic sur la page, ou le désabonnement en un clic des messageries, RFC 8058). Un envoi raté est réessayé quatre fois, de 1 min à 2 h d'écart, puis abandonné. La trace des e-mails est effacée après 90 jours.
> - **Conservation** : les notifications lues sont effacées après 6 mois. Elles figurent dans l'export RGPD et disparaissent avec le compte.
> - **Sur téléphone (push)** : seulement si la personne l'active dans l'application mobile (onglet Compte), qui demande alors la permission du système ; jamais au lancement. Tous les types sont actifs par défaut une fois activée, et chacun se coupe dans `/notifications`. Le message ne porte que le titre (« Nouvelle réponse à votre sujet »), jamais un nom, un titre de sujet ou un message, car il passe par Expo, Apple ou Google et s'affiche sur l'écran verrouillé ; le toucher ouvre la page concernée. Le téléphone est retiré quand on coupe les notifications, qu'on se déconnecte, ou qu'un autre compte se connecte dessus. Fermé tant que l'envoi n'est pas ouvert sur la plateforme.

Forum par catégorie, Q&R avec réponse acceptée, partage de labs et de scripts (P-5), mentorat (mise en relation mentor/apprenant), groupes d'étude, modération (signalements, rôles), suggestion IA de questions similaires avant publication.

### 2.10 Tableaux de bord — Phase 2

> **Livré** : tableau de bord apprenant `/tableau-de-bord` (niveau, série, badges, parcours, carte des compétences, points forts / faibles, recommandations à base de règles). Tableau de bord d'organisation `/organisation/<id>` : sièges, membres, invitations, progression de chaque membre (niveau, XP, leçons, labs, parcours, certifications valides, dernière activité) et export CSV, pour les gestionnaires et formateurs ; jamais les conversations avec l'assistant, les diagnostics ni les messages privés. Reste à faire : radar, objectifs personnalisés, historique de diagnostics, compétences de l'équipe, cohortes.

Apprenant : progression par parcours, carte des compétences (radar), points forts / faibles, recommandations IA, objectifs personnalisés, historique de diagnostics.
Organisation : progression des membres, compétences de l'équipe, rapports exportables.

### 2.11 Paiement et marketplace — Phase 5

| Offre | Prix | Contenu principal |
|---|---|---|
| Free | 0 € | 10 questions IA/jour, 3 diagnostics/mois, labs Linux 2 h/mois |
| Premium | 9,99 €/mois | 100 questions/jour, 30 diagnostics, labs Linux/Docker/Réseau 20 h, −20 % certifications |
| Pro | 19,99 €/mois | IA illimitée (usage raisonnable), tous les labs 60 h, agent de collecte (5 machines), −40 % certifications |
| Entreprise | sur devis | SSO, tableau de bord d'équipe, machines illimitées |
| Centre de formation / École / Université | licence annuelle par siège | cohortes, parcours personnalisés, LTI (université) |

Coupons, codes promo, essai gratuit, facturation (TVA via Stripe Tax), affiliation (commission par défaut 20 %), marketplace (part auteur 70 % par défaut, versement via Stripe Connect).

> **Livré (premier incrément)** : page `/tarifs` (offres de `billing.plans`, licences sur devis), souscription Premium ou Pro par Stripe Checkout (la carte n'est jamais saisie chez SysMaster), page `/abonnement` (offre, échéance, résiliation demandée, factures) et portail Stripe pour changer de carte ou d'offre et résilier. L'offre s'active par webhook signé, jamais par le retour du navigateur. Un abonnement en retard de paiement garde l'accès pendant les relances. L'offre fixe le quota IA quotidien (10, 100, « illimité » borné à 500). Les codes promo Stripe sont acceptés au paiement. Tant que les clés Stripe manquent, tout s'affiche mais rien ne se paie et aucun plafond n'est durci. Examens payants une fois le paiement ouvert : une tentative par paiement, remise de l'offre appliquée (−20 % Premium, −40 % Pro), paiement proposé seulement si l'examen peut être passé tout de suite. **Codes promo SysMaster** (livrés ensuite) : créés par un administrateur dans `/admin/codes-promo` (pourcentage, usages abonnement et/ou examens, mois remisés pour l'abonnement, date de fin et plafond facultatifs), saisis par l'apprenant sur `/tarifs` ou sur la page de l'examen. Une utilisation par compte, comptée quand le paiement aboutit. Sur l'abonnement, la remise passe par une remise Stripe créée au premier usage ; sur un examen, elle s'ajoute à celle de l'offre, et à 100 % l'examen est offert sans passer par Stripe. Un code ne se modifie plus après création (seuls sa fin, son plafond et son activation changent). **Plafonds et essai gratuit** (livrés ensuite) : une fois le paiement ouvert, l'offre limite aussi les diagnostics par l'IA du mois (analyse d'un problème ou lecture d'une capture ; au-delà, l'analyse continue par mots-clés et la lecture de capture est refusée), les heures de labs du mois et les catégories de labs ouvertes (refus 402 avec un lien vers les offres ; une session déjà ouverte se reprend toujours). Les compteurs suivent le mois civil. `/abonnement` montre la consommation du mois. Les plafonds se règlent sur `/admin/offres`, chaque changement est journalisé ; une clé absente ne limite rien (cas des offres d'organisation). Premier abonnement : essai gratuit de 7 jours par défaut (`TRIAL_DAYS`), carte demandée au départ, premier prélèvement à la fin de l'essai ; un paiement abandonné ne consomme pas l'essai. Reste à faire : marketplace.

> **Livré (affiliation)** : tout membre rejoint le programme sur `/affiliation` (conditions acceptées, journalisées par leur date) et reçoit un code de 8 caractères sans caractère ambigu, partagé par le lien `/invitation/<code>`. La page d'invitation, publique, ne montre que le nom abrégé de l'affilié (« Camille M. »). Est filleul la personne qui accepte l'invitation dans les 30 jours suivant la création de son compte et qui ne s'est jamais abonnée ; on ne se parraine pas soi-même et on n'accepte qu'une invitation. Chaque facture d'abonnement payée par le filleul pendant ses 12 premiers mois rapporte 20 % du montant hors taxes, une seule fois par facture (webhook signé et idempotent), versable 30 jours après le paiement. L'affilié ne voit que le nombre de ses filleuls et ses commissions, jamais leur identité. Les coordonnées de versement sont saisies chez Stripe (compte Connect Express), jamais chez SysMaster. Un administrateur (`/admin/affiliation`) suspend ou réactive un affilié, change son taux (0 à 50 %), annule une commission pas encore versée (remboursement, fraude) et verse le solde à partir de 50 € par virement Stripe Connect ; un versement sans réponse de Stripe reste en cours et se reprend sans double paiement (clé d'idempotence), un refus net rend le solde versable. Chaque action est journalisée. Tous les seuils se règlent par variables (`AFFILIATE_*`). Fermé sans clés Stripe : on adhère et on partage, rien ne se verse.

> **Livré (marketplace, cours)** : un auteur vend un cours qu'il a écrit et fait relire (première version publiée par le workflow éditorial), hors des parcours officiels. Il accepte les conditions de vente sur `/vendre`, fixe un prix TTC de 1 à 500 €, et un administrateur valide la mise en vente sur `/admin/marketplace` (publier, refuser avec un motif, retirer). Le catalogue est sur `/marketplace`. Un cours en vente garde sa première leçon en aperçu ; les autres répondent 402 sans accès. Ont accès : les acheteurs, les personnes qui avaient déjà commencé le cours avant sa mise en vente, celles à qui un administrateur l'offre, le vendeur, les relecteurs et administrateurs. L'achat passe par Stripe Checkout après la demande d'accès immédiat qui vaut renoncement au droit de rétractation (art. L221-28 13° du Code de la consommation), horodatée ; l'accès s'ouvre au webhook de paiement. Le vendeur touche 70 % du montant hors taxes (réglable par vendeur), versable après 30 jours, par virement Stripe Connect à partir de 20 € ; un remboursement total ferme l'accès et annule le gain non versé. Un cours en vente n'est modifiable que par son vendeur (et les administrateurs) et ne peut pas entrer dans un parcours. Les acheteurs gardent l'accès si le cours est retiré. Un rapport annuel par vendeur et par trimestre prépare la déclaration DAC7. Le compte de versement Stripe Connect est commun à l'affiliation et aux ventes.

> **Livré (marketplace, labs)** : un auteur vend aussi un lab simulé qu'il a écrit et fait relire, aux mêmes conditions (prix, validation, accès, renoncement, part du vendeur, remboursement, DAC7). L'énoncé, les objectifs et ce qui sera vérifié restent publics ; démarrer le lab, reprendre une session ou y taper une commande répond 402 sans accès, et un remboursement ferme aussi la session en cours. Les personnes qui avaient déjà ouvert le lab avant sa mise en vente gardent l'accès. Un lab exigé par une certification ne se vend pas : la certification reste ouverte à tous. Un lab acheté ne dépend pas de l'offre (catégories, heures par mois) : il est payé à part. Le catalogue `/marketplace` mêle cours et labs ; `/labs` signale les labs vendus par leur prix.

> **Livré (marketplace, packs d'exercices)** : un auteur vend aussi un quiz d'entraînement qu'il a écrit et fait relire (un « pack d'exercices »), aux mêmes conditions. Sans accès, la page `/quiz/<identifiant>` ne sert que la première question, corrigée et expliquée ; une réponse aux autres questions n'est ni corrigée ni enregistrée. Les personnes qui avaient déjà fait le quiz avant sa mise en vente gardent l'accès. Un quiz relié à une fiche de commande ne se vend pas, et un quiz vendu ne peut plus y être relié : la documentation reste ouverte à tous. Dès la mise en vente (en attente comprise), ses questions sortent des banques d'examen et du test de positionnement : elles appartiennent à leur auteur, et un acheteur qui en connaît la correction ne doit pas les retrouver à l'examen (un refus les y rend).

> **Livré (licences par siège)** : vendues sur devis, ouvertes par un administrateur (`/admin/organisations`) avec un nombre de sièges et une date de fin. Chaque membre occupe un siège, chaque invitation en attente en réserve un. Un siège donne l'offre Pro tant que la licence est en cours (la meilleure offre l'emporte si la personne a aussi un abonnement) ; à la fin de la licence, les membres repassent à leur offre personnelle. 
>
> **Livré (achat en ligne des sièges)** : en plus du devis, une structure achète sa licence sur `/organisation/acheter` (1 à 50 sièges, 12 mois, Stripe Checkout, numéro de TVA accepté). L'acheteur devient propriétaire de l'organisation dès que Stripe confirme le paiement par webhook signé. Depuis la page de l'organisation, un gestionnaire ajoute des sièges au prorata des jours restants (pour finir avec la licence) ou renouvelle pour 12 mois à partir de la fin en cours, avec au moins les sièges déjà pris. Le prix d'un siège se fixe par type d'organisation dans `/admin/organisations` ; sans prix, ce type reste sur devis. Au-delà de 50 sièges, SSO ou bon de commande : devis, par le contact commercial affiché sur `/tarifs`. Reste à faire : cohortes et parcours personnalisés, LTI.

### 2.12 Applications — Phase 6

Web (Phase 1), puis Android, iOS, iPadOS (React Native + Expo, logique partagée), macOS et Windows (Tauri, réutilise l'app web + agent de collecte intégré).

> **Livré (bureau)** : application Tauri pour Windows, macOS et Linux. Elle ouvre le site dans une fenêtre (même compte, même connexion) et ajoute au diagnostic « Lire l'état de cette machine » : services en échec, erreurs récentes des journaux, disques, mémoire, réseau (et sous Windows, état des disques et dernières mises à jour), en lecture seule, après confirmation du système. La personne relit chaque partie, déjà masquée, décoche ce qu'elle ne veut pas partager, puis l'ajoute au journal avant d'analyser. Les liens hors du site s'ouvrent dans le navigateur. Paquets construits par la CI à la demande ; signature à fournir (README, « Réglages à fournir »).

### 2.13 Back-office — Phase 2+

> **Livré** : workflow éditorial commun aux fiches commandes (§2.3), aux cours et leçons, aux parcours et aux causes de diagnostic. Une cause modifiée est rejouée sur des cas de référence avant publication, et une régression doit être justifiée par le relecteur. Reste à faire : sources RAG, modération, organisations, remboursements.

Gestion des contenus, règles de diagnostic (avec simulation avant publication), sources RAG, modération, utilisateurs, organisations, remboursements, tableaux de bord métier.

## 3. Parcours utilisateur clés

```mermaid
journey
  title Débutant : de la panne à la compréhension
  section Problème
    Décrit "mon PC redémarre seul": 3: Apprenant
    Reçoit 3 causes probables et un plan: 4: Apprenant, Diagnosticien
  section Compréhension
    Lit pourquoi la surchauffe est en tête: 5: Apprenant
    Ouvre la leçon "Températures et throttling": 4: Apprenant, Tuteur
  section Pratique
    Résout un lab de surchauffe simulée: 5: Apprenant
    Gagne XP et badge: 5: Apprenant
  section Validation
    Passe le quiz WIN-TECH module 3: 4: Apprenant, Évaluateur
```

```mermaid
stateDiagram-v2
  [*] --> Ouverte : description saisie
  Ouverte --> EnAnalyse : symptômes extraits
  EnAnalyse --> Ouverte : question de clarification
  EnAnalyse --> Terminée : hypothèses produites
  Terminée --> Résolue : l'utilisateur confirme une cause
  Terminée --> NonRésolue : aucune piste n'a fonctionné
  NonRésolue --> Communauté : publier sur le forum (pré-rempli)
  Résolue --> [*]
```

## 4. UX/UI : principes (maquettes détaillées en Phase 2)

- **Design system** : shadcn/ui + Tailwind, thème clair/sombre, typographie lisible pour du code (police monospace dédiée).
- **Hiérarchie de l'information** : la compréhension avant l'action. Dans une `CommandCard`, l'ordre visuel est : *Pourquoi → Quand → Risques → Commande → Alternatives*.
- Code couleur du risque constant partout (aucun / faible / moyen / élevé / critique), toujours doublé d'un libellé texte (accessibilité).
- Animations Framer Motion sobres (transitions, retours de réussite), désactivées si `prefers-reduced-motion`.
- Mobile d'abord pour la lecture et le diagnostic ; labs optimisés pour écran large.
- Internationalisation dès le départ (fr, en en priorité ; es, de, ar, pt ensuite ; support RTL).

Écrans livrés en Phase 1 : accueil, parcours, liste et fiche de commande, diagnostic.
