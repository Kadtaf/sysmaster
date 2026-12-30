# 04 — Spécifications techniques

## 1. Pile technique

| Couche | Choix | Version | Pourquoi |
|---|---|---|---|
| Monorepo | pnpm workspaces + Turborepo | pnpm 10 | Installation rapide, cache de build, tâches parallèles |
| Frontend | Next.js (App Router), React, TypeScript | 15 / 19 / 5 | SSR/ISR pour le SEO du contenu pédagogique, Server Components |
| UI | Tailwind CSS, shadcn/ui, Framer Motion, lucide-react | 4 | Composants accessibles (Radix) possédés par le projet, pas de dépendance figée |
| Backend cœur | NestJS (Node 22) | 11 | Modules, DI, CQRS, GraphQL, WebSocket, transports microservices natifs |
| Accès données | `pg` + SQL versionné | — | Contrôle total du schéma (voir ADR-011) |
| Validation | `zod` (contrats partagés) | 3 | Mêmes schémas côté web et API |
| Service IA | Python 3.12, FastAPI, Pydantic | Phase 3 | Écosystème RAG/LLM |
| Bus | NATS JetStream | Phase 3 | Avec le service IA, premier consommateur hors processus (ADR-013) ; outbox et relais en mémoire d'ici là |
| Base | PostgreSQL | 16 | |
| Cache | Redis | 7 | |
| Recherche | PostgreSQL (`tsvector`, `unaccent`, trigrammes) ; OpenSearch selon les seuils d'ADR-012 | 16 | 8 ms sur 56 000 fiches à l'essai |
| Vecteurs | Qdrant | 1.x | Voir ADR-007 |
| Identité | Keycloak (OIDC, WebAuthn, SAML) | Phase 2 | |
| Paiement | Stripe Billing, Tax, Connect | Phase 5 | |
| Conteneurs | Docker, Kubernetes, Helm | | |
| IaC | Terraform | Phase 7 | |
| CI/CD | GitHub Actions | | |
| Observabilité | OpenTelemetry, Prometheus, Grafana, Loki, Tempo | Phase 2 | |

## 2. Structure du monorepo

```
sysmaster/
├── apps/
│   ├── web/                 # Next.js : académie, KB, diagnostic, tableaux de bord
│   ├── mobile/              # Expo (React Native) : Android, iOS, iPadOS
│   └── api/                 # NestJS : monolithe modulaire (DDD + hexagonal)
│       └── src/modules/
│           ├── diagnostic/  # domain / application / infrastructure / interface
│           ├── knowledge/
│           ├── learning/
│           └── health/
├── packages/
│   └── contracts/           # Types et schémas zod partagés (DTO, événements)
├── services/
│   └── ai/                  # FastAPI (Phase 3) — README de conception uniquement
├── db/
│   ├── migrations/          # SQL versionné
│   └── seeds/               # données de démo
├── infra/
│   ├── docker/              # Dockerfiles
│   └── scripts/             # migrate, seed, deploy
├── docs/                    # cette documentation
├── docker-compose.yml
└── .github/workflows/ci.yml
```

## 3. API REST (Phase 1)

Préfixe `/api/v1`. Documentation OpenAPI générée sur `/api/docs`. Authentification : `Authorization: Bearer <jeton Keycloak>` (voir [06-authentification.md](06-authentification.md)).

