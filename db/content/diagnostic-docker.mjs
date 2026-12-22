// Connaissances du moteur de déduction pour Docker (seed 018). Même forme que ./diagnostic-linux.mjs.

export const symptoms = [
  { code: 'docker_restart_loop', label: 'Le conteneur redémarre en boucle', synonyms: ['redémarre en boucle', 'redemarre en boucle', 'restarting', 'restart loop', 'crashloop', 'redémarre sans arrêt', 'redémarre tout le temps'] },
  { code: 'docker_exits_at_start', label: 'Le conteneur s’arrête aussitôt démarré', synonyms: ['exited', 's’arrête aussitôt', "s'arrête aussitôt", 's’arrête tout de suite', "s'arrête tout de suite", 'exit code', 'ne reste pas allumé', 'ne démarre pas'] },
  { code: 'docker_unreachable', label: 'Le service du conteneur est injoignable depuis l’hôte', synonyms: ['injoignable', 'inaccessible', 'connection refused', 'connexion refusée', 'empty reply', 'ne répond pas', 'localhost:'] },
  { code: 'docker_pull_fails', label: 'L’image ne se télécharge pas', synonyms: ['pull', 'manifest unknown', 'pull access denied', 'image introuvable', 'toomanyrequests', 'impossible de télécharger'] },
  { code: 'docker_no_space', label: 'Plus de place pour Docker', synonyms: ['no space left', 'plus de place', 'disque plein', '/var/lib/docker'] },
  { code: 'docker_after_image_update', label: 'Apparu après une mise à jour de l’image', synonyms: ['nouvelle version', 'nouvelle image', 'mise à jour de l’image', "mise à jour de l'image", 'après le pull', 'nouveau tag', 'latest'] },
  { code: 'docker_data_lost', label: 'Données disparues après avoir recréé le conteneur', synonyms: ['données perdues', 'données disparues', 'ont disparu', 'plus de données', 'base vide', 'base est vide', 'tout a disparu', 'recréé'] },
  { code: 'docker_dependency_refused', label: 'Le service n’arrive pas à joindre sa base ou un autre conteneur', synonyms: ['econnrefused', 'could not connect', 'base pas prête', 'connection refused', 'depends_on', 'ne trouve pas la base', 'getaddrinfo'] },
  { code: 'docker_slow_memory', label: 'Conteneur lent ou qui consomme beaucoup de mémoire', synonyms: ['lent', 'mémoire', 'memory', 'ralenti', 'docker stats'] },
];

