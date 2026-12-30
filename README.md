# SysMaster AI Platform

Apprendre, comprendre, diagnostiquer, réparer, pratiquer, se certifier, devenir autonome.
Windows, Linux, macOS, iOS, iPadOS, Android, réseaux, cloud, cybersécurité, DevOps, Docker, Kubernetes, PostgreSQL, MySQL, développement.

> Académie, fiches commandes, diagnostic, assistant IA, labs simulés, examens et certificats, communauté, abonnements et licences, notifications, application mobile. Ce qui est livré et ce qui reste est suivi dans la [feuille de route](docs/05-feuille-de-route.md). Avant une mise en service, voir [Réglages à fournir](#réglages-à-fournir).

## Documentation

| Document | Contenu |
|---|---|
| [01 — Architecture](docs/01-architecture.md) | DDD, hexagonal, microservices, CQRS, événements, multi-agents IA, RAG, labs, sécurité, scalabilité, UML |
| [02 — Base de données](docs/02-base-de-donnees.md) | Principes, diagrammes ER, inventaire des 13 schémas |
| [03 — Spécifications fonctionnelles](docs/03-specifications-fonctionnelles.md) | Règles « comprendre avant d'exécuter », modules, parcours, principes UX/UI |
| [04 — Spécifications techniques](docs/04-specifications-techniques.md) | Pile, structure, API, moteur de déduction, sécurité, qualité |
| [05 — Feuille de route](docs/05-feuille-de-route.md) | 7 phases, état des 16 livrables, risques |
| [06 — Authentification](docs/06-authentification.md) | Keycloak, rôles, 2FA, passkeys, fournisseurs sociaux, mise en production |
| [07 — Guide utilisateur](docs/07-guide-utilisateur.md) | Parcours, fiches, diagnostic, tableau de bord, contribution |
| [08 — Guide administrateur](docs/08-guide-administrateur.md) | Rôles, workflow éditorial, événements, base de données, dépannage |
| [09 — Charge, sauvegardes et reprise](docs/09-plan-reprise-activite.md) | Objectifs RPO/RTO, test de charge, sauvegardes chiffrées hors du cluster, test de restauration, scénarios de reprise |
| [10 — Formation Ingénieur](docs/10-formation-ingenieur.md) | Plan des 8 blocs, évaluation, projet final noté par IA, ordre de livraison, relecture |

## Démarrage rapide

### Option A : tout dans Docker

```bash
cp .env.example .env
docker compose up --build
```

- Web : http://localhost:3000
- API : http://localhost:4000/api/v1, documentation OpenAPI : http://localhost:4000/api/docs
- Keycloak : http://localhost:8080/admin (`admin` / `admin`)

Le service `migrate` applique le schéma et charge les données de démonstration avant le démarrage de l'API.

### Option B : développement local

Prérequis : Node 22, pnpm 10 (`corepack enable`), Docker pour les bases.

```bash
cp .env.example .env
docker compose up -d postgres redis qdrant keycloak
pnpm install
pnpm db:migrate && pnpm db:seed
pnpm dev            # API sur :4000, web sur :3000
```

### Commandes

| Commande | Effet |
|---|---|
| `pnpm build` / `lint` / `typecheck` / `test` | Sur tout le monorepo (Turborepo) |
| `pnpm db:migrate` | Applique les migrations SQL non encore appliquées |
| `pnpm db:seed` | Charge les données de démo (rejouable sans doublon) |
| `pnpm db:reset` | **Développement uniquement** : supprime les schémas et recrée tout |

Les tests de bout en bout de l'API (`apps/api/test`) s'exécutent quand `DATABASE_URL` est défini et que la base est migrée et alimentée. Sinon ils sont ignorés ; la CI les exécute toujours.

## Réglages à fournir

La plateforme fonctionne entièrement sans ces réglages : chaque fonction qui en dépend reste **fermée proprement** (aucun paiement possible, aucun e-mail envoyé, un texte « à renseigner » à la place des coordonnées) et rien ne casse. Ils s'ajoutent tous **sans toucher au code**, dans `.env` en local (puis on relance) ou dans le secret et les valeurs Helm en déploiement. Les modes d'emploi complets sont dans le [guide administrateur](docs/08-guide-administrateur.md) ; voici ce qu'il faut préparer et comment vérifier que ça marche en local.

| Réglage | Ce qu'il ouvre | Variables | Fermé sans lui |
|---|---|---|---|
| [1. Stripe](#1-stripe-paiement) | Abonnements, examens payants, achat de sièges, vente de cours, de labs et d'exercices sur la marketplace, versements d'affiliation et aux vendeurs (Stripe Connect) | `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRICES` | Offres affichées « Bientôt disponible », examens gratuits, licences sur devis |
| [2. SMTP](#2-smtp-e-mails) | E-mails de notification | `SMTP_URL`, `MAIL_FROM`, `MAIL_LINK_SECRET` | Notifications seulement dans l'application |
| [3. Contact commercial](#3-contact-commercial) | Lien de devis sur `/tarifs` et les licences | `SALES_CONTACT` | « [adresse de contact commercial à renseigner] » |
| [4. Éditeur et RGPD](#4-éditeur-et-contact-rgpd) | Mentions de `/confidentialite` | `LEGAL_NAME`, `PRIVACY_CONTACT` | « [… à renseigner] » sur la page |
| [5. Apple et Google](#5-comptes-apple-et-google-application-mobile) | Publication de l'application sur les stores | Comptes Expo, Apple, Google | L'application se lance en build de développement |
| [Notifications push](#notifications-push) | Notifications sur téléphone | `PUSH_ENABLED` | Notifications dans l'application et par e-mail seulement |
| [6. Application de bureau](#6-application-de-bureau-windows-macos-linux) | Paquets signés Windows et macOS | `SYSMASTER_WEB_URL`, `SYSMASTER_AUTH_URL`, certificats Apple et Windows | L'application se lance en local, non signée |
| [7. Labs sur machine réelle](#7-labs-sur-machine-réelle) | Labs où l'apprenant travaille sur un vrai Linux isolé, en plus des labs simulés | Valeurs Helm `labs.real`, runtime gVisor ou Kata sur les nœuds | Seuls les labs simulés sont proposés ; les labs « machine réelle » sont masqués |
| [9. Sauvegardes et test de charge](#9-sauvegardes-et-test-de-charge) | Sauvegarde chiffrée chaque nuit hors du cluster, test de restauration chaque semaine, mesure de charge sur le test | Valeurs Helm `backup.*`, secret `sysmaster-backup-rclone`, `RESTORE_TEST_DATABASE_URL`, `LOAD_TEST_TOKEN` (facultatif) | Seules les sauvegardes de l'hébergeur protègent la base |

Après chaque modification de `.env` : `docker compose up -d --force-recreate api web` (option A), ou relancer `pnpm dev` (option B). Aucune reconstruction n'est nécessaire, les coordonnées de l'éditeur comprises : le site les lit à chaque requête.

### 1. Stripe (paiement)

**À créer** : un compte Stripe. Commencez en **mode test** (clés `sk_test_…`, cartes de test, aucun vrai débit) ; on passe en mode réel à la fin en remplaçant les mêmes variables.

1. **Clé** : *Développeurs → Clés API*. Une clé restreinte suffit, avec l'écriture sur Customers, Checkout Sessions, Customer portal, Subscriptions et Refunds. Elle va dans `STRIPE_SECRET_KEY`.
2. **Abonnements** : créez un produit « Premium » et un produit « Pro », chacun avec un prix mensuel récurrent **de même montant** que la page `/tarifs` (9,99 € et 19,99 € TTC). Copiez les identifiants `price_…` dans `STRIPE_PRICES=premium:price_…,pro:price_…`.
3. **Portail client** : *Paramètres → Billing → Portail client* : autorisez le changement de carte, la résiliation et le passage d'une offre à l'autre.
4. **Webhook** : en local, installez la [CLI Stripe](https://docs.stripe.com/stripe-cli), puis `stripe login` et `stripe listen --forward-to localhost:4000/api/v1/billing/webhook`. Elle affiche un secret `whsec_…` : mettez-le dans `STRIPE_WEBHOOK_SECRET` et laissez la commande tourner pendant les essais. En production, déclarez plutôt le point d'accès dans le tableau de bord, avec la liste d'événements du [guide administrateur](docs/08-guide-administrateur.md#paiement-stripe).
5. **Examens** : aucun prix à créer, SysMaster calcule le montant à partir du prix de la certification.
6. **Sièges** : aucun prix à créer non plus. Fixez le prix d'un siège pour 12 mois sur `/admin/organisations` (connecté en `admin@sysmaster.local`), pour chaque type de structure. Laissé vide, un type reste sur devis.
7. **TVA** (facultatif) : activez Stripe Tax, puis `STRIPE_AUTOMATIC_TAX=true`.
8. **Essai gratuit** (facultatif) : 7 jours par défaut au premier abonnement Premium ou Pro. `TRIAL_DAYS=14` pour l'allonger (30 au plus), `TRIAL_DAYS=0` pour ne pas en proposer. Rien à créer chez Stripe : la durée est envoyée à chaque paiement.
9. **Plafonds des offres** : réglés sur `/admin/offres` (questions à l'IA par jour, diagnostics par l'IA et heures de labs par mois, catégories de labs). Ils ne s'appliquent qu'une fois le paiement ouvert, pour ne pas restreindre l'offre gratuite avant qu'on puisse en sortir. Valeurs de départ : gratuite 10 questions/jour, 3 diagnostics et 2 h de labs Linux par mois ; Premium 100, 30 et 20 h (Linux, Docker, réseau) ; Pro sans plafond (500 questions/jour par usage raisonnable), 60 h, tous les labs.
10. **Affiliation** (Stripe Connect) : chaque membre peut rejoindre le programme sur `/affiliation` et partager son lien `/invitation/<code>` ; il touche 20 % des paiements d'abonnement (hors taxes) de ses filleuls pendant 12 mois, versables 30 jours après chaque paiement, à partir de 50 € de solde. Pour verser :
    1. Dans Stripe, *Connect → Démarrer* : choisissez le modèle **plateforme**, comptes **Express**, et remplissez le profil de la plateforme (Stripe le demande avant tout compte connecté).
    2. Ajoutez à la clé restreinte l'écriture sur **Connect (Accounts, Account Links, Login Links)** et **Transfers** (versements aux affiliés et aux vendeurs).
    3. Les versements partent du **solde Stripe de la plateforme** : il doit couvrir les commissions à verser (en mode test, ajoutez des fonds de test avec la carte `4000 0000 0000 0077`).
    4. Réglages facultatifs, valeurs par défaut entre parenthèses : `AFFILIATE_COMMISSION_PCT` (20, de 0 à 50, modifiable ensuite affilié par affilié sur `/admin/affiliation`), `AFFILIATE_MONTHS` (12), `AFFILIATE_HOLD_DAYS` (30, délai avant qu'une commission soit versable), `AFFILIATE_MIN_PAYOUT_CENTS` (5000), `AFFILIATE_CLAIM_DAYS` (30, jours après la création du compte pour accepter une invitation).

    Sans clés Stripe, on peut adhérer et partager son lien ; aucune commission ne naît (pas de paiement) et le bouton des coordonnées de versement reste fermé.
11. **Marketplace** (même compte Stripe Connect que l'affiliation, rien de plus à créer) : un auteur met en vente sur `/vendre` un cours, un lab ou un quiz (pack d'exercices) qu'il a écrit et fait relire, un administrateur valide sur `/admin/marketplace`, et l'acheteur paie sur la page du contenu. Le vendeur touche 70 % du hors taxes, versable 30 jours après la vente, à partir de 20 €. Réglages facultatifs : `MARKETPLACE_SELLER_SHARE_PCT` (70, modifiable ensuite vendeur par vendeur), `MARKETPLACE_HOLD_DAYS` (30), `MARKETPLACE_MIN_PAYOUT_CENTS` (2000).

    **Obligation légale à connaître avant d'ouvrir la vente** : une plateforme qui permet à des tiers de vendre doit déclarer chaque année (avant le 31 janvier) l'identité de ses vendeurs et leurs ventes à l'administration fiscale (directive européenne DAC7). `/admin/marketplace` prépare le rapport ; le dépôt se fait sur impots.gouv.fr. Faites-le valider par votre expert-comptable, ainsi que les conditions de vente affichées sur `/vendre`.

**Vérifier en local** : connecté en `alice@sysmaster.local`, `/tarifs` → Premium → payez avec la carte `4242 4242 4242 4242` (date future, n'importe quel code). Au retour, `/abonnement` affiche Premium, et le terminal de `stripe listen` montre les événements reçus avec la réponse `200`. Faites de même pour un examen (`/certifications`) et pour l'achat de sièges (`/organisation/acheter`). Pour l'essai gratuit, prenez un compte qui ne s'est jamais abonné : `/abonnement` affiche « Essai gratuit jusqu'au … » et Stripe ne débite rien avant cette date. Pour l'affiliation : avec `alice`, rejoignez le programme sur `/affiliation` et copiez le lien ; ouvrez-le dans une fenêtre privée, créez un nouveau compte, acceptez l'invitation et abonnez-vous ; `/affiliation` d'`alice` montre alors un filleul et une commission « En attente ». Pour tester un versement sans attendre 30 jours, mettez `AFFILIATE_HOLD_DAYS=0` et `AFFILIATE_MIN_PAYOUT_CENTS=100`, complétez les coordonnées de test chez Stripe depuis « Renseigner mes coordonnées », puis « Verser » sur `/admin/affiliation` (connecté en `admin`). Pour la marketplace : le cours de démonstration « Scripts Bash pour la production » (de `mentor`) est en vente à 19 € ; avec `alice`, ouvrez-le depuis `/marketplace`, la première leçon est libre, les suivantes s'ouvrent après le paiement. `/vendre` (connecté en `mentor`) montre la vente et la part du vendeur, `/admin/marketplace` le rapport annuel. Pour les plafonds, connecté avec un compte gratuit, ouvrez un lab Docker : il est refusé avec un lien vers les offres, et `/abonnement` montre la consommation du mois.

### 2. SMTP (e-mails)

**Pour essayer sans prestataire** : `docker compose up -d mailpit`, puis dans `.env` `SMTP_URL=smtp://localhost:1025` (ou `smtp://mailpit:1025` si l'API tourne aussi dans Docker), `MAIL_FROM=SysMaster <notifications@sysmaster.local>` et `MAIL_LINK_SECRET=` suivi du résultat de `openssl rand -hex 32`. Les e-mails s'affichent sur http://localhost:8025, sans rien envoyer à l'extérieur.

**Pour de vrais envois** : un prestataire SMTP, de préférence hébergé dans l'Union européenne (Brevo, Mailjet, Scaleway TEM…), déclaré comme sous-traitant dans le registre RGPD.

1. Authentifiez votre domaine d'envoi chez le prestataire (enregistrements SPF, DKIM puis DMARC), sinon les e-mails arriveront en indésirables.
2. `SMTP_URL=smtps://utilisateur:mot-de-passe@smtp.exemple.com:465` (identifiants fournis par le prestataire).
3. `MAIL_FROM=SysMaster <notifications@votre-domaine.fr>`, une adresse du domaine authentifié.
4. `MAIL_LINK_SECRET` : `openssl rand -hex 32`. Il signe les liens de désabonnement ; le changer invalide ceux déjà envoyés.

Les trois vont ensemble : en production, l'API refuse de démarrer s'il en manque un.

**Vérifier en local** : connecté en `alice@sysmaster.local`, obtenez une notification (une réponse à l'un de vos sujets sur `/communaute`, par exemple, écrite depuis un autre compte). L'e-mail arrive dans les 30 secondes, avec un lien de désabonnement qui fonctionne.

### 3. Contact commercial

`SALES_CONTACT=commercial@votre-domaine.fr` : une adresse e-mail, affichée sur `/tarifs`, sur `/organisation/acheter` et sur la page d'une organisation, pour les devis, les commandes de plus de 50 sièges et les bons de commande.

**Vérifier** : `/tarifs`, carte « Licences » : l'adresse apparaît en lien `mailto:`.

### 4. Éditeur et contact RGPD

- `LEGAL_NAME` : raison sociale, forme juridique et adresse du siège, par exemple `SysMaster SAS, 1 rue Exemple, 75001 Paris`.
- `PRIVACY_CONTACT` : l'adresse qui reçoit les demandes sur les données personnelles (celle du délégué à la protection des données s'il y en a un).

Avec des espaces, entourez la valeur de guillemets dans `.env` : `LEGAL_NAME="SysMaster SAS, 1 rue Exemple, 75001 Paris"`.

**Vérifier** : `/confidentialite`, carte « Responsable du traitement », et la ligne « Opposition, limitation, questions » de la section « Vos droits ».

### 5. Comptes Apple et Google (application mobile)

L'application se teste dès maintenant sans aucun compte : `pnpm --filter @sysmaster/mobile exec expo run:android` sur un émulateur ou un téléphone branché (voir le [guide administrateur](docs/08-guide-administrateur.md#application-mobile)). Les comptes ne servent qu'à **produire les binaires signés et les publier**.

1. **Expo** (gratuit) : un compte sur [expo.dev](https://expo.dev), qui construit les binaires (EAS Build). `npm i -g eas-cli`, `eas login`, puis `cd apps/mobile && eas init` relie le projet au compte (il ajoute l'identifiant du projet dans `app.json`).
2. **Apple Developer Program** (99 $ par an, au nom de la structure : il faut un numéro D-U-N-S) : nécessaire pour iOS et iPadOS. Créez l'app dans App Store Connect avec l'identifiant `ai.sysmaster.app`.
3. **Google Play Console** (25 $, une fois) : nécessaire pour Android. Créez l'app avec le nom de paquet `ai.sysmaster.app`.
4. **Adresses de production** : figées dans l'application au moment du build. Ajoutez-les dans `apps/mobile/eas.json`, au profil `production` : `"env": { "EXPO_PUBLIC_API_URL": "https://api.votre-domaine.fr/api/v1", "EXPO_PUBLIC_OIDC_ISSUER": "https://auth.votre-domaine.fr/realms/sysmaster", "EXPO_PUBLIC_WEB_URL": "https://votre-domaine.fr" }`, en HTTPS obligatoirement.
5. **Construire et publier** : `eas build --profile preview --platform android` donne un APK à installer pour essayer ; `eas build --profile production --platform all` puis `eas submit --platform all` envoie aux stores, qui relisent l'application avant publication. EAS demande les identifiants Apple et Google à la première fois et garde les certificats de signature.
6. **Fiches des stores** : description, captures d'écran, et le lien vers la politique de confidentialité (`https://votre-domaine.fr/confidentialite`). Pour les questionnaires de confidentialité (« App Privacy » chez Apple, « Sécurité des données » chez Google) : e-mail, nom et contenus envoyés par l'utilisateur sont collectés pour le fonctionnement du service, aucun suivi publicitaire, aucune donnée vendue, et la suppression du compte se fait depuis le site.

### Notifications push

Elles demandent l'application publiée (point 5 ci-dessus), car un téléphone ne reçoit de jeton qu'avec un projet Expo. Ensuite : ajoutez chez Expo la clé APNs d'Apple et le compte de service Firebase de Google (`eas credentials` guide pas à pas), puis `PUSH_ENABLED=true` dans `.env`. Le détail est dans le [guide administrateur](docs/08-guide-administrateur.md#notifications-push).

**Vérifier** : dans l'application, onglet Compte, « Activer les notifications », puis faites-vous envoyer une notification (réponse à un de vos sujets depuis un autre compte). Elle arrive en moins de 15 secondes, avec son titre seulement ; la toucher ouvre la page.

### 6. Application de bureau (Windows, macOS, Linux)

L'application (`apps/desktop`, Tauri) ouvre le site dans une fenêtre et ajoute au diagnostic « Lire l'état de cette machine » : services en échec, erreurs des journaux, disques, mémoire et réseau, en lecture seule, après une confirmation du système, avec relecture dans la page avant tout envoi.

**Essayer en local, sans aucun compte** :

1. Installez Rust (`https://rustup.rs`) et, sous Linux seulement, les bibliothèques de la vue web : `sudo apt install libwebkit2gtk-4.1-dev libayatana-appindicator3-dev librsvg2-dev libxdo-dev libssl-dev`. Windows 10 et 11 ont déjà la vue web (WebView2) ; macOS aussi.
2. Lancez la plateforme (option A ou B ci-dessus), puis `pnpm --filter @sysmaster/desktop start`. La fenêtre s'ouvre sur `http://localhost:3000/diagnostic`.
3. Dans le diagnostic, « Lire l'état de cette machine » → confirmez → relisez chaque partie, décochez ce que vous ne voulez pas partager → « Ajouter au journal » → « Analyser ».
4. Tests de la lecture : `pnpm --filter @sysmaster/desktop check` (tests et clippy).

**Pour distribuer** :

1. **Adresses** : `SYSMASTER_WEB_URL=https://votre-domaine.fr` et `SYSMASTER_AUTH_URL=https://auth.votre-domaine.fr` au moment de la construction (en HTTPS). Elles sont figées dans le paquet ; la même variable au lancement les remplace, pratique pour essayer une autre instance. Seules ces deux adresses et le paiement Stripe s'ouvrent dans la fenêtre ; tout autre lien part dans le navigateur.
2. **Construire** : `pnpm --filter @sysmaster/desktop bundle` sur chaque système (macOS donne `.dmg`, Windows `.msi` et `-setup.exe`, Linux `.deb` et `.AppImage`). Plus simple : l'onglet **Actions → Bureau → Run workflow** de GitHub construit les trois et les dépose en artefacts (variables du dépôt `SYSMASTER_WEB_URL` et `SYSMASTER_AUTH_URL`).
3. **Signature macOS** (sinon macOS refuse d'ouvrir l'application téléchargée). Il faut l'Apple Developer Program, le même que pour le mobile (99 $ par an).
   1. Créez un certificat **Developer ID Application** : developer.apple.com → Certificates → « + ». Importez-le dans le Trousseau d'un Mac, puis exportez-le en `.p12` avec un mot de passe.
   2. Ajoutez dans les secrets GitHub (Settings → Secrets and variables → Actions → Secrets) :
      - `APPLE_CERTIFICATE` : le `.p12` en base64, obtenu avec `base64 -i certificat.p12 | pbcopy` ;
      - `APPLE_CERTIFICATE_PASSWORD` ;
      - `APPLE_SIGNING_IDENTITY` : le nom exact affiché par `security find-identity -v -p codesigning`, par exemple « Developer ID Application: Votre structure (ABCDE12345) ».
   3. **Notarisation** (indispensable : un paquet signé mais pas notarisé reste bloqué). Choisissez **une** des deux méthodes :
      - par identifiant Apple : `APPLE_ID`, `APPLE_PASSWORD` (un mot de passe d'application créé sur appleid.apple.com, pas le mot de passe du compte) et `APPLE_TEAM_ID` (10 caractères, visible dans « Membership ») ;
      - ou, conseillé pour une équipe, par clé API App Store Connect : Users and Access → Integrations → clé avec le rôle « Developer ». Renseignez `APPLE_API_ISSUER`, `APPLE_API_KEY` (identifiant de la clé) et `APPLE_API_PRIVATE_KEY` (le contenu du fichier `.p8`, collé tel quel).
4. **Signature Windows** (sinon SmartScreen avertit « éditeur inconnu »). Depuis 2023, les clés des certificats de signature de code doivent rester sur un matériel sécurisé : on signe donc depuis un service en ligne. Choisissez **une** des deux méthodes :
   - **Azure Trusted Signing** (conseillé, environ 10 $ par mois, identité vérifiée par Microsoft) :
     1. Dans le portail Azure, créez un compte « Trusted Signing » et faites valider l'identité de la structure.
     2. Créez un profil de certificat « Public Trust ».
     3. Créez un enregistrement d'application (App registration) avec un secret client, puis donnez-lui le rôle « Trusted Signing Certificate Profile Signer » sur le compte.
     4. Secrets GitHub : `AZURE_CLIENT_ID`, `AZURE_CLIENT_SECRET`, `AZURE_TENANT_ID`.
     5. Variables du dépôt (onglet Variables) :
        - `TRUSTED_SIGNING_ENDPOINT`, le point d'accès de la région, par exemple `https://weu.codesigning.azure.net` ;
        - `TRUSTED_SIGNING_ACCOUNT` ;
        - `TRUSTED_SIGNING_PROFILE`.
   - **Certificat exportable en `.pfx`** (ancien certificat OV, ou fourni par une autorité qui le permet encore) : `WINDOWS_CERTIFICATE` (le `.pfx` en base64 : `base64 -w0 certificat.pfx`) et `WINDOWS_CERTIFICATE_PASSWORD`. Le workflow l'importe le temps de la construction, signe avec horodatage (la signature reste valide après l'expiration du certificat), puis le retire.

   Le workflow refuse une configuration à moitié faite en nommant le secret qui manque, plutôt que de livrer un paquet mal signé. Il vérifie ensuite chaque paquet comme le fera la machine de l'utilisateur : `codesign` et `spctl` sous macOS, signature Authenticode sous Windows. Cochez **« Exiger des paquets signés »** au lancement du workflow pour une version publique : il échoue alors si un paquet macOS ou Windows n'est pas signé. Le résumé du workflow indique, pour chaque système, ce qui a été signé.
5. **Icône** : remplacez `apps/desktop/icon-source.png` (1024 × 1024) par le logo définitif, puis `pnpm --filter @sysmaster/desktop icons`.
6. **Mises à jour automatiques** (facultatif, gratuit) : au lancement, l'application regarde si une version plus récente est publiée et propose « Installer et redémarrer ». Chaque paquet de mise à jour est signé par une clé à vous, distincte des certificats Apple et Windows : l'application refuse un paquet dont la signature ne correspond pas, même servi par un faux serveur.
   1. Créez la clé une fois, sur votre machine : `pnpm --filter @sysmaster/desktop exec tauri signer generate -w ~/.tauri/sysmaster.key` (choisissez un mot de passe). **Gardez la clé privée et son mot de passe en lieu sûr, hors du dépôt** : sans eux, les applications installées ne pourront plus jamais être mises à jour ; il faudrait les réinstaller à la main.
   2. Secrets GitHub : `TAURI_SIGNING_PRIVATE_KEY` (contenu du fichier `sysmaster.key`) et `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`.
   3. Variables du dépôt : `SYSMASTER_UPDATE_PUBKEY` (contenu de `sysmaster.key.pub`, une ligne) et `SYSMASTER_UPDATE_URL` = `https://github.com/Kadtaf/sysmaster/releases/latest/download/latest.json`.
   4. **Publier une version** : *Actions → Bureau → Run workflow*, avec une **version** plus grande que la précédente (ex. `0.2.0`) et la case **« publier »**. Le workflow construit, signe, puis crée la release GitHub `bureau-v0.2.0` avec les paquets d'installation et le fichier `latest.json`. Les applications installées la proposent à leur lancement suivant.

   Sans ces réglages, l'application ne cherche aucune mise à jour (le module n'est pas chargé). Seules les applications construites **après** l'ajout des réglages savent se mettre à jour : distribuez cette version-là en premier. Couverture : Windows (installateur `.exe`), macOS sur Mac Apple Silicon, Linux en AppImage ; le paquet `.deb` se met à jour comme les autres paquets du système. La release la plus récente du dépôt doit rester une release du bureau (« latest ») : si vous publiez d'autres releases, hébergez `latest.json` ailleurs et changez `SYSMASTER_UPDATE_URL`.

**Vérifier** : installez le paquet sur une machine qui n'a jamais vu SysMaster ; elle s'ouvre sans avertissement (si signée), la connexion fonctionne, et la lecture de la machine demande confirmation avant de lire.

### 7. Labs sur machine réelle

Les labs simulés (une machine décrite en JSON, commandes interprétées) fonctionnent partout et restent la base. Les labs « machine réelle » donnent en plus un vrai Linux : l'apprenant y est root, ses commandes s'exécutent vraiment, et les vérifications tournent dans la machine. C'est pourquoi ils ne s'ouvrent que sur un cluster Kubernetes prêt à les isoler. Sans ce réglage, ils sont masqués du catalogue et rien d'autre ne change.

**Ce qu'il faut** (hébergement uniquement, aucun compte tiers) :

1. **Un runtime isolant sur les nœuds** : [gVisor](https://gvisor.dev/docs/user_guide/containerd/quick_start/) (handler `runsc`) ou Kata Containers, puis une `RuntimeClass` qui le désigne. Exemple pour gVisor : `kubectl apply -f -` avec `apiVersion: node.k8s.io/v1`, `kind: RuntimeClass`, `metadata.name: gvisor`, `handler: runsc`. Sans runtime isolant, ne l'activez pas : un conteneur ordinaire partage le noyau de l'hôte.
2. **Un plugin réseau qui applique les NetworkPolicy** (Calico, Cilium…) : le chart coupe tout trafic des machines, Internet compris.
3. **L'image** `sysmaster-lab-linux`, construite et publiée par la CD avec les autres (`infra/docker/lab-linux.Dockerfile`).
4. **Les valeurs Helm** : `--set labs.real.enabled=true` (et `labs.real.runtimeClass=kata` si vous avez choisi Kata). `labs.real.maxMachines` (20 par défaut) borne les machines simultanées ; au-delà, l'apprenant lit « toutes les machines de lab sont occupées ».

Le chart crée alors le namespace `sysmaster-labs` (Pod Security « baseline »), la NetworkPolicy qui coupe tout, un quota, et un compte de service pour l'API limité à créer, lire et supprimer des pods dans ce namespace. Le détail, et ce que chaque couche protège, est dans le [guide administrateur](docs/08-guide-administrateur.md#labs-sur-machine-réelle).

**Vérifier** : connectez-vous, ouvrez `/labs/linux-secret-lisible-machine-reelle`, démarrez. La machine est prête en quelques secondes ; `ls -l /srv/app/.env` montre le fichier lisible par tous. Corrigez (`chown root:appweb /srv/app/.env && chmod 640 /srv/app/.env`), puis « Vérifier » : le lab est réussi et la machine détruite (`kubectl -n sysmaster-labs get pods` ne la montre plus).

### 8. Mise en production

La production reçoit exactement les images déjà testées en environnement de test, sur votre validation. Rien à acheter : un cluster Kubernetes (comme pour le test), une base Postgres et un Keycloak **distincts de ceux du test**.

1. **Environnement GitHub « production »** (*Settings → Environments → New environment*) : ajoutez-vous dans **Required reviewers** et limitez *Deployment branches* à `main`.
2. **Dans cet environnement** : le secret `PRODUCTION_KUBECONFIG` (compte limité au namespace `sysmaster-production`) et les variables `PRODUCTION_HOST` (ex. `sysmaster.fr`) et `PRODUCTION_OIDC_ISSUER` (ex. `https://auth.sysmaster.fr/realms/sysmaster`).
3. **Dans le cluster** : le namespace `sysmaster-production` et son secret `sysmaster-secrets`, avec des valeurs neuves (jamais celles du test), la clé Anthropic et `CERT_SIGNING_KEY`. Commandes dans le [guide administrateur](docs/08-guide-administrateur.md#mise-en-production).
4. **Mettre en production** : *Actions → Mise en production → Run workflow*, avec l'étiquette `sha-…` affichée dans le résumé de la CD. Le workflow vérifie que cette version est dans `main` et a passé le test, attend votre validation, déploie pod par pod, puis lance le test de fumée ; en cas d'échec il revient seul à la version précédente.

**Revenir en arrière** : relancez le même workflow avec l'étiquette précédente.

### 9. Sauvegardes et test de charge

À faire avant d'ouvrir au public. Le détail, et quoi faire le jour d'une panne, est dans [09 — Charge, sauvegardes et reprise](docs/09-plan-reprise-activite.md).

1. **Un stockage pour les sauvegardes**, compatible S3, **chez un autre fournisseur ou dans un autre compte** que la production (quelques euros par mois), avec le verrouillage d'objets activé si le fournisseur le propose. Créez un compartiment et une clé d'accès limitée à ce compartiment.
2. **Un mot de passe de chiffrement** : `openssl rand -base64 32`, puis `rclone obscure '<mot de passe>'` pour la forme attendue par rclone. Gardez le mot de passe en clair dans le coffre de l'équipe : sans lui, aucune sauvegarde ne se relit.
3. **Le secret** `sysmaster-backup-rclone` dans le namespace de production, avec les variables `RCLONE_CONFIG_DEPOT_*` (stockage) et `RCLONE_CONFIG_SAUVEGARDES_*` (chiffrement) dont l'exemple est dans `infra/helm/sysmaster/values.yaml`, section `backup`.
4. **Les valeurs Helm** : `--set backup.enabled=true`. Ajoutez la base Keycloak dans `backup.databases` (clé `KEYCLOAK_DATABASE_URL` dans `sysmaster-secrets`) si l'hébergeur ne la sauvegarde pas déjà.
5. **Le test de restauration** : une base vide et jetable, sur un autre serveur si possible, dont l'URL va dans `RESTORE_TEST_DATABASE_URL` (secret `sysmaster-secrets`), puis `--set backup.verify.enabled=true`.
6. **Vérifier** : lancez une sauvegarde à la main (`kubectl create job --from=cronjob/<release>-backup essai`), puis le test (`kubectl create job --from=cronjob/<release>-backup-verify essai-restauration`) ; ses journaux donnent le nombre de comptes restaurés et la durée.
7. **Test de charge** (sur l'environnement de test seulement) : *Actions → Test de charge → Run workflow*, profil `charge`. Facultatif : un compte de test dédié et son jeton dans le secret de dépôt `LOAD_TEST_TOKEN`, pour mesurer aussi la partie connectée.

### Autres réglages facultatifs

- **Assistant avec Claude** : `AI_LLM=claude`, `ANTHROPIC_API_KEY` (service payant, facturé à l'usage) et un vrai `AI_SERVICE_TOKEN` (`openssl rand -hex 32`), que le service IA exige alors. Sans eux, l'assistant donne des réponses factices, ce qui suffit pour tester l'interface.
- **Suppression automatique du compte Keycloak** à l'effacement d'un compte : `KEYCLOAK_ADMIN_CLIENT_ID` et `KEYCLOAK_ADMIN_CLIENT_SECRET` (voir le [guide administrateur, §8](docs/08-guide-administrateur.md#8-rgpd)).
- **Connexion Google, Microsoft ou GitHub** : voir [06 — Authentification](docs/06-authentification.md).
- **Connexion par le compte d'un établissement (SSO)** : rien à fournir pour toute la plateforme. Établissement par établissement, une fois son domaine vérifié, son fournisseur d'identité (Microsoft Entra ID, Google Workspace, SAML) se déclare dans Keycloak puis sur `/admin/organisations` : voir le [guide administrateur](docs/08-guide-administrateur.md#domaines-vérifiés-et-sso-par-organisation).
- **Production** : remplacez tous les secrets de développement (`NEXTAUTH_SECRET`, `AI_SERVICE_TOKEN`, mots de passe Keycloak et base…), voir [06, « Production : à changer impérativement »](docs/06-authentification.md#production--à-changer-impérativement).

## À essayer

1. **Diagnostic** : `/diagnostic`, cliquez « Utiliser l'exemple », analysez. Ajoutez ensuite `Event ID 41 Kernel-Power` dans le journal : l'alimentation remonte (d'environ 12 % à 25 %) sans dépasser la surchauffe, car « il chauffe » reste un indice fort. Retirez « et il chauffe » de la description : l'alimentation passe alors en tête. L'explication de chaque cause dit pourquoi.
2. **Commande critique** : `/commandes/linux-rm-rf`. La commande reste masquée tant que les risques ne sont pas dépliés, et il n'y a pas de bouton copier.
3. **Fiche complète** : `/commandes/linux-systemctl` (paramètres, cas réel, erreurs fréquentes, alternatives, sources).
4. **Académie et gamification** : connectez-vous (`alice@sysmaster.local`), validez « systemctl : démarrer, arrêter, activer », puis ouvrez `/tableau-de-bord` : XP, badge « Premier pas », compétence en progression. `/classement` montre les noms abrégés et permet de s'en retirer.
5. **Rédaction** : connectez-vous en `mentor@sysmaster.local` (auteur et relecteur), ouvrez **Rédaction**, créez une fiche et soumettez-la : la liste de ce qui manque s'affiche. Une fois la fiche complète, un autre compte relecteur (`admin@sysmaster.local`) l'approuve et elle est publiée.
6. **Fiches en anglais** : choisissez English dans l'en-tête, puis ouvrez `/commandes/linux-systemctl` : la fiche est en anglais, avec un avertissement qui dit que la traduction n'a pas encore été relue. Cherchez « memory usage » : `docker-stats` sort. Les traductions sont dans `db/content/en` ; après modification, `node infra/scripts/build-translation-seed.mjs` régénère le seed 019. Pour marquer une fiche relue par une personne du métier : `UPDATE kb.command_translations SET reviewed = true WHERE command_id = (SELECT id FROM kb.commands WHERE slug = 'linux-systemctl')` ; le seed ne l'écrase plus ensuite.
7. **Cours en anglais** : toujours en English, ouvrez `/parcours/administrateur-linux`, puis le cours « Linux: the command line, safely » et sa première leçon : titres, objectifs et contenu sont en anglais, les commandes sont celles du cours français. Les traductions sont dans `db/content/en/courses-*.mjs` (seed 020, même commande de génération). Pour marquer un cours relu : `UPDATE learning.course_translations SET reviewed = true WHERE course_id = (SELECT id FROM learning.courses WHERE slug = 'linux-ligne-de-commande')`.
8. **Diagnostic en anglais** : toujours en English, ouvrez `/diagnostic`, choisissez Windows et décrivez « My PC restarts on its own while gaming and gets very hot » : les symptômes sont reconnus, les causes, le raisonnement et le plan d’action sont en anglais, avec les mêmes probabilités qu’en français. Les traductions sont dans `db/content/en/diagnostic.mjs` (seed 021, même commande de génération). Après une modification d’une cause en français (atelier de rédaction), la cause est servie en français tant que sa traduction n’a pas été mise à jour.
9. **Assistant en anglais** : toujours en English, demandez à l’assistant « How do I find what is filling the disk on Linux? » : les fiches citées (`df`, `du`) sont dans leur version anglaise ; la réponse elle-même est rédigée en anglais par Claude une fois sa clé en place. Avec la recherche sémantique (`AI_EMBEDDER=fastembed`), l’index des fiches se resynchronise seul et ajoute les versions anglaises.

## Structure

```
apps/web        Next.js 15, React 19, Tailwind 4, shadcn/ui, Framer Motion
apps/api        NestJS 11, monolithe modulaire DDD/hexagonal, CQRS (@nestjs/cqrs), outbox
packages/contracts  Types et schémas zod partagés
apps/mobile     Application Android et iOS (Expo, React Native)
apps/desktop    Application de bureau Windows, macOS, Linux (Tauri) et lecture de l'état de la machine
services/ai     Service IA FastAPI (assistant, RAG, agents)
db/             Migrations SQL et données de démo
infra/          Dockerfiles, script de migration
```

## Comptes de démonstration

`admin@sysmaster.local`, `alice@sysmaster.local` et `mentor@sysmaster.local`, mot de passe `Demo-SysMaster-2026!` (développement uniquement). Détails, fournisseurs sociaux, 2FA et passkeys : [docs/06-authentification.md](docs/06-authentification.md).

Les tests de l'authentification avec un vrai Keycloak s'exécutent si `KEYCLOAK_E2E_URL` est défini (`KEYCLOAK_E2E_URL=http://localhost:8080 pnpm test`).
