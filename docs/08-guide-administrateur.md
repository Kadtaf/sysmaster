# 08 — Guide administrateur

Ce guide couvre l'exploitation de ce qui est livré : installation, comptes et rôles, contenu, événements, base de données. Comme partout dans SysMaster, chaque opération donne **pourquoi**, **quand**, les **risques** et une **alternative**. L'authentification a son propre guide : [06 — Authentification](06-authentification.md).

## 1. Installer et démarrer

| Besoin | Commande | Remarques |
|---|---|---|
| Tout lancer d'un coup | `cp .env.example .env && docker compose up --build` | Le service `migrate` applique le schéma et les données de démo avant l'API |
| Développer | `docker compose up -d postgres redis qdrant keycloak`, puis `pnpm install`, `pnpm db:migrate && pnpm db:seed` et `pnpm dev` | API sur :4000, web sur :3000 |
| Vérifier que l'API répond | `curl localhost:4000/api/v1/health` | `database: up` confirme la connexion à PostgreSQL |
| Application mobile | voir [« Application mobile »](#application-mobile) | Build de développement Expo sur émulateur ou téléphone |

Les variables d'environnement sont décrites dans [`.env.example`](../.env.example) et dans [04 §9](04-specifications-techniques.md#9-variables-denvironnement). En production, **aucun** des secrets par défaut ne doit rester en place : la liste est dans [06, « Production : à changer impérativement »](06-authentification.md#production--à-changer-impérativement).

### Réglages de sécurité

- **Refus de démarrer** : en production (`NODE_ENV=production`), l'API s'arrête au démarrage si `AI_SERVICE_TOKEN` manque, vaut la valeur de développement ou fait moins de 32 caractères, si `CORS_ORIGINS` est vide ou vaut `*`, ou si `OIDC_ISSUER` manque, ou si une seule des deux clés Stripe est fournie. Le service IA refuse lui aussi le jeton de développement dès que `AI_LLM=claude`. Le message d'erreur nomme la variable à corriger.
- **Limitation de débit** : 600 requêtes par minute et par personne (ou par adresse IP sans connexion), réglable par `RATE_LIMIT_PER_MINUTE` (0 la coupe). Des limites plus serrées protègent les routes coûteuses ou devinables : 20 questions à l'IA par minute (assistant et diagnostic), 10 générations de quiz ou de lab par 5 minutes, 10 examens ouverts par heure, 10 essais de code de groupe par 10 minutes, 5 exports de données personnelles par heure, 30 vérifications de certificat par minute, 10 confirmations de nom de titulaire par 10 minutes, 10 ouvertures de paiement ou du portail Stripe par 10 minutes. Au-delà : `429` avec `Retry-After`. Le compteur est propre à chaque instance de l'API.
- **Adresse IP derrière un proxy** : `TRUST_PROXY=1` (valeur du chart) fait confiance à l'ingress pour `X-Forwarded-For`. Sans proxy déclaré, cet en-tête est ignoré, sinon n'importe qui choisirait l'adresse qui lui sert de clé. Le serveur web transmet à l'API l'en-tête `X-Forwarded-For` qu'il reçoit : les pages qu'il rend (dont `/verify`) sont ainsi comptées par visiteur, à condition que le site et l'API soient derrière le même nombre de proxys. Sans `TRUST_PROXY`, tous les visiteurs non connectés de ces pages partagent une seule limite, celle du serveur web.
- **Documentation OpenAPI** (`/api/docs`) : fermée en production, sauf `API_DOCS=true`.
- **En-têtes** : l'API envoie ceux de helmet avec une politique de contenu `default-src 'none'` (elle ne sert que du JSON). Le site interdit les ressources tierces, l'intégration dans un cadre et les formulaires vers d'autres sites (`apps/web/next.config.ts`). Si vous ajoutez un outil externe (mesure d'audience, police distante), il faut l'y déclarer, et la page de confidentialité doit le dire.
- **Données envoyées au modèle** : avant chaque appel, le service IA masque e-mails, mots de passe (`password=…`, chaînes de connexion), jetons et clés d'API, clés privées, numéros de carte, IBAN et téléphones. Les adresses IP, noms d'hôtes et chemins restent, car le diagnostic en a besoin. Le journal du service ne garde que le nombre d'éléments masqués, jamais le texte.
- **Dépendances** : la CI échoue si `pnpm audit --prod` trouve une faille élevée ou critique. Mettez la dépendance à jour, ou, si elle ne sert qu'à la construction, forcez une version corrigée dans `pnpm.overrides` (c'est le cas de `postcss`, tiré par Next.js). C'est aussi le cas de `cross-spawn`, forcé en 7.1.2 (tiré par l'outil `@expo/cli` des postes de développement) : trois avis d'injection de commande sous Windows ont été ignorés du 1er au 13 décembre 2026, le temps que la version corrigée atteigne les 14 jours exigés par `minimumReleaseAge`. Une exception de ce genre (`pnpm.auditConfig.ignoreGhsas`) reste une décision de KAD, datée, avec sa date de retrait.
- **Âge des versions** : pnpm refuse toute version publiée depuis moins de 14 jours (`minimumReleaseAge` dans `pnpm-workspace.yaml`) : une version piégée est le plus souvent retirée du registre dans ce délai. La liste `minimumReleaseAgeExclude` ne contient que des versions déjà verrouillées avant la règle ; elle se vide au fil des mises à jour et ne doit pas recevoir de nouvelle entrée sans raison écrite (correctif de sécurité urgent).

### Application mobile

- **Développer** : `pnpm --filter @sysmaster/mobile exec expo run:android` (ou `run:ios` sur un Mac) construit un build de développement et le lance sur l'émulateur ou le téléphone branché. Expo Go ne convient pas : la connexion revient par le schéma `sysmaster://`, propre à l'application.
- **Adresses** (`EXPO_PUBLIC_API_URL`, `EXPO_PUBLIC_OIDC_ISSUER`, `EXPO_PUBLIC_WEB_URL`, et `EXPO_PUBLIC_OIDC_CLIENT_ID`, `sysmaster-mobile` par défaut) : figées dans l'application au moment du build. Ce ne sont pas des secrets, l'application n'en contient aucun. Sur émulateur Android, `localhost` désigne l'émulateur : utilisez `http://10.0.2.2:4000/api/v1` et `http://10.0.2.2:8080/realms/sysmaster`, et pour Keycloak `KC_HOSTNAME` cohérent avec l'émetteur que l'API attend.
- **Version publiée** : les trois adresses doivent être en HTTPS, sinon l'application s'arrête au démarrage avec un message qui nomme l'adresse fautive. Les binaires signés se produisent avec EAS Build (comptes Apple Developer et Google Play à créer) ; ils ne sont pas construits par la CI.
- **Keycloak** : le client `sysmaster-mobile` est public et n'accepte que `sysmaster://auth`. N'y ajoutez pas de redirection générique (`exp://*`, `*`) : n'importe quelle application pourrait alors recevoir les codes de connexion.
- **Session** : elle suit celle du royaume (30 minutes d'inactivité, 10 heures au plus, `ssoSessionIdleTimeout` et `ssoSessionMaxLifespan`), comme sur le site. Pour garder les apprenants connectés plus longtemps sur mobile, préférez une durée propre au client plutôt que d'allonger celle de tout le royaume.
- **Données sur le téléphone** : jeton de rafraîchissement dans le trousseau, contenus pédagogiques consultés dans le dossier privé de l'application, sauvegarde Android désactivée (`allowBackup: false`). Rien de personnel n'est mis en cache ; la déconnexion efface tout.

### Application de bureau

- **Développer** : Rust installé (et sous Linux les bibliothèques de la vue web, voir le README), la plateforme lancée, puis `pnpm --filter @sysmaster/desktop start`. `pnpm --filter @sysmaster/desktop check` lance les tests et clippy.
- **Adresses** (`SYSMASTER_WEB_URL`, `SYSMASTER_AUTH_URL`, par défaut `http://localhost:3000` et `http://localhost:8080`) : figées au moment de la construction, remplaçables au lancement par la même variable. La connexion passe par le site, comme dans un navigateur : rien à ajouter dans Keycloak.
- **Fenêtre** : n'ouvre que le site, Keycloak et le paiement Stripe ; tout autre lien part dans le navigateur par défaut. Seule l'origine du site peut demander la lecture de la machine (permission ajoutée au démarrage, `src-tauri/src/lib.rs`).
- **Lecture de la machine** : liste fermée par système dans `src-tauri/src/probe/plan.rs`, relue en revue de code (un test refuse tout verbe PowerShell autre que lecture et tout interpréteur de commandes). Aucune lecture ne demande les droits d'administrateur. Rien n'est envoyé par l'application elle-même : la page reçoit le texte et la personne décide.
- **Paquets** : workflow « Bureau » lancé à la main (macOS, Windows, Linux, en artefacts pendant 14 jours). **Signature** : secrets et variables décrits dans le README (réglage 6). `apps/desktop/scripts/signing.mjs` décide ce qui est signé : il n'expose à la construction que les secrets utiles, refuse une configuration incomplète ou deux méthodes à la fois, et n'accepte dans la commande de signature Windows qu'un point d'accès Azure et des noms simples. Après la construction, la signature est contrôlée (`codesign`, `spctl`, Authenticode). L'option « Exiger des paquets signés » fait échouer le workflow si un paquet macOS ou Windows ne l'est pas : à cocher pour toute version publique. Sans signature, macOS bloque l'ouverture et Windows affiche un avertissement SmartScreen. **Renouvellement** : le certificat Apple vaut 5 ans (remplacez `APPLE_CERTIFICATE`) ; Azure Trusted Signing renouvelle seul ses certificats ; un `.pfx` se remplace avant expiration, les paquets déjà signés restant valides grâce à l'horodatage.
- **Mises à jour automatiques** (README, réglage 6, point 6) : actives seulement dans un paquet construit avec `TAURI_SIGNING_PRIVATE_KEY`, `SYSMASTER_UPDATE_PUBKEY` et `SYSMASTER_UPDATE_URL` ; `signing.mjs` ajoute alors à la configuration la clé publique, l'adresse du manifeste et `requireSignedVersion` (un manifeste qui annoncerait une version avec le paquet d'une autre est refusé : pas de retour forcé à une ancienne version). Ces valeurs sont figées dans le paquet, rien ne les change au lancement. Au démarrage, l'application lit le manifeste, demande à la personne, télécharge, vérifie la signature puis installe (Windows : installateur en mode « passive », avec sa barre de progression) et redémarre. Hors ligne ou en cas d'erreur, elle note l'échec et réessaie au lancement suivant. **Publier** : workflow « Bureau » avec une version et la case « publier » ; `scripts/update-manifest.mjs` écrit `latest.json` (une entrée par système, refus si un paquet ou une signature manque) et la release `bureau-v<version>` reçoit paquets, signatures et manifeste. **Retirer une version défectueuse** : publiez vite une version supérieure qui corrige (les applications ne reviennent jamais en arrière seules). Supprimer la release ne fait que suspendre les mises à jour, puisque `latest` désigne alors la précédente, plus ancienne que celle installée. **Clé perdue ou volée** : générez une nouvelle paire, remplacez les secrets et la variable, puis faites réinstaller l'application à la main. Les applications déjà installées ne font confiance qu'à l'ancienne clé publique.

## 2. Rôles