| Méthode | Route | Description |
|---|---|---|
| GET | `/health` | État de l'API et de la base |
| GET | `/learning/paths` | Liste des parcours publiés |
| GET | `/learning/paths/:slug` | Parcours, cours et, si connecté, progression et inscription |
| POST | `/learning/paths/:slug/enroll` | Inscription (connecté, idempotent) |
| GET | `/learning/courses/:slug` | Plan du cours ; si connecté, état de chaque leçon (`completed`, `available`, `locked`) |
| GET | `/learning/courses/:course/lessons/:lesson` | Contenu Markdown, objectifs, leçons voisines, blocage éventuel |
| POST | `/learning/lessons/:id/complete` | Valide une leçon (connecté). **409** avec `blockedBy` si la précédente n'est pas validée. Publie `learning.lesson.completed.v1` |
| GET | `/me/learning` | Parcours suivis et progression |
| GET | `/kb/commands?q=&platform=` | Recherche de fiches commandes |
| GET | `/kb/commands/:slug` | Fiche complète (paramètres, exemples, alternatives, sources) |
| GET | `/certifications`, `/certifications/:code` | Certifications : examen (taille, durée, seuil, délai après échec, `available`), prérequis et labs exigés (`withoutHints` : le lab ne compte que réussi sans indice) ; avec `me` (conditions remplies, raisons, certificat, examen en cours) si l'utilisateur est connecté |
| POST | `/certifications/:code/exam` | Ouvre l'examen (questions relues tirées au sort, sans réponses) ou reprend celui en cours. **403** avec `reasons` si les conditions ne sont pas remplies, **503** si aucune clé de signature n'est configurée |
| POST | `/exam-sessions/:id/submit` | `{ answers, integrity: { tabSwitches, pastes } }` → `{ score, passed, correctCount, total, passScore, late, certificate, nextAttemptAt }`. Seules les questions servies comptent ; après l'échéance (+60 s) les réponses sont ignorées. Réussite : certificat signé et événement `assessment.certificate.issued.v1`. **410** si déjà remis |
| GET | `/certificates/mine` | Mes certificats, nom compris, avec `holderNamePublic` ; intitulé et compétences dans la langue d'`Accept-Language` |
| PUT | `/certificates/:serial/visibility` | Titulaire : `{ holderNamePublic }`, affiche ou masque son nom sur la page publique (tracé dans `platform.audit_log`). **404** si le certificat n'est pas le sien |
| GET, PUT | `/me/skill-passport` | Mon passeport public : `{ token }`, null par défaut ; `{ enabled }` l'active ou le désactive (tracé). Désactiver détruit le jeton, réactiver en crée un autre |
| GET | `/skill-passports/:token` | Public : nom et certificats valides, bien signés et au nom public, un par certification, avec leurs compétences. Ni score, ni échec, ni adresse. **404** si inconnu, désactivé ou compte suspendu. Page : `/passeport/<jeton>`, non indexée |
| GET | `/certificates/:serial` | Public : vérification (certification et `description` des compétences dans la langue d'`Accept-Language`, `evaluation` : seuil, labs validés, `labsSigned` ; dates, `status` valid/expired/revoked, `signatureValid`, `signatureFormat` SM-CERT-v1/v2, `signatureKeyId`). `holderName` est `null` si le titulaire l'a masqué. Jamais de score, d'identifiant interne ni d'e-mail. **404** (NOT_FOUND) pour un numéro inconnu ou une saisie qui n'est pas un numéro |
| POST | `/certificates/:serial/confirm-holder` | Public : `{ name }` → `{ matches }`. Confirme un nom donné par le titulaire (accents, casse, ponctuation et ordre des mots ignorés) sans jamais renvoyer le nom enregistré. 10 essais par 10 minutes |
| GET | `/certificates/:serial/pdf` | Public : certificat en PDF paysage, QR code vers `{SYSMASTER_PUBLIC_URL}/verify/<numéro>`. `?lang=fr\|en` (sinon `Accept-Language`), `?paper=a4\|letter` (A4 par défaut) ; **400** pour une autre valeur. Même numéro et même signature dans toutes les langues. **403** si le titulaire a masqué son nom (seul lui, connecté, le télécharge). **409** s'il est révoqué, expiré ou mal signé |
| GET | `/certificates/public-key` | Public : clé Ed25519 (PEM) qui signe les nouveaux certificats |
| GET | `/certificates/public-keys` | Public : toutes les clés reconnues (`keyId`, PEM, `active`), anciennes comprises après une rotation. La clé de développement n'y figure jamais en production |
| POST | `/certificates/:serial/revoke` | Administrateurs : `{ reason }` |
| GET | `/admin/certifications`, `/admin/certifications/:code` | Administrateurs : état des référentiels ; toutes les versions d'une certification, brouillon compris, avec `problems` (ce qui empêche de publier) |
| POST | `/admin/certifications/:code/framework-draft` | Administrateurs : nouveau brouillon copié de la dernière version. **409** s'il y en a déjà un |
| PUT | `/admin/certifications/:code/framework-draft` | Administrateurs : `{ revision, content }`. **409** si le brouillon a changé depuis sa lecture |
| POST | `/admin/certifications/:code/framework-draft/publish` | Administrateurs : `{ revision, reviewed: true }`. **422** avec `problems` si une compétence n'a pas de preuve ou si un lab exigé n'en évalue aucune. La version publiée ne change plus |
| GET | `/admin/certificates` | Administrateurs : certificats délivrés, `?q=` (numéro ou nom), `?page=` |
| GET | `/admin/audit-log` | Administrateurs : journal d'audit en lecture seule, `?area=` (préfixe de l'action), `?target=` (identifiant exact), `?before=` (`nextBefore` de la page précédente) |
| POST | `/certifications/:code/purchase` | Paiement d'une tentative d'examen (Stripe Checkout, remise de l'offre) → `{ url }` ; 403 si l'examen ne peut pas être passé maintenant, 409 si une tentative payée attend, 503 si le paiement est fermé. Paiement ouvert : `POST /certifications/:code/exam` répond 402 sans tentative payée |
| GET | `/billing/plans` | Public : offres, prix, quota IA, remise certifications ; `enabled` faux tant que Stripe n'est pas configuré |
| GET | `/me/billing` | Offre appliquée, abonnement (statut, échéance, résiliation demandée), factures |
| POST | `/me/billing/checkout` | `{ plan: premium \| pro }` → `{ url }` de Stripe Checkout ; 409 si un abonnement est déjà ouvert, 503 si le paiement est fermé |
| POST | `/me/billing/portal` | `{ url }` du portail Stripe (carte, changement d'offre, résiliation, factures) |
| POST | `/billing/webhook` | Stripe seulement : signature `Stripe-Signature` vérifiée sur le corps brut, idempotent |
| GET | `/community/categories` | Public : catégories et nombre de sujets visibles |
| GET | `/community/threads?category=&kind=&tag=&q=&sort=&page=` | Sujets (20 par page) ; `sort` : `recent`, `top`, `unanswered` ; `q` : recherche sans accents. Les sujets masqués n'apparaissent qu'à leur auteur et aux modérateurs |
| GET | `/community/similar?q=` | Public : 5 sujets proches d'un texte, proposés avant de publier |
| GET | `/community/threads/:id` | Sujet, réponses (acceptée en tête), `myVote`, `can { reply, accept, moderate }`. **404** si masqué pour vous |
| POST | `/community/threads` | `{ categorySlug, kind, title, bodyMd, tags }` → `{ id }`. **429** au-delà de 5 sujets par heure |
| PUT | `/community/threads/:id`, `/community/posts/:id` | Modifier son sujet ou sa réponse |
| POST | `/community/threads/:id/posts` | `{ bodyMd }` : répondre. **403** si verrouillé, **429** au-delà de 30 par heure |
| PUT | `/community/threads/:id/vote`, `/community/posts/:id/vote` | `{ value: 1 \| 0 \| -1 }` → `{ score, myVote }`. **403** sur son propre message |
| PUT | `/community/threads/:id/accepted` | `{ postId \| null }` (auteur de la question). Première acceptation d'une réponse d'autrui : `community.answer.accepted.v1` (25 XP) |
| POST | `/community/reports` | `{ targetType, targetId, reason }` ; trois personnes différentes : contenu masqué en attendant un modérateur |
| GET, POST | `/community/moderation` | Modérateurs : file des signalements ; décision `{ targetType, targetId, action: hide \| restore \| dismiss, note }` |
| PUT | `/community/threads/:id/lock` | Modérateurs : `{ locked }` |
| POST | `/community/threads` (`kind: script_share`) | `script: { language, code, explanation, riskLevel }` obligatoire ; niveau relevé si le code est plus risqué. `scriptDetail.warnings` en donne les raisons |
| POST | `/community/threads` (`kind: lab_share`) | `labSlug` d'un lab publié que l'auteur a résolu (**403** sinon). `spoilerLocked: true` (corps et réponses retirés) pour qui ne l'a pas résolu |
| PUT | `/community/threads/:id/script-review` | `{ reviewed }` : relecteurs, modérateurs, administrateurs, jamais l'auteur |
| GET, POST | `/community/groups` | Groupes publics (et privés dont on est membre) ; création `{ name, description, goal, isPublic, maxMembers }` |
| GET | `/community/groups/:id` | Groupe ; membres listés pour les seuls membres ; code d'invitation pour le responsable. **404** si privé et non membre |
| POST | `/community/groups/:id/join`, `/community/groups/join` | Rejoindre un groupe public, ou privé avec `{ code }`. **409** si complet |
| POST | `/community/groups/:id/leave` | Quitter ; le membre le plus ancien reprend, sinon le groupe est fermé → `{ closed }` |
| GET | `/community/mentors?topic=` | Mentors déclarés, disponibles d'abord |
| PUT | `/community/mentors/me` | Profil de mentor `{ bio, topics, accepting, maxMentees }` (rôle `mentor`) |
| GET, POST | `/community/mentorships` | Mes mentorats et mon profil ; demande `{ mentorUserId, topic, message }`. **409** avec la raison |
| POST | `/community/mentorships/:id/action` | `{ action: accept \| decline \| end }` |
| GET, POST | `/community/groups/:id/messages`, `/community/mentorships/:id/messages` | Échanges privés `{ items, canWrite }` ; envoi `{ bodyMd }`. **404** pour un tiers |
| POST | `/community/messages/:id/hide` | Masquer un message (auteur, responsable du groupe, modérateur) |
| GET | `/labs` | Catalogue des labs publiés (`runtime` : seuls les labs `simulation` sont démarrables aujourd'hui) |
| GET | `/labs/:slug` | Énoncé, objectifs, nombre d'indices et liste de ce qui sera vérifié ; jamais les indices ni la solution. `examFor` : certifications qui l'exigent sans indice |
| POST | `/labs/:slug/instances?fresh=` | Démarre le lab (connecté) ou reprend la session ouverte ; `fresh=true` repart d'une machine neuve. **409** pour un lab qui demande un environnement réel |
| GET | `/lab-instances/:id` | Session : historique du terminal, indices révélés, score et solution une fois résolu (propriétaire seulement, **403** sinon) |
| POST | `/lab-instances/:id/commands` | `{ command }` (500 caractères max) → `{ command, output, exitCode, warning?, prompt }`. Une commande à la fois (pas de `;`, `&&`, `$()`) ; filtres `grep [-i -v -c]`, `head`, `tail`, `sort [-n -r]`, `uniq [-c]`, `wc -l`, `cut -d -f` après `|` (et `grep MOTIF FICHIER`) ; droits avec `ls -l`, `stat [-c]`, `chmod` (octal ou symbolique), `chown` ; pare-feu avec `ufw status [numbered|verbose]|enable|disable|default|allow|deny|reject|insert N|delete` (la première règle qui correspond s'applique) ; écriture avec `echo … >`/`>>` (`echo -e` pour plusieurs lignes) et `sed -i 's/ancien/nouveau/'` ou `'/mot/d'` (motif littéral, `^` pour le début de ligne) ; fichiers avec `cp`, `mv`, `mkdir`, `find`, `lsof`, `sha256sum` ; systemd avec surcharges et `daemon-reload` ; SSH avec `sshd -t` et `sshd -T` ; comptes avec `id`, `usermod -aG`, `usermod -L`, `userdel` ; stockage avec `lsblk`, `pvs`, `vgs`, `lvs`, `pvcreate`, `vgextend`, `lvextend`, `resize2fs`, `xfs_growfs` ; réseau avec `ip`, `ping`, `traceroute`, `dig`, `nslookup`, `host`, `curl` ; Docker avec `docker ps|logs|inspect|start|stop|restart|rm|update|images` et `docker compose ps|logs|up -d|down|restart|config` (le fichier compose est relu à chaque `up -d` : un sous-ensemble de YAML, refusé avec la ligne en cause s'il sort de ce cadre). **409** si la session est résolue ou si une autre commande est passée en même temps, **410** si elle a expiré |
| POST | `/lab-instances/:id/hints` | Révèle l'indice suivant ; chaque indice retire 15 points au score (plancher 40) et réduit l'XP |
| POST | `/lab-instances/:id/check` | Évalue les validateurs sur l'état de la machine → `{ solved, checks, instance }`. Si tout passe : session résolue, solution révélée, `labs.lab.solved.v1` publié |
| GET | `/quizzes?command=` | Quiz d'entraînement publiés liés à une fiche : `{ slug, title, questionCount }[]` |
| GET | `/quizzes/:slug` | Quiz sans les réponses ni les explications (404 s'il n'est pas publié) |
| POST | `/quizzes/:slug/attempts` | `{ answers: { [questionId]: ['a', …] } }` → score, réussite, puis pour chaque question la bonne réponse et son explication. Une question à choix multiples n'est juste que si les lettres cochées sont exactement les bonnes. Anonyme ou connecté : la tentative n'est enregistrée (`recorded: true`) que si vous êtes connecté |
| GET | `/diagnostic/symptoms?platform=` | Symptômes connus |
| POST | `/diagnostic/screenshot` | Lecture d'une capture par le modèle de vision. `multipart/form-data` : `image` (PNG, JPEG ou WebP, reconnu sur son contenu, 5 Mo au plus, **413** au-delà) et `platform` facultatif → `{ visibleText, description, isScreenshot, masked, remainingToday }`, texte déjà masqué par le service IA. Connecté (**401**), quota IA (**429**, vérifié après le format : une image refusée ne coûte rien), **400** si ce n'est pas une image, **503** si l'IA est indisponible (essai compté). L'image n'est ni écrite sur disque ni conservée ; seul l'usage est tracé (`screenshot_reader`) |
| POST | `/diagnostic/analyze` | Analyse : `{ platform, description?, symptoms?, evidence?, useAi? }` → hypothèses classées, plus `extraction` (méthode, citations, lignes de journal relevées). Anonyme ou connecté (la session rejoint alors l'historique). `useAi: true` exige une connexion (**401** sinon) et compte dans le quota IA (**429**) ; si l'IA est indisponible, repli sur les synonymes avec `extraction.note` |
| GET | `/diagnostic/sessions` | Mes diagnostics des 30 derniers jours (20 au plus) : début de la description, trois premières pistes, mon retour éventuel, `feedbackOpen`. Connecté |
| POST | `/diagnostic/sessions/:id/feedback` | `{ resolved, causeCode? }` : la piste qui a résolu (parmi celles proposées, **400** sinon), `causeCode: null` si résolu autrement ; une piste sans `resolved: true` → **400**. Propriétaire seulement (**404** pour toute autre session), 30 jours après l'analyse (**409** au-delà) ; un nouvel envoi remplace le précédent |
| GET | `/diagnostic/calibration?platform=&days=` | Relecteurs et administrateurs. Rapport de calibration sur 7 à 365 jours : taux de bonne piste en tête et dans les trois premières, puis par cause les comptages et des propositions (`prior`, `likelihood`, `new_rule`) avec leur échantillon et leur raison. Comptages seulement, aucun identifiant ni description |
| GET | `/me` | Profil, rôles et droits de l'utilisateur connecté (jeton requis) |
| GET | `/me/dashboard` | Tableau de bord : XP, niveau, série, badges, parcours, compétences, points forts et faibles, recommandations |
| GET | `/gamification/leaderboard?limit=` | Classement (noms abrégés) ; si connecté, `me` donne votre rang |
| PUT | `/me/leaderboard-visibility` | `{ visible: boolean }` : apparaître ou non dans le classement (204) |
| GET | `/me/notifications` | Mes 50 dernières notifications `{ items: [{ id, type, title, body, href, read, createdAt }], unread }` |
| GET | `/me/notifications/unread` | `{ unread }`, pour la pastille de l'en-tête |
| POST | `/me/notifications/:id/read`, `/me/notifications/read-all` | Marque comme lu (seulement les miennes) → `{ marked }` |
| GET, PUT | `/me/notifications/preferences` | `[{ type, channel: in_app \| email, enabled }]` ; PUT `{ preferences: [...] }` ne change que les lignes envoyées |
| POST | `/notifications/unsubscribe` | Public : `{ token }` (ou `?token=` pour le un clic RFC 8058) du lien de l'e-mail → `{ type }` ; **400** si le jeton est faux |
| GET | `/organizations/mine` | Mes organisations `[{ id, name, kind, role, licence: { state, endsAt } }]` |
| GET | `/organizations/:id` | Sièges, licence, membres ; e-mails des membres et invitations en attente pour les gestionnaires seulement. **404** pour qui n'est pas membre |
| POST | `/organizations/:id/invitations` | Gestionnaires : `{ emails[≤200], role: org_admin \| instructor \| member }` → `{ invitations: [{ id, email, link, emailed }], skipped }`. Le lien n'est rendu qu'ici (seul le condensé SHA-256 du jeton est gardé). **409** si les sièges libres ne suffisent pas ou si la licence n'est pas en cours |
| DELETE | `/organizations/:id/invitations/:invitationId` | Annule une invitation en attente (libère le siège) |
| PATCH, DELETE | `/organizations/:id/members/:userId` | Gestionnaires : changer le rôle `{ role }`, retirer. DELETE sur soi-même : quitter (**409** pour le seul propriétaire) |
| GET | `/organizations/:id/progress`, `/organizations/:id/progress.csv` | Gestionnaires et formateurs : progression d'apprentissage des membres (jamais conversations IA, diagnostics, messages privés) ; CSV « ; » protégé contre les formules |
| POST | `/organizations/invitations/preview` | Public, jeton dans le corps : `{ organization, kind, role, emailHint, expiresAt, state }` |
| POST | `/organizations/invitations/accept` | `{ token }` : réservé au compte dont l'e-mail **vérifié** est l'adresse invitée (**409** sinon, ou si l'invitation est utilisée, annulée, expirée) |
| GET, POST | `/admin/organizations` | Administrateurs : liste ; ouverture `{ name, slug, kind, country?, seats, licenceStartsAt?, licenceEndsAt, ownerEmail }` → organisation et invitation du propriétaire |
| PATCH | `/admin/organizations/:id` | Administrateurs : `{ name?, seats?, licenceEndsAt? }` ; **409** si les sièges descendent sous les sièges pris |
| GET | `/me/privacy` | Demande de suppression en cours et durées de conservation |
| GET | `/me/privacy/export` | Toutes mes données (JSON en pièce jointe) : droit d’accès et portabilité |
| POST, DELETE | `/me/privacy/erasure` | `{ confirmation: "SUPPRIMER" }` : suppression du compte 7 jours plus tard (**400** sans confirmation, **409** si déjà demandée) ; DELETE l’annule pendant le délai |
| GET | `/editorial/revisions?status=&kind=` | Révisions (rôles `author`, `reviewer`, `admin`) : toutes pour un relecteur, les siennes pour un auteur. `kind` : `command`, `course`, `path`, `diagnostic_cause`, `agent_profile` (réservé aux administrateurs, rédaction et relecture), `quiz`, `lab` (démarche de référence rejouée à chaque enregistrement) |
| POST | `/editorial/quiz-drafts` | `{ commandSlug, count?, level? }` (auteurs, administrateurs) → `{ revisionId, added, notes, remainingToday }`. L'IA rédige des questions depuis la fiche publiée ; le résultat est une révision `quiz` ordinaire (nouvelle, ou modification du quiz publié avec les questions ajoutées). 409 si un brouillon de ce quiz est ouvert (vérifié avant l'appel au modèle), 429 au-delà du quota IA, 503 si l'IA est indisponible |
| POST | `/editorial/lab-drafts` | `{ topic, category, difficulty? }` (auteurs, administrateurs) → `{ revisionId, attempts, remainingIssues, remainingToday }`. Générateur de labs (agent 11, `POST /v1/labs/generate` du service IA) : il reçoit un lab publié de la même catégorie comme modèle de forme et la liste des commandes et vérifications du simulateur. La proposition passe par `LabContentSchema` puis par les règles de publication (démarche **rejouée** sur le simulateur) ; s'il reste des problèmes, ils sont renvoyés **une fois** au modèle avec sa proposition. Le résultat est une révision `lab` nouvelle, les problèmes restants s'affichant dans l'éditeur. 422 (avec `issues`) si aucune proposition n'a la bonne forme, 429 au-delà du quota IA, 503 si l'IA est indisponible. Chaque appel est tracé (`lab_generator`) |
| POST | `/editorial/revisions` | `{ kind, from? }` : nouveau contenu, ou modification du contenu publié d'identifiant `from` (slug ou code). `fromSlug` reste accepté pour les fiches. **409** si une révision est déjà ouverte |
| GET | `/editorial/revisions/:id` | Contenu, écarts aux règles du type (`issues`), actions permises (`can`), historique |
| GET | `/editorial/revisions/:id/simulation` | Causes de diagnostic seulement : rejoue les cas de référence avant et après la modification (`cases`, `regressions`, `improvements`) |
| PUT | `/editorial/revisions/:id` | Enregistre le brouillon (auteur). **400** si mal formé ; incomplet accepté |
| POST | `/editorial/revisions/:id/submit` | Soumet ; **422** avec `issues` si la fiche ne respecte pas P-1 |
| POST | `/editorial/revisions/:id/review` | `{ decision: approve \| request_changes, comment }` ; approuver publie. **403** sur sa propre révision ; **422** si une cause provoque des régressions et que le commentaire ne les justifie pas |
| POST | `/editorial/revisions/:id/withdraw` | Retire une révision non publiée (auteur ou admin) |
| GET | `/admin/users` | Liste des utilisateurs (rôles `admin` ou `support`) |
| POST | `/assistant/ask` | `{ question, platform?, level?, conversationId? }` → réponse structurée (étapes pourquoi/comment/quand/risques, sources, questions de vérification), `remainingToday`. **429** au-delà du quota sur 24 h (`ASSISTANT_DAILY_QUOTA`, ×3 auteurs et relecteurs, ×10 administrateurs), commun à toutes les requêtes à l'IA (assistant et diagnostic) et compté dans `ai.agent_runs`. **503** si le service IA est indisponible (question conservée). **404** sur la conversation d'un autre |
| POST | `/assistant/ask/stream` | Même requête et mêmes règles (quota, historique, enregistrement), en Server-Sent Events : `meta` (agent, domaine, documents consultés), `delta` (résumé et explication pendant la génération), puis `reply` (même contenu que `/assistant/ask`, seul porteur des étapes et commandes) ou `error` (`{ message, status }`). 429 et 503 avant le premier événement restent des réponses HTTP ordinaires. Utilisé par la page `/assistant` |
| GET | `/assistant/conversations` | Mes 50 dernières conversations |
| GET | `/assistant/conversations/:id` | Questions et réponses d'une de mes conversations |
| PUT | `/assistant/messages/:id/feedback` | `{ rating: 1 \| -1, comment? }` (204) : alimente l'évaluation continue |

Le service IA (`services/ai`, interne) lit les profils d'agents publiés sur `GET /ai/profiles` (interne, en-tête `x-ai-token`, hors documentation publique : consignes, version, `tools`, `docSources`, `modelTier`) et fait classer les causes d'une panne par `POST /ai/deduction` (`{ platform?, text }` → `{ symptoms, confidence, hypotheses }`, trois au plus, repérage par synonymes, aucune session enregistrée) et expose `GET /health`, `POST /v1/ask` et `POST /v1/ask/stream` (en-tête `x-ai-token`) ; voir [son README](../services/ai/README.md).

Exemple de réponse `POST /diagnostic/analyze` :

```json
{
  "sessionId": "c1f…",
  "detectedSymptoms": ["unexpected_reboot", "reboot_under_load", "loud_fans"],
  "confidence": 0.71,
  "hypotheses": [
    {
      "cause": "overheating",
      "label": "Surchauffe",
      "probability": 0.78,
      "explanation": "Le processeur ou la carte graphique dépasse…",
      "reasoning": ["« Redémarre en jeu » est 2,4× plus probable si la cause est une surchauffe…"],
      "actionPlan": [{ "step": "Mesurer les températures…", "why": "…", "risk": "none" }]
    }
  ],
  "clarifyingQuestions": ["Voyez-vous un écran bleu avant le redémarrage ?"]
}
```

Conventions : erreurs au format RFC 9457 (`application/problem+json`), pagination par curseur, `Idempotency-Key` sur les POST sensibles (paiement, examen), limitation de débit par utilisateur et par IP (Redis).

## 4. Moteur de déduction v1 (implémenté)

Modèle **bayésien naïf avec terme de fuite** :

```
score(c) = P(c) × Π_{s ∈ observés} P(s|c) × Π_{e ∈ preuves} boost(e,c)
P(s|c) = likelihood(s,c) si règle connue, sinon ε = 0,02 (fuite)
probabilité(c) = score(c) / Σ score
confiance = p1 × (1 − p2/p1) pondérée par le nombre de symptômes (saturation à 3)
```

- **Extraction de symptômes** v1 : correspondance de synonymes normalisés (accents, casse). Remplacée en Phase 3 par l'agent LLM (extraction structurée), le moteur restant identique.
- **Questions de clarification** : le moteur choisit les symptômes non observés qui séparent le mieux les deux meilleures hypothèses (différence de vraisemblance maximale).
- **Explications** : pour chaque cause, les facteurs qui ont le plus pesé, en langage naturel.
- Code : `apps/api/src/modules/diagnostic/domain/deduction-engine.ts`, testé unitairement.

## 4 bis. Gamification (implémentée)

Règles dans `apps/api/src/modules/gamification/domain/rules.ts`, testées unitairement, appliquées par le consommateur d'événements (jamais par l'action de l'utilisateur elle-même) :

| Activité | XP |
|---|---|
| Leçon validée | 10 + durée estimée en minutes, plafonné à 50 |
| Diagnostic mené à terme (connecté) | 15 |
| Parcours terminé | 200 |

- **Niveaux** : table `gamification.levels` (Curieux 0 XP → Maître système 12 000 XP).
- **Série** : jours consécutifs d'activité, calculés à la date du fuseau de l'utilisateur ; record conservé.
- **Badges** : critères déclaratifs en JSON (`lessons_completed`, `diagnostics_completed`, `paths_completed`, `streak_days`). Un badge à critère inconnu n'est jamais attribué (il attend sa fonctionnalité, par exemple les labs).
- **Classement** : vue `gamification.leaderboard`, nom abrégé (« Alice M. »), retrait possible sans perte d'XP.
- La vitesse ne rapporte rien : aucune règle ne dépend du temps passé ou de la rapidité.

## 4 ter. Langues de l'interface (site web)

- Le français est la langue de référence : `apps/web/src/i18n/messages/fr.ts`. Chaque autre langue (`en.ts`) a le type `Messages`, déduit du français : une clé manquante ou en trop bloque la compilation. Les textes avec des valeurs sont des fonctions (`t.pricing.trial(14)`).
- Composant serveur : `const { t, locale } = await getI18n()` (`@/i18n/server`). Composant client : `const { t, locale } = useI18n()` (`@/i18n/client`).
- Langue : cookie `sysmaster_locale` (posé par le sélecteur de l'en-tête, un an, sans suivi : cookie nécessaire au service), sinon `Accept-Language`, sinon le français. Pas de préfixe d'URL : les adresses restent les mêmes dans toutes les langues.
- Dates et prix : `INTL_LOCALE[locale]` pour `Intl`. Keycloak reçoit `ui_locales` pour afficher la connexion dans la même langue.
- Pour ajouter une langue : l'ajouter à `LOCALES` et `LOCALE_NAMES` (`i18n/config.ts`), créer son dictionnaire, l'inscrire dans `i18n/messages.ts`.
- Les contenus pédagogiques (fiches, cours, causes) restent en français tant qu'ils n'ont pas de traduction relue ; le pied de page le signale.

## 5. Sécurité applicative

| Sujet | Mesure |
|---|---|
| Authentification | OIDC (Keycloak), jetons d'accès courts (5 min), refresh rotatif, cookies `HttpOnly; Secure; SameSite=Lax` pour le web |
| Autorisation | Guards NestJS (RBAC) + politiques par ressource (ABAC) |
| Entrées | Validation zod/class-validator sur chaque DTO, limites de taille (logs ≤ 10 Mo) |
| En-têtes | Helmet, CSP stricte, HSTS |
| Fichiers | Analyse antivirus (ClamAV), type MIME vérifié, stockage S3 privé, URLs signées |
| Secrets | Jamais dans le dépôt ; `.env.example` uniquement ; coffre en production |
| IA | Contenu utilisateur et RAG = données ; outils en liste blanche ; validateur de sortie ; journalisation des refus |
| Labs | Isolation microVM, pas d'accès au réseau interne, egress filtré, TTL |
| Dépendances | Dependabot, `pnpm audit`, analyse d'images (Trivy) en CI |

## 6. Performance et scalabilité

- API sans état ; sessions dans Redis ; montée en charge horizontale.
- Pages de contenu en ISR (revalidation à la publication) servies par CDN.
- Budgets : LCP < 2,5 s sur mobile 4G, API p95 < 300 ms (hors IA), JS initial < 200 Ko.
- Tests de charge k6 avant chaque phase majeure (objectif Phase 7 : 50 000 utilisateurs simultanés).

## 7. Qualité

- TypeScript strict, ESLint, Prettier.
- Tests : unitaires (domaine, Jest/Vitest), intégration (Testcontainers PostgreSQL), end-to-end (Playwright), contrats d'API.
- Le domaine ne dépend d'aucun framework : il est testé sans base de données.
- CI : lint → typecheck → tests → build → image Docker (sur `main`).

### Accessibilité (WCAG 2.2 AA)

- **Audit automatique** (`apps/web/a11y`, `pnpm --filter @sysmaster/web a11y`) : axe-core sur l'application construite et lancée, avec les critères WCAG 2.0, 2.1 et 2.2 niveaux A et AA, chaque page en thème clair puis sombre. Il couvre les pages publiques, les pages de contenu (parcours, cours, leçon, lab, commande, certification, sujet du forum, prises dans les données de démo), les pages d'un apprenant connecté, celles d'un mentor-auteur-relecteur et un quiz après correction. Les connexions passent par le vrai Keycloak avec les comptes de démo du royaume. La CI le lance après le build.
- **Redistribution** : à 320 px de large (zoom 400 %), aucune page testée ne défile horizontalement.
- **Clavier** : le lien « Aller au contenu » est le premier arrêt et donne le focus à `<main>` ; chaque élément atteint à la touche Tab doit changer d'aspect au focus (contour ou anneau, vérifié en comparant avec et sans focus) ; un quiz se fait entièrement au clavier.
- **Règles de l'interface** : les liens dans un texte sont soulignés (classe `link`, pas seulement la couleur) ; un contour de focus est posé sur tout élément interactif qui n'en a pas ; l'en-tête collant laisse la place à l'élément qui reçoit le focus (`scroll-padding-top`) ; animations coupées si `prefers-reduced-motion` ; la rubrique courante est annoncée (`aria-current`) ; erreurs en `role="alert"`, résultats en `role="status"`, sortie du terminal des labs en `role="log"` ; un état « pas encore obtenu » est marqué par la bordure, pas par une opacité qui ferait tomber le contraste ; textes d'erreur éclaircis en thème sombre.
- **Hors automatisation**, à refaire à chaque grande évolution : lecture avec NVDA ou VoiceOver des parcours clés (inscription à un parcours, leçon, lab, examen, paiement), zoom du texte seul à 200 %, sous-titres des futures vidéos.

### Application mobile (Phase 6)

- **Pile** : Expo SDK 58 (React Native 0.88, React 19.3), navigation Expo Router (onglets Accueil, Académie, Commandes, Dépanner, Compte), TypeScript strict, mêmes contrats que le web (`@sysmaster/contracts`, types seulement). Dépendances figées à des versions publiées depuis au moins 14 jours, transitives comprises (`minimumReleaseAge` dans `pnpm-workspace.yaml`).
- **Écrans** : tableau de bord (niveau, XP, série, recommandations, parcours suivis, compétences à renforcer), parcours et inscription, plan du cours avec l'état de chaque leçon, leçon (Markdown, objectifs, validation, leçon suivante), recherche de fiches commandes et fiche complète, diagnostic (Windows, comme sur le site, anonyme possible, repérage par l'IA une fois connecté) et assistant (question, plateforme, niveau, conversations passées, avis sur chaque réponse). Règle P-2 respectée : une commande dangereuse, de fiche ou proposée par l'assistant, reste masquée jusqu'à la lecture de ses risques, et le texte d'une commande n'est sélectionnable, donc copiable, que si la règle le permet (`copyAllowed`). L'assistant utilise `POST /assistant/ask` (réponse complète, délai de 90 s) plutôt que le flux SSE du site : les étapes et commandes n'arrivent de toute façon qu'avec la réponse validée par les garde-fous.
- **Notifications push** : `expo-notifications`, activées par la personne dans Compte (permission demandée à ce moment-là, jamais au lancement). Le jeton Expo est enregistré par `PUT /me/push-devices` et gardé dans le trousseau avec le compte qui l'a enregistré, pour le retirer (`DELETE`) quand on coupe, qu'on se déconnecte, ou qu'un autre compte se connecte après une session expirée. Toucher une notification ouvre l'écran correspondant, ou la page du site. L'API envoie par le service Expo (`PUSH_ENABLED`), le titre seulement ; voir [08, Notifications push](08-guide-administrateur.md#notifications-push).
- **Markdown** : analyseur propre (`src/lib/markdown.ts`) limité à ce que le contenu utilise ; le HTML n'est jamais interprété et seuls les liens `https://` et internes sont gardés. Les tableaux deviennent des fiches « en-tête : valeur » sur un écran étroit.
- **Hors ligne partiel** : les parcours, cours, leçons et fiches consultés sont gardés dans le dossier privé de l'application (300 au plus, les plus anciens sont retirés) et réaffichés sans réseau avec la date de la copie. Le profil, le tableau de bord, les conversations avec l'assistant, les diagnostics et les jetons ne sont jamais mis en cache ; tout est effacé à la déconnexion. La validation d'une leçon demande le réseau.
- **Accessibilité** : rôles natifs (en-têtes, boutons, liens, barres de progression avec leur valeur), messages d'erreur annoncés, cibles tactiles de 48 points au moins, taille du texte qui suit le réglage du téléphone, thèmes clair et sombre contrastés, icônes masquées aux lecteurs d'écran (chaque onglet a son libellé).
- **Connexion** : voir [06, Application mobile](06-authentification.md#application-mobile).
- **Vérifications en CI** : types, lint, tests Jest (`jest-expo` et Testing Library : analyse Markdown, client d'API et mode hors ligne, session et rotation des jetons, configuration HTTPS, client Keycloak du royaume, règle P-2 sur les fiches et les réponses de l'assistant, résultat du diagnostic, liens des sources limités aux fiches et au HTTPS), bundle Android et iOS (`pnpm --filter @sysmaster/mobile bundle`), et le parcours de connexion PKCE contre le vrai Keycloak. Les binaires signés (EAS Build, comptes Apple et Google) restent à produire.

## 8. Environnements

| Environnement | Usage | Déploiement |
|---|---|---|
| local | développement | `docker compose up` |
| preview | une instance par pull request | Phase 2 (Vercel pour le web + namespace Kubernetes éphémère) |
| staging | recette | automatique sur `main` (`.github/workflows/cd.yml`, chart `infra/helm/sysmaster`), dès que le cluster est configuré |
| production | utilisateurs | manuel (tag), déploiement progressif (canary) |

## 9. Variables d'environnement

Voir [`.env.example`](../.env.example). Principales : `DATABASE_URL`, `REDIS_URL`, `QDRANT_URL`, `API_PORT`, `NEXT_PUBLIC_API_URL`, `CORS_ORIGINS`, et pour l'identité `OIDC_ISSUER`, `OIDC_AUDIENCE`, `OIDC_JWKS_URL`, `NEXTAUTH_URL`, `NEXTAUTH_SECRET`, `KEYCLOAK_ISSUER`, `KEYCLOAK_INTERNAL_ISSUER`, `KEYCLOAK_CLIENT_ID`, `KEYCLOAK_CLIENT_SECRET`. Sécurité : `RATE_LIMIT_PER_MINUTE`, `TRUST_PROXY`, `API_DOCS` ([08 §1](08-guide-administrateur.md#réglages-de-sécurité)).

Assistant : `AI_SERVICE_URL`, `AI_SERVICE_TOKEN`, `AI_SERVICE_TIMEOUT_MS`, `AI_LAB_TIMEOUT_MS` (génération d'un lab, 240 s par appel ; prévoir un délai de proxy d'entrée suffisant), `ASSISTANT_DAILY_QUOTA`, `CERT_SIGNING_KEY` (clé Ed25519 PEM des certificats ; sans elle en production, aucun examen n'est ouvert ; `CERT_ALLOW_DEV_KEY=true` autorise la clé de développement, pile locale seulement) (API) ; `AI_LLM` (`fake` ou `claude`), `AI_MODEL`, `AI_EFFORT`, `ANTHROPIC_API_KEY`, `CORE_API_URL`, `QDRANT_URL`, `AI_EMBEDDER` (`fastembed` ou `hash`), `EMBED_MODEL`, `RAG_MIN_SIMILARITY` (service IA).

Exploitation : `LOG_FORMAT=json` (une ligne JSON par message), `METRICS_PORT` (métriques Prometheus sur `/metrics`, 9464 par défaut, 0 pour désactiver), `APP_VERSION` (renvoyée par `/health`, posée par l'image), `OUTBOX_RELAY_INTERVAL_MS`.

## 10. Observabilité

| Signal | Où | Pourquoi |
|---|---|---|
| Sondes | `/api/v1/health/live` (processus), `/api/v1/health/ready` (base), `/healthz` (front) | « live » ne touche pas la base : une panne de Postgres retire les pods du trafic sans les redémarrer en boucle |
| Journaux | sortie standard, JSON ; chaque requête a un `x-request-id` (repris du client s'il est sain) | retrouver une requête précise à partir de ce que voit l'utilisateur |
| Métriques | `http_request_duration_seconds{method,route,status}`, `outbox_pending_events`, `outbox_dead_letter_events`, `outbox_oldest_pending_seconds`, `outbox_events_processed_total{outcome}`, métriques Node.js | le label `route` est le motif (`/kb/commands/:slug`), jamais l'URL, pour borner le nombre de séries |
| Alertes | `PrometheusRule` du chart : 5xx > 5 %, p95 > 1 s, lettre morte, outbox en retard, API indisponible | chacune donne la première chose à vérifier |
| Traces | OpenTelemetry, OTLP/HTTP vers un collecteur (Tempo, Jaeger, Grafana Alloy) ; API (HTTP, Nest, PostgreSQL, appels au service IA) et service IA (FastAPI, un span par appel au modèle) ; désactivées sans `OTEL_EXPORTER_OTLP_ENDPOINT` | suivre une question de bout en bout et voir où part le temps (base, recherche, modèle) |

Les traces restent sobres en données personnelles : valeurs des paramètres d'URL masquées (une recherche est du texte libre), ni en-têtes, ni corps, ni texte des questions et réponses, requêtes SQL sans leurs valeurs. Les spans du modèle ne portent que l'opération, le modèle, l'issue et les jetons consommés ; une erreur n'y laisse que son type. Le journal d'accès de l'API ajoute `traceId=` à `requestId=` quand le traçage est actif.
