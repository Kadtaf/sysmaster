// Fiches commandes Docker. Mêmes exigences P-1 que les fiches Linux et Windows
// (vérifiées par apps/api/test/contenu.spec.ts).
const dockerDoc = (path, title) => ({
  title: `${title} (documentation Docker)`,
  url: `https://docs.docker.com/reference/cli/docker/${path}/`,
  publisher: 'Docker',
});

export default [
  {
    slug: 'docker-ps', name: 'docker ps', platform: 'docker', shell: 'bash', difficulty: 'beginner', requiresAdmin: false,
    summary: 'Liste les conteneurs, avec leur état, leur image, leurs ports publiés et depuis quand ils tournent.',
    history: 'Présente depuis les premières versions de Docker (2013). Son nom reprend la commande Unix ps ; docker container ls est l’alias moderne.',
    internals: 'Le client interroge le démon Docker (dockerd) par son API. Le démon renvoie l’état de chaque conteneur : en cours, arrêté avec un code de sortie, en redémarrage, ou en attente de vérification de santé (healthcheck).',
    syntax: 'docker ps [-a] [--filter …] [--format …]',
    why: 'Savoir en une commande si le conteneur d’une application tourne, s’il redémarre en boucle, ou s’il s’est arrêté et avec quel code.',
    whenToUse: 'Au début de tout diagnostic d’application conteneurisée. Pour la cause d’un arrêt, docker logs ; pour le détail de la configuration, docker inspect.',
    context: 'Accès au démon Docker : appartenance au groupe docker ou sudo. Appartenir au groupe docker équivaut à des droits root sur la machine.',
    riskLevel: 'none',
    risks: [{ level: 'none', text: 'Lecture seule.' }],
    bestPractices: [
      'Ajouter -a pour voir aussi les conteneurs arrêtés : c’est souvent eux qui posent problème.',
      'Lire la colonne STATUS : « Restarting » ou « Exited (137) » sont des signaux à creuser.',
      'Utiliser --format pour une sortie compacte : docker ps --format \'{{.Names}}\\t{{.Status}}\\t{{.Ports}}\'.',
    ],
    commonErrors: [
      { error: 'permission denied while trying to connect to the Docker daemon socket', cause: 'Le compte n’a pas accès au démon (pas dans le groupe docker).', fix: 'Utiliser sudo, ou demander l’ajout au groupe docker en sachant qu’il donne de fait les droits root.' },
      { error: 'Exited (137)', cause: 'Le conteneur a été tué par le signal 9 : souvent un manque de mémoire (OOM) ou un arrêt forcé.', fix: 'Vérifier avec docker inspect (State.OOMKilled) et la limite de mémoire du conteneur.' },
    ],
    parameters: [
      { flag: '-a', description: 'Inclut les conteneurs arrêtés.', riskLevel: 'none' },
      { flag: '--filter status=exited', description: 'Filtre par état, nom, image, label…', riskLevel: 'none' },
      { flag: '--format', description: 'Choisit les colonnes affichées (modèle Go).', riskLevel: 'none' },
      { flag: '-q', description: 'N’affiche que les identifiants.', riskLevel: 'none' },
    ],
    examples: [
      { title: 'L’application ne répond plus : son conteneur tourne-t-il ?', code: 'docker ps -a --format \'table {{.Names}}\\t{{.Status}}\\t{{.Ports}}\'', explanation: 'On voit d’un coup d’œil si le conteneur est en marche, arrêté (avec son code de sortie) ou en redémarrage permanent, et sur quel port il est publié.', isRealCase: true },
    ],
    alternatives: [
      { slug: 'docker-logs', note: 'Pour comprendre pourquoi un conteneur s’est arrêté.' },
      { slug: 'docker-inspect', note: 'Pour le détail de l’état et de la configuration.' },
    ],
    sources: [dockerDoc('container/ls', 'docker container ls')],
  },

  {
    slug: 'docker-exec', name: 'docker exec', platform: 'docker', shell: 'bash', difficulty: 'intermediate', requiresAdmin: false,
    summary: 'Lance une commande à l’intérieur d’un conteneur en cours d’exécution, par exemple un shell pour l’examiner.',
    history: 'Ajoutée dans Docker 1.3 (2014), elle a remplacé les bricolages avec nsenter pour entrer dans un conteneur.',
    internals: 'docker exec crée un nouveau processus dans les espaces de noms (namespaces) et les groupes de contrôle (cgroups) du conteneur : il voit le même système de fichiers, le même réseau et les mêmes processus que l’application.',
    syntax: 'docker exec [-it] [-u utilisateur] conteneur commande',
    why: 'Vérifier depuis l’intérieur ce que voit l’application : sa configuration, sa résolution DNS, l’accès à la base de données.',
    whenToUse: 'Pour un diagnostic ponctuel. Une correction faite à l’intérieur d’un conteneur disparaît à sa recréation : la reporter dans l’image ou la configuration.',
    context: 'Accès au démon Docker. Le conteneur doit tourner. Les images minimales n’ont parfois ni bash ni outils de diagnostic.',
    riskLevel: 'high',
    risks: [
      { level: 'none', text: 'Une commande de lecture (cat, env, ls) ne change rien.' },
      { level: 'high', text: 'Les modifications faites à l’intérieur agissent sur l’application en production, sans trace, et sont perdues à la recréation du conteneur : on croit avoir corrigé, la panne revient au prochain déploiement.' },
    ],
    bestPractices: [
      'Se limiter à observer ; corriger dans l’image, le fichier compose ou les variables, puis redéployer.',
      'Essayer sh si bash est absent.',
      'Éviter -u root sauf nécessité : rester sous l’utilisateur de l’application.',
    ],
    commonErrors: [
      { error: 'OCI runtime exec failed: exec: "bash": executable file not found in $PATH', cause: 'L’image ne contient pas bash (Alpine, image minimale).', fix: 'Utiliser sh, ou lancer un conteneur de diagnostic sur le même réseau (docker run --rm -it --network container:nom image-outils).' },
      { error: 'Error response from daemon: Container … is not running', cause: 'Le conteneur est arrêté ou redémarre en boucle.', fix: 'Lire docker logs pour la cause ; exec n’est possible que sur un conteneur en marche.' },
    ],
    parameters: [
      { flag: '-it', description: 'Session interactive avec terminal.', riskLevel: 'low' },
      { flag: '-u utilisateur', description: 'Exécute sous un autre utilisateur (root par exemple).', riskLevel: 'medium' },
      { flag: '-e NOM=valeur', description: 'Ajoute une variable d’environnement à cette commande.', riskLevel: 'low' },
      { flag: '-w répertoire', description: 'Répertoire de travail.', riskLevel: 'none' },
    ],
    examples: [
      { title: 'L’application joint-elle sa base de données depuis son conteneur ?', code: 'docker exec -it api sh -c \'getent hosts db && nc -zv -w 3 db 5432\'', explanation: 'On teste depuis le point de vue exact de l’application : résolution du nom du service et ouverture du port. Un échec ici et pas depuis l’hôte pointe vers le réseau Docker.', isRealCase: true },
    ],
    alternatives: [
      { slug: 'docker-logs', note: 'Pour lire ce que l’application écrit, sans entrer dans le conteneur.' },
      { slug: 'docker-inspect', note: 'Pour lire la configuration sans exécuter de commande à l’intérieur.' },
    ],
    sources: [dockerDoc('container/exec', 'docker container exec')],
  },

  {
    slug: 'docker-inspect', name: 'docker inspect', platform: 'docker', shell: 'bash', difficulty: 'intermediate', requiresAdmin: false,
    summary: 'Affiche toute la configuration et l’état d’un conteneur, d’une image, d’un réseau ou d’un volume, au format JSON.',
    history: 'Présente depuis les premières versions de Docker (2013).',
    internals: 'Le démon renvoie l’objet complet tel qu’il le connaît : variables d’environnement, montages, réseaux et adresses, politique de redémarrage, état (code de sortie, arrêt pour manque de mémoire, santé). --format en extrait un champ avec un modèle Go.',
    syntax: 'docker inspect [--format \'{{…}}\'] objet…',
    why: 'Répondre précisément à « pourquoi ce conteneur s’est-il arrêté ? », « quel volume utilise-t-il ? », « quelle adresse a-t-il ? » sans entrer dedans.',
    whenToUse: 'Après docker ps, pour le détail. Pour les journaux de l’application, docker logs.',
    context: 'Accès au démon Docker.',
    riskLevel: 'low',
    risks: [
      { level: 'none', text: 'Lecture seule.' },
      { level: 'low', text: 'La sortie contient les variables d’environnement, donc souvent des mots de passe et jetons : ne pas la coller telle quelle dans un ticket.' },
    ],
    bestPractices: [
      'Extraire seulement le champ utile avec --format.',
      'Masquer la section Config.Env avant de partager une sortie.',
      'Pour l’état d’un arrêt : {{json .State}}.',
    ],
    commonErrors: [
      { error: 'Error: No such object: nom', cause: 'Nom ou identifiant inexact, ou objet supprimé.', fix: 'Vérifier le nom avec docker ps -a (conteneurs), docker images ou docker volume ls.' },
    ],
    parameters: [
      { flag: '--format \'{{json .State}}\'', description: 'Extrait l’état : code de sortie, OOMKilled, santé, dates.', riskLevel: 'none' },
      { flag: '--format \'{{json .Mounts}}\'', description: 'Volumes et répertoires montés.', riskLevel: 'none' },
      { flag: '--format \'{{json .NetworkSettings.Networks}}\'', description: 'Réseaux et adresses IP.', riskLevel: 'none' },
      { flag: '--type', description: 'Précise le type d’objet si le nom est ambigu.', riskLevel: 'none' },
    ],
    examples: [
      { title: 'Le conteneur a-t-il été tué par manque de mémoire ?', code: 'docker inspect --format \'{{.State.ExitCode}} OOMKilled={{.State.OOMKilled}} fin={{.State.FinishedAt}}\' api\ndocker inspect --format \'{{.HostConfig.Memory}}\' api', explanation: 'OOMKilled=true et un code 137 confirment l’arrêt par manque de mémoire ; la limite configurée (en octets, 0 = aucune) dit s’il faut l’augmenter ou corriger une fuite.', isRealCase: true },
    ],
    alternatives: [
      { slug: 'docker-ps', note: 'Pour la vue d’ensemble avant le détail.' },
      { slug: 'docker-stats', note: 'Pour la consommation de mémoire en direct.' },
    ],
    sources: [dockerDoc('inspect', 'docker inspect')],
  },

  {
    slug: 'docker-compose', name: 'docker compose', platform: 'docker', shell: 'bash', difficulty: 'intermediate', requiresAdmin: false,
    summary: 'Démarre, arrête et met à jour une application composée de plusieurs conteneurs décrits dans un fichier compose.yaml.',
    history: 'Né de l’outil Fig (2013), racheté par Docker, réécrit en Go et intégré au client comme « docker compose » (version 2, 2021).',
    internals: 'Compose lit le fichier, calcule l’état voulu (services, réseaux, volumes) et le compare à l’existant : il crée ce qui manque, recrée les conteneurs dont la configuration a changé et laisse les autres en place.',
    syntax: 'docker compose [-f fichier] up -d | ps | logs | pull | down',
    why: 'Déployer et mettre à jour une application (web, base de données, cache) de façon reproductible, avec une seule commande et un seul fichier versionné.',
    whenToUse: 'Sur un serveur ou un poste de développement. Pour plusieurs serveurs et la haute disponibilité, un orchestrateur (Kubernetes) prend le relais.',
    context: 'Accès au démon Docker. À lancer depuis le répertoire du fichier compose (ou avec -f).',
    riskLevel: 'critical',
    risks: [
      { level: 'none', text: 'ps, logs et config ne font que lire.' },
      { level: 'medium', text: 'up -d recrée les conteneurs dont la configuration a changé : courte interruption du service concerné.' },
      { level: 'critical', text: 'down -v supprime aussi les volumes nommés : les données de la base de données sont effacées.' },
    ],
    bestPractices: [
      'Valider le fichier avant de l’appliquer : docker compose config.',
      'Ne jamais ajouter -v à down sans avoir une sauvegarde vérifiée des volumes.',
      'Mettre à jour en deux temps : pull, puis up -d.',
      'Garder les secrets dans un fichier .env non versionné ou des secrets Docker.',
    ],
    commonErrors: [
      { error: 'Bind for 0.0.0.0:80 failed: port is already allocated', cause: 'Un autre conteneur ou service de l’hôte utilise déjà ce port.', fix: 'Trouver qui l’occupe (ss -ltnp ou docker ps) et changer le port publié ou arrêter l’autre service.' },
      { error: 'La base de données est vide après un redémarrage', cause: 'docker compose down -v a supprimé le volume, ou les données n’étaient pas dans un volume.', fix: 'Restaurer depuis la sauvegarde ; déclarer un volume nommé pour les données et ne plus utiliser -v.' },
    ],
    parameters: [
      { flag: 'up -d', description: 'Crée ou met à jour les services, en arrière-plan.', riskLevel: 'medium' },
      { flag: 'ps / logs -f', description: 'État des services, journaux en direct.', riskLevel: 'none' },
      { flag: 'pull', description: 'Télécharge les nouvelles versions des images.', riskLevel: 'low' },
      { flag: 'config', description: 'Affiche la configuration finale, après variables.', riskLevel: 'none' },
      { flag: 'down', description: 'Arrête et supprime conteneurs et réseaux (pas les volumes).', riskLevel: 'medium' },
      { flag: 'down -v', description: 'Supprime aussi les volumes nommés.', riskLevel: 'critical' },
    ],
    examples: [
      { title: 'Mettre à jour une application sans perdre ses données', code: 'docker compose config --quiet && echo OK\ndocker compose pull\ndocker compose up -d\ndocker compose ps', explanation: 'On valide le fichier, on récupère les nouvelles images, puis up -d ne recrée que les services modifiés ; les volumes restent en place. ps confirme que tout est reparti.', isRealCase: true },
    ],
    alternatives: [
      { slug: 'docker-ps', note: 'Pour voir tous les conteneurs de la machine, pas seulement ceux du projet.' },
      { slug: 'docker-logs', note: 'Pour les journaux d’un seul conteneur.' },
    ],
    sources: [dockerDoc('compose', 'docker compose')],
  },

  {
    slug: 'docker-system-prune', name: 'docker system prune', platform: 'docker', shell: 'bash', difficulty: 'intermediate', requiresAdmin: false,
    summary: 'Libère de l’espace disque en supprimant conteneurs arrêtés, réseaux inutilisés, images orphelines et cache de construction.',
    history: 'Ajoutée dans Docker 1.13 (2017) avec docker system df, pour répondre aux disques remplis par les images et couches accumulées.',
    internals: 'Le démon supprime les objets qui ne sont référencés par aucun conteneur en cours : conteneurs arrêtés, réseaux sans conteneur, images « dangling » (sans nom) et cache de build. -a étend aux images non utilisées ; --volumes aux volumes non attachés.',
    syntax: 'docker system df   |   docker system prune [-a] [--volumes] [--filter until=24h]',
    why: '/var/lib/docker grossit avec chaque déploiement ; un disque plein arrête tous les conteneurs et parfois le système.',
    whenToUse: 'Quand docker system df montre beaucoup d’espace récupérable. Sur un serveur, préférer des nettoyages ciblés (image prune, builder prune) à un prune global avec --volumes.',
    context: 'Accès au démon Docker.',
    riskLevel: 'critical',
    risks: [
      { level: 'medium', text: 'Les conteneurs arrêtés sont supprimés : un conteneur arrêté exprès (tâche ponctuelle, service en pause) disparaît avec sa configuration.' },
      { level: 'high', text: '-a supprime toutes les images non utilisées : le prochain redémarrage devra les retélécharger, ce qui échoue si le registre est injoignable.' },
      { level: 'critical', text: '--volumes supprime les volumes non attachés à un conteneur en marche : les données d’une base arrêtée à ce moment-là sont perdues.' },
    ],
    bestPractices: [
      'Commencer par docker system df pour voir ce qui occupe la place.',
      'Ne jamais ajouter --volumes sur un serveur sans sauvegarde vérifiée.',
      'Limiter à l’ancien : --filter until=168h ne touche que ce qui a plus d’une semaine.',
      'Préférer docker image prune et docker builder prune, plus ciblés.',
    ],
    commonErrors: [
      { error: 'Les données d’une base ont disparu après un nettoyage', cause: 'Le conteneur de la base était arrêté et le prune incluait --volumes.', fix: 'Restaurer depuis la sauvegarde ; ne plus utiliser --volumes, et nettoyer les volumes un par un (docker volume ls puis docker volume rm).' },
    ],
    parameters: [
      { flag: 'df', description: 'Affiche l’espace utilisé et récupérable (commande séparée).', riskLevel: 'none' },
      { flag: '(sans option)', description: 'Conteneurs arrêtés, réseaux inutilisés, images orphelines, cache.', riskLevel: 'medium' },
      { flag: '-a', description: 'Toutes les images non utilisées par un conteneur.', riskLevel: 'high' },
      { flag: '--volumes', description: 'Aussi les volumes non attachés.', riskLevel: 'critical' },
      { flag: '--filter until=168h', description: 'Seulement ce qui a plus d’une semaine.', riskLevel: 'low' },
    ],
    examples: [
      { title: 'Le disque du serveur Docker est plein', code: 'docker system df\ndocker builder prune --filter until=168h -f\ndocker image prune -a --filter until=168h -f\ndocker system df', explanation: 'On mesure, puis on supprime seulement le cache de construction et les images inutilisées de plus d’une semaine. Les volumes, donc les données, ne sont jamais touchés.', isRealCase: true },
    ],
    alternatives: [
      { slug: 'linux-du', note: 'Pour vérifier ce qui occupe /var/lib/docker et le reste du disque.' },
      { slug: 'linux-df', note: 'Pour l’espace libre de la partition avant et après.' },
    ],
    sources: [dockerDoc('system/prune', 'docker system prune'), dockerDoc('system/df', 'docker system df')],
  },

  {
    slug: 'docker-stats', name: 'docker stats', platform: 'docker', shell: 'bash', difficulty: 'beginner', requiresAdmin: false,
    summary: 'Affiche en direct la consommation de processeur, de mémoire, de réseau et de disque de chaque conteneur.',
    history: 'Ajoutée dans Docker 1.5 (2015).',
    internals: 'Le démon lit les compteurs des groupes de contrôle (cgroups) de chaque conteneur et les rafraîchit chaque seconde. La colonne MEM % est calculée par rapport à la limite du conteneur, ou à la mémoire de l’hôte s’il n’en a pas.',
    syntax: 'docker stats [--no-stream] [conteneur…]',
    why: 'Trouver le conteneur qui sature le processeur ou s’approche de sa limite de mémoire avant qu’il soit tué.',
    whenToUse: 'Pour une observation en direct sur un hôte. Pour un historique et des alertes, une vraie supervision (Prometheus, cAdvisor).',
    context: 'Accès au démon Docker.',
    riskLevel: 'none',
    risks: [{ level: 'none', text: 'Lecture seule.' }],
    bestPractices: [
      'Utiliser --no-stream pour une seule mesure, à joindre à un ticket.',
      'Comparer MEM USAGE à LIMIT : un conteneur à 95 % de sa limite sera bientôt tué.',
      'Cibler les conteneurs suspects plutôt que de tout afficher sur un hôte chargé.',
    ],
    commonErrors: [
      { error: 'MEM % très faible alors que le conteneur consomme beaucoup', cause: 'Aucune limite de mémoire n’est définie : le pourcentage est calculé sur toute la mémoire de l’hôte.', fix: 'Définir une limite (mem_limit ou --memory) pour protéger l’hôte et rendre la mesure lisible.' },
    ],
    parameters: [
      { flag: '--no-stream', description: 'Une seule mesure, puis s’arrête.', riskLevel: 'none' },
      { flag: '-a', description: 'Inclut les conteneurs arrêtés.', riskLevel: 'none' },
      { flag: '--format', description: 'Choisit les colonnes.', riskLevel: 'none' },
    ],
    examples: [
      { title: 'Quel conteneur ralentit le serveur ?', code: 'docker stats --no-stream --format \'table {{.Name}}\\t{{.CPUPerc}}\\t{{.MemUsage}}\\t{{.MemPerc}}\'', explanation: 'Une photo de la consommation de chaque conteneur : on repère celui qui monopolise le processeur ou frôle sa limite de mémoire.', isRealCase: true },
    ],
    alternatives: [
      { slug: 'linux-top', note: 'Pour la vue de l’hôte entier, processus par processus.' },
      { slug: 'docker-inspect', note: 'Pour la limite de mémoire configurée et l’éventuel arrêt OOM.' },
    ],
    sources: [dockerDoc('container/stats', 'docker container stats')],
  },
];
