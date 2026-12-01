// Fiches commandes, septième lot : Kubernetes, PostgreSQL, Docker, Linux et Windows.
// Mêmes exigences P-1 que les lots précédents (vérifiées par apps/api/test/contenu.spec.ts).
const man = (page, section = 1) => ({
  title: `${page}(${section})`,
  url: `https://man7.org/linux/man-pages/man${section}/${page}.${section}.html`,
  publisher: 'man7.org',
});
const k8s = (cmd) => ({
  title: `kubectl ${cmd} (documentation Kubernetes)`,
  url: `https://kubernetes.io/docs/reference/kubectl/generated/kubectl_${cmd}/`,
  publisher: 'Kubernetes',
});
const pgDoc = (page, title) => ({
  title: `${title} (documentation PostgreSQL)`,
  url: `https://www.postgresql.org/docs/current/${page}.html`,
  publisher: 'PostgreSQL',
});
const dockerDoc = (path, title) => ({
  title: `${title} (documentation Docker)`,
  url: `https://docs.docker.com/reference/cli/docker/${path}/`,
  publisher: 'Docker',
});
const psDoc = (module, cmdlet) => ({
  title: `${cmdlet} (Microsoft Learn)`,
  url: `https://learn.microsoft.com/fr-fr/powershell/module/${module}/${cmdlet.toLowerCase()}`,
  publisher: 'Microsoft',
});