Les rôles se donnent dans **Keycloak** (console d'administration → royaume `sysmaster` → Utilisateurs → *Role mapping*). L'API les relit dans le jeton à chaque connexion et les recopie dans `iam.user_roles` : il n'y a rien à faire côté base.

| Rôle | Ce qu'il ouvre aujourd'hui |
|---|---|
| `learner` | Rôle par défaut : académie, diagnostic, tableau de bord |
| `author` | Rédiger des révisions de fiches commandes |
| `reviewer` | Relire et publier les révisions **des autres** |
| `admin` | Tout ce qui précède, plus la liste des utilisateurs (`GET /admin/users`) et le retrait de n'importe quelle révision |
| `support` | Liste des utilisateurs |
| `moderator` | File de modération de la communauté (`/communaute/moderation`) : masquer, rétablir, écarter les signalements, verrouiller un sujet. Peut répondre dans un sujet verrouillé |
| `mentor` | Publier un profil de mentor (`/communaute/mentorat`) et recevoir des demandes. Retirer le rôle retire le profil de la liste, mais pas les mentorats en cours |

- **Pourquoi passer par Keycloak plutôt que par la base ?** Une seule source de vérité. Un rôle ajouté seulement en base serait écrasé à la connexion suivante.
- **Quand le changement s'applique** : au prochain jeton, c'est-à-dire au plus 5 minutes plus tard. Pour un effet immédiat, l'utilisateur se déconnecte puis se reconnecte.
- **Risque** : un rôle inconnu de l'application n'ouvre aucun droit, une faute de frappe est donc sans danger. En revanche, `admin` ouvre la lecture de tous les comptes : à donner avec parcimonie.

## 3. Contenu : le workflow éditorial

```mermaid
stateDiagram-v2
  [*] --> Brouillon : l'auteur crée
  Brouillon --> EnRelecture : soumettre (fiche complète)
  EnRelecture --> ChangementsDemandés : un relecteur commente
  ChangementsDemandés --> EnRelecture : l'auteur corrige et resoumet
  EnRelecture --> Publiée : un autre relecteur approuve
  Brouillon --> Retirée
  EnRelecture --> Retirée
  ChangementsDemandés --> Retirée
  Publiée --> [*]
```

Règles garanties par l'API (et pas seulement par l'interface) :

- **Fiche complète avant soumission**. Il faut : pourquoi, quand, contexte, au moins un risque, un exemple expliqué, une alternative publiée et une source. Le niveau de risque de la fiche ne peut pas être inférieur à celui de son risque ou de son paramètre le plus grave. Une fiche à risque élevé ou critique doit décrire au moins une erreur fréquente.
- **Quatre yeux** : personne ne relit sa propre révision, administrateurs compris. La base le vérifie aussi (contrainte `reviewer_id <> author_id`).
- **Une révision ouverte par fiche**, pour que deux modifications ne s'écrasent pas.
- **La version en ligne ne change qu'à l'approbation**. La publication tient en une transaction : la fiche, ses paramètres, exemples, alternatives et sources, le journal d'audit et l'événement `kb.command.published.v1`.

**Grille de relecture conseillée** :

1. La commande fait-elle ce que dit la fiche, sur la plateforme indiquée ?
2. Les risques sont-ils complets ? Pensez aux variables vides, aux droits root et aux données de production.
3. Le niveau de risque est-il juste ? Il pilote le masquage de la commande et la présence du bouton copier.
4. Les sources sont-elles officielles et à jour ?
5. Un débutant comprendrait-il **pourquoi** avant de lire **comment** ?

**Historique d'une fiche** :

```sql
SELECT r.id, r.status, e.action, u.display_name, e.comment, e.created_at
  FROM editorial.revisions r
  JOIN editorial.revision_events e ON e.revision_id = r.id
  JOIN iam.users u ON u.id = e.actor_id
 WHERE r.kind = 'command' AND r.content->>'slug' = 'linux-systemctl'
 ORDER BY e.created_at;
```

Cette requête est en lecture seule et sans risque. Le journal d'audit global est dans `platform.audit_log` (actions `kb.command.published`, `learning.course.published`, etc.).

**Cours, parcours et causes de diagnostic** suivent le même circuit (brouillon, relecture par une autre personne, publication en une transaction), avec leurs propres règles avant soumission :

- **Cours** : chaque leçon a un identifiant d'URL unique, au moins un objectif et un contenu. Une leçon renommée ou déplacée garde sa progression, car elle est reconnue par son identifiant d'URL. **Supprimer une leçon qu'un apprenant a déjà validée est refusé** : masquez-la plutôt dans un module « Archives ». À la publication, la progression des inscrits est recalculée.
- **Parcours** : au moins un cours publié, dans l'ordre conseillé.

**Calibration du diagnostic** (`/editorial/calibration`, relecteurs et administrateurs ; API `GET /api/v1/diagnostic/calibration?platform=&days=`) : à partir des retours « cette piste a-t-elle résolu ? », pour chaque cause, combien de fois elle était en tête, combien de fois elle a résolu (et à quel rang), et combien de fois elle était en tête sans résoudre ; en haut, la part des problèmes où la bonne piste était en tête ou dans les trois premières, et ceux résolus par une cause qu'aucune piste ne proposait (connaissance manquante). Le rapport **propose** des chiffres : un nouvel a priori (dès 20 résolutions confirmées sur la plateforme, si la part observée diffère du simple au double), une nouvelle vraisemblance P(symptôme | cause) (dès 5 résolutions de la cause, écart d'au moins 0,25) ou une règle manquante (symptôme présent dans au moins 60 % des résolutions). Rien n'est appliqué automatiquement : **Réviser cette cause** ouvre une révision ordinaire, relue par une autre personne et rejouée sur les cas de référence. Les retours viennent surtout de personnes dont le problème est réglé, et un symptôme non signalé peut être présent : une baisse de vraisemblance demande plus de prudence qu'une hausse. Le rapport ne contient que des comptages, sans identifiant ni description. Les seuils sont dans `apps/api/src/modules/diagnostic/domain/calibration.ts` (`CALIBRATION`).

