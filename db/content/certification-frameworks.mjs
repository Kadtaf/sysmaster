// Référentiels de compétences des certifications : BROUILLONS à relire, jamais publiés d'office.
// Source de vérité : infra/scripts/build-framework-seed.mjs en tire db/seeds/022_referentiels_certifications.sql.
//
// Une compétence dit ce que la personne sait faire, et comment on le vérifie :
//   fr, en      énoncé dans les deux langues
//   questions   clés des questions de la banque (exam-banks) qui l'évaluent
//   labs        labs exigés par la certification (seed 008) qui l'évaluent
// Verbe d'action (dépanner, corriger…) seulement si un lab ou un cas concret le prouve ; pour un QCM, dire
// ce qu'il montre : choisir, expliquer, reconnaître, prévoir. Un employeur lit l'énoncé au pied de la lettre.
// Le générateur refuse une compétence sans preuve, une question de l'examen rattachée à aucune
// compétence (ou à deux), et un lab exigé oublié : le référentiel décrit ce qui est réellement évalué.
const pad = (n) => String(n).padStart(2, '0');
const q = (prefix, ...ns) => ns.map((n) => `${prefix}-${pad(n)}`);
const lin = (...n) => q('linux', ...n);
const exp = (...n) => q('linexp', ...n);
const net = (...n) => q('net', ...n);
const dock = (...n) => q('docker', ...n);
const cyb = (...n) => q('cyber', ...n);
const tech = (...n) => q('wintech', ...n);
const adm = (...n) => q('winadm', ...n);
const dev = (...n) => q('devops', ...n);
const kube = (...n) => q('kube', ...n);
const pg = (...n) => q('pg', ...n);

const s = (fr, en, questions, labs = []) => ({ fr, en, questions, labs });
const d = (code, fr, en, skills) => ({ code, fr, en, skills });

