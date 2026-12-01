// Fiches commandes, huitième lot : de quoi atteindre les 150 fiches visées pour le lancement.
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
const learn = (cmd) => ({
  title: `${cmd} (Microsoft Learn)`,
  url: `https://learn.microsoft.com/fr-fr/windows-server/administration/windows-commands/${cmd}`,
  publisher: 'Microsoft',
});

export default [
  {
    slug: 'linux-dd', name: 'dd', platform: 'linux', shell: 'bash', difficulty: 'expert', requiresAdmin: true,
    summary: 'Copie des données bloc par bloc : créer une clé USB démarrable, cloner un disque ou en faire une image.',
    history: 'Présente depuis Unix Version 5 (1974). Sa syntaxe en option=valeur vient du langage JCL des mainframes IBM ; on la surnomme « disk destroyer » à cause de ses erreurs fatales.',
    internals: 'dd lit l’entrée (if) par blocs de la taille demandée (bs) et les écrit tels quels dans la sortie (of), sans tenir compte des systèmes de fichiers. Écrire sur un périphérique remplace son contenu octet par octet, table de partitions comprise.',
    syntax: 'sudo dd if=source of=destination bs=4M status=progress conv=fsync',
    why: 'Copier une image disque exactement, octet pour octet, là où une copie de fichiers ne suffit pas (secteur de démarrage, partitions).',
    whenToUse: 'Pour écrire une image sur une clé USB ou faire une image brute d’un disque sain. Pour un disque qui présente des erreurs, ddrescue, qui gère les secteurs illisibles ; pour copier des fichiers, rsync.',
    context: 'Root pour lire ou écrire un périphérique. Le disque de destination ne doit pas être monté.',
    riskLevel: 'critical',
    risks: [
      { level: 'critical', text: 'Inverser if et of, ou viser /dev/sda au lieu de /dev/sdb, écrase le disque système ou des données sans confirmation ni retour possible.' },
      { level: 'medium', text: 'Sans conv=fsync, la commande peut se terminer alors que les données sont encore en mémoire : retirer la clé trop tôt donne une copie corrompue.' },
    ],
    bestPractices: [
      'Identifier le périphérique de destination avec lsblk juste avant, par sa taille et son modèle.',
      'Relire la ligne entière, en particulier of=, avant d’appuyer sur Entrée.',
      'Ajouter status=progress et conv=fsync.',
      'Vérifier l’empreinte de l’image source avant de l’écrire.',
    ],
    commonErrors: [
      { error: 'dd: failed to open \'/dev/sdb\': Permission denied', cause: 'Commande lancée sans droits root.', fix: 'Relancer avec sudo, après avoir revérifié la cible.' },
      { error: 'Le système ne démarre plus après un dd', cause: 'La destination était le disque système (of=/dev/sda par erreur).', fix: 'Réinstaller ou restaurer depuis la sauvegarde ; à l’avenir, vérifier la cible avec lsblk juste avant.' },
    ],
    parameters: [
      { flag: 'if=source', description: 'Fichier ou périphérique lu.', riskLevel: 'none' },
      { flag: 'of=destination', description: 'Fichier ou périphérique écrit, écrasé sans confirmation.', riskLevel: 'critical' },
      { flag: 'bs=4M', description: 'Taille des blocs (accélère la copie).', riskLevel: 'none' },
      { flag: 'status=progress', description: 'Affiche l’avancement.', riskLevel: 'none' },
      { flag: 'conv=fsync', description: 'Force l’écriture physique avant de terminer.', riskLevel: 'none' },
    ],
    examples: [
      { title: 'Créer une clé USB d’installation sans se tromper de disque', code: 'lsblk -o NAME,SIZE,MODEL,TRAN     # la clé : 32G, TRAN usb\nsha256sum -c --ignore-missing SHA256SUMS\nsudo dd if=installateur.iso of=/dev/sdc bs=4M status=progress conv=fsync', explanation: 'La colonne TRAN permet de reconnaître la clé USB ; l’empreinte garantit l’image ; conv=fsync assure que tout est écrit avant de retirer la clé.', isRealCase: true },
    ],
    alternatives: [
      { slug: 'linux-lsblk', note: 'Pour identifier la cible avant d’écrire.' },
      { slug: 'linux-rsync', note: 'Pour copier des fichiers plutôt qu’un disque entier.' },
    ],
    sources: [man('dd')],
  },

  {
    slug: 'linux-chattr', name: 'chattr', platform: 'linux', shell: 'bash', difficulty: 'advanced', requiresAdmin: true,
    summary: 'Pose des attributs spéciaux sur un fichier : immuable (personne, même root, ne peut le modifier) ou ajout seul.',
    history: 'Fait partie d’e2fsprogs depuis 1993 ; les attributs sont aujourd’hui pris en charge par ext4, XFS et Btrfs.',
    internals: 'Les attributs sont des drapeaux de l’inode, distincts des droits rwx. Avec +i, le noyau refuse toute modification, suppression ou renommage, même à root, tant que l’attribut n’est pas retiré. Avec +a, seul l’ajout en fin de fichier est permis. lsattr les affiche.',
    syntax: 'sudo chattr +i|-i|+a|-a fichier   |   lsattr fichier',
    why: 'Protéger un fichier critique contre une modification accidentelle, ou un journal contre l’effacement de ses lignes.',
    whenToUse: 'Pour quelques fichiers sensibles. Pour gérer qui peut écrire, les droits classiques (chmod, chown) suffisent dans la plupart des cas.',
    context: 'Root, sur un système de fichiers qui gère ces attributs.',
    riskLevel: 'medium',
    risks: [
      { level: 'medium', text: 'Un fichier immuable oublié empêche les mises à jour de paquets ou de configuration, avec des erreurs « Operation not permitted » déroutantes, même pour root.' },
      { level: 'low', text: 'L’attribut ne protège pas contre un attaquant root, qui peut le retirer : c’est un garde-fou, pas une sécurité absolue.' },
    ],
    bestPractices: [
      'Documenter chaque fichier rendu immuable et la raison.',
      'Penser à lsattr quand root reçoit « Operation not permitted ».',
      'Retirer l’attribut (-i) avant une mise à jour, puis le remettre.',
    ],
    commonErrors: [
      { error: 'rm: cannot remove \'fichier\': Operation not permitted (même en root)', cause: 'Le fichier a l’attribut immuable (i).', fix: 'Vérifier avec lsattr fichier, puis sudo chattr -i fichier si la modification est voulue.' },
    ],
    parameters: [
      { flag: '+i / -i', description: 'Rend le fichier immuable, ou retire cette protection.', riskLevel: 'medium' },
      { flag: '+a / -a', description: 'Autorise seulement l’ajout en fin de fichier.', riskLevel: 'medium' },
      { flag: '-R', description: 'Récursif sur un répertoire.', riskLevel: 'medium' },
      { flag: 'lsattr', description: 'Affiche les attributs (commande associée).', riskLevel: 'none' },
    ],
    examples: [
      { title: 'Comprendre un « Operation not permitted » en root', code: 'sudo rm /etc/resolv.conf     # échoue\nlsattr /etc/resolv.conf      # ----i---------e---\nsudo chattr -i /etc/resolv.conf', explanation: 'Le i dans lsattr explique le refus. On retire l’attribut seulement si la modification est voulue, en sachant qui l’avait posé et pourquoi.', isRealCase: true },
    ],
    alternatives: [
      { slug: 'linux-chmod', note: 'Pour les droits classiques de lecture et d’écriture.' },
      { slug: 'linux-stat', note: 'Pour les autres métadonnées du fichier.' },
    ],
    sources: [man('chattr'), man('lsattr')],
  },

  {
    slug: 'linux-findmnt', name: 'findmnt', platform: 'linux', shell: 'bash', difficulty: 'beginner', requiresAdmin: false,
    summary: 'Affiche les systèmes de fichiers montés sous forme d’arbre, et vérifie la syntaxe de /etc/fstab.',
    history: 'Ajoutée à util-linux en 2010, elle remplace la lecture brute de /proc/mounts et de la sortie de mount.',
    internals: 'findmnt lit /proc/self/mountinfo (ce qui est monté) et /etc/fstab (ce qui devrait l’être). --verify contrôle fstab : volumes introuvables, options inconnues, points de montage absents.',
    syntax: 'findmnt [point|périphérique] [-t type]   |   sudo findmnt --verify',
    why: 'Savoir précisément ce qui est monté où et avec quelles options (lecture seule ?), et éviter qu’une erreur dans fstab bloque le prochain démarrage.',
    whenToUse: 'Pour inspecter les montages ou après toute modification de /etc/fstab. Pour l’espace libre, df ; pour les disques, lsblk.',
    context: 'Disponible partout, sans droits pour l’affichage.',
    riskLevel: 'none',
    risks: [{ level: 'none', text: 'Lecture et vérification seulement.' }],
    bestPractices: [
      'Lancer findmnt --verify après chaque modification de /etc/fstab, avant de redémarrer.',
      'Vérifier l’option ro sur un volume qui refuse les écritures.',
      'Filtrer par type (-t ext4,xfs) pour masquer les montages virtuels.',
    ],
    commonErrors: [
      { error: '[E] unreachable source: UUID=…', cause: 'fstab cite un volume qui n’existe pas (disque retiré, UUID mal copié).', fix: 'Corriger l’UUID (blkid) ou ajouter nofail si le volume est optionnel, avant le prochain redémarrage.' },
    ],
    parameters: [
      { flag: 'point', description: 'Affiche un seul point de montage.', riskLevel: 'none' },
      { flag: '-t type', description: 'Filtre par type de système de fichiers.', riskLevel: 'none' },
      { flag: '--verify', description: 'Vérifie /etc/fstab.', riskLevel: 'none' },
      { flag: '-o colonnes', description: 'Colonnes affichées (TARGET, SOURCE, FSTYPE, OPTIONS).', riskLevel: 'none' },
    ],
    examples: [
      { title: 'Le volume refuse les écritures : est-il en lecture seule ?', code: 'findmnt /srv/data -o TARGET,SOURCE,FSTYPE,OPTIONS', explanation: 'Si OPTIONS commence par ro, le noyau a remonté le volume en lecture seule, souvent après des erreurs : regarder dmesg avant toute autre action.', isRealCase: true },
    ],
    alternatives: [
      { slug: 'linux-mount', note: 'Pour monter ou remonter un volume.' },
      { slug: 'linux-df', note: 'Pour l’espace libre des volumes montés.' },
    ],
    sources: [man('findmnt', 8)],
  },

  {
    slug: 'linux-getent', name: 'getent', platform: 'linux', shell: 'bash', difficulty: 'intermediate', requiresAdmin: false,
    summary: 'Interroge les bases du système (comptes, groupes, noms d’hôtes) exactement comme le font les programmes, annuaire compris.',
    history: 'Issue de la glibc et de Solaris (années 1990). Elle reflète la configuration de /etc/nsswitch.conf.',
    internals: 'getent passe par le Name Service Switch, qui consulte dans l’ordre configuré les fichiers locaux (/etc/passwd, /etc/hosts), le DNS, et éventuellement un annuaire (SSSD, LDAP, Active Directory).',
    syntax: 'getent passwd|group|hosts [clé]',
    why: 'Comprendre pourquoi une application ne trouve pas un utilisateur de l’annuaire ou résout un nom différemment de dig : getent voit ce que voit l’application.',
    whenToUse: 'Pour vérifier un compte ou un nom tel que le système le résout. Pour interroger un serveur DNS précis, dig ; pour les détails d’un compte local, id.',
    context: 'Disponible partout, sans droits.',
    riskLevel: 'none',
    risks: [{ level: 'none', text: 'Lecture seule.' }],
    bestPractices: [
      'Comparer getent hosts nom et dig nom : une différence vient de /etc/hosts ou de l’ordre dans nsswitch.conf.',
      'Utiliser getent passwd utilisateur pour vérifier qu’un compte d’annuaire est visible.',
      'Éviter getent passwd sans clé sur un gros annuaire : la liste peut être très longue.',
    ],
    commonErrors: [
      { error: 'getent passwd nom ne renvoie rien pour un compte d’annuaire', cause: 'SSSD ou le lien avec l’annuaire ne fonctionne pas, ou le compte est filtré.', fix: 'Vérifier le service (systemctl status sssd) et ses journaux ; vider son cache (sss_cache -E) après correction.' },
    ],
    parameters: [
      { flag: 'passwd [nom]', description: 'Comptes utilisateurs.', riskLevel: 'none' },
      { flag: 'group [nom]', description: 'Groupes et leurs membres.', riskLevel: 'none' },
      { flag: 'hosts nom', description: 'Résolution de nom selon nsswitch.conf.', riskLevel: 'none' },
      { flag: 'ahosts nom', description: 'Toutes les adresses (IPv4 et IPv6).', riskLevel: 'none' },
    ],
    examples: [
      { title: 'L’application résout le nom de la base vers la mauvaise adresse', code: 'getent hosts db.interne\ndig +short db.interne\ngrep db.interne /etc/hosts', explanation: 'Si getent et dig diffèrent, une ancienne entrée de /etc/hosts l’emporte sur le DNS : c’est elle qu’il faut corriger.', isRealCase: true },
    ],
    alternatives: [
      { slug: 'linux-dig', note: 'Pour interroger directement un serveur DNS.' },
      { slug: 'linux-resolvectl', note: 'Pour voir quels serveurs DNS le système utilise.' },
    ],
    sources: [man('getent'), man('nsswitch.conf', 5)],
  },

  {
    slug: 'linux-ethtool', name: 'ethtool', platform: 'linux', shell: 'bash', difficulty: 'advanced', requiresAdmin: false,
    summary: 'Affiche et règle les paramètres d’une carte réseau : vitesse et duplex du lien, pilote, erreurs matérielles.',
    history: 'Créé en 1998 pour les cartes Ethernet sous Linux, aujourd’hui maintenu avec le noyau.',
    internals: 'ethtool dialogue avec le pilote de la carte (interface ethtool du noyau, désormais via netlink). Il expose la vitesse négociée, le duplex, l’état du lien, la version du pilote et du micrologiciel, et des compteurs d’erreurs propres au matériel.',
    syntax: 'ethtool interface   |   ethtool -S interface   |   ethtool -i interface',
    why: 'Détecter un lien négocié en 100 Mb/s au lieu de 1 Gb/s, ou des erreurs CRC qui trahissent un câble ou une prise défectueux.',
    whenToUse: 'Pour une lenteur réseau limitée à une machine. Pour les adresses et routes, ip ; pour le chemin réseau, mtr.',
    context: 'La lecture est souvent possible sans root ; les modifications (-s) demandent root.',
    riskLevel: 'high',
    risks: [
      { level: 'none', text: 'ethtool, -i et -S ne font que lire.' },
      { level: 'high', text: 'Forcer la vitesse ou le duplex (-s) sur une interface distante peut couper le lien et l’accès à la machine.' },
    ],
    bestPractices: [
      'Laisser l’autonégociation activée, des deux côtés.',
      'Comparer les compteurs d’erreurs (-S) à quelques minutes d’intervalle : c’est leur augmentation qui compte.',
      'Changer de câble ou de port avant de modifier des réglages.',
    ],
    commonErrors: [
      { error: 'Speed: 100Mb/s sur une carte gigabit', cause: 'Câble abîmé ou de mauvaise catégorie, ou port du commutateur limité.', fix: 'Changer le câble, tester un autre port, vérifier la configuration du commutateur.' },
    ],
    parameters: [
      { flag: '(sans option)', description: 'Vitesse, duplex, autonégociation, état du lien.', riskLevel: 'none' },
      { flag: '-i', description: 'Pilote et micrologiciel.', riskLevel: 'none' },
      { flag: '-S', description: 'Statistiques détaillées de la carte (erreurs, pertes).', riskLevel: 'none' },
      { flag: '-s speed … duplex …', description: 'Force la vitesse et le duplex.', riskLevel: 'high' },
    ],
    examples: [
      { title: 'Le serveur est lent sur le réseau : le lien est-il bon ?', code: 'ethtool ens192 | grep -E \'Speed|Duplex|Link detected\'\nethtool -S ens192 | grep -iE \'err|drop|crc\' | grep -v \': 0$\'', explanation: 'Une vitesse inférieure à l’attendu ou des compteurs d’erreurs non nuls (CRC surtout) désignent un problème physique : câble, prise ou port.', isRealCase: true },
    ],
    alternatives: [
      { slug: 'linux-ip', note: 'Pour les adresses, routes et l’état logique des interfaces.' },
      { slug: 'windows-get-netadapter', note: 'Équivalent sous Windows.' },
    ],
    sources: [man('ethtool', 8)],
  },

  {
    slug: 'docker-cp', name: 'docker cp', platform: 'docker', shell: 'bash', difficulty: 'beginner', requiresAdmin: false,
    summary: 'Copie des fichiers entre un conteneur et l’hôte, dans un sens ou dans l’autre.',
    history: 'Présente depuis 2013 ; la copie de l’hôte vers le conteneur a été ajoutée dans Docker 1.8 (2015).',
    internals: 'Le démon lit ou écrit directement dans le système de fichiers du conteneur, même arrêté. Les fichiers copiés vers un conteneur vont dans sa couche modifiable : ils disparaissent quand le conteneur est recréé.',
    syntax: 'docker cp conteneur:/chemin destination   |   docker cp source conteneur:/chemin',
    why: 'Récupérer un fichier de diagnostic (journal, export, vidage) produit dans un conteneur, sans avoir à y installer d’outil.',
    whenToUse: 'Pour récupérer un fichier ponctuel. Pour des données durables ou partagées, un volume ; pour modifier la configuration, l’image ou le fichier compose.',
    context: 'Accès au démon Docker.',
    riskLevel: 'medium',
    risks: [
      { level: 'low', text: 'Copier depuis le conteneur ne le modifie pas.' },
      { level: 'medium', text: 'Copier vers un conteneur écrase les fichiers existants, et la modification est perdue à la recréation : on croit avoir corrigé, la panne revient.' },
    ],
    bestPractices: [
      'Utiliser docker cp surtout dans le sens conteneur vers hôte.',
      'Reporter toute correction dans l’image ou la configuration versionnée.',
      'Protéger les fichiers récupérés s’ils contiennent des données sensibles.',
    ],
    commonErrors: [
      { error: 'Error response from daemon: Could not find the file /app/logs/app.log in container api', cause: 'Chemin inexact, ou fichier écrit ailleurs (souvent sur la sortie standard plutôt que dans un fichier).', fix: 'Vérifier le chemin avec docker exec api ls /app/logs, ou lire docker logs si l’application écrit sur la sortie standard.' },
    ],
    parameters: [
      { flag: 'conteneur:/chemin destination', description: 'Copie du conteneur vers l’hôte.', riskLevel: 'low' },
      { flag: 'source conteneur:/chemin', description: 'Copie de l’hôte vers le conteneur.', riskLevel: 'medium' },
      { flag: '-a', description: 'Conserve propriétaire et groupe.', riskLevel: 'low' },
    ],
    examples: [
      { title: 'Récupérer un vidage mémoire produit par l’application', code: 'docker cp api:/tmp/heapdump-2026-12-01.hprof ./\nls -lh heapdump-2026-12-01.hprof', explanation: 'Le fichier est copié sur l’hôte pour être analysé avec les outils habituels, sans rien installer dans le conteneur.', isRealCase: true },
    ],
    alternatives: [
      { slug: 'docker-exec', note: 'Pour examiner le fichier sur place.' },
      { slug: 'docker-logs', note: 'Quand l’application écrit sur la sortie standard plutôt que dans un fichier.' },
    ],
    sources: [{ title: 'docker container cp (documentation Docker)', url: 'https://docs.docker.com/reference/cli/docker/container/cp/', publisher: 'Docker' }],
  },

  {
    slug: 'kubernetes-kubectl-exec', name: 'kubectl exec', platform: 'kubernetes', shell: 'bash', difficulty: 'intermediate', requiresAdmin: false,
    summary: 'Exécute une commande dans un conteneur d’un pod, par exemple un shell pour l’examiner de l’intérieur.',
    history: 'Présente depuis les premières versions de kubectl (2014).',
    internals: 'L’API du cluster relaie la demande au kubelet du nœud, qui lance le processus dans le conteneur, avec ses espaces de noms, et fait suivre entrée et sortie.',
    syntax: 'kubectl exec -it <pod> [-c conteneur] [-n espace] -- commande',
    why: 'Vérifier depuis le point de vue exact de l’application : résolution DNS du cluster, accès à un service, fichiers de configuration montés.',
    whenToUse: 'Pour un diagnostic ponctuel. Les modifications faites dans un pod disparaissent à sa recréation ; pour les images sans shell, kubectl debug.',
    context: 'Droit RBAC pods/exec, souvent réservé aux équipes d’exploitation car il donne un accès étendu.',
    riskLevel: 'high',
    risks: [
      { level: 'none', text: 'Une commande de lecture ne change rien.' },
      { level: 'high', text: 'Les modifications faites à la main dans un pod de production ne sont tracées nulle part et disparaissent au prochain redémarrage.' },
    ],
    bestPractices: [
      'Se limiter à observer ; corriger dans le manifeste ou l’image puis redéployer.',
      'Préciser -c sur les pods à plusieurs conteneurs.',
      'Mettre -- avant la commande pour séparer ses options de celles de kubectl.',
    ],
    commonErrors: [
      { error: 'OCI runtime exec failed: exec: "sh": executable file not found', cause: 'Image minimale sans shell.', fix: 'Utiliser kubectl debug -it pod --image=busybox --target=conteneur pour un conteneur de diagnostic.' },
    ],
    parameters: [
      { flag: '-it', description: 'Session interactive.', riskLevel: 'low' },
      { flag: '-c conteneur', description: 'Conteneur visé dans le pod.', riskLevel: 'none' },
      { flag: '-- commande', description: 'Commande à exécuter.', riskLevel: 'high' },
    ],
    examples: [
      { title: 'Le pod joint-il le service de base de données ?', code: 'kubectl exec -n boutique api-7d9f8c6b5-x2k4q -- sh -c \'getent hosts postgres && nc -zv -w 3 postgres 5432\'', explanation: 'On teste la résolution du nom de service par le DNS du cluster puis l’ouverture du port, depuis le pod lui-même : un échec ici pointe vers le service ou une politique réseau.', isRealCase: true },
    ],
    alternatives: [
      { slug: 'docker-exec', note: 'Équivalent pour un conteneur Docker isolé.' },
      { slug: 'kubernetes-kubectl-logs', note: 'Pour lire les journaux sans entrer dans le pod.' },
    ],
    sources: [k8s('exec')],
  },

  {
    slug: 'kubernetes-kubectl-top', name: 'kubectl top', platform: 'kubernetes', shell: 'bash', difficulty: 'beginner', requiresAdmin: false,
    summary: 'Affiche la consommation actuelle de processeur et de mémoire des nœuds et des pods.',
    history: 'Ajoutée en 2016 avec Heapster, puis appuyée sur metrics-server.',
    internals: 'kubectl top interroge l’API de métriques, alimentée par metrics-server, qui collecte toutes les quelques dizaines de secondes l’usage mesuré par chaque kubelet. Ce sont des valeurs instantanées, sans historique.',
    syntax: 'kubectl top pods|nodes [-n espace] [--containers] [--sort-by=memory|cpu]',
    why: 'Repérer le pod qui consomme trop de mémoire avant qu’il soit tué, ou le nœud saturé qui ralentit tout le reste.',
    whenToUse: 'Pour une photo instantanée. Pour l’historique et les alertes, la supervision du cluster (Prometheus).',
    context: 'metrics-server installé dans le cluster ; droits de lecture sur les métriques.',
    riskLevel: 'none',
    risks: [{ level: 'none', text: 'Lecture seule.' }],
    bestPractices: [
      'Comparer l’usage aux limits du pod (kubectl describe) : près de la limite mémoire, il sera tué (OOMKilled).',
      'Trier avec --sort-by pour trouver les plus gourmands.',
      'Ajouter --containers pour les pods à plusieurs conteneurs.',
    ],
    commonErrors: [
      { error: 'error: Metrics API not available', cause: 'metrics-server n’est pas installé ou ne fonctionne pas.', fix: 'Installer metrics-server ou vérifier ses journaux (kubectl logs -n kube-system deploy/metrics-server).' },
    ],
    parameters: [
      { flag: 'pods / nodes', description: 'Consommation des pods ou des nœuds.', riskLevel: 'none' },
      { flag: '--sort-by=memory|cpu', description: 'Trie par consommation.', riskLevel: 'none' },
      { flag: '--containers', description: 'Détail par conteneur.', riskLevel: 'none' },
      { flag: '-A', description: 'Tous les espaces de noms.', riskLevel: 'none' },
    ],
    examples: [
      { title: 'Quel pod s’approche de sa limite mémoire ?', code: 'kubectl top pods -n boutique --sort-by=memory\nkubectl get pod api-7d9f8c6b5-x2k4q -n boutique -o jsonpath=\'{.spec.containers[*].resources.limits.memory}\'', explanation: 'Le premier pod de la liste et sa limite configurée : s’il en est proche, il risque d’être tué ; augmenter la limite ou corriger la fuite.', isRealCase: true },
    ],
    alternatives: [
      { slug: 'docker-stats', note: 'Équivalent pour des conteneurs Docker isolés.' },
      { slug: 'kubernetes-kubectl-describe', note: 'Pour voir les limits et un éventuel arrêt OOMKilled.' },
    ],
    sources: [k8s('top')],
  },

  {
    slug: 'windows-nltest', name: 'nltest', platform: 'windows', shell: 'cmd', difficulty: 'advanced', requiresAdmin: false,
    summary: 'Teste la relation entre un poste et son domaine : contrôleur utilisé, canal sécurisé, approbations.',
    history: 'Livrée avec Windows NT dans le Resource Kit, intégrée depuis Windows Server 2008 et les outils RSAT.',
    internals: 'Chaque ordinateur du domaine a un compte et un mot de passe machine, avec lequel il établit un canal sécurisé vers un contrôleur de domaine. nltest interroge le service Netlogon : quel contrôleur a été trouvé, si ce canal est valide.',
    syntax: 'nltest /dsgetdc:domaine   |   nltest /sc_query:domaine   |   nltest /sc_reset:domaine',
    why: 'Diagnostiquer l’erreur « la relation d’approbation entre cette station de travail et le domaine principal a échoué » et savoir quel contrôleur le poste utilise.',
    whenToUse: 'Quand un poste ne s’authentifie plus au domaine. Pour réparer le canal en PowerShell : Test-ComputerSecureChannel -Repair.',
    context: '/dsgetdc et /sc_query fonctionnent sans droits ; /sc_reset demande une console administrateur.',
    riskLevel: 'medium',
    risks: [
      { level: 'none', text: '/dsgetdc et /sc_query ne font que lire.' },
      { level: 'medium', text: '/sc_reset réinitialise le canal sécurisé : brève interruption des authentifications du poste.' },
    ],
    bestPractices: [
      'Commencer par /dsgetdc pour vérifier qu’un contrôleur de domaine est trouvé (DNS, site).',
      'Utiliser /sc_query avant de réparer.',
      'Si le mot de passe machine est désynchronisé, préférer Test-ComputerSecureChannel -Repair à une sortie et réintégration du domaine.',
    ],
    commonErrors: [
      { error: 'ERROR_NO_LOGON_SERVERS', cause: 'Le poste ne trouve aucun contrôleur de domaine : DNS du poste incorrect, réseau ou VPN coupé.', fix: 'Vérifier les serveurs DNS (ipconfig /all) et nslookup du domaine, puis relancer /dsgetdc.' },
    ],
    parameters: [
      { flag: '/dsgetdc:domaine', description: 'Contrôleur de domaine trouvé et ses propriétés.', riskLevel: 'none' },
      { flag: '/sc_query:domaine', description: 'État du canal sécurisé.', riskLevel: 'none' },
      { flag: '/sc_reset:domaine', description: 'Réinitialise le canal sécurisé.', riskLevel: 'medium' },
      { flag: '/domain_trusts', description: 'Liste les domaines approuvés.', riskLevel: 'none' },
    ],
    examples: [
      { title: 'Le poste refuse les ouvertures de session de domaine', code: 'nltest /dsgetdc:mondomaine.local\nnltest /sc_query:mondomaine.local\npowershell -Command "Test-ComputerSecureChannel -Verbose"', explanation: 'On vérifie qu’un contrôleur est trouvé, puis l’état du canal sécurisé. S’il est rompu, Test-ComputerSecureChannel -Repair (en administrateur, avec un compte du domaine) le rétablit sans sortir du domaine.', isRealCase: true },
    ],
    alternatives: [
      { slug: 'windows-gpresult', note: 'Pour les stratégies reçues une fois le lien rétabli.' },
      { slug: 'windows-w32tm', note: 'Un écart d’heure casse aussi l’authentification Kerberos.' },
    ],
    sources: [{ title: 'Nltest (Microsoft Learn)', url: 'https://learn.microsoft.com/fr-fr/previous-versions/windows/it-pro/windows-server-2012-r2-and-2012/cc731935(v=ws.11)', publisher: 'Microsoft' }],
  },

  {
    slug: 'windows-dsregcmd', name: 'dsregcmd', platform: 'windows', shell: 'cmd', difficulty: 'intermediate', requiresAdmin: false,
    summary: 'Affiche l’état d’inscription d’un poste auprès de Microsoft Entra ID (anciennement Azure AD) et du domaine local.',
    history: 'Livrée avec Windows 10 pour diagnostiquer la jonction à Azure AD, renommé Microsoft Entra ID en 2023.',
    internals: 'dsregcmd /status lit l’état local : jonction à Entra ID, au domaine Active Directory ou les deux (hybride), présence du jeton d’actualisation principal (PRT) qui sert à l’authentification unique vers les services Microsoft 365.',
    syntax: 'dsregcmd /status',
    why: 'Comprendre pourquoi un utilisateur doit sans cesse se reconnecter à Microsoft 365, ou pourquoi un poste n’apparaît pas comme conforme dans l’accès conditionnel.',
    whenToUse: 'Pour tout problème d’authentification unique vers les services cloud Microsoft. Pour le domaine local seul, nltest.',
    context: 'Invite de commandes, sans droits d’administrateur pour /status.',
    riskLevel: 'none',
    risks: [{ level: 'none', text: 'Lecture seule. La sortie contient des identifiants d’appareil et de locataire : la relire avant de la partager.' }],
    bestPractices: [
      'Lire d’abord AzureAdJoined, DomainJoined et AzureAdPrt.',
      'Lancer la commande dans la session de l’utilisateur concerné : l’état du PRT dépend de l’utilisateur.',
      'Consulter la section Diagnostic Data en cas d’échec de jonction.',
    ],
    commonErrors: [
      { error: 'AzureAdPrt : NO', cause: 'L’utilisateur n’a pas de jeton d’actualisation principal : jonction incomplète, problème réseau vers Entra ID, ou mot de passe changé.', fix: 'Verrouiller puis déverrouiller la session (ou se reconnecter), vérifier l’accès réseau aux points de terminaison Microsoft, puis relancer /status.' },
    ],
    parameters: [
      { flag: '/status', description: 'État de jonction et d’authentification.', riskLevel: 'none' },
      { flag: '/debug', description: 'Informations supplémentaires (avec /status).', riskLevel: 'none' },
    ],
    examples: [
      { title: 'L’utilisateur doit se reconnecter à Teams sans arrêt', code: 'dsregcmd /status | findstr /i "AzureAdJoined DomainJoined AzureAdPrt"', explanation: 'Un poste joint mais sans PRT n’offre pas d’authentification unique : c’est la cause des demandes répétées de connexion.', isRealCase: true },
    ],
    alternatives: [
      { slug: 'windows-nltest', note: 'Pour la relation avec le domaine Active Directory local.' },
      { slug: 'windows-whoami', note: 'Pour le compte et les groupes de la session.' },
    ],
    sources: [{ title: 'Résoudre les problèmes des appareils à l’aide de dsregcmd (Microsoft Learn)', url: 'https://learn.microsoft.com/fr-fr/entra/identity/devices/troubleshoot-device-dsregcmd', publisher: 'Microsoft' }],
  },
];