**Graphe de compétences** (`/editorial/competences`) : pour chaque compétence, celles qu'il vaut mieux connaître avant. Les cours en déduisent leur encadré « Avant ce cours » : pour chaque compétence exigée que le cours n'enseigne pas lui-même, le cours publié qui l'enseigne dans le plus de leçons. Tout le monde de la rédaction peut le consulter ; seuls les relecteurs et administrateurs le modifient. Pas de relecture à quatre yeux ici, car rien n'est verrouillé pour l'apprenant, mais chaque modification est inscrite au journal d'audit (action `skills.prerequisites`), et une boucle (A avant B avant A) est refusée. Le graphe de départ vient de `db/seeds/014_graphe_competences.sql`, qui ajoute les liens manquants sans jamais en retirer.
- **Causes de diagnostic** : chaque règle « symptôme → cause » est justifiée, chaque étape du plan d'action dit **pourquoi**, et la première étape n'est jamais risquée (on observe avant d'agir). Les motifs de journaux doivent être des expressions régulières valides.

- **Quiz** : chaque question a au moins deux choix, une bonne réponse parmi eux (une seule pour une question à choix unique), pas tous les choix justes, et une explication. Deux types d'**exercices** existent aussi : « remettre dans l'ordre » (trois à six étapes, écrites dans le bon ordre ; l'apprenant les reçoit mélangées) et « écrire la commande » (une à six formes acceptées, sur une ligne chacune ; la saisie n'est jamais exécutée). Les exercices ne vont pas dans les examens ni dans le test de positionnement, qui ne tirent que des questions à choix. Un auteur peut partir d'un **brouillon rédigé par l'IA** (« Brouillon par l'IA depuis la fiche » dans « Contribuer », type Quiz) : les questions proposées portent le badge « Proposée par l'IA », dont au plus un exercice de chaque type (une commande proposée par l'IA est toujours une commande d'observation : le service écarte toute commande reconnue comme risquée) ; vérifiez que la bonne réponse se justifie par la fiche et que les mauvais choix sont plausibles. Le brouillon compte dans le quota IA quotidien de l'auteur. Un quiz publié est lié à sa fiche. La case **Réservé à l'entraînement** retire ses questions des examens et du test de positionnement : cochez-la pour un quiz de cours, dont l'apprenant voit la correction.
- **Labs simulés** : énoncé, au moins un objectif et un indice, une solution expliquée, au moins une vérification, et une **démarche de référence** (les commandes qui réparent la machine). À chaque enregistrement, l'éditeur rejoue cette démarche sur la machine de départ : le lab n'est soumis que si toutes les vérifications passent à la fin, si chaque commande est simulée, et si la machine de départ est vraiment en panne (une machine qui passe déjà les vérifications est refusée). La machine se décrit en JSON (répertoires, fichiers et tailles, montages, services, et si besoin `network` : interfaces, routes, et les hôtes du monde simulé avec leurs enregistrements DNS et leur réponse web). La partie `docker` décrit les images (variables obligatoires, port écouté, journal de démarrage, réponse web), les conteneurs et le fichier compose du projet. Les vérifications Docker (`container_running`, `container_autostart`, `http_ok`) et réseau (`host_reachable`, `name_resolves`) et `file_has_line` (une ligne active présente ou absente, pour exiger une correction persistante) complètent celles des services et des disques. Côté Cyber, chaque fichier peut porter `mode` (octal, ex. `"640"`), `owner` et `group` ; un service peut déclarer le compte `user` sous lequel il tourne (il échoue au démarrage s'il ne peut pas lire ses `needsFiles`) ; la partie `firewall` décrit un pare-feu ufw (actif, politique par défaut, règles dans l'ordre). Les vérifications `file_mode_at_most`, `file_readable_by` (l'appartenance aux groupes se lit dans le `/etc/group` de la machine) et `firewall_allows` s'y ajoutent. Grille de relecture : la panne est-elle réaliste ? La solution explique-t-elle ce qu'il ne fallait pas faire ? Les vérifications portent-elles sur le résultat plutôt que sur une méthode ?
- **Mesures d'un lab simulé** : le simulateur ne calcule pas de charge. Pour `uptime`, `free`, `vmstat`, `mpstat`, `iostat`, `pidstat`, `iotop`, `top` et `dmesg`, la partie `observations` de la machine donne le texte à afficher : `{ "command": "iostat", "output": "…" }`. Avec `when` (une vérification), une mesure ne s'affiche que si la condition est remplie, par exemple après la correction. La première qui convient l'emporte ; la dernière de chaque commande doit être sans condition.
- **Brouillon de lab par l'IA** : dans « Contribuer », choisissez le type Lab, décrivez l'incident en une ou deux phrases (ce qui casse, ce que l'apprenant doit comprendre, le raccourci dangereux à éviter), la catégorie et la difficulté. L'IA rédige le lab complet ; la plateforme le passe aux mêmes règles que ceux des auteurs, rejoue la démarche sur le simulateur et, s'il reste un problème, le renvoie une fois à l'IA. Vous arrivez sur une révision ordinaire : les problèmes restants s'y affichent. Relisez surtout la panne (réaliste ?), les vérifications (portent-elles sur le résultat ?) et la solution (explique-t-elle ce qu'il ne fallait pas faire ?). Un brouillon compte pour deux demandes dans le quota IA quand une correction a été nécessaire.
- **Profils d'agents IA** (administrateurs seulement, à la rédaction comme à la relecture) : les consignes de mission (tuteur, diagnosticien) et de domaine (Windows, Linux, conteneurs, réseau) que l'assistant ajoute à son socle de sécurité. Le socle lui-même (comprendre avant d'exécuter, citations, risques) ne se modifie pas ici. Les consignes font au moins une phrase et ne contiennent pas les balises du contexte (`<documents>`, `<question>`…). Publiées, elles s'appliquent en une minute environ ; décocher « Actif » ramène l'assistant aux consignes d'origine. Chaque profil règle aussi ses **outils** (fiches commandes, documentation officielle, moteur de diagnostic), sa **documentation prioritaire** (profils de domaine : Microsoft Learn pour Windows, Ubuntu pour Linux…) et sa **gamme de modèle** (légère, standard, puissante). Pour une question, les outils de la mission et du domaine s'additionnent, et la gamme la plus haute s'applique ; le modèle de chaque gamme se règle sur le serveur (`AI_MODEL_SMALL`, `AI_MODEL_LARGE`, vides par défaut : même modèle partout). Le réglage serveur `AI_QUERY_REWRITE` (désactivé) fait reformuler chaque question par le modèle de la gamme légère avant la recherche de fiches : un appel de plus par question, à n'activer qu'après la mesure décrite dans `services/ai/README.md`. Retirer le moteur de diagnostic au diagnosticien lui fait perdre le classement des causes ; retirer à la fois fiches et documentation à une mission est refusé. Après une modification, lancez l'évaluation (`services/ai/README.md`, section Évaluation) pour vérifier que les réponses restent justes.

**Simulation avant publication.** Pour une cause, l'éditeur rejoue les cas de référence (`diagnostic.reference_cases`) avec la base actuelle puis avec le brouillon. Une **régression** signifie qu'un cas trouvait la bonne cause en tête et ne la trouve plus. Le relecteur ne peut approuver une régression qu'en expliquant pourquoi dans son commentaire. Pour ajouter un cas de référence (lecture seule pour les apprenants, sans risque) :

```sql
INSERT INTO diagnostic.reference_cases (name, platform, description, symptoms, evidence, expected_cause)
VALUES ('Mon cas', 'windows', 'Description telle qu''un utilisateur l''écrirait', '{}', NULL, 'overheating');
```

Pourquoi : un cas de référence fige un diagnostic qu'on sait juste ; toute modification future des règles sera vérifiée contre lui.

### Certifications

- **Clé de signature** : `CERT_SIGNING_KEY` (Ed25519, PEM), générée avec `openssl genpkey -algorithm ed25519` et rangée dans le secret. Elle ne quitte jamais le serveur. Sans elle en production, les pages s'affichent mais aucun examen n'est ouvert. La clé de développement (utilisée hors production quand la variable est vide) est refusée en production, même avec `CERT_ALLOW_DEV_KEY=true`, et aucune signature faite avec elle n'y est reconnue : elle se recalcule depuis le dépôt.
- **Rotation de la clé** : remplacez `CERT_SIGNING_KEY` dans le secret, puis redémarrez l'API. Au démarrage, la nouvelle clé publique est enregistrée dans `assessment.signing_keys` ; les anciennes y restent et vérifient toujours les certificats qu'elles ont signés (chaque certificat récent garde l'identifiant `key_id` de sa clé). Ne supprimez jamais une ligne de `assessment.signing_keys`. Gardez l'ancienne clé privée hors ligne jusqu'à ce que la nouvelle ait signé un premier certificat. Clés publiques : `/api/v1/certificates/public-keys` (toutes, avec l'active) et `/api/v1/certificates/public-key` (l'active, en PEM).
- **Adresse de vérification** : `SYSMASTER_PUBLIC_URL` (à défaut `PUBLIC_WEB_URL` ; Helm : `publicUrl`). Le PDF et le QR code pointent vers `{SYSMASTER_PUBLIC_URL}/verify/{numéro}`. En production, elle doit être en HTTPS, sur un domaine public réel : ni `localhost`, ni adresse privée, ni domaine d'exemple (`example.com`, `.test`, `.local`…). Sinon, l'API l'écrit dans ses journaux au démarrage, n'ouvre aucun examen et ne délivre aucun PDF. L'adresse n'est pas stockée dans le certificat : corriger la variable corrige tous les PDF téléchargés ensuite. Un PDF déjà imprimé avec `localhost` reste vérifiable en saisissant son numéro sur `/verify/` du vrai domaine.
- **Contenu signé** : les certificats émis depuis la migration 042 sont au format `SM-CERT-v2`. Il couvre l'identifiant du certificat et du titulaire, la certification, les dates, la session d'examen, le score, le seuil, les labs validés, la version du référentiel et la clé. Les plus anciens restent au format `SM-CERT-v1` (numéro, certification, titulaire, dates) et se vérifient toujours. Toute valeur modifiée en base après la signature fait afficher « signature invalide ».
- **Niveaux affichés** : Foundation (débutant), Professional (intermédiaire et avancé), Expert (expert). Ils se déduisent de la colonne `level` des certifications : rien n'est renommé, ni les codes, ni les titres, ni les certificats délivrés. Changer le niveau d'une certification change son affichage, pas sa signature.
- **PDF en français et en anglais, A4 ou US Letter** : `/api/v1/certificates/<numéro>/pdf?lang=en&paper=letter`. Les textes du PDF sont dans `apps/api/src/modules/assessment/infrastructure/certificate-pdf.texts.ts` ; la description de chaque certification en anglais est dans `assessment.certification_translations` (migration 043, chargée par le seed 008 avec `reviewed = false` tant qu'une personne du métier ne l'a pas relue ; le seed ne réécrit jamais une traduction relue). Sans traduction, le PDF et le catalogue gardent la description française. Pour ajouter une langue : une entrée dans `certificate-pdf.texts.ts`, la langue dans `CERTIFICATE_LOCALES` (contrats) et dans la contrainte `locale` de la table.
- **Logo** : `CERT_LOGO_PATH`, chemin d'un PNG ou JPEG lisible par l'API (par exemple un fichier monté depuis un ConfigMap). Sans logo, ou s'il est illisible (avertissement dans les journaux), l'en-tête écrit « SysMaster ». Le sceau du certificat est un dessin propre à SysMaster (hexagones et monogramme) ; il n'imite aucun sceau officiel. Chaque PDF précise qu'il s'agit d'une certification privée, ni diplôme d'État, ni titre enregistré, ni certification d'éditeur.
- **Vérification publique** (`/verify/<numéro>`) : statut VALID, EXPIRED, REVOKED ou NOT_FOUND, vérifié par le serveur à chaque consultation, avec la certification, le niveau, l'émetteur, les dates, les compétences évaluées, la méthode d'évaluation (seuil, labs validés, ou « aucun lab exigé ») et l'authenticité de la signature. Une signature invalide n'est jamais affichée comme valide. Le score, les identifiants internes et l'e-mail ne sont jamais publiés. Pour un ancien certificat (v1), les labs affichés sont ceux qu'exige aujourd'hui la certification, et la page le précise.
- **Nom du titulaire** : affiché par défaut. Le titulaire peut le masquer depuis *Mes certifications* (`assessment.certificates.holder_name_public`, migration 044, hors contenu signé). Chaque changement est inscrit dans `platform.audit_log` (`action = 'assessment.certificate_name_visibility'`). Nom masqué : la page publique ne le montre pas, le PDF public renvoie 403 (le titulaire connecté le télécharge toujours), et `POST /api/v1/certificates/<numéro>/confirm-holder` permet seulement de confirmer un nom connu, à raison de 10 essais par 10 minutes.
- **Passeport public** (`/passeport/<jeton>`, table `assessment.skill_passports`, migration 046) : activé par la personne seule, depuis *Mes certifications*. La page relit les certificats et vérifie leur signature à chaque visite : un certificat révoqué ou expiré en disparaît aussitôt. Suspendre le compte coupe la page. Chaque changement est inscrit dans `platform.audit_log` (`action = 'assessment.skill_passport_visibility'`), sans le jeton.
- **Ouvrir un examen** : il faut, dans la banque, au moins autant de questions **relues** (choix unique ou multiple) des plateformes de la certification que l'examen en tire. Les banques des dix certifications sont écrites dans `db/content/exam-banks/` : chaque question a quatre propositions et une explication de la bonne réponse et des mauvaises ; le générateur mélange l'ordre des propositions. Les propositions fausses sont des erreurs plausibles, de longueur comparable à la bonne : l'audit (`node infra/scripts/audit-exam-banks.mjs`, bloquant en CI) refuse une banque où choisir la proposition la plus longue, ou la plus courte, réussirait plus d'une fois sur deux, ainsi que les propositions creuses (« il n'y a aucune différence »), et signale les banques trop justes pour leur examen. Les quiz publiés depuis le back-office alimentent aussi la banque ; le brouillon par l'IA aide à la constituer, toujours relu. Les conditions (plateformes, labs exigés, seuil, délai après échec) sont dans `db/seeds/008_certifications.sql`, la taille, la durée et les niveaux tirés des examens dont la banque est prête dans `db/content/exam-banks.mjs`. Les niveaux (`exam_difficulties`, migration 017) séparent deux certifications d'une même plateforme : Windows Technician et Linux Administrator tirent les niveaux débutant et intermédiaire, Windows Administrator les niveaux intermédiaire à expert ; Linux Server Expert et SysMaster Expert ne tirent que les niveaux avancé et expert.
- **Retirer une question d'examen** : `UPDATE assessment.questions SET reviewed = false WHERE id = '…'`. Elle n'est plus tirée, et le seed ne la remet pas en service. Vérifiez qu'il reste assez de questions relues pour la taille de l'examen, sinon il se ferme.
- **Labs exigés** : colonne `required_labs`, fixée dans `db/seeds/008_certifications.sql`. `labs_without_hints` (migration 047) demande de les réussir sans indice : activé pour `LINUX-EXPERT` et `SYSMASTER-EXPERT`. La règle vaut pour les certificats à venir, jamais pour ceux déjà délivrés. Les labs Expert sont écrits dans `db/content/labs-expert.mjs` ; un lab déjà chargé n'est pas réécrit par le seed, corrigez-le depuis l'espace éditorial.
- **Référentiels de compétences** (`/admin/certifications`, lien dans *Mon compte*) : le dépôt fournit un brouillon par certification, rédigé par une IA et **non relu**. Un brouillon n'est visible que des administrateurs. Pour le publier : ouvrez-le, corrigez-le, enregistrez, cochez la relecture, publiez. La version (ex. `LINUX-ADMIN@1`) s'affiche alors sur la page de la certification, et les certificats dont l'examen commence ensuite la désignent dans leur contenu signé. Une version publiée est figée en base (déclencheur de la migration 045) ; pour la corriger, préparez une nouvelle version. Les certificats déjà délivrés gardent la leur, ou aucune.
- **Brouillons du dépôt** : `db/content/certification-frameworks.mjs`, transformé en `db/seeds/022_referentiels_certifications.sql` par `node infra/scripts/build-framework-seed.mjs`. Le script refuse une compétence sans question ni lab, et une question d'examen rattachée à aucune compétence : si vous ajoutez une question à une banque, rattachez-la. En production, où `pnpm db:seed` ne se lance pas, chargez ce seul fichier : `psql "$DATABASE_URL" -f db/seeds/022_referentiels_certifications.sql` (rejouable ; il ne réécrit jamais un référentiel modifié ou publié).
- **Journal d'audit** (`/admin/journal`) : toutes les actions de `platform.audit_log`, filtrables par domaine et par élément (numéro de certificat, `LINUX-ADMIN@1`…). Pour les certifications : `framework_draft_created`, `framework_draft_saved`, `framework_published`, `certificate_revoked`, `certificate_name_visibility` (préfixe `assessment.`). Lecture seule ; conservation d'un an.
- **Révoquer** : depuis `/admin/certifications` (recherche par numéro ou nom), ou `POST /api/v1/certificates/<numéro>/revoke` avec `{ "reason": "…" }` (administrateurs). La page de vérification affiche aussitôt « révoqué » et le motif. Chaque révocation est inscrite dans `platform.audit_log` (`action = 'assessment.certificate_revoked'`, auteur, numéro, motif) ; rien n'est supprimé. Les signaux d'intégrité d'un examen (changements d'onglet, collages) sont dans `assessment.exam_sessions.integrity`, pour la relecture d'un cas litigieux.
- **Paiement des examens** : tant que le paiement en ligne est fermé, les examens restent gratuits. Une fois ouvert, chaque tentative se paie au prix `price_cents` de la certification, moins la remise de l'offre (−20 % Premium, −40 % Pro), voir « Paiement (Stripe) ».

### Communauté

- **Modération** : donnez le rôle `moderator` dans Keycloak. La file (`/communaute/moderation`) classe les contenus par nombre de signalements. **Masquer** retient les signalements et affiche votre motif à l'auteur. **Rétablir** rend visible un contenu masqué automatiquement et écarte les signalements. **Écarter** clôt les signalements sans toucher au contenu. Rien n'est supprimé : la trace est dans `community.reports` (`resolved_by`, `resolved_at`, `resolution_note`) et sur le contenu (`hidden_by`, `hidden_reason`).
- **Masquage automatique** : trois signalements ouverts de personnes différentes. Un même membre ne compte qu'une fois par contenu.
- **Abus** : un compte qui dépasse 5 sujets ou 30 réponses par heure reçoit une erreur 429. Il n'y a pas encore de suspension de compte depuis l'interface : passez par Keycloak (désactiver l'utilisateur).
- **Échanges privés** (groupes, mentorats) : un message signalé se masque par son auteur, le responsable du groupe ou un modérateur (`POST /api/v1/community/messages/<id>/hide`). Rien n'est effacé : `community.messages.hidden_by` garde la trace. Quand le dernier membre quitte un groupe, celui-ci est fermé et ses messages sont supprimés.
- **Scripts partagés** : les rôles `reviewer`, `moderator` et `admin` voient « Marquer comme relu » sur un script qui n'est pas le leur. Relisez le code ligne à ligne : la détection automatique du risque repère les motifs courants, pas tout. Un script dangereux ou trompeur se masque comme n'importe quel sujet.
- **Catégories** : `db/seeds/009_communaute.sql` (nom, description, ordre). Le slug d'une catégorie apparaît dans les URL : ne le changez pas.

### Paiement (Stripe)

Le paiement est **fermé tant que les clés Stripe manquent** : `/tarifs` affiche les offres avec « Bientôt disponible », `/abonnement` dit que le paiement n'est pas ouvert, le webhook répond 503, et le quota IA reste `ASSISTANT_DAILY_QUOTA` pour tout le monde. Rien n'est restreint avant qu'on puisse payer pour en sortir.

Pour l'ouvrir (commencez en mode test, clés `sk_test_…`) :

1. **Produits et prix** : dans Stripe, créez un produit Premium et un produit Pro, chacun avec un prix mensuel récurrent **au même montant que `billing.plans`** (9,99 € et 19,99 € TTC), car la page Tarifs affiche les prix de la base. Notez les identifiants `price_…`.
2. **Portail client** : dans *Paramètres → Billing → Portail client*, autorisez le changement de carte, la résiliation (en fin de période conseillé) et le passage d'une offre à l'autre entre ces deux prix.
3. **Webhook** : ajoutez le point d'accès `https://<votre site>/api/v1/billing/webhook` avec les événements `checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`, `customer.subscription.paused`, `customer.subscription.resumed`, `invoice.finalized`, `invoice.paid`, `invoice.payment_failed`, `invoice.voided`, et pour les examens `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, `checkout.session.expired`, `charge.refunded`. Notez le secret de signature `whsec_…`.
4. **Secrets** : `STRIPE_SECRET_KEY` (une clé restreinte suffit : écriture sur Customers, Checkout Sessions, Customer portal, Subscriptions et Refunds, ces deux dernières pour résilier et rembourser à l'effacement d'un compte) et `STRIPE_WEBHOOK_SECRET` dans `sysmaster-secrets` ; `billing.prices` (« `premium:price_…,pro:price_…` ») dans les valeurs Helm. En local : les mêmes variables dans `.env`, et `stripe listen --forward-to localhost:4000/api/v1/billing/webhook` pour recevoir les webhooks.
5. **TVA** (facultatif) : activez Stripe Tax dans Stripe, puis `billing.automaticTax: true`. L'adresse de facturation est alors demandée au paiement.
6. **Essai gratuit** (facultatif) : `billing.trialDays` dans Helm (`TRIAL_DAYS` en local), 7 jours par défaut, 0 pour aucun, 30 au plus.

Comportement :

- **Paiement** : chez Stripe (Checkout). SysMaster ne voit jamais la carte et n'envoie à Stripe ni nom ni e-mail, seulement l'identifiant interne de la personne. Stripe demande l'e-mail du reçu.
- **Activation** : par le webhook, jamais par le retour du navigateur (qu'on peut falsifier). La signature est vérifiée, chaque événement n'est traité qu'une fois (`billing.stripe_webhook_events`), et un événement plus ancien que l'état connu est ignoré.
- **Offre appliquée** : celle d'un abonnement `active`, `trialing` ou `past_due` (l'accès reste pendant les relances de Stripe), sinon l'offre gratuite. Elle fixe le quota IA (10, 100, puis 500 par jour pour « illimité ») ; les rôles d'auteur ou d'administrateur le multiplient comme avant.
- **Plafonds de l'offre** (`/admin/offres`, lien depuis Mon compte) : questions à l'IA par jour, diagnostics par l'IA par mois (analyse d'un problème ou lecture d'une capture ; une panne du service IA ne compte pas), heures de labs par mois et catégories de labs, pour les offres gratuite, Premium et Pro. Champ vide : sans plafond. Les compteurs suivent le mois civil (UTC). Au plafond, l'analyse continue par mots-clés avec un message, la lecture de capture et l'ouverture d'un lab répondent 402 avec un lien vers les offres ; une session de lab déjà ouverte se reprend toujours. Chaque changement est inscrit au journal d'audit (`billing.plan_limits`, valeurs avant et après). Les plafonds ne s'appliquent pas tant que le paiement est fermé.
- **Essai gratuit** : au premier abonnement d'un compte seulement (un paiement abandonné ne compte pas). Stripe demande la carte au départ et ne prélève qu'à la fin de l'essai ; résilier pendant l'essai ne coûte rien. Pendant l'essai, l'abonnement est `trialing` et donne déjà l'offre.
- **Un seul abonnement** : un second paiement est refusé (409). Changer d'offre, de carte ou résilier passe par le portail Stripe (bouton « Gérer mon abonnement »).
- **Prix inconnu** : un abonnement dont le prix n'est pas dans `STRIPE_PRICES` répond 500 au webhook ; Stripe le renvoie pendant trois jours, le temps de corriger la variable. Le journal de l'API nomme le prix.

- **Examens** : une tentative payée par examen, au prix de la certification moins la remise de l'offre, calculée par SysMaster (aucun prix à créer dans Stripe). Le paiement n'est proposé que si l'examen peut être passé tout de suite (prérequis, labs, délai après échec), pour ne jamais faire payer pour rien. La tentative est consommée quand l'examen démarre ; reprendre un examen en cours ne coûte rien. Un remboursement total avant usage (depuis le tableau de bord Stripe) annule la tentative ; après usage, l'historique reste. Les achats sont dans `billing.exam_purchases`.
- **Suppression de compte** : voir §8. Tant qu'une suppression est demandée, tout nouveau paiement est refusé (409).

**Codes promo** (`/admin/codes-promo`, lien depuis Mon compte, réservé aux administrateurs) :

- Un code a un pourcentage (1 à 100), un ou deux usages (abonnement, examens), un nombre de mois remisés pour l'abonnement, et, au choix, une date de fin et un nombre maximum d'utilisations.
- **Une utilisation par compte**, comptée quand le paiement aboutit (webhook Stripe) : deux paiements lancés au même moment peuvent dépasser le plafond d'une unité.
- **Abonnement** : au premier usage, une remise Stripe `sysmaster-<code>` est créée (durée : les mois choisis). Quand un code SysMaster est saisi, les codes promo créés dans le tableau de bord Stripe ne sont pas proposés en plus ; sans code SysMaster, ils restent acceptés au paiement.
- **Examen** : la remise s'ajoute à celle de l'offre (Premium −20 %, puis le code). À 100 %, l'examen est offert : la tentative est disponible tout de suite, sans passer par Stripe.
- Après création, seuls la fin, le plafond et l'activation se modifient (« Désactiver » coupe le code aussitôt), car la remise Stripe ne peut plus changer : pour un autre pourcentage, créez un autre code. Création et modifications sont inscrites au journal d'audit (`billing.coupon_created`, `billing.coupon_updated`).
- La vérification d'un code est limitée à 10 essais par heure et par personne, pour qu'on ne puisse pas deviner des codes.

**Affiliation** (`/admin/affiliation`, lien depuis Mon compte, réservé aux administrateurs) :

- **Mise en service** : activez Connect dans Stripe (modèle plateforme, comptes Express, profil de la plateforme rempli), ajoutez à la clé restreinte l'écriture sur Connect (Accounts, Account Links, Login Links) et Transfers. Les versements sont prélevés sur le **solde Stripe de la plateforme** : gardez-le au-dessus des commissions versables. Aucun événement de webhook à ajouter : les commissions naissent de `invoice.paid`.
- **Règles** : commission de `AFFILIATE_COMMISSION_PCT` % (20) sur le montant hors taxes de chaque facture d'abonnement payée par un filleul (pas les examens ni les licences), pendant `AFFILIATE_MONTHS` mois (12) à partir de son premier paiement ; versable après `AFFILIATE_HOLD_DAYS` jours (30) ; versement à partir de `AFFILIATE_MIN_PAYOUT_CENTS` (5000). Helm : `billing.affiliate.*`. Un changement de taux vaut pour les factures suivantes.
- **Remboursement** : une commission ne s'annule pas toute seule. Quand vous remboursez un abonnement dans Stripe, annulez la commission de la facture sur `/admin/affiliation` (« Commissions » → « Annuler », avec un motif) avant qu'elle soit versée ; le délai de 30 jours sert à cela.
- **Verser** : le bouton vire tout le solde versable sur le compte Stripe de l'affilié, s'il a complété ses coordonnées chez Stripe. Si Stripe ne répond pas, le versement reste « en cours » : cliquez de nouveau sur « Reprendre le versement », Stripe reconnaît la même opération et ne paie pas deux fois. Si Stripe refuse (solde de la plateforme insuffisant, compte invalide), le versement passe en échec et le solde redevient versable.
- **Suspendre** : le lien cesse de fonctionner et aucune commission ne s'ajoute ; le solde déjà acquis reste et ne se verse qu'après réactivation.
- **Journal d'audit** : `billing.affiliate_updated`, `billing.affiliate_commission_void`, `billing.affiliate_payout`.

**Marketplace** (`/admin/marketplace`, lien depuis Mon compte, réservé aux administrateurs) :

- **Mise en service** : la même que l'affiliation (Stripe Connect activé, clé avec Connect et Transfers, solde Stripe de la plateforme suffisant pour verser). Aucun événement de webhook à ajouter : le paiement arrive par `checkout.session.completed` (et `async_payment_*`), le remboursement par `charge.refunded`. Réglages : `MARKETPLACE_SELLER_SHARE_PCT` (70), `MARKETPLACE_HOLD_DAYS` (30), `MARKETPLACE_MIN_PAYOUT_CENTS` (2000) ; Helm `billing.marketplace.*`.
- **Valider une mise en vente** : ouvrez le cours ou le lab (lien), vérifiez la qualité et le prix, puis « Publier » ou « Refuser » avec un motif que le vendeur voit sur `/vendre`. À la première publication, les personnes qui avaient déjà commencé le cours (ou ouvert le lab) gardent l'accès. « Retirer » arrête la vente ; les acheteurs gardent l'accès. Un changement de prix d'un article déjà en vente s'applique tout de suite (journalisé, `marketplace.listing_saved`).
- **Labs vendus** : un lab exigé par une certification (`required_labs`, `db/seeds/008_certifications.sql`) ne peut pas être mis en vente. Avant d'ajouter un lab à une certification, vérifiez qu'il n'est pas en vente (`/admin/marketplace`) : sinon la certification demanderait un achat. Un lab vendu ne compte ni dans les catégories ni dans les heures de l'offre de l'acheteur. Un remboursement ferme aussi la session en cours.
- **Packs d'exercices** : un quiz relié à une fiche de commande ne se vend pas. Dès qu'un quiz est proposé à la vente (en attente ou publié), ses questions sortent des banques d'examen et du test de positionnement ; un refus les y rend. Vérifiez avant de publier qu'un examen garde assez de questions relues (`/certifications` affiche la taille de la banque).
- **Offrir l'accès** : « Offrir l'accès » avec l'adresse e-mail du compte (geste commercial, presse, relecture).
- **Remboursement** : depuis le tableau de bord Stripe (remboursement total). L'accès acheté se ferme et la part non versée du vendeur est annulée automatiquement. Si la part était déjà versée, le journal de l'API l'indique : récupérez-la par une annulation de virement (*Connect → Virements → Annuler*) ou déduisez-la du prochain versement à la main.
- **Double paiement** (deux pages de paiement ouvertes et réglées) : la seconde commande est payée sans ouvrir de second accès ; le journal de l'API l'indique, remboursez-la depuis Stripe.
- **Verser** : comme pour l'affiliation (solde versable, reprise sans double paiement, refus net rendu au solde).
- **Déclaration DAC7** (directive 2021/514) : une plateforme qui permet de vendre doit déclarer chaque année, avant le 31 janvier, l'identité de ses vendeurs et leurs ventes de l'année par trimestre, et en informer chaque vendeur. Le rapport « Déclaration annuelle des ventes » donne ventes, montants par trimestre, commission retenue et sommes versées, en CSV ; l'identité complète (adresse, numéro fiscal, date de naissance) est dans le compte Stripe Connect du vendeur. La déclaration se dépose sur impots.gouv.fr (espace professionnel) ; faites-la valider par votre expert-comptable. Les vendeurs sous les seuils (moins de 30 ventes et moins de 2 000 € dans l'année) en sont dispensés.
- **Journal d'audit** : `marketplace.listing_saved`, `marketplace.listing_retired`, `marketplace.listing_publish|reject|retire`, `marketplace.seller_updated`, `marketplace.access_gift`, `marketplace.seller_payout`.

Les licences par siège sont décrites au § Licences d'organisation.

### E-mails de notification

Les e-mails sont **fermés tant que l'envoi n'est pas configuré** : les notifications restent dans l'application, et aucun e-mail n'est préparé (rien ne partira d'un coup à l'ouverture).

Pour les ouvrir :

1. **Prestataire** : n'importe quel service SMTP convient (Brevo, Mailjet, Scaleway TEM, Postmark, serveur interne). Choisissez-en un hébergé dans l'Union européenne, ou couvert par des clauses contractuelles types, et déclarez-le comme sous-traitant.
2. **Domaine d'envoi** : authentifiez-le chez le prestataire (SPF, DKIM, puis DMARC), sinon les messages finiront en indésirables.
3. **Secrets** dans `sysmaster-secrets` :
   - `SMTP_URL`, par exemple `smtps://utilisateur:mot-de-passe@smtp.exemple.com:465` ;
   - `MAIL_LINK_SECRET`, qui signe les liens de désabonnement : `openssl rand -hex 32`. Le changer invalide les liens déjà envoyés.
4. **Expéditeur** : `mail.from` dans les valeurs Helm, par exemple `SysMaster <notifications@votre-domaine>`.

En production, l'API refuse de démarrer si une partie seulement de ces réglages est fournie. En local : `docker compose up -d mailpit`, `SMTP_URL=smtp://localhost:1025`, puis les e-mails s'affichent sur http://localhost:8025.

Comportement :

- **Envoi** : toutes les 30 s (`MAIL_INTERVAL_MS`), un e-mail par transaction, ce qui permet plusieurs instances de l'API.
- **Échec** : un envoi raté est réessayé à 1 min, 5 min, 30 min et 2 h, puis abandonné. Ni l'adresse ni le message d'erreur ne sont gardés dans le journal ou en base. Les e-mails en échec : `SELECT count(*) FROM notification.notifications WHERE channel = 'email' AND sent_at IS NULL AND attempts >= 5`.
- **Désabonnement** : lien signé dans chaque e-mail, plus les en-têtes `List-Unsubscribe` et `List-Unsubscribe-Post` pour le bouton des messageries. Seul ce type d'e-mail est coupé, pour cette personne.
- **Compte supprimé entre-temps** : l'e-mail est abandonné. La trace des e-mails est effacée après 90 jours.

### Notifications push

Les notifications sur téléphone sont **fermées tant que `PUSH_ENABLED` n'est pas `true`** : l'application l'indique dans l'onglet Compte, et aucune notification push n'est préparée.

Elles passent par le service de notifications d'Expo, qui relaie vers Apple (APNs) et Google (FCM). Pour les ouvrir :

1. **Prérequis** : l'application publiée par EAS Build, avec son projet Expo (voir le README, « Comptes Apple et Google »). Sans identifiant de projet, l'application ne peut pas obtenir de jeton et le dit.
2. **Identifiants d'envoi** : chez Expo, ajoutez la clé APNs (Apple Developer → Keys, droit « Apple Push Notifications service ») et le compte de service FCM v1 (Firebase → Paramètres du projet → Comptes de service). `eas credentials` guide pas à pas.
3. **API** : `PUSH_ENABLED=true` (Helm : `push.enabled: true`). Si la « sécurité renforcée des notifications » est activée dans le projet Expo, ajoutez aussi `EXPO_ACCESS_TOKEN` (jeton d'accès Expo) dans `sysmaster-secrets`.
4. **RGPD** : Expo, Apple et Google sont des sous-traitants à déclarer ; la politique de confidentialité les mentionne déjà.

Comportement :

- **Activation** : par la personne, dans l'application (Compte → Activer les notifications). Le téléphone est enregistré dans `notification.push_devices` (jeton Expo, plateforme, dates). Un même téléphone passé à un autre compte change de propriétaire.
- **Contenu** : le titre de la notification et le lien interne, rien d'autre (ni nom, ni titre de sujet, ni message).
- **Envoi** : toutes les 15 s (`PUSH_INTERVAL_MS`), une notification par transaction, à tous les téléphones de la personne (10 au plus). Service injoignable ou limite de débit : nouvel essai à 1 min, 5 min, 30 min, 2 h, puis abandon. Téléphone inconnu du service (application désinstallée) : jeton oublié aussitôt.
- **Conservation** : la trace des envois est effacée après 30 jours, un téléphone sans nouvelles de l'application après 9 mois. L'export RGPD liste les téléphones (plateforme et dates, sans le jeton) ; l'effacement du compte les supprime.

### Licences d'organisation

Les licences (entreprise, centre de formation, école, université) se vendent **sur devis** ou **en ligne** (voir « Achat en ligne » plus bas). Une fois le devis signé :

1. **Ouvrir** : `/admin/organisations` (rôle `admin`), saisir le nom, un identifiant court, le type, le nombre de sièges, la date de fin et l'e-mail du propriétaire (le gestionnaire principal chez le client). L'invitation du propriétaire part par e-mail si les e-mails sont configurés ; sinon le lien s'affiche une fois, à transmettre soi-même.
2. **Le client gère** depuis `/organisation/<id>` : il invite par e-mail (un lien à usage unique, valable 14 jours, réservé à l'adresse invitée), nomme des gestionnaires ou des formateurs, retire des membres, suit la progression et l'exporte en CSV.
3. **Ajuster** : sièges et date de fin se modifient sur la même page. Les sièges ne peuvent pas descendre sous les sièges pris (membres plus invitations en attente) : demandez d'abord au client d'en libérer.

Règles :

- **Ce qu'un siège donne** : l'offre `seat_plan` de l'organisation (Pro), tant que la licence est en cours. À la date de fin, les membres repassent à leur offre personnelle ; personne n'est retiré, et prolonger la licence rend l'accès aussitôt.
- **Ce que voit l'organisation** : niveau, XP, leçons, labs résolus, parcours, certifications valides, dernière activité. Jamais les conversations avec l'assistant, les diagnostics ni les messages privés. Les adresses des membres ne sont visibles que des gestionnaires. La politique de confidentialité le dit, l'e-mail et la page d'invitation aussi.
- **Propriétaire** : un gestionnaire ne peut ni retirer ni rétrograder un propriétaire, et le seul propriétaire ne peut pas partir. Pour changer de propriétaire (départ de la personne, compte supprimé), l'interface ne le permet pas encore : faites-le en base, sur un membre existant, `UPDATE iam.memberships SET role_code = 'org_owner' WHERE organization_id = … AND user_id = …;`.
- **Journal** : ouverture, modifications, invitations (nombre et rôle, sans adresse), arrivées, départs et changements de rôle vont dans `platform.audit_log` (`target_type = 'organization'`).
- **Facturation** : sur devis, hors Stripe (facture classique) ; en ligne, par Stripe (facture émise par Stripe).

#### Domaines vérifiés et SSO par organisation

**Pourquoi** : une école ou une entreprise ne veut pas inviter ses membres un par un, et veut souvent qu'ils se connectent avec le compte qu'elle leur a déjà donné. **Comment** : l'organisation prouve qu'elle contrôle son domaine de messagerie ; ses adresses peuvent alors la rejoindre sans invitation, et un administrateur SysMaster peut relier son fournisseur d'identité.

1. **Le gestionnaire déclare le domaine** sur `/organisation/<id>` (« Domaines et connexion d'établissement »). Les messageries ouvertes à tous (gmail.com, outlook.fr, orange.fr…) sont refusées : elles ne désignent aucune structure.
2. **Il publie l'enregistrement affiché** chez l'hébergeur DNS du domaine : type `TXT`, nom `_sysmaster-verification.<domaine>`, valeur `sysmaster-verification=<jeton>`, puis clique « Vérifier maintenant ». L'API interroge le DNS (résolveur du système, ou `DNS_RESOLVERS=1.1.1.1,9.9.9.9`) ; la propagation peut prendre quelques heures. Un domaine vérifié n'appartient qu'à une organisation : un conflit passe par le support (retirer le domaine en base de l'organisation qui ne le contrôle plus). L'enregistrement peut être retiré du DNS une fois le domaine vérifié.
3. **Adhésion libre** (case à cocher par domaine, fermée par défaut) : une personne dont l'adresse **vérifiée par Keycloak** est sur ce domaine voit l'organisation sur `/organisation` et la rejoint d'un clic, avec le rôle membre, tant qu'il reste un siège et que la licence est en cours. Une adresse non vérifiée ne prouve rien et ne rejoint pas.
4. **SSO** (fait par un administrateur SysMaster, une fois le domaine vérifié) :
   - dans la console Keycloak, royaume `sysmaster` → *Identity providers* : ajouter le fournisseur de l'établissement (*OpenID Connect v1.0* pour Microsoft Entra ID ou Google Workspace, *SAML v2.0* sinon) avec les métadonnées qu'il fournit. Donnez-lui un alias explicite (ex. `lycee-hugo-entra`), laissez *Hide on login page* décoché si des membres utilisent l'application mobile (qui ouvre directement la page Keycloak : le bouton de l'établissement y sert), cochez-le sinon (le site l'atteint d'après l'adresse), *Trust email* seulement si le fournisseur vérifie lui-même les adresses, et gardez le flux *first broker login* par défaut : un compte SysMaster existant à la même adresse n'est relié qu'après une connexion à ce compte, jamais automatiquement ;
   - l'établissement déclare chez lui l'URL de retour donnée par Keycloak (`https://<keycloak>/realms/sysmaster/broker/<alias>/endpoint`) ;
   - sur `/admin/organisations`, saisir cet alias dans « Fournisseur d'identité ».

   Sur `/connexion`, « Connexion entreprise ou école » demande l'adresse, trouve le fournisseur de son domaine et y envoie directement (`kc_idp_hint`). Après la connexion, la personne rejoint l'organisation d'un clic, même si l'adhésion libre est fermée : passer par le fournisseur de l'établissement vaut preuve d'appartenance.
5. **SSO obligatoire** (case sur `/admin/organisations`) : une adresse d'un domaine vérifié de l'organisation n'a plus accès à rien si sa session n'a pas été ouverte par ce fournisseur (403 `sso_required` de l'API ; le site l'envoie vers une page qui explique et propose de se reconnecter). Les pages publiques restent lisibles. Prise en compte en une minute au plus sur chaque instance.

Le jeton doit porter la revendication `identity_provider` (mapper « identity-provider » des clients web, mobile et e2e, dans `infra/keycloak/sysmaster-realm.json`). Un royaume importé avant le 18 décembre 2026 ne l'a pas : ajoutez le mapper à la main (client → *Client scopes* → *dedicated* → *Add mapper* → *User Session Note*, note `identity_provider`, nom de revendication `identity_provider`, jeton d'accès) plutôt que de réimporter le royaume, ce qui changerait les identifiants des comptes.

**Risques** : le SSO obligatoire mal configuré bloque tout l'établissement. Activez-le seulement après qu'une personne de l'établissement s'est connectée par le fournisseur. Pour le couper en urgence : décocher la case, ou vider l'alias (ce qui coupe aussi l'obligation), ou en base `UPDATE iam.organizations SET sso_enforced = false WHERE id = …;`. Retirer un domaine ne retire aucun membre.

**Journal** : déclaration, vérification, réglage et retrait d'un domaine, arrivées par domaine ou par SSO (`via`), changements de SSO, dans `platform.audit_log` (`target_type = 'organization'`).

#### Achat en ligne

- **Ouvrir** : dans `/admin/organisations`, fixez le prix TTC d'un siège pour 12 mois pour chaque type (entreprise, centre de formation, école, université). Vide : ce type reste sur devis. Il faut aussi que Stripe soit configuré (§ Paiement). Chaque changement de prix est journalisé (`billing.seat_price`).
- **Contact commercial** : `SALES_CONTACT` (adresse e-mail ; Helm : `site.salesContact`), affiché sur `/tarifs`, sur la page d'achat et sur la page d'une organisation. Sans lui, un texte à compléter s'affiche.
- **Ce que fait une commande** (`billing.seat_purchases`) : nouvelle organisation (1 à 50 sièges, 12 mois, l'acheteur en devient propriétaire), ajout de sièges au prorata des jours restants (arrondi au centime supérieur), ou renouvellement de 12 mois à partir de la fin en cours, avec au moins les sièges déjà pris. Rien ne change tant que Stripe n'a pas confirmé le paiement par webhook ; un événement rejoué ne s'applique qu'une fois. Une session expirée clôt la commande sans rien ouvrir.
- **Remboursement** (depuis le tableau de bord Stripe) : la commande passe à `refunded`, mais la licence n'est pas retirée automatiquement : ajustez les sièges ou la date de fin sur `/admin/organisations` selon ce qui a été convenu avec le client.
- **Données** : la commande est une pièce comptable, gardée dix ans (même après l'effacement de l'acheteur) et incluse dans son export RGPD ; une commande jamais payée est effacée après 90 jours.

## 4. Événements (outbox)

Chaque changement important écrit un événement dans `platform.outbox_events`, dans la même transaction que la donnée. Le relais intégré à l'API le distribue ensuite aux consommateurs, aujourd'hui la gamification. Le fonctionnement détaillé est dans [01 — Architecture](01-architecture.md).

### Surveiller

```sql
-- En attente (normalement proche de 0 : le relais passe toutes les secondes)
SELECT count(*) FROM platform.outbox_events WHERE published_at IS NULL AND attempts < 10;

-- En échec : retentés avec une attente croissante
SELECT id, type, attempts, last_error, next_attempt_at
  FROM platform.outbox_events WHERE published_at IS NULL AND attempts BETWEEN 1 AND 9;

-- Lettres mortes : abandonnés après 10 essais, à examiner
SELECT id, type, last_error, occurred_at
  FROM platform.outbox_events WHERE published_at IS NULL AND attempts >= 10;
```

**Pourquoi c'est important** : un événement bloqué signifie de l'XP ou des badges non attribués. Rien n'est perdu pour autant, puisque l'événement attend en base.

### Rejouer une lettre morte

D'abord, corrigez la cause indiquée par `last_error`, sinon l'événement échouera de nouveau. Ensuite :

```sql
UPDATE platform.outbox_events
   SET attempts = 0, next_attempt_at = now(), last_error = NULL
 WHERE id = '<id>' AND published_at IS NULL;
```

- **Risque : faible.** Chaque consommateur note dans `platform.processed_events` ce qu'il a déjà traité, donc un consommateur qui avait réussi ne recompte rien. Seuls ceux qui avaient échoué le retraitent.
- **À ne pas faire** : remettre `published_at` à NULL en masse. C'est sans effet sur les consommateurs déjà passés, et cela charge le relais pour rien.
- **Réglage** : `OUTBOX_RELAY_INTERVAL_MS` (1000 par défaut ; 0 désactive le relais, ce qui est utile pour une maintenance).

## 5. Base de données

| Commande | Pourquoi | Risque | Alternative |
|---|---|---|---|
| `pnpm db:migrate` | Applique les migrations SQL pas encore appliquées (suivies dans `platform.schema_migrations`) | Faible : chaque migration tourne en transaction. Faites une sauvegarde avant en production | — |
| `pnpm db:seed` | Charge les données de démo. Rejouable sans doublon | Faible, mais **à ne jamais lancer en production** : comptes et contenus fictifs | Importer du vrai contenu par le back-office |
| `node infra/scripts/build-exam-seed.mjs` | Régénère `db/seeds/012_banques_examens.sql` après une modification de `db/content/exam-banks/`. Vérifie chaque question (quatre propositions, bonne réponse cohérente avec le type, explication). La CI vérifie qu'il est à jour | Aucun : écrit un seul fichier. Au chargement, le texte du dépôt remplace celui d'une question existante : une question servie dans un examen en cours peut changer d'ordre de propositions | Corriger une question par une pull request relue |
| `node infra/scripts/build-diagnostic-seed.mjs` | Régénère `db/seeds/018_diagnostic_linux_docker.sql` après une modification de `db/content/diagnostic-*.mjs` (symptômes, causes, règles, motifs, cas de référence pour Linux et Docker). La CI vérifie qu'il est à jour, et `diagnostic-contenu.spec.ts` que chaque cas de référence place la bonne cause en tête | Aucun : écrit un seul fichier. Au chargement, une cause déjà présente n'est jamais réécrite (modifications du back-office conservées) | Modifier la cause dans le back-office, avec simulation sur les cas de référence |
| `node infra/scripts/audit-exam-banks.mjs [--report fichier.md] [--strict]` | Audit des banques : indices de longueur de la bonne réponse par banque, propositions creuses, réponse recopiée de l'énoncé, quasi-doublons, position des bonnes réponses, taille de chaque banque face à son examen. `--strict` échoue sur un défaut bloquant (CI) | Aucun : lecture seule, écrit au plus le rapport demandé | Sans objet |
| `node infra/scripts/build-content-seed.mjs` | Régénère `db/seeds/006_contenu_parcours.sql` après une modification de `db/content/` (fiches et cours initiaux). La CI vérifie qu'il est à jour, et un test applique au contenu les mêmes règles que la relecture | Aucun : écrit un seul fichier. Le seed n'écrase jamais un contenu déjà présent : une fois chargé, un contenu évolue dans le back-office | Modifier le contenu en ligne dans `/editorial` |
| `node infra/scripts/build-training-seed.mjs` | Régénère `db/seeds/023_formation_ingenieur.sql` après une modification de `db/content/ingenieur/` (formation Ingénieur, voir [10](10-formation-ingenieur.md)). La CI vérifie qu'il est à jour | Aucun : écrit un seul fichier. Au chargement, tout est déposé **en relecture** ; un contenu publié ou retiré n'est jamais touché. En production, chargez ce seul fichier avec `psql` | Rédiger dans `/editorial` |
| `node infra/scripts/build-enriched-seed.mjs` | Régénère `db/seeds/024_cours_enrichis.sql` après une modification de `db/content/enrichis/` (cours déjà en ligne, réécrits en plus complet). Le seed dépose des révisions en relecture ; un avertissement signale un cours modifié en ligne, qu'il ne propose pas de remplacer. La CI vérifie que le fichier est à jour. |
| `pnpm db:reset` | Supprime tous les schémas applicatifs puis recrée tout | **Critique** : efface toutes les données, sans corbeille | En développement seulement. Sinon, sauvegardez puis restaurez |
| `pg_dump -Fc -f sysmaster.dump "$DATABASE_URL"` | Sauvegarde complète, compressée | Aucun : lecture seule | Sauvegardes gérées par l'hébergeur (PITR) |
| `pg_restore --clean --if-exists -d "$DATABASE_URL" sysmaster.dump` | Restaurer une sauvegarde | **Élevé** : remplace les données actuelles | Restaurer d'abord dans une base vide pour vérifier |

## 6. Problèmes fréquents

| Symptôme | Cause | Correction |
|---|---|---|
| `403 « Cet e-mail est déjà associé à un autre compte ou n'est pas vérifié »` | Le compte a été recréé dans Keycloak (nouvel identifiant) alors que la base garde le lien vers l'ancien. C'est un refus volontaire : on ne rattache pas un compte existant à une nouvelle identité sans contrôle | Après avoir vérifié qu'il s'agit bien de la même personne : `UPDATE iam.users SET idp_subject = NULL WHERE email = '<e-mail>';` Le lien se refait à la connexion suivante, si l'e-mail est vérifié |
| L'XP n'augmente pas après une leçon validée | Relais désactivé (`OUTBOX_RELAY_INTERVAL_MS=0`) ou événement en échec | Requêtes de la section 4 |
| `401` sur toutes les routes protégées | `OIDC_ISSUER` ne correspond pas à l'émetteur des jetons (souvent `localhost` d'un côté et le nom du conteneur de l'autre) | Voir [06](06-authentification.md) : émetteur public et émetteur interne |
| La soumission d'une fiche renvoie `422` | La fiche ne respecte pas encore la règle P-1 | La réponse liste les manques, et l'éditeur les affiche aussi |

## 7. Déploiement de test et de production (Kubernetes)

**Pourquoi** : vérifier chaque version de `main` dans des conditions proches de la production avant de la proposer aux utilisateurs. **Comment** : la CD (`.github/workflows/cd.yml`) construit les images `ghcr.io/kadtaf/sysmaster-api` et `sysmaster-web`, étiquetées `sha-<commit>`, puis installe le chart `infra/helm/sysmaster`.

Ordre d'un déploiement :

1. un Job applique les migrations (hook Helm `pre-upgrade`). S'il échoue, rien d'autre ne change et l'ancienne version continue de servir ;
2. les pods sont remplacés un par un ; un pod ne reçoit du trafic que si `/health/ready` répond ;
3. si l'ensemble n'est pas prêt en 10 minutes, Helm revient automatiquement à la version précédente (`--atomic`) ;
4. un test de fumée vérifie que `/api/v1/health` annonce bien la nouvelle version.

**Ce qu'il faut fournir une fois** (le chart n'installe ni Postgres ni Keycloak ; il peut en revanche les sauvegarder chaque nuit hors du cluster et tester la restauration, voir [09](09-plan-reprise-activite.md)) :

| Élément | Où | Contenu |
|---|---|---|
| Cluster Kubernetes avec un contrôleur ingress NGINX et cert-manager | votre hébergeur | — |
| Postgres 16 | service géré conseillé | une base vide ; les migrations s'appliquent seules |
| Keycloak | chart Bitnami ou service géré | royaume importé depuis `infra/keycloak/sysmaster-realm.json`, URL de redirection du client web = `https://<hôte>/*` |
| Secret `sysmaster-secrets` dans le namespace `sysmaster-staging` | `kubectl` | `DATABASE_URL`, `NEXTAUTH_SECRET`, `KEYCLOAK_CLIENT_SECRET`, `AI_SERVICE_TOKEN` (et `ANTHROPIC_API_KEY` si `ai.llm=claude`) ; `CERT_SIGNING_KEY` pour ouvrir les certifications (`openssl genpkey -algorithm ed25519`) |
| Secret GitHub `STAGING_KUBECONFIG` | environnement GitHub « staging » | kubeconfig d'un compte limité à ce namespace |
| Variables GitHub `STAGING_HOST`, `STAGING_OIDC_ISSUER` | même environnement | ex. `test.sysmaster.fr`, `https://auth.sysmaster.fr/realms/sysmaster` |

Créer le secret applicatif (risque faible : il n'écrit que dans ce namespace ; ne le collez jamais dans un ticket) :

```bash
kubectl create namespace sysmaster-staging
kubectl -n sysmaster-staging create secret generic sysmaster-secrets \
  --from-literal=DATABASE_URL='postgres://…' \
  --from-literal=NEXTAUTH_SECRET="$(openssl rand -base64 32)" \
  --from-literal=KEYCLOAK_CLIENT_SECRET='…' \
  --from-literal=AI_SERVICE_TOKEN="$(openssl rand -hex 32)"
```

L'assistant tourne en mode factice en test (`values-staging.yaml`, `ai.llm: fake`) : aucune clé, aucun coût. Pour essayer le vrai modèle, ajoutez la clé au secret puis passez `--set ai.llm=claude` :

```bash
# Pourquoi patch et pas create : le secret existe déjà ; on ajoute une clé sans toucher aux autres.
kubectl -n sysmaster-staging patch secret sysmaster-secrets --type merge \
  -p "{\"stringData\":{\"ANTHROPIC_API_KEY\":\"$ANTHROPIC_API_KEY\"}}"
```

Risque : chaque question consomme des jetons facturés. Le quota par utilisateur (`ai.assistantDailyQuota`, 30 par défaut) borne la dépense ; le coût réel se lit dans `ai.agent_runs` (tokens d'entrée, de sortie et de cache par réponse).

**Documentation officielle de l'assistant (facultatif).** Sans Qdrant, l'assistant s'appuie seulement sur les fiches SysMaster. Pour lui donner la documentation officielle :

1. Installer Qdrant (chart officiel `qdrant/qdrant` ou service géré), comme Postgres hors de ce chart.
2. Passer `--set ai.qdrantUrl=http://<qdrant>:6333 --set ai.ingest.enabled=true` : un CronJob collecte les sources de `services/ai/sources.toml` chaque dimanche à 3 h 17.
3. Lancer une première collecte sans attendre :

```bash
# Pourquoi create job --from : exécute tout de suite le même Job que le CronJob, avec les mêmes réglages.
kubectl -n sysmaster-staging create job --from=cronjob/sysmaster-ai-ingest ingest-initial
kubectl -n sysmaster-staging logs -f job/ingest-initial
```

Risque faible : la collecte ne fait que lire des sites publics (une page par seconde, `robots.txt` respecté) et écrire dans Qdrant. Elle exige un accès Internet sortant depuis le cluster. Changer de modèle de plongement (`EMBED_MODEL`) impose de supprimer la collection `official_docs` puis de relancer la collecte : le service le signale clairement au lieu de mélanger deux modèles.

Sans `STAGING_KUBECONFIG`, la CD publie les images et s'arrête là, avec une note dans le résumé du workflow.

### Labs sur machine réelle

**Pourquoi** : certains gestes ne se simulent pas fidèlement (droits, comptes, services qui tournent vraiment). Ces labs prêtent à l'apprenant un vrai Linux. **Risque** : il y est root, et une session peut exécuter n'importe quoi. Le cloisonnement repose donc sur quatre couches indépendantes, qu'il faut toutes garder :

| Couche | Ce qu'elle empêche | Où |
|---|---|---|
| Runtime isolant (gVisor ou Kata), posé par l'API sur chaque pod | atteindre le noyau de l'hôte | `RuntimeClass` du cluster, `labs.real.runtimeClass` |
| Namespace dédié, Pod Security « baseline », pod non privilégié (capacités réduites, seccomp, pas de jeton de compte de service, `activeDeadlineSeconds` = durée du lab) | s'évader du conteneur, parler à l'API Kubernetes, survivre à la session | `templates/labs.yaml`, `kubernetes.runtime.ts` |
| NetworkPolicy sans aucune règle | Internet, le reste du cluster, les autres machines | `templates/labs.yaml` (exige un plugin réseau qui l'applique : Calico, Cilium…) |
| Quota du namespace et Role de l'API limité aux pods de ce namespace | épuiser le cluster ; une API compromise ne touche qu'aux machines | `labs.real.maxMachines`, `templates/labs.yaml` |

L'API refuse aussi toute image autre que `<registre>/sysmaster-lab-*:<étiquette>` (une base de contenu modifiée ne peut pas lancer une image arbitraire), et une contrainte en base empêche de publier un lab « container » sans image valide (migration 035).

**Activer** : runtime installé sur les nœuds et `RuntimeClass` créée (voir le README, réglage 7), puis `helm upgrade … --set labs.real.enabled=true`. Valeurs : `namespace` (`sysmaster-labs`), `createNamespace` (passez `false` si un administrateur du cluster le crée lui-même, avec les mêmes labels), `runtimeClass` (`gvisor`), `maxMachines` (20), `imageTag` (vide = étiquette de la plateforme). Hors cluster, par exemple pour essayer avec kind ou k3d, les variables `LAB_*` de `.env.example` font la même chose.

**Fonctionnement** : au démarrage d'une session, l'API crée un pod `lab-<session>` à partir de l'image, attend qu'il soit prêt, puis y joue les scripts de panne du lab (`labs.fault_scenarios`, dans l'ordre). Chaque commande de l'apprenant est un `sh -c` lancé par `exec` dans le pod : une ligne à la fois, 20 secondes au plus (au-delà, elle est tuée et l'apprenant en est averti), le répertoire courant étant gardé d'une commande à l'autre. « Vérifier » lance les scripts de `labs.validators` : code de sortie 0 = vérification passée. Le pod est supprimé quand le lab est réussi, quand l'apprenant recommence avec une machine neuve, et de toute façon par Kubernetes à la fin de sa durée de vie. Si la machine a disparu, la session est close et l'apprenant invité à recommencer.

**Écrire un lab** : dans le back-office (« Contribuer », type Lab, puis « Machine : Réelle »). Il faut choisir l'image, puis écrire :
- les scripts de mise en panne : `sh`, lancés en root au démarrage et dans l'ordre ; l'apprenant ne les voit pas ;
- les vérifications : une description montrée à l'apprenant, et un script qui sort avec 0 quand l'objectif est atteint ;
- la démarche de référence.

À la soumission, puis de nouveau à la publication, la plateforme **répète le lab sur une vraie machine**, comme elle rejoue la démarche d'un lab simulé. Une machine éphémère est mise en panne et vérifiée : au moins une vérification doit échouer. Puis elle est réparée par la démarche de référence et revérifiée : toutes doivent passer. Elle est ensuite détruite. Les étapes en erreur ou absentes de l'image s'affichent avec leur sortie.

Sans `labs.real`, le brouillon s'écrit et se garde, mais ne se soumet pas : on ne publie jamais un lab réel qui n'a pas tourné.

Le type de machine d'un lab publié ne change plus. Testez aussi qu'un raccourci dangereux (`chmod 777`, ou un `chmod 600` qui casse le service) fait échouer une vérification. Un outil manquant dans la machine s'ajoute dans `infra/docker/lab-linux.Dockerfile`, une nouvelle image dans `LAB_IMAGES` (`packages/contracts`).

**Surveiller** : `kubectl -n sysmaster-labs get pods` (une ligne par session ouverte) ; `kubectl -n sysmaster-labs describe resourcequota` (machines utilisées sur le maximum). Quand le quota est atteint, l'apprenant lit « toutes les machines de lab sont occupées » : montez `maxMachines` si les nœuds le permettent. Si aucune machine ne démarre, cherchez dans les journaux de l'API la réponse de Kubernetes : une `RuntimeClass` absente ou mal nommée fait refuser la création du pod ; un pod qui reste `Pending` manque de place sur les nœuds ou d'un nœud doté du runtime (`kubectl -n sysmaster-labs describe pod`).

**Désactiver** : `--set labs.real.enabled=false`. Les labs « container » disparaissent du catalogue et leurs sessions ouvertes ne répondent plus. Si le chart avait créé le namespace, Helm le supprime avec ses pods ; sinon, ceux-ci s'arrêtent seuls à la fin de leur durée de vie.

**Revenir en arrière** : `helm -n sysmaster-staging rollback sysmaster`. Le code revient, **pas le schéma de la base**. C'est pourquoi chaque migration doit rester compatible avec la version précédente du code : on ajoute une colonne dans une version, on la rend obligatoire dans la suivante.

**Surveiller** (métriques et alertes : voir [04 §10](04-specifications-techniques.md)) :

- `SysmasterOutboxLettreMorte` : suivre « Rejouer une lettre morte » (§4) ;
- `SysmasterApiErreurs5xx` : chercher les lignes `"level":"error"` du contexte `HTTP`, puis suivre le `requestId` (et le `traceId` si les traces sont activées) ;
- `SysmasterApiIndisponible` : `kubectl -n sysmaster-staging describe pod -l app.kubernetes.io/component=api`. Une sonde ready en échec signifie presque toujours que la base est injoignable.

**Traces OpenTelemetry** (facultatives) : renseignez `tracing.otlpEndpoint` dans les valeurs Helm avec l'adresse OTLP/HTTP d'un collecteur déjà installé dans le cluster (Grafana Alloy, OpenTelemetry Collector, Tempo ou Jaeger, port 4318 en général). L'API et le service IA y envoient alors leurs traces, reliées entre elles : une question à l'assistant montre la requête du navigateur, les lectures en base, l'appel au service IA, la recherche de fiches et l'appel au modèle avec ses jetons. `tracing.sampleRatio` (0,1 par défaut) fixe la part des requêtes tracées ; montez-le à `"1"` le temps d'un diagnostic. Les sondes de santé et `/metrics` ne sont jamais tracés. En local, `OTEL_EXPORTER_OTLP_ENDPOINT=http://localhost:4318` suffit (voir `.env.example`). Sans cette variable, rien n'est chargé ni envoyé. Ce que les traces contiennent, et surtout ce qu'elles ne contiennent pas (texte des questions, paramètres d'URL), est décrit dans [04 §10](04-specifications-techniques.md) ; un collecteur hors de l'Union européenne serait un transfert de données à déclarer.

### Mise en production

**Pourquoi** : ouvrir la plateforme sans jamais reconstruire ce qui part en production. La production reçoit **exactement les images testées** en environnement de test, et une personne valide chaque mise en production. **Comment** : le workflow « Mise en production » (`.github/workflows/production.yml`), lancé à la main depuis l'onglet *Actions* de GitHub avec l'étiquette `sha-<commit>` d'une version de `main`. Le résumé de chaque exécution de la CD affiche cette étiquette.

Ce que fait le workflow, dans l'ordre :

1. **Vérifier la version** : l'étiquette est bien formée ; le commit est dans `main` ; une exécution réussie de la CD a réellement déployé ce commit en test et passé le test de fumée (un déploiement sauté faute de cluster ne compte pas) ; les images existent dans GHCR. La case `allow_untested` lève la seule condition du test, pour une urgence ou tant qu'aucun cluster de test n'existe : le résumé le signale ;
2. **attendre la validation** des relecteurs de l'environnement GitHub « production » ;
3. **déployer** avec le chart du même commit et `values-production.yaml` : migrations d'abord (hook `pre-upgrade`), puis remplacement des pods un par un. Chaque nouveau pod doit rester prêt 20 s (`rollout.minReadySeconds`) avant que le suivant ne soit remplacé, et l'ancienne version sert tant que la nouvelle n'est pas prête. Si l'ensemble n'est pas prêt en 15 minutes, Helm revient seul à la version précédente (`--atomic`) ;
4. **tester** avec `infra/scripts/smoke-test.sh` (version annoncée par l'API, site, fiches, page d'accueil). En cas d'échec, le workflow revient à la révision Helm qui était en service, puis échoue.

Deux mises en production ne tournent jamais en même temps (la seconde attend la première).

**Ce qu'il faut fournir une fois** (mêmes prérequis que le test : cluster avec ingress NGINX et cert-manager, Postgres 16 et Keycloak sauvegardés hors du chart) :

| Élément | Où | Contenu |
|---|---|---|
| Environnement GitHub « production » | *Settings > Environments* | **Required reviewers** : vous (et toute personne habilitée) ; *Deployment branches* : `main` seulement |
| Secret `PRODUCTION_KUBECONFIG` | environnement « production » | kubeconfig d'un compte limité au namespace `sysmaster-production` |
| Variables `PRODUCTION_HOST`, `PRODUCTION_OIDC_ISSUER` | même environnement | ex. `sysmaster.fr`, `https://auth.sysmaster.fr/realms/sysmaster` |
| Namespace et secret `sysmaster-secrets` | `kubectl` | comme en test (voir plus haut), plus `ANTHROPIC_API_KEY` (`ai.llm: claude` en production), `CERT_SIGNING_KEY`, et les réglages du README « Réglages à fournir » (Stripe, SMTP, contacts) quand vous les ouvrez |
| Prometheus Operator | cluster | `values-production.yaml` active `ServiceMonitor` et `PrometheusRule` ; sans ces CRD, passez-les à `false` |

Le workflow refuse de démarrer si le secret ou l'une des variables manque, et le dit. Créez le namespace et le secret avant la première exécution, sur le modèle du test (`kubectl create namespace sysmaster-production`, puis `create secret generic sysmaster-secrets -n sysmaster-production …`). Utilisez une **autre base et d'autres secrets** que le test : jamais les mêmes valeurs dans les deux environnements. `values-production.yaml` n'installe jamais les données de démonstration (`migrations.seed: false`).

**Revenir en arrière** : relancez « Mise en production » avec l'étiquette précédente, lisible dans le résumé de la dernière exécution réussie ou par `helm -n sysmaster-production history sysmaster`. La version précédente a déjà été testée ; cochez `allow_untested` seulement si elle date d'avant le cluster de test. Comme en test, le schéma de la base ne revient pas : c'est la règle des migrations compatibles avec la version précédente (ci-dessus) qui rend ce retour sûr. En urgence, sans GitHub : `helm -n sysmaster-production rollback sysmaster`.

**Surveiller** : les mêmes alertes qu'en test, en remplaçant `sysmaster-staging` par `sysmaster-production` dans les commandes. Les traces portent `deployment.environment.name=production`.

## 8. RGPD

- **Export** : chaque personne télécharge ses données depuis *Mon compte* (`GET /api/v1/me/privacy/export`, JSON). L'export ne contient que ses propres données, jamais le nom ni les messages d'autres membres.
- **Effacement** : demandé depuis *Mon compte* (saisir « SUPPRIMER »), exécuté 7 jours plus tard par la tâche horaire de l'API, annulable d'ici là. Sont supprimés : progression, labs, quiz, examens, certificats (ils ne se vérifient plus), diagnostics, conversations avec l'assistant, messages privés, votes, profil mentor, rôles, notifications, appartenances aux organisations et invitations reçues. La ligne `iam.users` reste, anonymisée (« Compte supprimé », e-mail `supprime-<id>@invalid`) : sujets, réponses et contributions éditoriales publics y restent rattachés. Un groupe dont la personne était responsable passe au membre le plus ancien, ou est fermé s'il était seul.
- **Compte Keycloak** : supprimé automatiquement si `KEYCLOAK_ADMIN_CLIENT_ID` / `KEYCLOAK_ADMIN_CLIENT_SECRET` sont fournis. Créez dans le royaume un client confidentiel avec *Service accounts* activé, puis donnez à son compte de service le rôle `realm-management` → `manage-users`. Sans ce client, l'identifiant Keycloak reste dans `iam.erasure_log.idp_subject` (et seulement là) : la tâche horaire réessaie dès que le client est configuré, ou supprimez le compte à la main (console Keycloak → Utilisateurs → rechercher par identifiant) puis `UPDATE iam.erasure_log SET idp_deleted = true, idp_subject = NULL WHERE id = …`.
- **Paiement** : à l'exécution de l'effacement, les abonnements Stripe en cours sont résiliés tout de suite (sans prorata) et les tentatives d'examen payées mais pas utilisées sont remboursées en totalité, ce que *Mon compte* annonce avant la demande. Factures, achats d'examens et lien vers le client Stripe restent, rattachés au compte anonymisé : ce sont des pièces comptables, gardées dix ans (Code de commerce, art. L123-22) puis purgées par la tâche horaire. Le client Stripe n'est pas supprimé, Stripe ayant ses propres obligations sur les factures. Si Stripe ne répond pas, ou si les clés ont été retirées, les identifiants restent dans `iam.erasure_log` (`stripe_subscriptions_pending` pour les abonnements, `stripe_refunds_pending` pour les paiements à rembourser) et la tâche horaire réessaie. Ne laissez pas ces colonnes non vides : la personne continuerait d'être prélevée ou ne serait pas remboursée. Au besoin, faites-le depuis le tableau de bord Stripe, puis `UPDATE iam.erasure_log SET stripe_subscriptions_pending = '{}', stripe_refunds_pending = '{}' WHERE id = …`. L'export comprend abonnements, factures et achats d'examens. **Affiliation** : à l'effacement, le programme de la personne est fermé, son compte Stripe Connect détaché et ses commissions pas encore réservées pour un versement annulées (« compte supprimé ») ; commissions versées et versements restent dix ans comme pièces comptables. Un filleul effacé ne rapporte plus rien (plus d'abonnement). **Marketplace** : les accès de la personne se ferment, ses commandes restent dix ans (pièces comptables) ; si elle vendait, ses cours quittent la vente (les acheteurs gardent l'accès), ses gains non réservés sont annulés, et le lien vers son compte Stripe Connect est gardé dix ans dès qu'elle a vendu (obligation DAC7). L'export comprend l'affiliation (code, taux, commissions, versements) et le code de l'invitation acceptée.
- **Registre** : `iam.erasure_log` prouve qu'une demande a été traitée (date, nombre de lignes par table), sans aucune donnée personnelle.
- **Conservation** : la même tâche purge chaque heure les données échues (assistant : 1 an sans message ; diagnostic : 2 ans ; journal d'audit : 1 an ; notifications lues : 6 mois ; trace des e-mails de notification : 90 jours ; invitations d'organisation closes : 90 jours ; signaux d'intégrité des examens et commandes des labs : 1 an ; factures, achats d'examens, commissions et versements d'affiliation, ventes et versements de la marketplace : 10 ans ; commandes de cours jamais payées : 90 jours). Les durées sont dans `packages/contracts` (`RETENTION_DAYS`) et s'affichent telles quelles sur `/confidentialite`.
- **Politique de confidentialité** : `/confidentialite`. Renseignez `LEGAL_NAME` (raison sociale et adresse) et `PRIVACY_CONTACT` (adresse de contact) au déploiement (Helm : `site.legalName`, `site.privacyContact`), sans reconstruire l'image : sans eux, la page affiche un texte à compléter.
- **Cookies** : uniquement ceux de la connexion (session NextAuth, CSRF) et le choix de la langue (`sysmaster_locale`, un an), tous nécessaires au service. Ajouter une mesure d'audience imposerait un bandeau de consentement.

## 9. Pas encore livré

Ces sujets sont prévus dans la [feuille de route](05-feuille-de-route.md) :

- application mobile : binaires signés et publication sur les stores (comptes Apple et Google à fournir, voir le README) ;