export const frameworks = {
  'WIN-TECH': [
    d('DEM', 'Démarrage et performances', 'Startup and performance', [
      s('Trouver ce qui ralentit un poste : programmes au démarrage, disque saturé', 'Find what slows a workstation down: startup programs, saturated disk', tech(1, 19)),
      s('Dépanner un poste qui démarre mal, avec le mode sans échec', 'Troubleshoot a workstation that fails to start properly, using safe mode', tech(8, 18)),
    ]),
    d('REP', 'Réparation du système', 'System repair', [
      s('Vérifier et réparer les fichiers système avec SFC et DISM', 'Check and repair system files with SFC and DISM', tech(2, 3)),
      s('Revenir à un état antérieur du système et débloquer une mise à jour en échec', 'Roll the system back and fix a failing update', tech(4, 24)),
    ]),
    d('PER', 'Périphériques et impression', 'Devices and printing', [
      s('Diagnostiquer un périphérique ou un pilote défaillant', 'Diagnose a faulty device or driver', tech(5, 6)),
      s('Débloquer une file d’impression', 'Clear a stuck print queue', tech(16)),
    ]),
    d('RES', 'Réseau du poste', 'Workstation networking', [
      s('Lire la configuration IP et tester la résolution de noms', 'Read the IP configuration and test name resolution', tech(9, 10, 11)),
    ]),
    d('SEC', 'Sécurité du poste et comptes', 'Workstation security and accounts', [
      s('Appliquer le moindre privilège et distinguer compte local et compte de domaine', 'Apply least privilege and tell local accounts from domain accounts', tech(12, 20)),
      s('Expliquer BitLocker et retrouver une clé de récupération', 'Explain BitLocker and locate a recovery key', tech(13, 14)),
      s('Traiter un poste infecté par un logiciel indésirable', 'Handle a workstation infected with unwanted software', tech(17)),
      s('Reconnaître une relation d’approbation rompue entre un poste et son domaine, et savoir la rétablir', 'Recognise a broken trust relationship between a workstation and its domain, and know how to restore it', tech(22)),
    ]),
    d('SUP', 'Pratique du support', 'Support practice', [
      s('Exploiter l’Observateur d’événements pour dater et comprendre une erreur', 'Use Event Viewer to date and understand an error', tech(7)),
      s('Libérer de l’espace et récupérer un fichier sans mettre en danger les données', 'Free up space and recover a file without putting data at risk', tech(15, 21)),
      s('Préparer une intervention : prévenir, sauvegarder, noter', 'Prepare an intervention: inform, back up, take notes', tech(23)),
    ]),
  ],

  'WIN-ADMIN': [
    d('ADS', 'Active Directory', 'Active Directory', [
      s('Dépanner l’ouverture de session : DNS, horloge et relation d’approbation', 'Troubleshoot sign-in: DNS, clock and trust relationship', [...adm(1, 2, 25), ...tech(22)]),
      s('Contrôler la réplication et la redondance des contrôleurs de domaine', 'Check domain controller replication and redundancy', adm(10, 11, 12, 31)),
      s('Choisir comment restaurer un objet ou un contrôleur de domaine sans casser la réplication', 'Choose how to restore an object or a domain controller without breaking replication', adm(9, 20, 21)),
      s('Organiser l’annuaire en unités d’organisation et déléguer des droits précis', 'Organise the directory into organizational units and delegate precise rights', adm(24, 33)),
    ]),
    d('GPO', 'Stratégies de groupe', 'Group Policy', [
      s('Prévoir l’ordre d’application, l’héritage et le filtrage des GPO', 'Predict GPO processing order, inheritance and filtering', adm(3, 28, 30)),
      s('Expliquer pourquoi une GPO ne s’applique pas', 'Explain why a GPO does not apply', adm(4, 5)),
    ]),
    d('ACC', 'Partages et autorisations', 'Shares and permissions', [
      s('Donner l’accès à un partage par des groupes et calculer les droits effectifs', 'Grant access to a share through groups and work out effective permissions', adm(7, 8)),
    ]),
    d('SEC', 'Sécurité de l’administration', 'Administration security', [
      s('Protéger les comptes d’administration : séparation, LAPS, niveaux', 'Protect administrative accounts: separation, LAPS, tiering', adm(6, 17, 27, 34, 35)),
      s('Choisir les mesures à prendre après la compromission d’un compte ou du domaine', 'Choose the measures to take after an account or domain compromise', adm(23, 26, 29)),
      s('Préparer le retrait d’un protocole ancien comme NTLMv1', 'Prepare the removal of a legacy protocol such as NTLMv1', adm(32)),
    ]),
    d('SRV', 'Serveurs et services', 'Servers and services', [
      s('Choisir un réseau virtuel Hyper-V et distinguer point de contrôle et sauvegarde', 'Choose a Hyper-V virtual network and tell a checkpoint from a backup', adm(13, 14)),
      s('Choisir et interpréter une commande PowerShell visant de nombreux serveurs ou comptes', 'Choose and interpret a PowerShell command that targets many servers or accounts', adm(15, 16)),
      s('Dépanner un serveur DHCP qui ne sert pas un VLAN', 'Troubleshoot a DHCP server that does not serve a VLAN', adm(18)),
      s('Déployer des mises à jour par étapes et choisir le mode d’installation d’un serveur', 'Roll out updates in stages and choose a server installation mode', adm(19, 22)),
    ]),
    d('POS', 'Support avancé du poste', 'Advanced workstation support', [
      s('Choisir la réparation adaptée à un système, un pilote ou une mise à jour en échec', 'Choose the right repair for a failing system, driver or update', tech(3, 6, 8, 19, 24)),
      s('Diagnostiquer la résolution de noms d’un poste', 'Diagnose name resolution on a workstation', tech(10, 11)),
      s('Gérer BitLocker et ses clés de récupération', 'Manage BitLocker and its recovery keys', tech(13, 14)),
      s('Traiter impression bloquée, logiciel indésirable et fichier perdu', 'Handle stuck printing, unwanted software and lost files', tech(16, 17, 21)),
    ]),
  ],

  'LINUX-ADMIN': [
    d('SVC', 'Services et journaux', 'Services and logs', [
      s('Diagnostiquer un service qui ne démarre pas à partir de son état et du journal', 'Diagnose a service that fails to start from its status and the journal', lin(3, 8, 12), ['linux-port-80-occupe']),
      s('Distinguer le démarrage immédiat d’un service de son activation au démarrage du serveur', 'Tell starting a service now from enabling it at boot', lin(4)),
      s('Suivre un journal en direct et dépanner une tâche planifiée', 'Follow a log live and troubleshoot a scheduled task', lin(17, 18)),
    ]),
    d('STO', 'Stockage', 'Storage', [
      s('Mesurer l’espace disque et trouver ce qui l’occupe', 'Measure disk space and find what uses it', lin(1, 13), ['linux-disque-plein-nginx']),
      s('Libérer de la place sans interrompre le service qui écrit', 'Free space without disrupting the service that is writing', lin(2)),
    ]),
    d('DRO', 'Droits et comptes', 'Permissions and accounts', [
      s('Lire et régler les droits d’un fichier au plus juste', 'Read file permissions and set them as tightly as possible', lin(5, 6, 11, 14)),
      s('Expliquer quand l’ajout d’un compte à un groupe prend effet', 'Explain when adding an account to a group takes effect', lin(15)),
    ]),
    d('RES', 'Réseau et accès distant', 'Networking and remote access', [
      s('Distinguer une panne de routage d’une panne de résolution de noms', 'Tell a routing failure from a name resolution failure', lin(7, 10)),
      s('Réagir au changement de clé d’un serveur SSH', 'React to a changed SSH host key', lin(20)),
    ]),
    d('EXP', 'Exploitation prudente', 'Careful operations', [
      s('Choisir une démarche sûre, avec retour arrière, pour modifier une configuration de production', 'Choose a safe approach, with a way back, to change a production configuration', lin(9)),
      s('Identifier le paquet à l’origine d’un fichier', 'Identify which package owns a file', lin(16)),
      s('Préparer le redémarrage d’un serveur de production', 'Prepare the reboot of a production server', lin(19)),
    ]),
  ],

  'LINUX-EXPERT': [
    d('PER', 'Performances', 'Performance', [
      s('Distinguer une saturation du processeur d’une attente d’entrées-sorties', 'Tell CPU saturation from I/O wait', exp(1, 18, 25, 26)),
      s('Interpréter la mémoire disponible, la pression et le swap', 'Interpret available memory, pressure and swap', exp(2, 34, 43)),
      s('Fixer les limites de ressources d’un service', 'Set resource limits for a service', exp(3, 19, 28), ['linux-systemd-durcissement-casse-service']),
      s('Diagnostiquer l’épuisement des ports ou de la file de connexions', 'Diagnose port or connection backlog exhaustion', exp(20, 35)),
    ]),
    d('SYS', 'Services et processus', 'Services and processes', [
      s('Adapter une unité systemd : surcharge, relance, dépendances, minuteurs', 'Adapt a systemd unit: overrides, restarts, dependencies, timers', exp(4, 5, 24, 29), ['linux-systemd-durcissement-casse-service']),
      s('Analyser un processus en échec ou zombie', 'Analyse a failing or zombie process', exp(27, 41)),
      s('Conserver les journaux d’un redémarrage à l’autre', 'Keep logs across reboots', exp(21)),
    ]),
    d('STO', 'Stockage', 'Storage', [
      s('Faire évoluer volumes LVM, systèmes de fichiers et montages', 'Evolve LVM volumes, file systems and mounts', exp(6, 7, 30), ['linux-lvm-volume-sature']),
      s('Résoudre un disque plein que les fichiers visibles n’expliquent pas', 'Resolve a full disk that visible files do not account for', exp(31, 32), ['linux-espace-disque-fantome']),
      s('Remplacer un disque d’un RAID logiciel dégradé', 'Replace a disk in a degraded software RAID', exp(8)),
      s('Préparer la maintenance d’un serveur NFS', 'Prepare maintenance of an NFS server', exp(49)),
    ]),
    d('HAD', 'Disponibilité et reprise', 'Availability and recovery', [
      s('Éviter la double activité d’un cluster : isolation et quorum', 'Prevent split-brain in a cluster: fencing and quorum', exp(10, 45)),
      s('Expliquer la répartition de charge et la bascule d’une adresse de service', 'Explain load balancing and the failover of a service address', exp(11, 46)),
      s('Choisir une méthode de sauvegarde cohérente et expliquer l’objectif de perte de données', 'Choose a consistent backup method and explain the recovery point objective', exp(9, 22, 33, 44)),
      s('Reconnaître les éléments indispensables d’un plan de migration de service critique', 'Recognise the essential elements of a critical service migration plan', exp(23)),
    ]),
    d('SEC', 'Durcissement', 'Hardening', [
      s('Corriger un refus SELinux sans désactiver la protection', 'Fix a SELinux denial without disabling protection', exp(14, 42)),
      s('Restreindre SSH et le pare-feu au strict nécessaire sans couper les accès légitimes', 'Restrict SSH and the firewall to what is needed without cutting off legitimate access', exp(15, 40), ['linux-bastion-ssh-verrouillage']),
      s('Choisir une règle sudo limitée à une action', 'Choose a sudo rule limited to one action', exp(39)),
      s('Tracer les actions sensibles et préserver les preuves d’une compromission', 'Trace sensitive actions and preserve evidence of a compromise', exp(16, 38)),
      s('Gérer une faille du noyau, la signature des paquets et l’échéance d’un certificat TLS', 'Manage a kernel vulnerability, package signing and TLS certificate expiry', exp(17, 48, 50)),
    ]),
    d('AUT', 'Automatisation et changements', 'Automation and change', [
      s('Expliquer l’idempotence d’un playbook Ansible et choisir comment le déployer par lots', 'Explain why an Ansible playbook is idempotent and choose how to roll it out in batches', exp(12, 13, 47)),
      s('Retrouver ce qu’une mise à jour a changé et prévoir le retour arrière', 'Find out what an update changed and plan the rollback', exp(36, 37)),
    ]),
  ],

  'NET-SPEC': [
    d('ADR', 'Adressage', 'Addressing', [
      s('Calculer un sous-réseau et prévoir si deux hôtes communiquent', 'Work out a subnet and predict whether two hosts can communicate', net(3, 4)),
      s('Dépanner l’attribution d’adresses : DHCP, adresse automatique, conflit', 'Troubleshoot address assignment: DHCP, automatic address, conflict', net(5, 6, 19)),
      s('Expliquer les adresses IPv6 de bouclage et temporaires', 'Explain IPv6 loopback and temporary addresses', net(22, 33)),
    ]),
    d('ROU', 'Routage', 'Routing', [
      s('Lire une table de routage et rétablir une route par défaut', 'Read a routing table and restore a default route', net(2, 23), ['reseau-route-par-defaut']),
      s('Dépanner une session OSPF ou BGP qui ne s’établit pas', 'Troubleshoot an OSPF or BGP session that does not come up', net(26, 31)),
      s('Expliquer la traduction d’adresses vers Internet', 'Explain address translation towards the Internet', net(15)),
    ]),
    d('DNS', 'Noms de domaine', 'Domain names', [
      s('Trouver pourquoi un nom ne se résout pas ou garde une ancienne adresse', 'Find out why a name does not resolve or keeps an old address', net(7, 8), ['reseau-dns-interne']),
      s('Choisir les enregistrements de messagerie et d’autorité de certification', 'Choose mail and certification authority records', net(9, 28, 29)),
    ]),
    d('COM', 'Commutation', 'Switching', [
      s('Expliquer le rôle des VLAN et choisir la configuration d’un lien entre commutateurs', 'Explain the purpose of VLANs and choose the configuration of a link between switches', net(13, 14)),
      s('Prévenir les boucles, les serveurs DHCP pirates et l’usurpation ARP', 'Prevent loops, rogue DHCP servers and ARP spoofing', net(27, 36)),
    ]),
    d('VPN', 'Réseaux privés virtuels', 'Virtual private networks', [
      s('Choisir un type de VPN et traiter des réseaux qui se recouvrent', 'Choose a type of VPN and handle overlapping networks', net(21, 34)),
      s('Reconnaître un problème de MTU dans un tunnel', 'Recognise an MTU problem in a tunnel', net(12, 25)),
    ]),
    d('FIL', 'Filtrage et protection', 'Filtering and protection', [
      s('Trouver pourquoi un service est injoignable et choisir les précautions avant d’ouvrir un port à distance', 'Find out why a service is unreachable and choose the precautions before opening a port remotely', net(16, 17)),
      s('Expliquer l’effet d’un routage asymétrique sur un pare-feu à états', 'Explain the effect of asymmetric routing on a stateful firewall', net(30)),
      s('Choisir une protection contre une attaque qui sature le lien', 'Choose protection against an attack that saturates the link', net(35)),
    ]),
    d('DIA', 'Méthode de diagnostic', 'Diagnostic method', [
      s('Isoler une panne couche par couche avant toute modification', 'Isolate a failure layer by layer before changing anything', net(1, 11, 18, 24)),
      s('Tirer une conclusion d’une capture de trames', 'Draw a conclusion from a packet capture', net(20, 32)),
      s('Distinguer les garanties de TCP et d’UDP', 'Tell the guarantees of TCP from those of UDP', net(10)),
    ]),
  ],

  'DOCKER-SPEC': [
    d('IMG', 'Images', 'Images', [
      s('Expliquer ce qui distingue une image d’un conteneur et ce qui isole un conteneur', 'Explain how an image differs from a container and what isolates a container', dock(1, 24)),
      s('Expliquer les choix d’un Dockerfile : cache, taille de l’image, commande de démarrage', 'Explain the choices made in a Dockerfile: cache, image size, startup command', dock(9, 10, 20, 21)),
    ]),
    d('EXE', 'Exécution et dépannage', 'Running and troubleshooting', [
      s('Trouver pourquoi un conteneur s’arrête ou redémarre en boucle', 'Find out why a container stops or keeps restarting', dock(2, 5, 17, 19), ['docker-variable-renommee']),
      s('Publier un port et résoudre un conflit de port', 'Publish a port and resolve a port conflict', dock(3, 4), ['docker-port-deja-alloue']),
    ]),
    d('DON', 'Données', 'Data', [
      s('Choisir entre volume nommé et montage de répertoire pour conserver les données', 'Choose between a named volume and a bind mount to keep data', dock(6, 7)),
    ]),
    d('COM', 'Applications à plusieurs services', 'Multi-service applications', [
      s('Relier des services Compose et attendre qu’une dépendance soit prête', 'Connect Compose services and wait for a dependency to be ready', dock(8, 16)),
    ]),
    d('SEC', 'Sécurité', 'Security', [
      s('Garder les secrets hors des images et réduire les droits d’un conteneur', 'Keep secrets out of images and reduce a container’s privileges', dock(12, 13)),
      s('Éviter d’exposer une base de données à Internet', 'Avoid exposing a database to the Internet', dock(22)),
    ]),
    d('PRO', 'Production', 'Production', [
      s('Mettre à jour un service avec une version précise et un retour arrière', 'Update a service with a pinned version and a way back', dock(11, 23)),
      s('Expliquer la politique de redémarrage et le contrôle de santé d’un conteneur', 'Explain a container’s restart policy and health check', dock(14, 15)),
      s('Récupérer l’espace disque occupé par Docker sans perdre de données', 'Reclaim disk space used by Docker without losing data', dock(18)),
    ]),
  ],

  'CYBER-SPEC': [
    d('DUR', 'Durcissement', 'Hardening', [
      s('Protéger un accès SSH contre les essais de mots de passe', 'Protect SSH access against password guessing', cyb(1, 2, 6), ['cyber-ssh-force-brute']),
      s('Expliquer le moindre privilège et choisir les mesures de durcissement d’un serveur web exposé', 'Explain least privilege and choose hardening measures for an exposed web server', cyb(3, 15)),
      s('Limiter la portée d’une intrusion par la segmentation du réseau', 'Limit the reach of an intrusion through network segmentation', cyb(21)),
      s('Réduire le risque d’une faille avant la sortie du correctif', 'Reduce the risk of a vulnerability before a patch is available', cyb(18)),
    ]),
    d('SCR', 'Secrets et authentification', 'Secrets and authentication', [
      s('Protéger clés privées et secrets d’application', 'Protect private keys and application secrets', cyb(4, 10), ['cyber-secrets-lisibles']),
      s('Choisir un stockage sûr des mots de passe et une authentification forte', 'Choose safe password storage and strong authentication', cyb(7, 8, 22)),
    ]),
    d('APP', 'Applications web', 'Web applications', [
      s('Reconnaître une traversée de répertoires ou une fuite d’information, et savoir prévenir une injection SQL', 'Recognise path traversal or an information leak, and know how to prevent SQL injection', cyb(11, 12, 23)),
      s('Expliquer ce que TLS protège et ce qu’il ne protège pas', 'Explain what TLS protects and what it does not', cyb(13)),
    ]),
    d('DET', 'Détection', 'Detection', [
      s('Choisir un outil de contrôle d’intégrité et expliquer l’intérêt de centraliser les journaux', 'Choose a file integrity tool and explain why logs are centralised', cyb(9, 14)),
      s('Choisir une démarche pour identifier un processus inconnu sans le perturber', 'Choose an approach to identify an unknown process without disturbing it', cyb(20)),
    ]),
    d('INC', 'Réponse à incident', 'Incident response', [
      s('Choisir les premières mesures face à une compromission et le contenu du compte rendu', 'Choose the first measures after a compromise and what the report must contain', cyb(5, 19, 24)),
      s('Expliquer comment garder les sauvegardes hors de portée d’un rançongiciel', 'Explain how to keep backups out of reach of ransomware', cyb(16)),
      s('Connaître le réflexe à enseigner aux utilisateurs face à l’hameçonnage', 'Know which reflex to teach users when faced with phishing', cyb(17)),
    ]),
  ],

  'DEVOPS-SPEC': [
    d('INT', 'Intégration continue', 'Continuous integration', [
      s('Choisir ce qui rend un pipeline fiable et rapide', 'Choose what makes a pipeline reliable and fast', dev(1, 2, 15)),
      s('Expliquer la promotion d’un artefact unique et vérifiable jusqu’en production', 'Explain the promotion of a single verifiable artifact through to production', dev(4, 16, 27)),
      s('Gérer les secrets d’un pipeline et réagir à leur fuite', 'Manage pipeline secrets and react when they leak', dev(3, 19, 20)),
    ]),
    d('LIV', 'Livraison', 'Delivery', [
      s('Réduire le risque d’une mise en production : canari, interrupteur de fonctionnalité', 'Reduce release risk: canary deployments, feature flags', dev(5, 21)),
      s('Choisir une stratégie de migration de base de données qui garde le retour arrière possible', 'Choose a database migration strategy that keeps rollback possible', dev(6, 26)),
      s('Reconnaître l’approche GitOps, qui aligne en continu un cluster sur un dépôt Git', 'Recognise the GitOps approach, which continuously aligns a cluster with a Git repository', dev(17)),
    ]),
    d('IAC', 'Infrastructure déclarative', 'Infrastructure as code', [
      s('Expliquer le plan et l’état Terraform, et prévoir l’effet d’une dérive', 'Explain the Terraform plan and state, and predict the effect of drift', dev(7, 8, 9)),
      s('Organiser plusieurs environnements et protéger les ressources critiques', 'Organise several environments and protect critical resources', dev(10, 18)),
    ]),
    d('KUB', 'Kubernetes', 'Kubernetes', [
      s('Diagnostiquer un pod qui ne démarre pas ou redémarre', 'Diagnose a pod that does not start or keeps restarting', kube(1, 2, 11, 12)),
      s('Mettre à jour une application sans coupure, sondes comprises', 'Update an application without downtime, probes included', kube(3, 7, 18)),
      s('Dimensionner, placer et mettre à l’échelle des pods', 'Size, place and scale pods', kube(5, 13, 16)),
      s('Exposer des services et filtrer le trafic', 'Expose services and filter traffic', kube(4, 9, 19)),
      s('Gérer la configuration et les applications avec état', 'Manage configuration and stateful applications', kube(14, 15)),
      s('Restreindre droits, secrets et privilèges dans un cluster', 'Restrict permissions, secrets and privileges in a cluster', kube(6, 10, 17, 21, 23)),
      s('Préparer la maintenance d’un nœud et la sauvegarde du cluster', 'Prepare node maintenance and cluster backup', kube(8, 20, 22)),
    ]),
    d('OBS', 'Observabilité et fiabilité', 'Observability and reliability', [
      s('Choisir métriques, journaux et traces, et des alertes utiles', 'Choose metrics, logs and traces, and useful alerts', dev(11, 12, 22, 23, 25)),
      s('Interpréter un budget d’erreur et la décision qu’il entraîne', 'Interpret an error budget and the decision it leads to', dev(13, 24)),
      s('Expliquer le but d’une analyse après incident sans recherche de coupable', 'Explain the purpose of a blameless post-incident review', dev(14)),
    ]),
  ],

  'PG-SPEC': [
    d('OPT', 'Optimisation des requêtes', 'Query tuning', [
      s('Lire un plan d’exécution et repérer les requêtes coûteuses', 'Read an execution plan and spot expensive queries', pg(1, 2, 22, 29)),
      s('Choisir le type d’index adapté à une requête', 'Choose the right type of index for a query', pg(6, 25, 26, 27, 28)),
      s('Améliorer tri, pagination et durée maximale d’une requête', 'Improve sorting, pagination and maximum query duration', pg(16, 30, 34)),
    ]),
    d('ENT', 'Entretien', 'Maintenance', [
      s('Régler et surveiller le nettoyage des tables', 'Tune and monitor table vacuuming', pg(3, 4, 5, 47, 48)),
      s('Prévenir l’épuisement des identifiants de transaction', 'Prevent transaction ID wraparound', pg(24)),
      s('Partitionner une table pour purger les anciennes données', 'Partition a table to purge old data', pg(23)),
      s('Régler la mémoire partagée et les points de contrôle', 'Tune shared memory and checkpoints', pg(15, 35)),
    ]),
    d('CON', 'Concurrence et connexions', 'Concurrency and connections', [
      s('Trouver qui bloque qui et traiter interblocages et transactions oubliées', 'Find who blocks whom and handle deadlocks and forgotten transactions', pg(19, 20, 31, 32, 33)),
      s('Expliquer la mise en commun des connexions et choisir un mode PgBouncer', 'Explain connection pooling and choose a PgBouncer mode', pg(14, 41)),
    ]),
    d('SAV', 'Sauvegarde et restauration', 'Backup and restore', [
      s('Choisir un type de sauvegarde et les contrôles qui prouvent qu’elle se restaure', 'Choose a type of backup and the checks that prove it restores', pg(8, 10, 37, 50)),
      s('Choisir la démarche pour restaurer une base à un instant précis', 'Choose how to restore a database to a point in time', pg(9, 36)),
    ]),
    d('REP', 'Réplication', 'Replication', [
      s('Surveiller un secondaire et choisir entre réplication synchrone et asynchrone', 'Monitor a standby and choose between synchronous and asynchronous replication', pg(11, 12, 39, 40)),
      s('Traiter un slot inactif et réintégrer un ancien primaire', 'Handle an inactive slot and bring a former primary back', pg(13, 38)),
    ]),
    d('SEC', 'Sécurité', 'Security', [
      s('Contrôler qui se connecte, d’où et comment', 'Control who connects, from where and how', pg(17, 42)),
      s('Limiter les droits d’un rôle, jusqu’à la ligne', 'Limit a role’s privileges, down to the row', pg(18, 43, 44)),
    ]),
    d('EVO', 'Évolutions sans coupure', 'Changes without downtime', [
      s('Modifier une grande table en limitant les blocages', 'Alter a large table while limiting locks', pg(7, 45, 46)),
      s('Choisir une démarche de changement de version majeure ou de serveur à coupure courte', 'Choose how to move to a new major version or server with a short outage', pg(21, 49)),
    ]),
  ],

  'SYSMASTER-EXPERT': [
    d('LIN', 'Exploitation Linux avancée', 'Advanced Linux operations', [
      s('Diagnostiquer les performances : processeur, mémoire, disque, connexions', 'Diagnose performance: CPU, memory, disk, connections', exp(1, 2, 3, 18, 19, 20, 25, 26, 28, 34, 35, 43)),
      s('Adapter les services systemd et analyser un processus en échec', 'Adapt systemd services and analyse a failing process', exp(4, 5, 21, 24, 27, 29, 41)),
      s('Faire évoluer et dépanner le stockage', 'Evolve and troubleshoot storage', exp(6, 7, 8, 30, 31, 32, 49)),
    ]),
    d('WIN', 'Administration Windows Server', 'Windows Server administration', [
      s('Diagnostiquer un domaine Active Directory : DNS, horloge, réplication, rôles', 'Diagnose an Active Directory domain: DNS, clock, replication, roles', adm(1, 2, 10, 11, 12, 25, 31)),
      s('Prévoir l’effet des stratégies de groupe et expliquer pourquoi l’une ne s’applique pas', 'Predict the effect of Group Policy and explain why a policy does not apply', adm(3, 4, 5, 28, 30)),
      s('Choisir une organisation de l’annuaire, des délégations et des accès aux partages', 'Choose how to organise the directory, delegations and access to shares', adm(7, 8, 24, 33)),
      s('Choisir un réseau Hyper-V, dépanner un DHCP et expliquer l’intérêt du mode Core', 'Choose a Hyper-V network, troubleshoot DHCP and explain the benefit of Core mode', adm(14, 18, 22)),
    ]),
    d('RES', 'Réseaux', 'Networks', [
      s('Dépanner routage et VPN entre sites', 'Troubleshoot routing and VPNs between sites', net(23, 25, 26, 31, 34), ['sysmaster-liaison-inter-sites']),
      s('Choisir la configuration d’un lien entre commutateurs, prévenir les boucles et expliquer les adresses IPv6 temporaires', 'Choose the configuration of a link between switches, prevent loops and explain temporary IPv6 addresses', net(14, 27, 33)),
      s('Interpréter une capture de trames et un filtrage à états', 'Interpret a packet capture and stateful filtering', net(20, 30, 32)),
      s('Choisir les enregistrements DNS qui protègent un domaine', 'Choose the DNS records that protect a domain', net(28, 29)),
    ]),
    d('CNT', 'Continuité de service', 'Service continuity', [
      s('Expliquer la haute disponibilité : isolation, quorum, adresse virtuelle, répartition de charge', 'Explain high availability: fencing, quorum, virtual address, load balancing', exp(10, 11, 45, 46)),
      s('Choisir une méthode de sauvegarde et de restauration sous Linux et Windows', 'Choose a backup and restore method on Linux and Windows', [...exp(9, 22, 33, 44), ...adm(9, 13, 20, 21)]),
      s('Reconnaître les éléments indispensables d’un plan de migration de service critique', 'Recognise the essential elements of a critical service migration plan', exp(23)),
    ]),
    d('SEC', 'Sécurité', 'Security', [
      s('Choisir les mesures de durcissement de serveurs Linux', 'Choose hardening measures for Linux servers', exp(14, 15, 17, 39, 40, 42, 48, 50)),
      s('Protéger les comptes d’administration Windows', 'Protect Windows administrative accounts', adm(6, 17, 27, 32, 34, 35)),
      s('Protéger le réseau contre la saturation et l’usurpation', 'Protect the network against saturation and spoofing', net(35, 36)),
      s('Réagir à une compromission en préservant les preuves', 'Respond to a compromise while preserving evidence', [...exp(16, 38), ...adm(23, 26, 29)], ['sysmaster-serveur-compromis-preuves']),
    ]),
    d('AUT', 'Automatisation et changements', 'Automation and change', [
      s('Choisir comment automatiser et déployer par étapes sur un grand parc', 'Choose how to automate and roll out in stages across a large fleet', [...exp(12, 13, 47), ...adm(15, 16, 19)]),
      s('Retrouver ce qu’une mise à jour a changé et prévoir le retour arrière', 'Find out what an update changed and plan the rollback', exp(36, 37)),
    ]),
  ],
};
