// Cours ajoutés au parcours « Ingénieur DevOps » : Docker en production et exploitation de
// Kubernetes. Même format que ./courses-linux.mjs.
export default [
  {
    slug: 'docker-production', title: 'Docker : des images propres à la production', platform: 'docker', difficulty: 'intermediate', isPremium: true,
    summary: 'Construire des images petites et sûres, faire démarrer les services dans le bon ordre, garder les données et diagnostiquer un conteneur qui s’arrête.',
    modules: [
      {
        title: 'Construire',
        lessons: [
          {
            slug: 'dockerfile-multi-etapes', title: 'Un Dockerfile en plusieurs étapes', type: 'interactive', estMinutes: 25, skills: ['docker.images'],
            objectives: ['Séparer l’étape de construction de l’image finale', 'Ordonner les instructions pour profiter du cache'],
            contentMd: `## Pourquoi

Une image qui contient le compilateur, les dépendances de développement et le code source pèse lourd, se télécharge lentement et offre bien plus de failles que nécessaire.

## Comment

\`\`\`dockerfile
FROM node:22-bookworm AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci                      # mis en cache tant que les dépendances ne changent pas
COPY . .
RUN npm run build && npm prune --omit=dev

FROM node:22-bookworm-slim
WORKDIR /app
COPY --from=build /app/dist ./dist
COPY --from=build /app/node_modules ./node_modules
USER node
CMD ["node", "dist/main.js"]
\`\`\`

Les fichiers qui changent rarement d’abord, le code ensuite : une modification du code ne relance pas \`npm ci\`.

## Quand

Pour toute image destinée à tourner ailleurs que sur un poste de développement.

## Risques

Un \`.dockerignore\` absent envoie \`.git\`, \`.env\` et \`node_modules\` dans le contexte de construction, parfois jusque dans l’image.

## Alternatives

Les images « distroless » ou \`scratch\` (pour un binaire statique) réduisent encore la surface, au prix d’un débogage plus difficile (pas de shell).`,
          },
          {
            slug: 'image-non-root', title: 'Ne pas tourner en root, et savoir ce que contient l’image', type: 'reading', estMinutes: 20, skills: ['docker.images', 'docker.containers'],
            objectives: ['Exécuter un conteneur sous un utilisateur dédié', 'Lire un rapport de vulnérabilités sans paniquer'],
            contentMd: `## Pourquoi

Par défaut, le processus d’un conteneur tourne en **root**. Une faille dans l’application donne alors les droits maximaux dans le conteneur, et un pas de moins vers l’hôte.

## Comment

Dans le Dockerfile : \`USER 10001\` (ou un utilisateur créé avec \`useradd\`). Au lancement, durcir encore :

\`\`\`bash
docker run --read-only --cap-drop ALL --security-opt no-new-privileges \\
  --tmpfs /tmp -p 8080:8080 monapp:1.4.2
\`\`\`

Analyser l’image avant de la publier :

\`\`\`bash
trivy image --severity HIGH,CRITICAL monapp:1.4.2
\`\`\`

Traiter d’abord les failles **corrigeables** dans les paquets réellement utilisés ; une image de base plus récente en corrige souvent la majorité d’un coup.

## Quand

À chaque construction en CI, et régulièrement sur les images déjà en production : de nouvelles failles sont publiées chaque jour.

## Risques

Un port inférieur à 1024 demande des droits particuliers : écouter sur 8080 et publier sur 80 côté hôte. \`--read-only\` casse les applications qui écrivent ailleurs que dans les volumes ou \`/tmp\` : à tester.

## Alternatives

Docker en mode « rootless » ou Podman font tourner le démon lui-même sans root.`,
          },
        ],
      },
      {
        title: 'Exploiter',
        lessons: [
          {
            slug: 'compose-sante', title: 'Compose : démarrer dans le bon ordre', type: 'interactive', estMinutes: 20, skills: ['docker.compose'],
            objectives: ['Déclarer un healthcheck', 'Faire attendre un service que la base soit prête'],
            contentMd: `## Pourquoi

\`depends_on\` seul attend que le conteneur de la base **démarre**, pas qu’elle **accepte des connexions**. L’application plante au premier lancement, puis marche au second : un classique.

## Comment

\`\`\`yaml
services:
  db:
    image: postgres:17
    environment:
      POSTGRES_PASSWORD_FILE: /run/secrets/db_password
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U postgres"]
      interval: 5s
      retries: 10
    volumes: [pgdata:/var/lib/postgresql/data]
  api:
    image: monapi:2.1.0
    depends_on:
      db: { condition: service_healthy }
    restart: unless-stopped
volumes:
  pgdata:
\`\`\`

\`docker compose ps\` montre l’état \`healthy\` ou \`unhealthy\` de chaque service.

## Quand

Pour toute pile Compose avec une base, une file de messages ou un service lent à démarrer.

## Risques

Un healthcheck trop strict redémarre un service sain sous charge. L’application doit de toute façon savoir réessayer : la base peut redémarrer à tout moment.

## Alternatives

Sous Kubernetes, ce rôle revient aux sondes de disponibilité et aux conteneurs d’initialisation.`,
          },
          {
            slug: 'volumes-et-sauvegarde', title: 'Volumes : garder et sauvegarder les données', type: 'reading', estMinutes: 15, skills: ['docker.containers'],
            objectives: ['Choisir entre volume nommé et montage d’un dossier', 'Sauvegarder une base qui tourne dans un conteneur'],
            contentMd: `## Pourquoi

Tout ce qui est écrit dans la couche du conteneur disparaît avec lui. \`docker compose down -v\` supprime aussi les volumes : en une commande, on perd la base.

## Comment

| Type | Usage |
|---|---|
| Volume nommé (\`pgdata:\`) | données d’un service, géré par Docker |
| Montage d’un dossier (\`./conf:/etc/app:ro\`) | configuration lue depuis l’hôte |
| tmpfs | fichiers temporaires en mémoire |

Sauvegarder une base avec son propre outil, pas en copiant les fichiers à chaud :

\`\`\`bash
docker compose exec -T db pg_dump -U postgres -Fc app > app-$(date +%F).dump
\`\`\`

## Quand

Avant toute mise à jour d’image de base de données, et chaque jour en routine.

## Risques

Copier le dossier d’un volume pendant que la base écrit donne une sauvegarde incohérente. \`-v\` sur \`down\` est irréversible.

## Alternatives

En production, une base gérée (service cloud) ou un opérateur Kubernetes prend en charge sauvegardes et restauration à un instant donné.`,
          },
          {
            slug: 'conteneur-qui-sarrete', title: 'Cas : le conteneur s’arrête aussitôt démarré', type: 'case_study', estMinutes: 20, skills: ['docker.containers'],
            objectives: ['Lire le code de sortie et les journaux d’un conteneur arrêté', 'Distinguer une erreur applicative d’un manque de mémoire'],
            contentMd: `## Pourquoi

\`docker ps\` ne montre rien, \`docker ps -a\` affiche « Exited (1) 3 seconds ago ». Relancer en boucle n’apprend rien : il faut lire ce que le conteneur a laissé.

## Comment

\`\`\`bash
docker logs --tail 50 api
docker inspect api --format '{{.State.ExitCode}} {{.State.OOMKilled}} {{.State.Error}}'
\`\`\`

| Indice | Piste |
|---|---|
| Code 1, message dans les journaux | erreur de l’application (variable manquante, fichier absent) |
| Code 137 et OOMKilled = true | limite mémoire dépassée |
| Code 127 | commande introuvable : mauvais CMD ou ENTRYPOINT |
| Aucune ligne de journal | l’application écrit dans un fichier au lieu de la sortie standard |

Pour regarder dedans : \`docker run --rm -it --entrypoint sh monapi:2.1.0\`.

## Quand

Pour tout conteneur qui redémarre en boucle ou s’arrête sans raison visible.

## Risques

\`docker rm\` sur le conteneur arrêté efface ses journaux : lisez-les avant de nettoyer.

## Alternatives

\`docker events\` affiche en direct les arrêts, redémarrages et OOM de tous les conteneurs.`,
          },
        ],
      },
    ],
  },
  {
    slug: 'kubernetes-exploitation', title: 'Kubernetes : déployer et dépanner', platform: 'kubernetes', difficulty: 'advanced', isPremium: true,
    summary: 'Déployer une application sans coupure, régler sondes et ressources, et trouver vite pourquoi un pod ne démarre pas ou ne reçoit pas de trafic.',
    modules: [
      {
        title: 'Déployer',
        lessons: [
          {
            slug: 'deployment-et-service', title: 'Deployment et Service : les deux objets de base', type: 'reading', estMinutes: 20, skills: ['kubernetes.workloads'],
            objectives: ['Relier un Service à ses pods par les labels', 'Expliquer le rôle du ReplicaSet'],
            contentMd: `## Pourquoi

On ne lance presque jamais un pod seul : s’il meurt, personne ne le recrée. Le **Deployment** garantit un nombre de copies et gère les mises à jour ; le **Service** donne une adresse stable devant des pods qui changent.

## Comment

\`\`\`yaml
apiVersion: apps/v1
kind: Deployment
metadata: { name: api }
spec:
  replicas: 3
  selector: { matchLabels: { app: api } }
  template:
    metadata: { labels: { app: api } }
    spec:
      containers:
        - name: api
          image: registre.exemple.fr/api:2.1.0
          ports: [{ containerPort: 8080 }]
---
apiVersion: v1
kind: Service
metadata: { name: api }
spec:
  selector: { app: api }
  ports: [{ port: 80, targetPort: 8080 }]
\`\`\`

Le Deployment crée un **ReplicaSet** par version ; c’est lui qui maintient les trois pods.

## Quand

Pour toute application sans état. Les bases de données et services à identité stable utilisent plutôt un StatefulSet.

## Risques

Une faute de frappe dans un label et le Service n’a plus aucun point d’accès : \`kubectl get endpoints api\` le montre tout de suite.

## Alternatives

Helm ou Kustomize évitent de recopier ces manifestes pour chaque environnement.`,
          },
          {
            slug: 'sondes-et-ressources', title: 'Sondes et ressources : ce que Kubernetes doit savoir', type: 'interactive', estMinutes: 25, skills: ['kubernetes.workloads'],
            objectives: ['Régler une sonde de disponibilité et une sonde de vivacité', 'Fixer requests et limits à partir de mesures'],
            contentMd: `## Pourquoi

Sans sondes, Kubernetes envoie du trafic à un pod qui démarre encore, et laisse tourner un pod bloqué. Sans requests, le planificateur entasse les pods sur un nœud jusqu’à l’épuiser.

## Comment

\`\`\`yaml
readinessProbe:            # retire le pod du Service tant qu’elle échoue
  httpGet: { path: /health/ready, port: 8080 }
  periodSeconds: 5
livenessProbe:             # redémarre le conteneur s’il ne répond plus
  httpGet: { path: /health/live, port: 8080 }
  initialDelaySeconds: 20
  failureThreshold: 3
resources:
  requests: { cpu: 200m, memory: 256Mi }
  limits:   { memory: 512Mi }
\`\`\`

Partir de la consommation mesurée (\`kubectl top pods\`) : request proche de l’usage habituel, limite mémoire avec une marge.

## Quand

Sur chaque conteneur d’une application déployée.

## Risques

Une sonde de vivacité qui teste la base de données redémarre tous les pods dès que la base ralentit : elle ne doit vérifier que le processus lui-même. Une limite processeur trop basse ralentit l’application sans message clair.

## Alternatives

Une sonde de démarrage (\`startupProbe\`) protège les applications lentes à démarrer sans allonger le délai de la sonde de vivacité.`,
          },
          {
            slug: 'mise-a-jour-et-retour', title: 'Mettre à jour sans coupure, et revenir en arrière', type: 'interactive', estMinutes: 20, skills: ['kubernetes.workloads'],
            objectives: ['Suivre une mise à jour progressive', 'Revenir à la révision précédente'],
            contentMd: `## Pourquoi

Une mise à jour ratée doit pouvoir s’annuler en une commande, sans reconstruire d’image ni chercher l’ancienne version.

## Comment

\`\`\`bash
kubectl set image deployment/api api=registre.exemple.fr/api:2.2.0
kubectl rollout status deployment/api --timeout=5m
kubectl rollout history deployment/api
kubectl rollout undo deployment/api             # revient à la révision précédente
\`\`\`

La stratégie \`RollingUpdate\` (\`maxUnavailable: 0\`, \`maxSurge: 1\`) ajoute un pod neuf, attend qu’il soit **prêt**, puis retire un ancien. C’est la sonde de disponibilité qui protège la mise à jour.

## Quand

À chaque déploiement : \`rollout status\` dans le pipeline fait échouer la livraison si les nouveaux pods ne deviennent pas prêts.

## Risques

Un retour arrière ne défait pas une migration de base de données déjà passée : les migrations doivent rester compatibles avec la version précédente.

## Alternatives

Les déploiements canari (Argo Rollouts, Flagger) envoient d’abord une petite part du trafic à la nouvelle version et reviennent en arrière seuls si les métriques se dégradent.`,
          },
        ],
      },
      {
        title: 'Dépanner',
        lessons: [
          {
            slug: 'pod-qui-ne-demarre-pas', title: 'Le pod ne démarre pas : lire son état', type: 'interactive', estMinutes: 25, skills: ['kubernetes.troubleshooting'],
            objectives: ['Associer un état de pod à une famille de causes', 'Lire les événements et les journaux du conteneur précédent'],
            contentMd: `## Pourquoi

L’état affiché par \`kubectl get pods\` dit déjà où chercher. Le reste est dans les événements et les journaux.

## Comment

| État | Piste | Commande |
|---|---|---|
| Pending | pas de nœud possible : ressources, taint, volume | \`kubectl describe pod\` (événements) |
| ImagePullBackOff | nom d’image, étiquette, secret de registre | \`kubectl describe pod\` |
| CrashLoopBackOff | l’application s’arrête | \`kubectl logs --previous\` |
| Running mais 0/1 Ready | sonde de disponibilité en échec | \`kubectl describe pod\` (Readiness probe failed) |
| OOMKilled | limite mémoire dépassée | \`kubectl describe pod\` (Last State) |

\`\`\`bash
kubectl describe pod api-7c9f8-x2k4p | sed -n '/Events/,$p'
kubectl logs api-7c9f8-x2k4p --previous
kubectl get events --sort-by=.lastTimestamp -n boutique | tail -20
\`\`\`

## Quand

Pour tout pod qui n’atteint pas l’état prêt.

## Risques

Supprimer le pod pour « le relancer » efface ses événements et les journaux de l’instance précédente : lisez d’abord.

## Alternatives

\`kubectl debug\` ajoute un conteneur éphémère avec des outils de diagnostic dans un pod dont l’image n’a pas de shell.`,
          },
          {
            slug: 'service-sans-trafic', title: 'Cas : le Service ne répond pas', type: 'case_study', estMinutes: 20, skills: ['kubernetes.troubleshooting'],
            objectives: ['Remonter du client vers le pod, étape par étape', 'Penser aux NetworkPolicy'],
            contentMd: `## Pourquoi

Les pods tournent et sont prêts, mais \`curl http://api\` depuis un autre pod expire. Entre les deux, quatre éléments peuvent manquer.

## Comment

1. **Points d’accès** : \`kubectl get endpoints api\`. Vide ? Le sélecteur du Service ne correspond pas aux labels des pods.
2. **Ports** : le \`targetPort\` du Service est-il le port réellement écouté par le conteneur ?
3. **DNS** : depuis un pod, \`nslookup api\` (même namespace) ou \`api.boutique.svc.cluster.local\`.
4. **NetworkPolicy** : \`kubectl get networkpolicy -n boutique\`. Une politique « deny all » sans règle d’autorisation coupe le trafic sans message.

Tester au plus près :

\`\`\`bash
kubectl run test --rm -it --image=busybox:1.36 -n boutique -- wget -qO- http://api/health/ready
kubectl port-forward deploy/api 8080:8080     # contourne le Service : l’application répond-elle ?
\`\`\`

## Quand

Pour tout « le service ne répond pas » à l’intérieur du cluster.

## Risques

Supprimer une NetworkPolicy pour tester ouvre tout le namespace : préférez ajouter une règle précise et la retirer ensuite.

## Alternatives

Pour le trafic venu de l’extérieur, on ajoute à la chaîne l’Ingress (ou la Gateway) et son contrôleur, dont les journaux disent quelle route a été choisie.`,
          },
        ],
      },
    ],
  },
];