export const causes = [
  {
    code: 'docker_missing_env', label: 'Variable d’environnement manquante ou renommée', platform: 'docker', prior: 0.18,
    explanation: 'Beaucoup d’images exigent des variables au démarrage (mot de passe, URL de base). Si l’une manque, ou si une nouvelle version de l’image l’a renommée, le programme s’arrête aussitôt avec un message qui la nomme.',
    actionPlan: [
      { step: 'Lire la fin du journal du conteneur arrêté : docker logs --tail 50 <conteneur>', why: 'Le programme nomme presque toujours la variable qui manque.', risk: 'none', commandSlug: 'docker-logs' },
      { step: 'Comparer avec les variables attendues par la version de l’image (notes de version, documentation de l’image)', why: 'Une variable renommée entre deux versions est un cas classique.', risk: 'none', commandSlug: null },
      { step: 'Ajouter la variable dans le fichier compose ou un fichier .env, puis docker compose up -d', why: 'Recrée le conteneur avec la bonne configuration, sans toucher à l’image.', risk: 'low', commandSlug: 'docker-compose' },
    ],
    rules: [
      { symptom: 'docker_exits_at_start', likelihood: 0.8, rationale: 'Le programme vérifie sa configuration au démarrage et s’arrête s’il manque une valeur.' },
      { symptom: 'docker_restart_loop', likelihood: 0.75, rationale: 'Avec une politique de redémarrage, l’arrêt immédiat devient une boucle.' },
      { symptom: 'docker_after_image_update', likelihood: 0.5, rationale: 'Une nouvelle version renomme ou rend obligatoire une variable.' },
      { symptom: 'docker_dependency_refused', likelihood: 0.1, rationale: 'Peu lié, sauf si la variable manquante est l’adresse de la base.' },
    ],
    evidencePatterns: [
      { name: 'Variable obligatoire absente', source: 'docker', pattern: '(environment variable .*(is )?(not set|required|missing|must be (set|specified))|missing required (env|configuration|setting)|KeyError: \'[A-Z_]+\'|You need to specify one of)', boost: 3.5 },
    ],
  },
  {
    code: 'docker_oom', label: 'Conteneur tué pour dépassement de mémoire', platform: 'docker', prior: 0.1,
    explanation: 'Si le conteneur a une limite de mémoire (mem_limit, deploy.resources), le noyau le tue dès qu’il la dépasse : code de sortie 137 et OOMKilled à true. Sans limite, c’est toute la machine qui manque de mémoire.',
    actionPlan: [
      { step: 'Lire l’état : docker inspect <conteneur> --format "{{.State.ExitCode}} {{.State.OOMKilled}}"', why: '137 et true confirment l’arrêt pour mémoire.', risk: 'none', commandSlug: 'docker-inspect' },
      { step: 'Mesurer la consommation réelle : docker stats', why: 'Savoir s’il s’agit d’une fuite ou d’une limite trop basse.', risk: 'none', commandSlug: 'docker-stats' },
      { step: 'Ajuster la limite, ou les réglages mémoire de l’application (taille du tas Java, workers…)', why: 'Une limite cohérente avec l’usage évite les arrêts sans priver la machine.', risk: 'low', commandSlug: 'docker-compose' },
    ],
    rules: [
      { symptom: 'docker_restart_loop', likelihood: 0.6, rationale: 'Chaque arrêt pour mémoire déclenche un redémarrage.' },
      { symptom: 'docker_slow_memory', likelihood: 0.7, rationale: 'La consommation monte avant l’arrêt.' },
      { symptom: 'docker_exits_at_start', likelihood: 0.2, rationale: 'Rare au démarrage, sauf limite très basse.' },
    ],
    evidencePatterns: [
      { name: 'OOMKilled', source: 'docker', pattern: '("?OOMKilled"?:? *true|exit(ed)? ?(code)? ?\\(?137\\)?)', boost: 4 },
    ],
  },
  {
    code: 'docker_port_allocated', label: 'Port de l’hôte déjà utilisé', platform: 'docker', prior: 0.1,
    explanation: 'Docker ne peut pas publier un port de l’hôte déjà pris par un autre conteneur ou un service de la machine : le conteneur est créé mais ne démarre pas.',
    actionPlan: [
      { step: 'Trouver qui occupe le port : docker ps --filter publish=<port>, puis ss -tlnp | grep :<port>', why: 'Savoir si c’est un autre conteneur ou un service de l’hôte.', risk: 'none', commandSlug: 'docker-ps' },
      { step: 'Changer le port publié dans le fichier compose (\"8081:80\"), ou arrêter le service en double', why: 'Deux programmes ne peuvent pas partager un port.', risk: 'low', commandSlug: 'docker-compose' },
    ],
    rules: [
      { symptom: 'docker_exits_at_start', likelihood: 0.5, rationale: 'Le démarrage échoue au moment de publier le port.' },
      { symptom: 'docker_unreachable', likelihood: 0.3, rationale: 'Le service n’est pas joignable puisqu’il n’a pas démarré.' },
      { symptom: 'docker_restart_loop', likelihood: 0.1, rationale: 'Docker ne relance pas un conteneur qui n’a jamais démarré.' },
    ],
    evidencePatterns: [
      { name: 'Port déjà alloué', source: 'docker', pattern: '(port is already allocated|address already in use|ports are not available)', boost: 4 },
    ],
  },
  {
    code: 'docker_listen_localhost', label: 'Port non publié, ou application qui n’écoute que sur localhost', platform: 'docker', prior: 0.12,
    explanation: 'Le conteneur tourne, mais l’hôte ne l’atteint pas : soit le port n’est pas publié (« ports: » absent), soit l’application écoute sur 127.0.0.1 à l’intérieur du conteneur, adresse que rien d’autre ne peut joindre.',
    actionPlan: [
      { step: 'Vérifier la publication : docker ps (colonne PORTS) ou docker port <conteneur>', why: 'Sans ligne 0.0.0.0:8080->80/tcp, rien n’arrive au conteneur.', risk: 'none', commandSlug: 'docker-ps' },
      { step: 'Regarder l’adresse d’écoute dans le conteneur : docker exec <conteneur> ss -tln (ou le journal de démarrage)', why: '127.0.0.1 dans le conteneur n’est pas joignable depuis l’hôte.', risk: 'none', commandSlug: 'docker-exec' },
      { step: 'Faire écouter l’application sur 0.0.0.0 et publier le port dans le fichier compose', why: 'Les deux sont nécessaires pour joindre le service depuis l’hôte.', risk: 'low', commandSlug: 'docker-compose' },
    ],
    rules: [
      { symptom: 'docker_unreachable', likelihood: 0.9, rationale: 'C’est exactement le symptôme : le conteneur tourne mais ne répond pas de l’extérieur.' },
      { symptom: 'docker_after_image_update', likelihood: 0.15, rationale: 'Une nouvelle version peut changer l’adresse d’écoute par défaut.' },
      { symptom: 'docker_exits_at_start', likelihood: 0.03, rationale: 'Non lié : le conteneur reste en marche.' },
    ],
    evidencePatterns: [
      { name: 'Écoute sur localhost seulement', source: 'docker', pattern: '((listening|running|started|bound) (on|to) (http://)?(127\\.0\\.0\\.1|localhost)[:/ ])', boost: 3 },
    ],
  },
  {
    code: 'docker_pull_error', label: 'Image introuvable ou accès au registre refusé', platform: 'docker', prior: 0.08,
    explanation: 'Le nom ou l’étiquette de l’image est faux, l’image est privée et Docker n’est pas connecté au registre, ou le registre limite le nombre de téléchargements.',
    actionPlan: [
      { step: 'Relire le nom complet de l’image et l’étiquette dans le message d’erreur', why: 'Une faute de frappe ou une étiquette retirée est la cause la plus fréquente.', risk: 'none', commandSlug: null },
      { step: 'Pour une image privée : docker login <registre> avec un jeton en lecture seule', why: 'Le registre refuse les téléchargements anonymes.', risk: 'low', commandSlug: null },
      { step: 'En cas de limite de débit : se connecter, ou utiliser un miroir du registre', why: 'Les téléchargements anonymes sont limités par adresse.', risk: 'none', commandSlug: null },
    ],
    rules: [
      { symptom: 'docker_pull_fails', likelihood: 0.95, rationale: 'Le symptôme désigne directement le téléchargement.' },
      { symptom: 'docker_after_image_update', likelihood: 0.4, rationale: 'Une nouvelle étiquette mal recopiée n’existe pas.' },
      { symptom: 'docker_exits_at_start', likelihood: 0.05, rationale: 'Non lié : le conteneur n’est même pas créé.' },
    ],
    evidencePatterns: [
      { name: 'Erreur de registre', source: 'docker', pattern: '(manifest unknown|manifest for .* not found|pull access denied|unauthorized: authentication required|toomanyrequests|repository does not exist)', boost: 4 },
    ],
  },
  {
    code: 'docker_storage_full', label: 'Espace de Docker saturé (images, conteneurs, journaux)', platform: 'docker', prior: 0.08,
    explanation: 'Images anciennes, conteneurs arrêtés, volumes orphelins et journaux sans rotation s’accumulent dans /var/lib/docker jusqu’à remplir la partition.',
    actionPlan: [
      { step: 'Mesurer : docker system df -v et df -h /var/lib/docker', why: 'Savoir si ce sont les images, les volumes ou les journaux qui prennent la place.', risk: 'none', commandSlug: 'docker-system-prune' },
      { step: 'Supprimer les images et conteneurs inutilisés : docker image prune -a, docker container prune', why: 'Libère de la place sans toucher aux données des volumes.', risk: 'medium', commandSlug: 'docker-system-prune' },
      { step: 'Activer la rotation des journaux (log-opts max-size et max-file dans daemon.json)', why: 'Empêche un conteneur bavard de remplir à nouveau le disque.', risk: 'low', commandSlug: null },
    ],
    rules: [
      { symptom: 'docker_no_space', likelihood: 0.95, rationale: 'Le symptôme désigne directement le manque de place.' },
      { symptom: 'docker_pull_fails', likelihood: 0.3, rationale: 'Un téléchargement échoue faute de place pour décompresser les couches.' },
      { symptom: 'docker_exits_at_start', likelihood: 0.2, rationale: 'Un conteneur qui ne peut pas écrire s’arrête.' },
    ],
    evidencePatterns: [
      { name: 'Plus de place pour Docker', source: 'docker', pattern: '(no space left on device|failed to register layer.*space|write .*: no space)', boost: 4 },
    ],
  },
  {
    code: 'docker_dependency_not_ready', label: 'Base de données ou service voisin pas encore prêt, ou mal nommé', platform: 'docker', prior: 0.1,
    explanation: 'L’application démarre avant que la base accepte des connexions (depends_on sans condition de santé), ou elle cherche « localhost » au lieu du nom du service dans le réseau compose.',
    actionPlan: [
      { step: 'Lire l’adresse que l’application essaie de joindre dans son journal', why: '« localhost » dans un conteneur désigne le conteneur lui-même, pas la base.', risk: 'none', commandSlug: 'docker-logs' },
      { step: 'Vérifier que la base est prête : docker compose ps (état healthy) et son journal', why: 'Distinguer une base lente à démarrer d’une base en échec.', risk: 'none', commandSlug: 'docker-compose' },
      { step: 'Utiliser le nom du service (db:5432) et depends_on avec condition: service_healthy', why: 'L’application attend que la base réponde au lieu d’échouer.', risk: 'low', commandSlug: 'docker-compose' },
    ],
    rules: [
      { symptom: 'docker_dependency_refused', likelihood: 0.9, rationale: 'C’est le message direct d’une connexion à la base qui échoue.' },
      { symptom: 'docker_restart_loop', likelihood: 0.4, rationale: 'L’application quitte et redémarre jusqu’à ce que la base soit prête.' },
      { symptom: 'docker_exits_at_start', likelihood: 0.35, rationale: 'Beaucoup d’applications quittent si la base est absente au démarrage.' },
      { symptom: 'docker_unreachable', likelihood: 0.15, rationale: 'L’application n’écoute pas tant qu’elle n’a pas sa base.' },
    ],
    evidencePatterns: [
      { name: 'Base injoignable', source: 'docker', pattern: '(ECONNREFUSED .*:(5432|3306|6379|27017)|could not connect to server|the database system is starting up|Connection refused.*(postgres|mysql|redis|mongo)|getaddrinfo (ENOTFOUND|EAI_AGAIN))', boost: 4 },
    ],
  },
  {
    code: 'docker_volume_missing', label: 'Données écrites hors d’un volume', platform: 'docker', prior: 0.07,
    explanation: 'Tout ce qui est écrit dans le conteneur, hors volume, disparaît quand il est recréé (mise à jour d’image, docker compose down puis up). Un chemin de volume qui ne correspond pas au dossier de données de l’image donne le même résultat.',
    actionPlan: [
      { step: 'Lister les montages : docker inspect <conteneur> --format "{{json .Mounts}}"', why: 'Vérifier que le dossier de données de l’image est bien sur un volume.', risk: 'none', commandSlug: 'docker-inspect' },
      { step: 'Chercher l’ancien volume avant de recréer quoi que ce soit : docker volume ls', why: 'Les données sont souvent dans un volume anonyme encore présent.', risk: 'none', commandSlug: null },
      { step: 'Déclarer un volume nommé sur le bon chemin dans le fichier compose, et ne jamais utiliser down -v sans sauvegarde', why: 'Garantit que les données survivent aux mises à jour.', risk: 'low', commandSlug: 'docker-compose' },
    ],
    rules: [
      { symptom: 'docker_data_lost', likelihood: 0.9, rationale: 'C’est la cause directe de données perdues à la recréation.' },
      { symptom: 'docker_after_image_update', likelihood: 0.45, rationale: 'La mise à jour recrée le conteneur, et c’est là que les données disparaissent.' },
    ],
    evidencePatterns: [],
  },
  {
    code: 'docker_bad_entrypoint', label: 'Commande de démarrage introuvable ou image d’une autre architecture', platform: 'docker', prior: 0.07,
    explanation: 'La commande (CMD, ENTRYPOINT, command: du compose) désigne un fichier absent ou non exécutable, ou l’image a été construite pour un autre processeur (arm64 contre amd64) : le conteneur s’arrête immédiatement, code 126, 127 ou « exec format error ».',
    actionPlan: [
      { step: 'Lire le code de sortie et le message : docker inspect, docker logs', why: '127 = commande introuvable, 126 = non exécutable, exec format error = architecture.', risk: 'none', commandSlug: 'docker-inspect' },
      { step: 'Ouvrir un shell dans l’image : docker run --rm -it --entrypoint sh <image>', why: 'Vérifier que le fichier existe et qu’il est exécutable.', risk: 'none', commandSlug: 'docker-run' },
      { step: 'Corriger la commande, ou reconstruire l’image pour la bonne plateforme (--platform linux/amd64)', why: 'Traite la cause au lieu de relancer en boucle.', risk: 'low', commandSlug: 'docker-build' },
    ],
    rules: [
      { symptom: 'docker_exits_at_start', likelihood: 0.75, rationale: 'Le conteneur s’arrête dès le lancement de la commande.' },
      { symptom: 'docker_restart_loop', likelihood: 0.35, rationale: 'Avec une politique de redémarrage, l’échec se répète.' },
      { symptom: 'docker_after_image_update', likelihood: 0.3, rationale: 'Une nouvelle image peut déplacer son script de démarrage.' },
    ],
    evidencePatterns: [
      { name: 'Commande de démarrage introuvable', source: 'docker', pattern: '(exec: ".*": executable file not found|exec .*: no such file or directory|exec format error|exit(ed)? ?(code)? ?\\(?12[67]\\)?|permission denied: unknown)', boost: 4 },
    ],
  },
];