export default [
  // ---------- Kubernetes ----------
  {
    slug: 'kubernetes-kubectl-get', name: 'kubectl get', platform: 'kubernetes', shell: 'bash', difficulty: 'beginner', requiresAdmin: false,
    summary: 'Liste les ressources d’un cluster Kubernetes (pods, déploiements, services, nœuds) avec leur état.',
    history: 'kubectl est le client officiel de Kubernetes depuis sa première version (2014). get est la commande la plus utilisée au quotidien.',
    internals: 'kubectl lit le contexte courant dans ~/.kube/config (cluster, utilisateur, espace de noms), interroge l’API du cluster et met en forme la réponse. -o yaml ou -o json affiche l’objet complet tel que l’API le stocke.',
    syntax: 'kubectl get <type> [nom] [-n espace] [-o wide|yaml] [-l label=valeur]',
    why: 'Voir en une commande quels pods tournent, redémarrent en boucle ou sont bloqués, sur quel nœud, et depuis quand.',
    whenToUse: 'Au début de tout diagnostic Kubernetes. Pour la raison d’un état, kubectl describe ; pour les journaux, kubectl logs.',
    context: 'Un fichier kubeconfig valide et des droits RBAC de lecture sur l’espace de noms.',
    riskLevel: 'none',
    risks: [{ level: 'none', text: 'Lecture seule. Vérifier le contexte courant : on peut regarder la production en croyant être en préproduction.' }],
    bestPractices: [
      'Vérifier le cluster visé avec kubectl config current-context avant de commencer.',
      'Toujours préciser l’espace de noms (-n) ou utiliser -A pour tous.',
      'Lire les colonnes STATUS et RESTARTS : CrashLoopBackOff et un compteur qui monte sont des signaux.',
    ],
    commonErrors: [
      { error: 'No resources found in default namespace.', cause: 'Les ressources sont dans un autre espace de noms.', fix: 'Ajouter -n espace, ou -A pour chercher partout.' },
      { error: 'Error from server (Forbidden)', cause: 'Le compte n’a pas le droit de lister ce type de ressource dans cet espace (RBAC).', fix: 'Vérifier ses droits avec kubectl auth can-i list pods -n espace et demander l’accès si nécessaire.' },
    ],
    parameters: [
      { flag: '-n espace / -A', description: 'Espace de noms, ou tous.', riskLevel: 'none' },
      { flag: '-o wide', description: 'Ajoute le nœud et l’adresse IP des pods.', riskLevel: 'none' },
      { flag: '-o yaml', description: 'Affiche l’objet complet.', riskLevel: 'none' },
      { flag: '-l clé=valeur', description: 'Filtre par label.', riskLevel: 'none' },
      { flag: '-w', description: 'Suit les changements en direct.', riskLevel: 'none' },
    ],
    examples: [
      { title: 'Quels pods de l’application vont mal ?', code: 'kubectl config current-context\nkubectl get pods -n boutique -o wide', explanation: 'On confirme d’abord le cluster, puis on repère les pods qui ne sont pas Running ou dont le compteur RESTARTS augmente, avec le nœud qui les héberge.', isRealCase: true },
    ],
    alternatives: [
      { slug: 'kubernetes-kubectl-describe', note: 'Pour la raison d’un état anormal (événements).' },
      { slug: 'docker-ps', note: 'Équivalent pour des conteneurs Docker sans orchestrateur.' },
    ],
    sources: [k8s('get')],
  },

  {
    slug: 'kubernetes-kubectl-describe', name: 'kubectl describe', platform: 'kubernetes', shell: 'bash', difficulty: 'intermediate', requiresAdmin: false,
    summary: 'Affiche le détail lisible d’une ressource Kubernetes et, surtout, ses événements récents.',
    history: 'Présente depuis les premières versions de kubectl (2014).',
    internals: 'describe rassemble l’objet et les ressources liées (conteneurs, volumes, conditions) et y ajoute les événements que le cluster a enregistrés à son sujet : planification, téléchargement d’image, échec de sonde, arrêt pour manque de mémoire.',
    syntax: 'kubectl describe <type> <nom> [-n espace]',
    why: 'La colonne STATUS dit qu’un pod va mal ; la section Events dit pourquoi : image introuvable, mémoire insuffisante, sonde qui échoue, aucun nœud disponible.',
    whenToUse: 'Dès qu’un pod n’est pas Running ou redémarre. Pour la sortie de l’application elle-même, kubectl logs.',
    context: 'Droits RBAC de lecture sur la ressource et sur les événements de l’espace de noms.',
    riskLevel: 'none',
    risks: [{ level: 'none', text: 'Lecture seule.' }],
    bestPractices: [
      'Lire la section Events en bas de la sortie en premier.',
      'Regarder Last State et Reason des conteneurs : OOMKilled, Error, Completed.',
      'Les événements expirent (une heure par défaut) : décrire la ressource rapidement après l’incident.',
    ],
    commonErrors: [
      { error: 'Events: Failed to pull image … ErrImagePull / ImagePullBackOff', cause: 'Nom ou étiquette d’image erronés, registre injoignable ou identifiants de registre manquants.', fix: 'Vérifier le nom exact de l’image et le secret imagePullSecrets ; tester le téléchargement depuis un nœud.' },
      { error: 'Events: 0/3 nodes are available: insufficient memory', cause: 'Aucun nœud n’a assez de ressources pour satisfaire les requests du pod.', fix: 'Réduire les requests, libérer de la place ou ajouter des nœuds.' },
    ],
    parameters: [
      { flag: 'pod nom', description: 'Détail d’un pod : conteneurs, états, sondes, événements.', riskLevel: 'none' },
      { flag: 'deployment nom', description: 'Stratégie de déploiement, réplicas, conditions.', riskLevel: 'none' },
      { flag: 'node nom', description: 'Capacité, ressources allouées, conditions du nœud.', riskLevel: 'none' },
      { flag: '-n espace', description: 'Espace de noms.', riskLevel: 'none' },
    ],
    examples: [
      { title: 'Pourquoi ce pod redémarre-t-il en boucle ?', code: 'kubectl describe pod api-7d9f8c6b5-x2k4q -n boutique | sed -n \'/Last State/,/Ready/p;/Events/,$p\'', explanation: 'Last State indique la raison du dernier arrêt (OOMKilled, Error avec code de sortie) ; les événements montrent les sondes qui échouent ou les redémarrages successifs.', isRealCase: true },
    ],
    alternatives: [
      { slug: 'kubernetes-kubectl-logs', note: 'Pour ce que l’application a écrit avant de s’arrêter.' },
      { slug: 'docker-inspect', note: 'Équivalent pour un conteneur Docker isolé.' },
    ],
    sources: [k8s('describe')],
  },

  {
    slug: 'kubernetes-kubectl-logs', name: 'kubectl logs', platform: 'kubernetes', shell: 'bash', difficulty: 'beginner', requiresAdmin: false,
    summary: 'Affiche la sortie d’un conteneur d’un pod, en direct ou celle de l’exécution précédente.',
    history: 'Présente depuis les premières versions de kubectl (2014).',
    internals: 'Le kubelet du nœud lit les fichiers de journaux que le moteur de conteneurs écrit pour chaque conteneur, et les renvoie via l’API. Seules la dernière exécution et la précédente sont conservées sur le nœud ; une collecte centralisée est nécessaire pour l’historique.',
    syntax: 'kubectl logs <pod> [-c conteneur] [-n espace] [-f] [--previous] [--since=10m]',
    why: 'Lire l’erreur que l’application a écrite juste avant de planter, sans se connecter au nœud.',
    whenToUse: 'Après kubectl describe, pour la cause applicative d’un arrêt. Pour l’historique au-delà du dernier redémarrage, l’outil de centralisation des journaux.',
    context: 'Droit RBAC sur la sous-ressource pods/log.',
    riskLevel: 'low',
    risks: [
      { level: 'none', text: 'Lecture seule.' },
      { level: 'low', text: 'Les journaux applicatifs peuvent contenir des données personnelles ou des jetons : ne pas les partager sans relecture.' },
    ],
    bestPractices: [
      'Ajouter --previous quand le pod a redémarré : la cause est dans l’exécution précédente.',
      'Préciser -c quand le pod a plusieurs conteneurs.',
      'Limiter avec --since ou --tail sur un service bavard.',
      'Pour tous les pods d’un déploiement : -l app=nom --prefix.',
    ],
    commonErrors: [
      { error: 'a container name must be specified for pod …, choose one of: [app sidecar]', cause: 'Le pod contient plusieurs conteneurs.', fix: 'Ajouter -c app (ou --all-containers).' },
      { error: 'Le journal ne montre que le démarrage, pas l’erreur', cause: 'Le conteneur a redémarré : on lit la nouvelle exécution.', fix: 'Ajouter --previous.' },
    ],
    parameters: [
      { flag: '-f', description: 'Suit le journal en direct.', riskLevel: 'none' },
      { flag: '--previous', description: 'Journal de l’exécution précédente du conteneur.', riskLevel: 'none' },
      { flag: '-c conteneur', description: 'Conteneur visé dans le pod.', riskLevel: 'none' },
      { flag: '--since=10m / --tail=100', description: 'Limite dans le temps ou en nombre de lignes.', riskLevel: 'none' },
      { flag: '-l label --prefix', description: 'Tous les pods d’un label, préfixés par leur nom.', riskLevel: 'none' },
    ],
    examples: [
      { title: 'Lire l’erreur qui a fait planter le pod', code: 'kubectl logs api-7d9f8c6b5-x2k4q -n boutique --previous --tail=50', explanation: 'Les 50 dernières lignes de l’exécution qui a planté : on y trouve généralement l’exception ou le message de configuration manquante.', isRealCase: true },
    ],
    alternatives: [
      { slug: 'docker-logs', note: 'Équivalent pour un conteneur Docker isolé.' },
      { slug: 'kubernetes-kubectl-describe', note: 'Pour la raison de l’arrêt vue par le cluster (OOMKilled, sonde).' },
    ],
    sources: [k8s('logs')],
  },

  {
    slug: 'kubernetes-kubectl-rollout', name: 'kubectl rollout', platform: 'kubernetes', shell: 'bash', difficulty: 'advanced', requiresAdmin: false,
    summary: 'Suit, redémarre ou annule le déploiement d’une nouvelle version d’une application dans Kubernetes.',
    history: 'Arrivée avec les objets Deployment (Kubernetes 1.2, 2016), qui gardent un historique de versions (ReplicaSets).',
    internals: 'Chaque modification du modèle de pod crée un nouveau ReplicaSet ; le Deployment remplace progressivement les anciens pods selon sa stratégie. rollout status attend la fin ; rollout undo remet le ReplicaSet précédent ; rollout restart force la recréation des pods avec la même version.',
    syntax: 'kubectl rollout status|history|undo|restart deployment/<nom> [-n espace]',
    why: 'Savoir si une mise en production s’est bien terminée, et revenir en une commande à la version précédente si elle casse quelque chose.',
    whenToUse: 'Pendant et juste après un déploiement. Pour une modification durable, corriger la source (dépôt Git, chart Helm) : un undo manuel sera écrasé au prochain déploiement automatisé.',
    context: 'Droits RBAC de modification sur les Deployments de l’espace de noms pour undo et restart.',
    riskLevel: 'high',
    risks: [
      { level: 'none', text: 'status et history ne font que lire.' },
      { level: 'medium', text: 'restart recrée tous les pods progressivement : brève baisse de capacité, et interruption si un seul réplica.' },
      { level: 'high', text: 'undo remet l’ancienne version, mais pas un schéma de base de données déjà migré : l’ancienne version peut ne plus fonctionner avec.' },
    ],
    bestPractices: [
      'Suivre chaque déploiement avec rollout status --timeout.',
      'Avant un undo, vérifier qu’aucune migration de données incompatible n’a eu lieu.',
      'Reporter tout retour arrière dans la source (Git, Helm) pour qu’il ne soit pas annulé au déploiement suivant.',
    ],
    commonErrors: [
      { error: 'error: deployment "api" exceeded its progress deadline', cause: 'Les nouveaux pods ne deviennent jamais prêts (image, configuration, sonde).', fix: 'kubectl describe et kubectl logs sur un nouveau pod ; si la cause n’est pas immédiate, rollout undo pendant l’analyse.' },
    ],
    parameters: [
      { flag: 'status --timeout=5m', description: 'Attend la fin du déploiement, ou échoue après le délai.', riskLevel: 'none' },
      { flag: 'history', description: 'Liste les versions conservées.', riskLevel: 'none' },
      { flag: 'undo [--to-revision=N]', description: 'Revient à la version précédente, ou à une version donnée.', riskLevel: 'high' },
      { flag: 'restart', description: 'Recrée progressivement tous les pods.', riskLevel: 'medium' },
    ],
    examples: [
      { title: 'La nouvelle version casse le paiement : revenir en arrière', code: 'kubectl rollout status deployment/api -n boutique --timeout=2m\nkubectl rollout history deployment/api -n boutique\nkubectl rollout undo deployment/api -n boutique\nkubectl rollout status deployment/api -n boutique', explanation: 'On constate l’échec, on vérifie l’historique, on revient à la version précédente puis on attend que les pods soient prêts. Il reste à reporter ce retour dans le dépôt de déploiement.', isRealCase: true },
    ],
    alternatives: [
      { slug: 'kubernetes-kubectl-get', note: 'Pour suivre l’état des pods pendant le déploiement.' },
      { slug: 'docker-compose', note: 'Équivalent simple sur un seul serveur, sans orchestrateur.' },
    ],
    sources: [k8s('rollout')],
  },

  // ---------- PostgreSQL ----------
  {
    slug: 'postgresql-psql', name: 'psql', platform: 'postgresql', shell: 'bash', difficulty: 'intermediate', requiresAdmin: false,
    summary: 'Client en ligne de commande de PostgreSQL : se connecter à une base, lancer des requêtes et l’inspecter.',
    history: 'Fourni avec PostgreSQL depuis ses débuts (1996). Ses méta-commandes (\\d, \\l, \\x) en font un outil d’administration à part entière.',
    internals: 'psql ouvre une connexion au serveur (socket local ou TCP), s’authentifie selon pg_hba.conf, puis envoie chaque requête et met en forme le résultat. Les méta-commandes commençant par \\ sont traduites en requêtes sur le catalogue système.',
    syntax: 'psql "host=… port=5432 dbname=… user=…"   |   psql -h hôte -U utilisateur -d base [-c requête]',
    why: 'Vérifier qu’une base répond, chercher les requêtes qui bloquent, ou corriger une donnée en sachant exactement ce qui est exécuté.',
    whenToUse: 'Pour l’administration et le diagnostic. Pour une modification applicative, passer par l’application ou une migration versionnée.',
    context: 'Un compte PostgreSQL et l’accès réseau au serveur. Les droits sont ceux du rôle utilisé.',
    riskLevel: 'critical',
    risks: [
      { level: 'none', text: 'Les requêtes SELECT et les méta-commandes \\d ne modifient rien.' },
      { level: 'high', text: 'Un UPDATE ou DELETE sans WHERE touche toutes les lignes de la table, immédiatement validé en mode autocommit.' },
      { level: 'critical', text: 'DROP ou TRUNCATE sur la mauvaise base (production au lieu de test) détruit les données sans retour possible hors sauvegarde.' },
    ],
    bestPractices: [
      'Vérifier la base et le serveur au début : \\conninfo.',
      'Ouvrir une transaction (BEGIN) avant toute modification, vérifier le nombre de lignes, puis COMMIT ou ROLLBACK.',
      'Utiliser un rôle en lecture seule pour le diagnostic.',
      'Ne pas mettre le mot de passe dans la commande : utiliser ~/.pgpass.',
    ],
    commonErrors: [
      { error: 'FATAL: no pg_hba.conf entry for host …', cause: 'Le serveur n’autorise pas cette adresse, ce compte ou cette méthode d’authentification.', fix: 'Faire ajouter une règle adaptée dans pg_hba.conf (par l’administrateur), puis recharger la configuration.' },
      { error: 'UPDATE 48210 au lieu de UPDATE 1', cause: 'La clause WHERE manquait ou était trop large.', fix: 'Si la transaction est ouverte : ROLLBACK. Sinon, restaurer depuis la sauvegarde. À l’avenir, toujours travailler dans BEGIN … COMMIT.' },
    ],
    parameters: [
      { flag: '-h / -p / -U / -d', description: 'Hôte, port, utilisateur et base.', riskLevel: 'none' },
      { flag: '-c "requête"', description: 'Exécute une requête et quitte.', riskLevel: 'high' },
      { flag: '\\d [table]', description: 'Liste les tables, ou décrit une table.', riskLevel: 'none' },
      { flag: '\\x', description: 'Affichage vertical, pratique pour les lignes larges.', riskLevel: 'none' },
      { flag: '\\conninfo', description: 'Rappelle la base, l’utilisateur et le serveur connectés.', riskLevel: 'none' },
    ],
    examples: [
      { title: 'Quelles requêtes bloquent la base en ce moment ?', code: 'psql -h db01 -U lecteur -d appdb -c "SELECT pid, state, wait_event_type, now() - query_start AS duree, left(query, 80) AS requete FROM pg_stat_activity WHERE state <> \'idle\' ORDER BY duree DESC LIMIT 10;"', explanation: 'Les requêtes les plus longues et ce qu’elles attendent (verrou, entrées-sorties) : de quoi identifier la transaction qui bloque les autres.', isRealCase: true },
      { title: 'Corriger une donnée en toute sécurité', code: 'BEGIN;\nUPDATE commandes SET statut = \'annulee\' WHERE id = 48213;\n-- psql affiche UPDATE 1 : c’est bien une seule ligne\nCOMMIT;', explanation: 'Dans une transaction, on vérifie le nombre de lignes touchées avant de valider ; en cas de surprise, ROLLBACK annule tout.', isRealCase: false },
    ],
    alternatives: [
      { slug: 'postgresql-pg-dump', note: 'Pour sauvegarder avant toute modification importante.' },
    ],
    sources: [pgDoc('app-psql', 'psql')],
  },

  {
    slug: 'postgresql-pg-dump', name: 'pg_dump', platform: 'postgresql', shell: 'bash', difficulty: 'intermediate', requiresAdmin: false,
    summary: 'Sauvegarde une base PostgreSQL dans un fichier cohérent, sans arrêter le service.',
    history: 'Fourni avec PostgreSQL depuis ses débuts. Le format « custom » (-Fc), compressé et restaurable de façon sélective, est le plus utilisé.',
    internals: 'pg_dump ouvre une transaction avec un instantané (snapshot) : il voit la base telle qu’elle était à son démarrage, même si elle change pendant la sauvegarde. Il produit les ordres de création des objets et les données, sans bloquer les écritures.',
    syntax: 'pg_dump -h hôte -U utilisateur -d base -Fc -f sauvegarde.dump',
    why: 'Avoir une copie restaurable avant une migration, une mise à jour ou une correction de données, et pour les sauvegardes régulières des petites et moyennes bases.',
    whenToUse: 'Pour une base ou quelques tables. Pour de très gros volumes ou une restauration à un instant précis, une sauvegarde physique avec archivage des WAL (pgBackRest, Barman).',
    context: 'Un rôle ayant le droit de lire toutes les tables. La version de pg_dump doit être au moins celle du serveur.',
    riskLevel: 'medium',
    risks: [
      { level: 'low', text: 'Lecture seule pour la base ; charge supplémentaire en lecture pendant la sauvegarde.' },
      { level: 'medium', text: 'Le fichier contient toutes les données, souvent personnelles : il doit être protégé (droits, chiffrement) et supprimé selon la durée de conservation prévue.' },
    ],
    bestPractices: [
      'Utiliser le format custom (-Fc), compressé et restaurable table par table.',
      'Tester régulièrement la restauration : une sauvegarde jamais restaurée n’est pas une sauvegarde.',
      'Protéger le fichier (chmod 600, chiffrement) et ne pas le laisser sur le serveur de base.',
      'Sauvegarder aussi les rôles et droits globaux avec pg_dumpall --globals-only.',
    ],
    commonErrors: [
      { error: 'pg_dump: error: aborting because of server version mismatch', cause: 'pg_dump est plus ancien que le serveur.', fix: 'Utiliser un pg_dump de la même version majeure que le serveur, ou plus récent.' },
    ],
    parameters: [
      { flag: '-Fc', description: 'Format custom, compressé, pour pg_restore.', riskLevel: 'none' },
      { flag: '-f fichier', description: 'Fichier de sortie.', riskLevel: 'low' },
      { flag: '-t table', description: 'Seulement certaines tables.', riskLevel: 'none' },
      { flag: '-j N (avec -Fd)', description: 'Sauvegarde en parallèle (format répertoire).', riskLevel: 'none' },
      { flag: '--schema-only', description: 'Structure seule, sans données.', riskLevel: 'none' },
    ],
    examples: [
      { title: 'Sauvegarder avant une migration risquée', code: 'pg_dump -h db01 -U sauvegarde -d appdb -Fc -f /srv/sauvegardes/appdb-$(date +%F-%H%M).dump\npg_restore -l /srv/sauvegardes/appdb-*.dump | head', explanation: 'Le nom horodaté évite d’écraser une sauvegarde précédente ; pg_restore -l vérifie que le fichier est lisible et contient bien les objets attendus.', isRealCase: true },
    ],
    alternatives: [
      { slug: 'postgresql-pg-restore', note: 'Pour restaurer le fichier produit.' },
      { slug: 'linux-rsync', note: 'Pour copier la sauvegarde hors du serveur.' },
    ],
    sources: [pgDoc('app-pgdump', 'pg_dump')],
  },

  {
    slug: 'postgresql-pg-restore', name: 'pg_restore', platform: 'postgresql', shell: 'bash', difficulty: 'advanced', requiresAdmin: false,
    summary: 'Restaure une sauvegarde pg_dump au format custom ou répertoire, en totalité ou en partie.',
    history: 'Fourni avec PostgreSQL depuis la version 7.1 (2001), avec les formats d’archive de pg_dump.',
    internals: 'pg_restore lit la table des matières de l’archive et rejoue les ordres de création puis le chargement des données, dans l’ordre des dépendances. Avec -j, il charge plusieurs tables en parallèle ; avec -L, seulement les éléments d’une liste choisie.',
    syntax: 'pg_restore -h hôte -U utilisateur -d base [--clean --if-exists] [-j N] sauvegarde.dump',
    why: 'Revenir à l’état d’avant une erreur, cloner une base pour un test, ou récupérer une seule table supprimée par erreur.',
    whenToUse: 'Pour les archives custom ou répertoire de pg_dump. Un fichier SQL brut se restaure avec psql -f.',
    context: 'Un rôle ayant le droit de créer les objets dans la base cible.',
    riskLevel: 'critical',
    risks: [
      { level: 'none', text: 'pg_restore -l ne fait que lire l’archive.' },
      { level: 'high', text: 'Restaurer dans une base existante sans --clean produit des doublons et des erreurs ; avec --clean, les objets existants sont supprimés d’abord.' },
      { level: 'critical', text: 'Se tromper de base cible (-d production au lieu de test) remplace les données réelles par celles de la sauvegarde.' },
    ],
    bestPractices: [
      'Restaurer d’abord dans une base neuve, vérifier, puis basculer.',
      'Relire la cible (-h et -d) avant de lancer.',
      'Pour une seule table : générer la liste avec -l, l’éditer, puis restaurer avec -L.',
      'Utiliser -j pour accélérer la restauration des grosses bases.',
    ],
    commonErrors: [
      { error: 'pg_restore: error: could not execute query: ERROR: relation "…" already exists', cause: 'La base cible contient déjà ces objets.', fix: 'Restaurer dans une base vide, ou ajouter --clean --if-exists en connaissance de cause.' },
      { error: 'input file appears to be a text format dump. Please use psql.', cause: 'La sauvegarde est un fichier SQL brut, pas une archive.', fix: 'Le restaurer avec psql -f fichier.sql.' },
    ],
    parameters: [
      { flag: '-l', description: 'Liste le contenu de l’archive.', riskLevel: 'none' },
      { flag: '-d base', description: 'Base cible.', riskLevel: 'high' },
      { flag: '--clean --if-exists', description: 'Supprime les objets existants avant de les recréer.', riskLevel: 'critical' },
      { flag: '-L liste', description: 'Ne restaure que les éléments de la liste.', riskLevel: 'medium' },
      { flag: '-j N', description: 'Restauration en parallèle.', riskLevel: 'none' },
    ],
    examples: [
      { title: 'Récupérer une table supprimée par erreur, sans toucher au reste', code: 'createdb -h db01 -U admin appdb_restauration\npg_restore -h db01 -U admin -d appdb_restauration -t clients /srv/sauvegardes/appdb-2026-12-01-0200.dump\npsql -h db01 -U admin -d appdb_restauration -c \'SELECT count(*) FROM clients;\'', explanation: 'La table est restaurée dans une base séparée ; on vérifie son contenu avant de recopier seulement ce qui manque dans la base de production.', isRealCase: true },
    ],
    alternatives: [
      { slug: 'postgresql-pg-dump', note: 'Pour produire la sauvegarde.' },
      { slug: 'postgresql-psql', note: 'Pour restaurer un fichier SQL brut ou vérifier le résultat.' },
    ],
    sources: [pgDoc('app-pgrestore', 'pg_restore')],
  },

  // ---------- Docker ----------
  {
    slug: 'docker-run', name: 'docker run', platform: 'docker', shell: 'bash', difficulty: 'intermediate', requiresAdmin: false,
    summary: 'Crée et démarre un conteneur à partir d’une image, avec ses ports, volumes, variables et limites.',
    history: 'La commande emblématique de Docker depuis 2013.',
    internals: 'docker run télécharge l’image si besoin, crée un conteneur (système de fichiers en couches, espaces de noms, cgroups), le relie aux réseaux et volumes demandés, puis lance le processus principal de l’image.',
    syntax: 'docker run [-d] [--name nom] [-p hôte:conteneur] [-v volume:/chemin] [-e VAR=…] image [commande]',
    why: 'Lancer rapidement un service ou un outil isolé, avec exactement la version voulue, sans rien installer sur l’hôte.',
    whenToUse: 'Pour un essai ou un outil ponctuel. Pour un service durable à plusieurs conteneurs, un fichier compose versionné est plus sûr qu’une longue ligne de commande.',
    context: 'Accès au démon Docker (groupe docker ou sudo, équivalent à root).',
    riskLevel: 'critical',
    risks: [
      { level: 'low', text: 'Un conteneur sans volume perd ses données à sa suppression.' },
      { level: 'high', text: '-p 5432:5432 publie le port sur toutes les interfaces de l’hôte, souvent en contournant le pare-feu de l’hôte (ufw).' },
      { level: 'critical', text: '--privileged ou -v /:/hôte donne au conteneur un contrôle total de la machine.' },
    ],
    bestPractices: [
      'Publier les ports d’administration sur 127.0.0.1 seulement : -p 127.0.0.1:5432:5432.',
      'Utiliser une étiquette d’image précise (postgres:17.2), jamais latest en production.',
      'Mettre les données dans un volume nommé.',
      'Ne jamais utiliser --privileged sans raison documentée.',
      'Limiter mémoire et processeur (--memory, --cpus).',
    ],
    commonErrors: [
      { error: 'docker: Error response from daemon: Conflict. The container name "/web" is already in use', cause: 'Un conteneur (souvent arrêté) porte déjà ce nom.', fix: 'Le voir avec docker ps -a, puis le supprimer s’il n’est plus utile, ou choisir un autre nom.' },
    ],
    parameters: [
      { flag: '-d', description: 'Lance en arrière-plan.', riskLevel: 'none' },
      { flag: '-p hôte:conteneur', description: 'Publie un port.', riskLevel: 'high' },
      { flag: '-v volume:/chemin', description: 'Monte un volume ou un répertoire.', riskLevel: 'medium' },
      { flag: '--restart unless-stopped', description: 'Redémarre automatiquement le conteneur.', riskLevel: 'low' },
      { flag: '--memory 512m --cpus 1', description: 'Limites de ressources.', riskLevel: 'none' },
      { flag: '--privileged', description: 'Retire presque toute l’isolation.', riskLevel: 'critical' },
    ],
    examples: [
      { title: 'Lancer une base de test accessible seulement en local', code: 'docker run -d --name pg-test -p 127.0.0.1:5433:5432 -e POSTGRES_PASSWORD_FILE=/run/secrets/pg -v pg-test-data:/var/lib/postgresql/data --memory 1g postgres:17', explanation: 'Le port n’est ouvert que sur la machine elle-même, les données survivent dans un volume nommé, la mémoire est plafonnée et la version est fixée.', isRealCase: false },
    ],
    alternatives: [
      { slug: 'docker-compose', note: 'Pour un service durable décrit dans un fichier versionné.' },
      { slug: 'docker-ps', note: 'Pour vérifier l’état du conteneur lancé.' },
    ],
    sources: [dockerDoc('container/run', 'docker container run')],
  },

  {
    slug: 'docker-build', name: 'docker build', platform: 'docker', shell: 'bash', difficulty: 'intermediate', requiresAdmin: false,
    summary: 'Construit une image de conteneur à partir d’un Dockerfile.',
    history: 'Présente depuis 2013. Depuis Docker 23 (2023), la construction passe par BuildKit (docker buildx), plus rapide et plus sûr.',
    internals: 'BuildKit exécute les instructions du Dockerfile ; chaque étape produit une couche mise en cache. Une étape n’est rejouée que si elle ou une étape précédente a changé. Le « contexte » (le répertoire envoyé) est filtré par .dockerignore.',
    syntax: 'docker build -t nom:étiquette [-f Dockerfile] [--build-arg …] répertoire',
    why: 'Produire une image reproductible de l’application, la même en test et en production.',
    whenToUse: 'En développement et en intégration continue. En production, déployer des images construites et analysées par la CI, pas construites sur le serveur.',
    context: 'Accès au démon Docker.',
    riskLevel: 'high',
    risks: [
      { level: 'low', text: 'Construire une image ne modifie pas les conteneurs en cours.' },
      { level: 'high', text: 'Un secret copié dans l’image (fichier .env, clé) reste lisible dans ses couches, même s’il est supprimé dans une étape suivante.' },
    ],
    bestPractices: [
      'Tenir un .dockerignore (.git, .env, node_modules).',
      'Passer les secrets de construction avec --secret, jamais avec COPY ou --build-arg.',
      'Utiliser des constructions en plusieurs étapes pour ne livrer que le nécessaire.',
      'Lancer l’application sous un utilisateur non root (USER).',
    ],
    commonErrors: [
      { error: 'La construction est très lente et envoie des centaines de mégaoctets', cause: 'Le contexte inclut des dossiers volumineux (node_modules, .git).', fix: 'Les ajouter à .dockerignore.' },
    ],
    parameters: [
      { flag: '-t nom:étiquette', description: 'Nomme l’image.', riskLevel: 'none' },
      { flag: '-f fichier', description: 'Dockerfile à utiliser.', riskLevel: 'none' },
      { flag: '--secret id=…,src=…', description: 'Fournit un secret à la construction sans le laisser dans l’image.', riskLevel: 'low' },
      { flag: '--no-cache', description: 'Reconstruit toutes les étapes.', riskLevel: 'none' },
      { flag: '--build-arg', description: 'Variable de construction (visible dans l’historique de l’image).', riskLevel: 'medium' },
    ],
    examples: [
      { title: 'Construire l’image sans y laisser de secret', code: 'cat .dockerignore    # .git, .env, node_modules\ndocker build -t monapp:1.4.0 --secret id=npmrc,src=$HOME/.npmrc .\ndocker history monapp:1.4.0', explanation: 'Le jeton du registre de paquets n’est disponible que pendant l’étape qui en a besoin ; docker history permet de vérifier que rien de sensible n’apparaît dans les couches.', isRealCase: true },
    ],
    alternatives: [
      { slug: 'docker-run', note: 'Pour tester l’image construite.' },
      { slug: 'docker-system-prune', note: 'Pour nettoyer le cache de construction qui s’accumule.' },
    ],
    sources: [dockerDoc('buildx/build', 'docker buildx build')],
  },

  // ---------- Linux ----------
  {
    slug: 'linux-strace', name: 'strace', platform: 'linux', shell: 'bash', difficulty: 'expert', requiresAdmin: false,
    summary: 'Affiche les appels système d’un processus : fichiers ouverts, connexions, erreurs renvoyées par le noyau.',
    history: 'Créé en 1991 pour SunOS, porté sous Linux en 1992. C’est l’outil de dernier recours quand un programme échoue sans message utile.',
    internals: 'strace s’attache au processus avec ptrace et intercepte chaque appel système avec ses arguments et son résultat. Le programme est fortement ralenti pendant le traçage.',
    syntax: 'strace [-f] [-e trace=…] [-o fichier] commande   |   strace -p PID',
    why: 'Quand un programme dit seulement « erreur », voir quel fichier il n’arrive pas à ouvrir (ENOENT, EACCES) ou quelle connexion échoue.',
    whenToUse: 'Après les journaux, quand ils ne disent rien. Éviter sur un processus de production chargé : le ralentissement peut être important.',
    context: 'On peut tracer ses propres processus ; ceux des autres demandent root. Certaines distributions restreignent ptrace (kernel.yama.ptrace_scope).',
    riskLevel: 'high',
    risks: [
      { level: 'medium', text: 'Le processus tracé est fortement ralenti : sur un service en production, les utilisateurs le ressentent.' },
      { level: 'high', text: 'La trace contient les données échangées (requêtes, mots de passe lus dans des fichiers) : la protéger et la supprimer après usage.' },
    ],
    bestPractices: [
      'Filtrer avec -e trace=file, network ou openat pour réduire la sortie.',
      'Écrire dans un fichier (-o) plutôt qu’à l’écran.',
      'Suivre aussi les processus enfants avec -f.',
      'Limiter la durée du traçage sur un processus de production.',
    ],
    commonErrors: [
      { error: 'strace: attach: ptrace(PTRACE_SEIZE, N): Operation not permitted', cause: 'Restriction ptrace (Yama) ou processus d’un autre utilisateur.', fix: 'Lancer avec sudo, en connaissance de cause.' },
    ],
    parameters: [
      { flag: '-f', description: 'Suit les processus enfants.', riskLevel: 'none' },
      { flag: '-e trace=file|network', description: 'Ne trace que certaines familles d’appels.', riskLevel: 'none' },
      { flag: '-p PID', description: 'S’attache à un processus en cours.', riskLevel: 'medium' },
      { flag: '-o fichier', description: 'Écrit la trace dans un fichier.', riskLevel: 'high' },
      { flag: '-c', description: 'Résumé statistique des appels au lieu du détail.', riskLevel: 'none' },
    ],
    examples: [
      { title: 'Le programme échoue sans dire quel fichier manque', code: 'strace -f -e trace=openat,stat -o /tmp/trace.txt ./outil --config prod\ngrep -E \'ENOENT|EACCES\' /tmp/trace.txt | tail', explanation: 'Les dernières lignes en erreur montrent le fichier introuvable (ENOENT) ou interdit (EACCES) qui a fait échouer le programme.', isRealCase: true },
    ],
    alternatives: [
      { slug: 'linux-lsof', note: 'Pour voir les fichiers déjà ouverts sans ralentir le processus.' },
      { slug: 'linux-journalctl', note: 'Pour commencer par les journaux du service.' },
    ],
    sources: [man('strace')],
  },

  {
    slug: 'linux-tmux', name: 'tmux', platform: 'linux', shell: 'bash', difficulty: 'intermediate', requiresAdmin: false,
    summary: 'Ouvre des sessions de terminal qui survivent à la déconnexion, avec plusieurs fenêtres et panneaux.',
    history: 'Créé par Nicholas Marriott en 2007 comme successeur moderne de GNU screen (1987).',
    internals: 'Un serveur tmux garde les sessions et leurs shells en vie sur la machine. Le client qui s’y attache n’est qu’un affichage : fermer le terminal ou perdre la connexion SSH détache le client sans arrêter ce qui tourne.',
    syntax: 'tmux new -s nom   |   tmux attach -t nom   |   tmux ls   (dans tmux : Ctrl+b puis d pour se détacher)',
    why: 'Lancer une mise à jour ou une migration longue sur un serveur sans risquer qu’une coupure réseau l’interrompe au milieu, et pouvoir la reprendre en main.',
    whenToUse: 'Pour toute opération longue en SSH. Pour une tâche planifiée ou permanente, un service systemd ou cron.',
    context: 'Paquet tmux, sans droits particuliers.',
    riskLevel: 'low',
    risks: [
      { level: 'low', text: 'Une session oubliée garde ses programmes en marche, avec les droits de l’utilisateur (parfois un shell root ouvert).' },
    ],
    bestPractices: [
      'Nommer les sessions (-s) selon l’opération en cours.',
      'Fermer la session (exit) une fois le travail terminé, surtout si elle contient un shell root.',
      'Ouvrir tmux avant de lancer l’opération longue, pas après.',
    ],
    commonErrors: [
      { error: 'sessions should be nested with care, unset $TMUX to force', cause: 'On tente d’ouvrir tmux depuis une session tmux.', fix: 'Changer de fenêtre ou de session dans la session courante (Ctrl+b puis s) au lieu d’en imbriquer une.' },
    ],
    parameters: [
      { flag: 'new -s nom', description: 'Crée une session nommée.', riskLevel: 'none' },
      { flag: 'attach -t nom', description: 'Se rattache à une session.', riskLevel: 'none' },
      { flag: 'ls', description: 'Liste les sessions.', riskLevel: 'none' },
      { flag: 'Ctrl+b d', description: 'Se détache sans arrêter la session.', riskLevel: 'none' },
      { flag: 'kill-session -t nom', description: 'Ferme une session et ce qui y tourne.', riskLevel: 'low' },
    ],
    examples: [
      { title: 'Mettre à jour un serveur sans craindre la coupure SSH', code: 'tmux new -s maj-web01\nsudo apt update && sudo apt upgrade\n# connexion perdue ? se reconnecter puis :\ntmux attach -t maj-web01', explanation: 'La mise à jour continue dans la session même si la connexion tombe ; on la retrouve dans l’état où elle était, questions éventuelles comprises.', isRealCase: true },
    ],
    alternatives: [
      { slug: 'linux-nohup', note: 'Pour une commande simple qu’on n’a pas besoin de reprendre en main.' },
      { slug: 'linux-ssh', note: 'Pour la connexion elle-même.' },
    ],
    sources: [{ title: 'tmux(1)', url: 'https://man.openbsd.org/tmux.1', publisher: 'OpenBSD' }],
  },

  {
    slug: 'linux-mtr', name: 'mtr', platform: 'linux', shell: 'bash', difficulty: 'intermediate', requiresAdmin: false,
    summary: 'Combine traceroute et ping en continu : mesure en direct les pertes et la latence à chaque routeur du chemin.',
    history: 'Écrit par Matt Kimball en 1997 (« Matt’s traceroute »), maintenu aujourd’hui par Roger Wolff.',
    internals: 'mtr envoie en boucle des sondes avec un TTL croissant, comme traceroute, et accumule les statistiques par saut : pourcentage de pertes, latence moyenne, meilleure, pire et écart.',
    syntax: 'mtr [-n] [-r -c N] [-T -P port] destination',
    why: 'Fournir à l’opérateur un rapport chiffré qui montre à quel saut commencent les pertes, plutôt qu’un « Internet est lent ».',
    whenToUse: 'Pour des pertes ou lenteurs intermittentes. Pour un simple test, ping ; pour une image ponctuelle du chemin, traceroute.',
    context: 'Paquet mtr (ou mtr-tiny), sans droits particuliers pour l’usage courant.',
    riskLevel: 'none',
    risks: [{ level: 'none', text: 'Envoie des sondes, sans effet. Des pertes sur un saut intermédiaire qui ne se retrouvent pas plus loin ne sont pas un problème.' }],
    bestPractices: [
      'Utiliser le mode rapport (-r -c 100) pour un résultat à joindre à un ticket.',
      'Ajouter -n pour éviter la résolution de noms.',
      'Ne retenir que les pertes qui persistent jusqu’à la destination.',
      'Essayer -T -P 443 si l’ICMP est filtré.',
    ],
    commonErrors: [
      { error: 'Pertes de 60 % sur un saut, 0 % à la destination', cause: 'Le routeur limite ses réponses ICMP mais transmet bien le trafic.', fix: 'Ignorer ce saut ; seules les pertes qui se prolongent jusqu’au bout comptent.' },
    ],
    parameters: [
      { flag: '-r -c N', description: 'Mode rapport après N sondes par saut.', riskLevel: 'none' },
      { flag: '-n', description: 'Pas de résolution de noms.', riskLevel: 'none' },
      { flag: '-T -P port', description: 'Sondes TCP vers un port.', riskLevel: 'none' },
      { flag: '-w', description: 'Rapport large, noms complets.', riskLevel: 'none' },
    ],
    examples: [
      { title: 'Prouver à l’opérateur où se perdent les paquets', code: 'mtr -n -r -w -c 200 visio.exemple.com', explanation: '200 sondes par saut donnent des pourcentages fiables ; si les pertes commencent à un saut chez l’opérateur et persistent jusqu’au bout, le rapport le montre clairement.', isRealCase: true },
    ],
    alternatives: [
      { slug: 'linux-traceroute', note: 'Pour une image ponctuelle du chemin.' },
      { slug: 'windows-pathping', note: 'Équivalent sous Windows.' },
    ],
    sources: [{ title: 'mtr(8)', url: 'https://manpages.debian.org/stable/mtr-tiny/mtr.8.en.html', publisher: 'Debian' }],
  },

  {
    slug: 'linux-smartctl', name: 'smartctl', platform: 'linux', shell: 'bash', difficulty: 'advanced', requiresAdmin: true,
    summary: 'Lit l’état de santé SMART d’un disque dur ou SSD et lance ses autotests.',
    history: 'Fait partie de smartmontools, publié depuis 2002. SMART est la technologie d’autosurveillance intégrée aux disques depuis les années 1990.',
    internals: 'smartctl interroge le micrologiciel du disque : compteurs de secteurs réalloués ou en attente, erreurs, heures de fonctionnement, usure (SSD et NVMe). Les autotests sont exécutés par le disque lui-même, en arrière-plan.',
    syntax: 'sudo smartctl -H|-a|-t short périphérique',
    why: 'Savoir si un disque qui produit des erreurs est en train de lâcher, pour le remplacer avant la perte de données.',
    whenToUse: 'Après des erreurs d’entrée-sortie dans dmesg, ou en surveillance régulière (service smartd). Les disques derrière certains contrôleurs RAID demandent une option -d.',
    context: 'Root, paquet smartmontools.',
    riskLevel: 'low',
    risks: [
      { level: 'none', text: '-H et -a ne font que lire.' },
      { level: 'low', text: 'Un autotest long sollicite le disque pendant des heures et peut ralentir le service.' },
    ],
    bestPractices: [
      'Regarder Reallocated_Sector_Ct, Current_Pending_Sector et Offline_Uncorrectable : une valeur qui augmente annonce une panne.',
      'Ne pas se rassurer d’un « PASSED » : beaucoup de disques meurent avec ce statut.',
      'Sauvegarder d’abord, diagnostiquer ensuite, quand un disque montre des erreurs.',
      'Activer smartd pour être alerté automatiquement.',
    ],
    commonErrors: [
      { error: 'Smartctl open device: /dev/sda failed: DELL or MegaRaid controller, please try adding \'-d megaraid,N\'', cause: 'Le disque est derrière un contrôleur RAID matériel.', fix: 'Ajouter l’option -d adaptée au contrôleur (megaraid,N ; cciss,N…).' },
    ],
    parameters: [
      { flag: '-H', description: 'Verdict global de santé.', riskLevel: 'none' },
      { flag: '-a', description: 'Toutes les informations et attributs.', riskLevel: 'none' },
      { flag: '-t short|long', description: 'Lance un autotest court ou long.', riskLevel: 'low' },
      { flag: '-l selftest', description: 'Résultats des autotests.', riskLevel: 'none' },
      { flag: '-d type', description: 'Type d’accès (contrôleurs RAID, boîtiers USB).', riskLevel: 'none' },
    ],
    examples: [
      { title: 'dmesg montre des erreurs : le disque est-il en fin de vie ?', code: 'sudo smartctl -H /dev/sda\nsudo smartctl -A /dev/sda | grep -E \'Reallocated|Pending|Uncorrectable\'', explanation: 'Des secteurs réalloués ou en attente non nuls, surtout s’ils augmentent, signifient que le disque se dégrade : planifier son remplacement après une sauvegarde.', isRealCase: true },
    ],
    alternatives: [
      { slug: 'linux-dmesg', note: 'Pour les erreurs d’entrée-sortie vues par le noyau.' },
      { slug: 'linux-fsck', note: 'Pour réparer le système de fichiers une fois le disque sain ou remplacé.' },
    ],
    sources: [{ title: 'smartctl(8)', url: 'https://www.smartmontools.org/browser/trunk/smartmontools/smartctl.8.in', publisher: 'smartmontools' }],
  },

  {
    slug: 'linux-logrotate', name: 'logrotate', platform: 'linux', shell: 'bash', difficulty: 'intermediate', requiresAdmin: true,
    summary: 'Fait tourner, compresse et supprime les anciens journaux selon des règles, pour qu’ils ne remplissent pas le disque.',
    history: 'Écrit par Erik Troan chez Red Hat en 1996, présent sur presque toutes les distributions.',
    internals: 'logrotate est lancé chaque jour (timer systemd ou cron). Pour chaque fichier décrit dans /etc/logrotate.conf et /etc/logrotate.d, il renomme le journal, en crée un nouveau, compresse les anciens et supprime ceux au-delà du nombre prévu. postrotate peut demander au service de rouvrir son journal.',
    syntax: 'sudo logrotate [-d] [-f] /etc/logrotate.d/fichier',
    why: 'Un journal applicatif sans rotation grossit jusqu’à remplir le disque et arrêter le service ; la rotation fixe aussi la durée de conservation des données qu’il contient (RGPD).',
    whenToUse: 'Pour tout journal texte écrit par une application. Les journaux de systemd (journald) ont leur propre limite (SystemMaxUse).',
    context: 'Root pour tester ou forcer une rotation. Les règles sont dans /etc/logrotate.d/.',
    riskLevel: 'medium',
    risks: [
      { level: 'none', text: '-d simule et n’effectue aucune action.' },
      { level: 'medium', text: 'Une règle trop courte (rotate 1) supprime des journaux encore utiles à une enquête ; trop longue, elle conserve des données personnelles au-delà de la durée prévue.' },
      { level: 'medium', text: 'Sans copytruncate ni postrotate, le service continue d’écrire dans l’ancien fichier renommé.' },
    ],
    bestPractices: [
      'Tester chaque nouvelle règle avec -d avant de compter dessus.',
      'Aligner rotate et la fréquence sur la durée de conservation décidée.',
      'Prévoir postrotate (rechargement du service) ou copytruncate.',
      'Ajouter missingok et notifempty pour éviter les erreurs inutiles.',
    ],
    commonErrors: [
      { error: 'error: skipping "…" because parent directory has insecure permissions', cause: 'Le répertoire du journal est modifiable par un groupe ou par tous.', fix: 'Corriger les droits du répertoire, ou ajouter la directive su utilisateur groupe dans la règle.' },
    ],
    parameters: [
      { flag: '-d', description: 'Simulation détaillée, sans rien modifier.', riskLevel: 'none' },
      { flag: '-f', description: 'Force la rotation immédiate.', riskLevel: 'medium' },
      { flag: '-v', description: 'Affiche ce qui est fait.', riskLevel: 'none' },
      { flag: 'rotate N / daily', description: 'Directives : nombre de journaux conservés et fréquence.', riskLevel: 'medium' },
    ],
    examples: [
      { title: 'Mettre en place la rotation des journaux d’une application', code: 'sudo tee /etc/logrotate.d/monapp <<\'EOF\'\n/var/log/monapp/*.log {\n    daily\n    rotate 30\n    compress\n    delaycompress\n    missingok\n    notifempty\n    postrotate\n        systemctl reload monapp > /dev/null 2>&1 || true\n    endscript\n}\nEOF\nsudo logrotate -d /etc/logrotate.d/monapp', explanation: 'Trente jours de journaux compressés sont conservés, puis supprimés ; le service rouvre son fichier après chaque rotation. -d vérifie la règle sans rien toucher.', isRealCase: true },
    ],
    alternatives: [
      { slug: 'linux-journalctl', note: 'Pour les journaux de systemd, gérés par journald.' },
      { slug: 'linux-gzip', note: 'Pour compresser ponctuellement d’anciens journaux.' },
    ],
    sources: [man('logrotate', 8)],
  },

  // ---------- Windows ----------
  {
    slug: 'windows-get-nettcpconnection', name: 'Get-NetTCPConnection', platform: 'windows', shell: 'powershell', difficulty: 'intermediate', requiresAdmin: false,
    summary: 'Liste les connexions TCP et les ports en écoute sous forme d’objets PowerShell filtrables, avec le processus propriétaire.',
    history: 'Introduite avec le module NetTCPIP de Windows 8 et Windows Server 2012, comme équivalent objet de netstat.',
    internals: 'La cmdlet lit la table TCP de la pile réseau et renvoie un objet par connexion : adresses et ports locaux et distants, état (Listen, Established…), et OwningProcess (PID).',
    syntax: 'Get-NetTCPConnection [-LocalPort n] [-State Listen|Established] [-RemoteAddress …]',
    why: 'Savoir quel programme écoute sur un port ou vers quels serveurs un poste se connecte, et le filtrer finement dans un script.',
    whenToUse: 'En PowerShell, en script ou à distance. En invite de commandes, netstat -ano.',
    context: 'PowerShell, sans droits d’administrateur.',
    riskLevel: 'none',
    risks: [{ level: 'none', text: 'Lecture seule. La liste des connexions révèle les serveurs contactés : la relire avant de la partager.' }],
    bestPractices: [
      'Joindre le nom du processus avec Get-Process -Id OwningProcess.',
      'Filtrer par état : Listen pour les ports ouverts, Established pour les connexions actives.',
    ],
    commonErrors: [
      { error: 'Get-NetTCPConnection : Aucun objet MSFT_NetTCPConnection trouvé', cause: 'Aucune connexion ne correspond au filtre (port fermé, rien n’écoute).', fix: 'C’est l’information cherchée : le service n’écoute pas sur ce port. Vérifier qu’il est démarré.' },
    ],
    parameters: [
      { flag: '-LocalPort n', description: 'Port local.', riskLevel: 'none' },
      { flag: '-State', description: 'État de la connexion (Listen, Established, TimeWait…).', riskLevel: 'none' },
      { flag: '-RemoteAddress', description: 'Adresse distante.', riskLevel: 'none' },
      { flag: '-OwningProcess', description: 'Filtre par PID.', riskLevel: 'none' },
    ],
    examples: [
      { title: 'Quel programme écoute sur le port 443 ?', code: 'Get-NetTCPConnection -LocalPort 443 -State Listen |\n  Select-Object LocalAddress, LocalPort, OwningProcess, @{n=\'Programme\';e={(Get-Process -Id $_.OwningProcess).ProcessName}}', explanation: 'On obtient directement le nom du programme qui occupe le port, sans passer par tasklist.', isRealCase: true },
    ],
    alternatives: [
      { slug: 'windows-netstat', note: 'Équivalent en invite de commandes.' },
      { slug: 'linux-ss', note: 'Équivalent sous Linux.' },
    ],
    sources: [psDoc('nettcpip', 'Get-NetTCPConnection')],
  },

  {
    slug: 'windows-enter-pssession', name: 'Enter-PSSession', platform: 'windows', shell: 'powershell', difficulty: 'intermediate', requiresAdmin: false,
    summary: 'Ouvre une session PowerShell interactive sur un ordinateur distant ; Invoke-Command exécute une commande sur plusieurs à la fois.',
    history: 'Introduite avec PowerShell 2.0 (2009) et la communication à distance WinRM. PowerShell 7 sait aussi passer par SSH.',
    internals: 'La session passe par WinRM (ports 5985 HTTP chiffré par Kerberos, 5986 HTTPS). Les commandes s’exécutent sur la machine distante et seuls les résultats, sérialisés, reviennent.',
    syntax: 'Enter-PSSession -ComputerName poste [-Credential compte]   |   Invoke-Command -ComputerName a,b -ScriptBlock { … }',
    why: 'Administrer un serveur sans ouvrir de bureau à distance, et lancer le même diagnostic sur dix serveurs en une commande.',
    whenToUse: 'Dans un domaine où WinRM est activé (par défaut sur Windows Server). Pour un poste hors domaine, configurer HTTPS ou passer par SSH.',
    context: 'WinRM actif sur la cible, droits d’administration sur elle (ou appartenance au groupe Utilisateurs de gestion à distance).',
    riskLevel: 'high',
    risks: [
      { level: 'low', text: 'Ouvrir une session ne modifie rien.' },
      { level: 'high', text: 'Invoke-Command sur une liste de serveurs applique la même action partout à la fois : une erreur se multiplie d’autant.' },
      { level: 'medium', text: 'Ajouter des machines à TrustedHosts désactive la vérification de leur identité.' },
    ],
    bestPractices: [
      'Tester une commande sur un serveur avant de la lancer sur toute la liste.',
      'Utiliser -WhatIf dans le bloc quand la cmdlet le permet.',
      'Préférer Kerberos (noms de domaine) ou HTTPS à l’ajout d’hôtes dans TrustedHosts.',
      'Pour des droits limités, utiliser JEA (Just Enough Administration).',
    ],
    commonErrors: [
      { error: 'Connexion au serveur distant … a échoué : Le client WinRM ne peut pas traiter la demande', cause: 'Connexion par adresse IP (pas de Kerberos) ou WinRM non configuré sur la cible.', fix: 'Utiliser le nom de domaine complet ; sinon, activer WinRM (Enable-PSRemoting) et configurer HTTPS.' },
    ],
    parameters: [
      { flag: '-ComputerName', description: 'Ordinateur distant (Invoke-Command : plusieurs).', riskLevel: 'low' },
      { flag: '-Credential', description: 'Compte à utiliser.', riskLevel: 'none' },
      { flag: '-ScriptBlock { … }', description: 'Commandes à exécuter à distance (Invoke-Command).', riskLevel: 'high' },
      { flag: '-UseSSL', description: 'Passe par HTTPS (port 5986).', riskLevel: 'none' },
    ],
    examples: [
      { title: 'Vérifier l’espace disque de tous les serveurs web', code: 'Invoke-Command -ComputerName web01,web02,web03 -ScriptBlock {\n  Get-Volume -DriveLetter C | Select-Object @{n=\'Libre Go\';e={[int]($_.SizeRemaining/1GB)}}\n}', explanation: 'La même lecture s’exécute sur chaque serveur et les résultats reviennent avec le nom de la machine (PSComputerName) : un seul tableau pour tout le parc.', isRealCase: true },
    ],
    alternatives: [
      { slug: 'linux-ssh', note: 'Équivalent sous Linux.' },
      { slug: 'windows-test-netconnection', note: 'Pour vérifier que le port WinRM (5985) répond.' },
    ],
    sources: [psDoc('microsoft.powershell.core', 'Enter-PSSession'), psDoc('microsoft.powershell.core', 'Invoke-Command')],
  },

  {
    slug: 'windows-get-smbshare', name: 'Get-SmbShare', platform: 'windows', shell: 'powershell', difficulty: 'intermediate', requiresAdmin: true,
    summary: 'Liste les partages réseau d’un serveur Windows et, avec Get-SmbShareAccess, leurs droits de partage.',
    history: 'Introduite avec le module SmbShare de Windows 8 et Windows Server 2012. Elle remplace net share pour le travail en script.',
    internals: 'Un fichier partagé est soumis à deux niveaux de droits : ceux du partage (SMB) et ceux du système de fichiers (NTFS). L’accès effectif est le plus restrictif des deux. Get-SmbShareAccess montre le premier niveau, icacls le second.',
    syntax: 'Get-SmbShare [-Name nom]   |   Get-SmbShareAccess -Name nom',
    why: 'Comprendre pourquoi un utilisateur ne peut pas écrire dans un partage alors que les droits NTFS semblent bons, ou auditer ce qui est partagé.',
    whenToUse: 'Sur le serveur de fichiers, ou à distance avec -CimSession. Pour les droits NTFS, icacls.',
    context: 'Console administrateur sur le serveur de fichiers.',
    riskLevel: 'low',
    risks: [
      { level: 'none', text: 'Get-SmbShare et Get-SmbShareAccess ne font que lire.' },
      { level: 'low', text: 'La liste des partages et de leurs droits est une information sensible pour un attaquant : ne pas la diffuser.' },
    ],
    bestPractices: [
      'Vérifier les deux niveaux : partage (Get-SmbShareAccess) et NTFS (icacls).',
      'Repérer les partages accessibles à Tout le monde avec un droit Full.',
      'Ignorer les partages administratifs (C$, ADMIN$, IPC$), normaux sur tout serveur.',
    ],
    commonErrors: [
      { error: 'L’utilisateur peut lire mais pas écrire, alors que NTFS lui donne Modifier', cause: 'Le droit de partage est limité à Read.', fix: 'Donner Change ou Full au partage pour le groupe concerné (Grant-SmbShareAccess) et contrôler finement par NTFS.' },
    ],
    parameters: [
      { flag: '-Name', description: 'Un partage précis.', riskLevel: 'none' },
      { flag: 'Get-SmbShareAccess -Name', description: 'Droits du partage.', riskLevel: 'none' },
      { flag: '-CimSession serveur', description: 'Interroge un autre serveur.', riskLevel: 'none' },
    ],
    examples: [
      { title: 'Pourquoi l’utilisateur ne peut-il pas écrire dans le partage Compta ?', code: 'Get-SmbShare -Name Compta | Select-Object Name, Path\nGet-SmbShareAccess -Name Compta\nicacls (Get-SmbShare -Name Compta).Path', explanation: 'On lit les droits du partage puis ceux du dossier : l’accès effectif est le plus restrictif des deux, ce qui explique souvent un refus inattendu.', isRealCase: true },
    ],
    alternatives: [
      { slug: 'windows-icacls', note: 'Pour les droits NTFS du dossier partagé.' },
      { slug: 'windows-net-use', note: 'Pour se connecter au partage depuis un poste.' },
    ],
    sources: [psDoc('smbshare', 'Get-SmbShare'), psDoc('smbshare', 'Get-SmbShareAccess')],
  },

  {
    slug: 'windows-get-aduser', name: 'Get-ADUser', platform: 'windows', shell: 'powershell', difficulty: 'intermediate', requiresAdmin: false,
    summary: 'Interroge les comptes utilisateurs d’Active Directory : état, verrouillage, expiration, dernière connexion, groupes.',
    history: 'Fait partie du module ActiveDirectory, livré avec Windows Server 2008 R2 et les outils RSAT.',
    internals: 'La cmdlet interroge un contrôleur de domaine via les services web Active Directory (port 9389). Par défaut, elle ne renvoie que quelques propriétés ; -Properties ajoute celles demandées.',
    syntax: 'Get-ADUser identité [-Properties …]   |   Get-ADUser -Filter "…" [-SearchBase …]',
    why: 'Répondre vite à « pourquoi cet utilisateur ne peut-il pas se connecter ? » (verrouillé, désactivé, mot de passe expiré) et auditer les comptes inactifs.',
    whenToUse: 'Pour la lecture et l’audit des comptes. Pour déverrouiller : Unlock-ADAccount ; pour modifier : Set-ADUser, avec les droits délégués nécessaires.',
    context: 'Module ActiveDirectory (RSAT ou serveur) ; la lecture est ouverte à tout utilisateur du domaine pour la plupart des attributs.',
    riskLevel: 'low',
    risks: [
      { level: 'none', text: 'Get-ADUser ne fait que lire.' },
      { level: 'low', text: 'Les exports de comptes contiennent des données personnelles : les limiter aux attributs utiles et les supprimer après usage.' },
    ],
    bestPractices: [
      'Ne demander que les propriétés nécessaires (-Properties), pas *.',
      'Filtrer côté serveur avec -Filter plutôt qu’avec Where-Object.',
      'Pour la date de dernière connexion, utiliser LastLogonTimestamp (répliqué, précis à environ deux semaines).',
    ],
    commonErrors: [
      { error: 'Le terme « Get-ADUser » n’est pas reconnu', cause: 'Le module ActiveDirectory (RSAT) n’est pas installé sur le poste.', fix: 'Installer les outils RSAT Active Directory (fonctionnalités facultatives de Windows).' },
    ],
    parameters: [
      { flag: 'identité', description: 'Identifiant de connexion, nom distinctif ou GUID.', riskLevel: 'none' },
      { flag: '-Properties', description: 'Propriétés supplémentaires (LockedOut, PasswordExpired, LastLogonTimestamp…).', riskLevel: 'none' },
      { flag: '-Filter', description: 'Recherche côté serveur.', riskLevel: 'none' },
      { flag: '-SearchBase', description: 'Limite à une unité d’organisation.', riskLevel: 'none' },
    ],
    examples: [
      { title: 'Pourquoi l’utilisateur ne peut-il pas ouvrir de session ?', code: 'Get-ADUser jdupont -Properties Enabled, LockedOut, PasswordExpired, PasswordLastSet, AccountExpirationDate |\n  Select-Object Name, Enabled, LockedOut, PasswordExpired, PasswordLastSet, AccountExpirationDate', explanation: 'En une ligne : compte désactivé, verrouillé après trop d’essais, mot de passe expiré ou compte arrivé à expiration. On sait quelle action faire.', isRealCase: true },
      { title: 'Comptes actifs sans connexion depuis 90 jours', code: '$limite = (Get-Date).AddDays(-90)\nGet-ADUser -Filter \'Enabled -eq $true -and LastLogonTimestamp -lt $limite\' -Properties LastLogonTimestamp |\n  Select-Object SamAccountName, @{n=\'Derniere\';e={[datetime]::FromFileTime($_.LastLogonTimestamp)}}', explanation: 'Les comptes dormants sont une porte d’entrée : la liste sert de base à une revue avant désactivation.', isRealCase: false },
    ],
    alternatives: [
      { slug: 'windows-net-user', note: 'Pour une lecture rapide sans le module ActiveDirectory (net user nom /domain).' },
      { slug: 'windows-whoami', note: 'Pour les groupes de la session en cours.' },
    ],
    sources: [{ title: 'Get-ADUser (Microsoft Learn)', url: 'https://learn.microsoft.com/fr-fr/powershell/module/activedirectory/get-aduser', publisher: 'Microsoft' }],
  },
];
