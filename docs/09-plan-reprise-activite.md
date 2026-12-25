# 09 — Charge, sauvegardes et plan de reprise d'activité

Ce document dit **ce qui doit survivre** à une panne, **combien de données et de temps** on accepte de perdre, **comment on le vérifie**, et **quoi faire, dans quel ordre**, le jour où ça arrive. Comme partout dans SysMaster, chaque opération donne pourquoi, quand, les risques et une alternative.

Une sauvegarde qui n'a jamais été restaurée, et un plan qui n'a jamais été joué, ne valent rien : les §4 et §6 sont aussi importants que le reste.

## 1. Ce qui doit survivre

| Élément | Contenu | Où il vit | Comment on le retrouve | Si on le perd |
|---|---|---|---|---|
| **Base de l'application** (Postgres) | comptes, progression, examens et certificats, paiements, contenus relus, journal d'audit | Postgres géré ou chart dédié | sauvegarde quotidienne (§3) + restauration à un instant donné de l'hébergeur | **critique** : tout le service |
| **Base Keycloak** | comptes de connexion, 2FA, passkeys, fournisseurs d'identité des établissements | Postgres (base à part) | même sauvegarde, si `backup.databases` la liste ; sinon celle de l'hébergeur | **critique** : plus personne ne se connecte |
| **Secrets** | `sysmaster-secrets`, `sysmaster-backup-rclone`, clés Stripe, SMTP, Anthropic | Kubernetes + coffre de l'équipe | copie dans un coffre hors du cluster (gestionnaire de mots de passe d'équipe) | élevé : refaire chaque compte externe |
| **Clé de signature des certificats** (`CERT_SIGNING_KEY`) | signe les certificats d'examen | secret + coffre | copie hors ligne | élevé : les certificats déjà délivrés restent vérifiables (clés publiques conservées dans `assessment.signing_keys`, donc dans les sauvegardes de la base) ; en cas de perte ou de fuite, générez une nouvelle clé : elle est enregistrée au redémarrage et les anciens certificats restent vérifiables. Après une fuite, révoquez les certificats suspects émis depuis la date de la fuite |
| **Mot de passe de chiffrement des sauvegardes** (rclone crypt) | déchiffre les archives | coffre, **pas seulement le cluster** | copie hors ligne | **critique** : toutes les sauvegardes deviennent illisibles |
| **Index de recherche** (Qdrant) | documentation officielle et fiches, encodées | Qdrant | se **reconstruit** depuis les sources (`python -m app.rag.ingest`, synchronisation horaire des fiches) | faible : assistant moins précis pendant la reconstruction |
| **Code, images, chart** | tout le reste | GitHub, ghcr.io | `git` et les images `sha-…` déjà publiées | faible |

## 2. Objectifs

| Objectif | Valeur | Tenu par |
|---|---|---|
| Perte de données maximale (RPO) | **24 h** avec la seule sauvegarde du chart ; **5 min** avec la restauration à un instant donné (PITR) d'un Postgres géré, recommandée en production | §3 |
| Durée maximale d'interruption (RTO) | **4 h** pour une base perdue ; **1 journée** pour un cluster perdu | §5, exercices du §6 |
| Temps de réponse | 95 % des appels de l'API en moins de **500 ms**, 99 % en moins de **1,5 s** ; pages du site : 95 % en moins de **1,5 s** | test de charge (§2.1) |
| Erreurs | moins de **1 %** sous la charge visée | test de charge |

### 2.1 Test de charge

**Pourquoi** : savoir avant l'ouverture combien de visiteurs simultanés tient la configuration actuelle, et où elle casse en premier (base, API, site, IA).

**Comment** : le scénario `infra/load/visite.js` (k6) reproduit un apprenant : accueil, recherche et lecture de fiches, parcours, cours, et avec un jeton de test, tableau de bord et leçons. Trois profils :

| Profil | Forme | Usage |
|---|---|---|
| `fumee` | 1 visiteur, 30 s | vérifier le script après une modification |
| `charge` | montée à `VISITEURS` (200 par défaut) en 3 min, palier de 10 min | la mesure de référence |
| `pic` | montée brutale au double, 3 min | voir si le service se rétablit seul |

- **Depuis GitHub** : *Actions → Test de charge → Run workflow*. Il vise **uniquement** l'environnement de test (`STAGING_HOST`) ; le résumé est déposé en artefact. Secret facultatif `LOAD_TEST_TOKEN` : jeton d'un compte de test, pour la partie connectée.
- **En local** : `k6 run -e BASE_URL=http://localhost:3000 -e PROFIL=charge infra/load/visite.js` (`PAGES=0` pour l'API seule, `API_URL` si elle n'est pas sous `/api`). Exportez `K6_NO_USAGE_REPORT=true` : k6 envoie sinon des statistiques d'usage anonymes à Grafana.

**Quand** : avant l'ouverture, puis avant chaque campagne qui doit amener du monde (rentrée, partenariat), et après un changement d'infrastructure (taille des nœuds, base).