export const referenceCases = [
  { name: 'Docker : variable renommée après mise à jour', platform: 'docker', description: 'Depuis la nouvelle version de l’image, le conteneur redémarre en boucle', symptoms: [], evidence: 'error: database is uninitialized and password option is not specified. You need to specify one of MARIADB_ROOT_PASSWORD, MARIADB_ALLOW_EMPTY_ROOT_PASSWORD', expectedCause: 'docker_missing_env' },
  { name: 'Docker : OOMKilled', platform: 'docker', description: 'Le conteneur Java redémarre en boucle', symptoms: [], evidence: '"OOMKilled": true, "ExitCode": 137', expectedCause: 'docker_oom' },
  { name: 'Docker : port déjà alloué', platform: 'docker', description: 'Le conteneur ne démarre pas', symptoms: [], evidence: 'Bind for 0.0.0.0:80 failed: port is already allocated', expectedCause: 'docker_port_allocated' },
  { name: 'Docker : application sur 127.0.0.1', platform: 'docker', description: 'Le conteneur tourne mais le site est injoignable depuis l’hôte', symptoms: [], evidence: 'Server listening on 127.0.0.1:3000', expectedCause: 'docker_listen_localhost' },
  { name: 'Docker : étiquette inexistante', platform: 'docker', description: 'Impossible de télécharger l’image', symptoms: [], evidence: 'Error response from daemon: manifest for monapp:2.4 not found: manifest unknown', expectedCause: 'docker_pull_error' },
  { name: 'Docker : /var/lib/docker plein', platform: 'docker', description: 'Plus de place, les builds échouent', symptoms: [], evidence: 'failed to register layer: write /var/lib/docker/overlay2/...: no space left on device', expectedCause: 'docker_storage_full' },
  { name: 'Docker : base pas prête au démarrage', platform: 'docker', description: 'L’API redémarre en boucle au lancement du compose', symptoms: [], evidence: 'Error: connect ECONNREFUSED 172.18.0.2:5432', expectedCause: 'docker_dependency_not_ready' },
  { name: 'Docker : données perdues après mise à jour', platform: 'docker', description: 'Après la nouvelle image, la base est vide : toutes les données ont disparu', symptoms: [], evidence: '', expectedCause: 'docker_volume_missing' },
  { name: 'Docker : image arm64 sur un serveur amd64', platform: 'docker', description: 'Le conteneur s’arrête aussitôt', symptoms: [], evidence: 'exec /usr/local/bin/docker-entrypoint.sh: exec format error', expectedCause: 'docker_bad_entrypoint' },
];