**Risques** : la limite de débit par adresse (`RATE_LIMIT_PER_MINUTE`, 600 par minute) s'applique au test, qui part d'une seule adresse. Montez-la sur l'environnement de test le temps de la mesure (`api.extraEnv.RATE_LIMIT_PER_MINUTE`), sinon les réponses 429 (comptées à part, taux `limite_debit`) faussent le résultat. Ne visez jamais la production sans prévenir : c'est un vrai pic, et il remplit les journaux et les métriques.

**Lire le résultat** : seuils verts = objectif tenu. Sinon, regardez en même temps le tableau de bord Prometheus : processeur des pods de l'API, connexions et requêtes lentes Postgres (`pg_stat_statements`), puis montez `api.replicas` ou la taille de la base, et remesurez. Notez chaque mesure dans le registre du §6.

**Mesure de départ** (21 décembre 2026, poste de développement, API seule, une base locale, limite de débit coupée) : 150 visiteurs pendant 60 s, 3 735 appels, 0 erreur, p95 = 8 ms, p99 = 235 ms. Ce n'est qu'un point de départ : la vraie référence se mesure sur l'environnement de test, avec le site et le réseau.

**Alternatives** : Grafana Cloud k6 lance la même mesure depuis plusieurs régions (payant) ; `autocannon` ou `hey` suffisent pour marteler une seule adresse.

## 3. Sauvegardes

**Pourquoi** : l'hébergeur protège contre la panne de son matériel, pas contre une erreur humaine, un bug qui efface, un compte compromis ou un rançongiciel. Il faut une copie **hors du cluster**, **chiffrée**, que l'application ne peut pas effacer.

**Comment** (chart Helm, `backup.*`, désactivé par défaut) :

1. Un stockage hors du cluster, compatible S3 de préférence, **chez un autre fournisseur ou dans un autre compte** que la production, avec le verrouillage d'objets (« object lock », mode conformité, 35 jours) si possible.
2. Un secret `sysmaster-backup-rclone` avec la configuration rclone en variables : un remote `depot` (le stockage) et un remote `sauvegardes` de type `crypt` par-dessus, qui chiffre noms et contenus. Exemple dans `values.yaml`. Gardez le mot de passe du remote `crypt` dans le coffre de l'équipe : sans lui, aucune archive ne se relit.
3. `--set backup.enabled=true` (et `backup.remote`, `backup.databases` si besoin). Chaque nuit à 2 h 15 (heure de Paris), le job :
   - fait un `pg_dump` (format personnalisé, compressé) de chaque base listée ;
   - relit chaque archive (`pg_restore --list`) et refuse une archive sans table ;
   - envoie le dossier daté, avec ses sommes SHA-256, et vérifie l'envoi (`rclone check`) ;
   - supprime ce qui dépasse `backup.retentionDays` (35 jours).
4. Avec `monitoring.prometheusRule.enabled`, deux alertes : un job de sauvegarde ou de vérification en échec, et plus de 26 h sans sauvegarde réussie.

**Lancer une sauvegarde à la main** (avant une migration risquée, par exemple) :

```bash
kubectl -n sysmaster-production create job --from=cronjob/sysmaster-backup sauvegarde-manuelle-$(date +%s)
kubectl -n sysmaster-production logs -f job/sauvegarde-manuelle-… --all-containers
```

**Quand** : toutes les nuits, et à la main avant toute opération lourde sur la base.

**Risques** : `pg_dump` doit être de la même version majeure que le serveur, ou plus récent (`backup.postgresImage`). Le dump lit toute la base : sur une très grosse base, décalez l'horaire hors des heures chargées. Un stockage dans le même compte que la production tombe avec lui si ce compte est compromis.

**Alternatives** : la restauration à un instant donné (PITR) d'un Postgres géré, à garder **en plus** (RPO de quelques minutes, mais dans le même compte) ; pgBackRest ou WAL-G pour un Postgres auto-hébergé.

## 4. Test de restauration

**Pourquoi** : une sauvegarde peut « réussir » chaque nuit et être inutilisable (base oubliée, archive tronquée, clé perdue). On ne le sait qu'en restaurant.

**Comment** :

- **Automatique, chaque dimanche** (`backup.verify.enabled=true`) : le job télécharge la dernière sauvegarde, vérifie les sommes, la restaure dans une base **de test vide et jetable** (`RESTORE_TEST_DATABASE_URL` dans `sysmaster-secrets`, sur un autre serveur si possible), puis contrôle les migrations, les cours et fiches publiés, et le nombre de comptes (`backup.verify.minUsers`). Il affiche la durée de restauration, à comparer au RTO.
- **À la main** : `RESTORE_TEST_DATABASE_URL=postgres://…/sysmaster_restore sh infra/helm/sysmaster/files/backup-verify.sh <dossier>` après avoir récupéré un dossier avec `rclone copy sauvegardes:quotidiennes/<date> <dossier>`.

**Quand** : chaque semaine automatiquement ; à la main chaque trimestre, en suivant le scénario C du §5 de bout en bout.

**Risques** : le script vide la base de test avant de restaurer. Il refuse la base de l'application (`DATABASE_URL`), mais pas une autre base de production mal nommée : utilisez un serveur ou un compte dédié.

**Alternatives** : restaurer dans un environnement de test complet (chart déployé dessus) pour vérifier aussi que l'application démarre.

## 5. Scénarios de reprise

Pour chaque incident : **noter l'heure**, prévenir (§7), et ne rien effacer qui pourrait servir à comprendre (journaux, base abîmée).

### A. Une mise en production casse le service

*Actions → Mise en production → Run workflow* avec l'étiquette précédente (README, réglage 8). Le test de fumée le fait seul s'il échoue juste après le déploiement. Les migrations étant compatibles avec la version précédente (docs/08), le retour du code suffit.

### B. Données effacées ou abîmées par erreur (une table, un cours, des comptes)

1. Ne **pas** restaurer toute la base : on perdrait ce qui a été fait depuis.
2. Restaurer la sauvegarde (ou le PITR juste avant l'erreur) dans une base à part, comme au §4.
3. Copier seulement les lignes concernées (`\copy … TO` depuis la base restaurée, puis `\copy … FROM`, dans une transaction), après relecture par une deuxième personne.

### C. Base de l'application perdue

1. Mettre le site en maintenance : `kubectl scale deploy/sysmaster-api deploy/sysmaster-web --replicas=0`.
2. Nouvelle base : PITR de l'hébergeur au plus près de l'incident, sinon base vide puis `pg_restore --no-owner --dbname=<nouvelle URL> sysmaster.dump` à partir de la dernière archive.
3. Mettre la nouvelle `DATABASE_URL` dans `sysmaster-secrets`, puis relancer le déploiement (le job de migration applique ce qui manque).
4. Contrôler avec le §4 (comptes, cours, fiches), puis le test de fumée, puis rouvrir.
5. Paiements : les webhooks Stripe arrivés pendant la coupure sont rejoués par Stripe pendant 3 jours ; vérifiez dans le tableau de bord Stripe ceux qui ont échoué et renvoyez-les.

### D. Cluster perdu

1. Nouveau cluster (même chart), namespace, secrets depuis le coffre (§1).
2. Bases : intactes si elles sont gérées hors du cluster ; sinon scénario C.
3. `helm upgrade --install` avec l'étiquette `sha-…` de la dernière version en production (les images restent sur ghcr.io).
4. Qdrant : relancer l'ingestion (`python -m app.rag.ingest`) ; l'assistant fonctionne pendant ce temps, avec moins de sources.
5. DNS vers le nouveau point d'entrée ; cert-manager redemande les certificats TLS.

### E. Keycloak perdu

Base Keycloak restaurée (scénario C, avec l'archive `keycloak.dump`) : tout revient, 2FA et passkeys compris. Sans sauvegarde, réimporter le royaume (`infra/keycloak`) recrée les clients mais **pas les comptes** : chacun devrait recréer son mot de passe, et il faudrait délier `iam.users.idp_subject` (docs/08 §6).

### F. Secret ou compte compromis

Changer le secret à la source, puis dans `sysmaster-secrets`, puis redémarrer les pods. Ordre : accès au cluster et à GitHub, clé de sauvegarde et stockage, base, `NEXTAUTH_SECRET` (déconnecte tout le monde), Stripe et SMTP, Anthropic. Une clé de signature des certificats volée : nouvelle clé, publication de la nouvelle clé publique, et révocation des certificats signés après la date de fuite (docs/08).

### G. Rançongiciel ou effacement volontaire des sauvegardes

C'est pour ce cas que le stockage est chez un autre fournisseur, chiffré, avec le verrouillage d'objets : les archives verrouillées ne peuvent pas être effacées avant 35 jours, même avec les clés. Restaurer depuis une archive antérieure à l'intrusion, sur un cluster neuf (scénario D), après avoir changé tous les secrets (scénario F).

## 6. Exercices et registre

| Quand | Quoi |
|---|---|
| Chaque semaine (automatique) | test de restauration (§4) ; une alerte s'il échoue |
| Chaque trimestre | scénario C joué en entier sur l'environnement de test, chronométré ; test de charge `charge` |
| Chaque année | scénario D (cluster neuf), et relecture de ce document |

Tenez un registre (date, scénario, durée, ce qui a manqué, correction) : c'est lui qui montre que le RTO est tenu, et c'est la première pièce qu'un client entreprise ou un auditeur demandera.

## 7. Contacts et responsabilités

À compléter avant l'ouverture : qui décide de restaurer, qui a accès au coffre et au stockage des sauvegardes (au moins deux personnes), contacts de l'hébergeur et de Stripe, et qui prévient les utilisateurs (page d'état, e-mail). En cas de violation de données personnelles, la CNIL doit être notifiée dans les **72 heures** (docs/08 §8).
