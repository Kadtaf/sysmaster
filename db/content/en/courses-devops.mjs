// Docker and Kubernetes courses, English translation (the French course is the reference; see index.mjs).
// Backslashes are doubled: these are template literals.
export default {
  'docker-essentiels': {
    title: 'Docker: the essentials',
    summary: 'Images, containers, volumes, networks and reading logs.',
    modules: ['Containers and images'],
    lessons: {
      'image-vs-conteneur': {
        title: 'Image or container?',
        objectives: ['Tell an image, a container and a volume apart', 'Explain why a container’s data disappears'],
        contentMd: `
## The analogy (and its limit)

An **image** is a read-only template; a **container** is a running instance, with a thin writable layer on top. Like a class and an object… except that a deleted container **loses its writable layer**.

## Practical consequence

\`\`\`
docker run --name db -e POSTGRES_PASSWORD=x postgres:16
docker rm -f db          # the data is lost
\`\`\`

To keep data: a **volume**.

\`\`\`
docker run --name db -e POSTGRES_PASSWORD=x -v pgdata:/var/lib/postgresql/data postgres:16
\`\`\`

## When to use what

| Need | Tool |
|---|---|
| Data to keep (database, uploaded files) | Named volume |
| Code in development | Directory mount (\`-v $PWD:/app\`) |
| Configuration | Environment variables or a file mounted read-only |

## Risk

\`docker system prune --volumes\` also deletes unused volumes: **all the data** of a stopped database.
`,
      },
      'conteneur-en-boucle': {
        title: 'Case study: a container keeps restarting',
        objectives: ['Read a container’s state and logs', 'Tell an application error from a configuration error'],
        contentMd: `
## The situation

\`docker ps\` shows \`Restarting (1) 5 seconds ago\` for the \`api\` container.

## Approach

1. **Exit code**: \`docker inspect api --format '{{.State.ExitCode}}'\`
   - \`1\`: the application reported an error;
   - \`137\`: killed (often out of memory, *OOM*);
   - \`127\`: command not found in the image.
2. **Logs**: [\`docker logs --tail 50 api\`](/commandes/docker-logs)

\`\`\`
Error: DATABASE_URL is not defined
\`\`\`

3. **Hypothesis**: variable missing from the \`.env\` file. **Check**: \`docker inspect api --format '{{json .Config.Env}}'\`.

## Fix

Add the variable, then \`docker compose up -d api\`. No need to rebuild the image: it is the **configuration**, not the code.

## Takeaway

The \`restart: always\` policy hides errors: the container looks “alive” while it crashes every 5 seconds. Always look at the **restart count** (\`docker ps\`) and the exit code.
`,
      },
    },
  },

  'docker-production': {
    title: 'Docker: clean images for production',
    summary: 'Build small, safe images, start services in the right order, keep the data and diagnose a container that stops.',
    modules: ['Building', 'Operating'],
    lessons: {
      'dockerfile-multi-etapes': {
        title: 'A multi-stage Dockerfile',
        objectives: ['Separate the build stage from the final image', 'Order the instructions to make use of the cache'],
        contentMd: `## Why

An image containing the compiler, development dependencies and source code is heavy, downloads slowly and offers far more vulnerabilities than necessary.

## How

\`\`\`dockerfile
FROM node:22-bookworm AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci                      # cached as long as the dependencies do not change
COPY . .
RUN npm run build && npm prune --omit=dev

FROM node:22-bookworm-slim
WORKDIR /app
COPY --from=build /app/dist ./dist
COPY --from=build /app/node_modules ./node_modules
USER node
CMD ["node", "dist/main.js"]
\`\`\`

Files that rarely change first, the code afterwards: a code change does not rerun \`npm ci\`.

## When

For any image meant to run anywhere other than a development machine.

## Risks

A missing \`.dockerignore\` sends \`.git\`, \`.env\` and \`node_modules\` into the build context, sometimes all the way into the image.

## Alternatives

“Distroless” or \`scratch\` images (for a static binary) reduce the surface further, at the cost of harder debugging (no shell).`,
      },
      'image-non-root': {
        title: 'Do not run as root, and know what the image contains',
        objectives: ['Run a container under a dedicated user', 'Read a vulnerability report without panicking'],
        contentMd: `## Why

By default, a container's process runs as **root**. A flaw in the application then grants maximum rights inside the container, and one step less to the host.

## How

In the Dockerfile: \`USER 10001\` (or a user created with \`useradd\`). At launch, harden further:

\`\`\`bash
docker run --read-only --cap-drop ALL --security-opt no-new-privileges \\
  --tmpfs /tmp -p 8080:8080 monapp:1.4.2
\`\`\`

Scan the image before publishing it:

\`\`\`bash
trivy image --severity HIGH,CRITICAL monapp:1.4.2
\`\`\`

Deal first with **fixable** vulnerabilities in the packages actually used; a more recent base image often fixes most of them at once.

## When

On every build in CI, and regularly on images already in production: new vulnerabilities are published every day.

## Risks

A port below 1024 requires special rights: listen on 8080 and publish on 80 on the host side. \`--read-only\` breaks applications that write anywhere other than volumes or \`/tmp\`: test it.

## Alternatives

Docker in “rootless” mode or Podman run the daemon itself without root.`,
      },
      'compose-sante': {
        title: 'Compose: starting in the right order',
        objectives: ['Declare a healthcheck', 'Make a service wait until the database is ready'],
        contentMd: `## Why

\`depends_on\` alone waits for the database container to **start**, not for it to **accept connections**. The application crashes on the first launch, then works on the second: a classic.

## How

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

\`docker compose ps\` shows the \`healthy\` or \`unhealthy\` state of each service.

## When

For any Compose stack with a database, a message queue or a service that is slow to start.

## Risks

A healthcheck that is too strict restarts a healthy service under load. The application must be able to retry anyway: the database can restart at any time.

## Alternatives

On Kubernetes, this role falls to readiness probes and init containers.`,
      },
      'volumes-et-sauvegarde': {
        title: 'Volumes: keeping and backing up data',
        objectives: ['Choose between a named volume and a folder mount', 'Back up a database running in a container'],
        contentMd: `## Why

Everything written in the container's layer disappears with it. \`docker compose down -v\` also deletes the volumes: in one command, the database is gone.

## How

| Type | Use |
|---|---|
| Named volume (\`pgdata:\`) | a service's data, managed by Docker |
| Folder mount (\`./conf:/etc/app:ro\`) | configuration read from the host |
| tmpfs | temporary files in memory |

Back up a database with its own tool, not by copying the files while it runs:

\`\`\`bash
docker compose exec -T db pg_dump -U postgres -Fc app > app-$(date +%F).dump
\`\`\`

## When

Before any database image upgrade, and every day as routine.

## Risks

Copying a volume's folder while the database writes gives an inconsistent backup. \`-v\` on \`down\` is irreversible.

## Alternatives

In production, a managed database (cloud service) or a Kubernetes operator handles backups and point-in-time restore.`,
      },
      'conteneur-qui-sarrete': {
        title: 'Case: the container stops as soon as it starts',
        objectives: ['Read a stopped container’s exit code and logs', 'Tell an application error from running out of memory'],
        contentMd: `## Why

\`docker ps\` shows nothing, \`docker ps -a\` shows “Exited (1) 3 seconds ago”. Restarting it in a loop teaches nothing: you have to read what the container left behind.

## How

\`\`\`bash
docker logs --tail 50 api
docker inspect api --format '{{.State.ExitCode}} {{.State.OOMKilled}} {{.State.Error}}'
\`\`\`

| Clue | Lead |
|---|---|
| Code 1, message in the logs | application error (missing variable, absent file) |
| Code 137 and OOMKilled = true | memory limit exceeded |
| Code 127 | command not found: wrong CMD or ENTRYPOINT |
| No log line | the application writes to a file instead of standard output |

To look inside: \`docker run --rm -it --entrypoint sh monapi:2.1.0\`.

## When

For any container that restarts in a loop or stops for no visible reason.

## Risks

\`docker rm\` on the stopped container erases its logs: read them before cleaning up.

## Alternatives

\`docker events\` shows stops, restarts and OOMs of all containers live.`,
      },
    },
  },

  'kubernetes-exploitation': {
    title: 'Kubernetes: deploying and troubleshooting',
    summary: 'Deploy an application without downtime, set probes and resources, and quickly find out why a pod does not start or receives no traffic.',
    modules: ['Deploying', 'Troubleshooting'],
    lessons: {
      'deployment-et-service': {
        title: 'Deployment and Service: the two basic objects',
        objectives: ['Link a Service to its pods through labels', 'Explain the role of the ReplicaSet'],
        contentMd: `## Why

You almost never run a pod on its own: if it dies, nobody recreates it. The **Deployment** guarantees a number of copies and handles updates; the **Service** gives a stable address in front of pods that change.

## How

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

The Deployment creates one **ReplicaSet** per version; it is the ReplicaSet that keeps the three pods running.

## When

For any stateless application. Databases and services with a stable identity rather use a StatefulSet.

## Risks

One typo in a label and the Service has no endpoints left: \`kubectl get endpoints api\` shows it straight away.

## Alternatives

Helm or Kustomize avoid copying these manifests for each environment.`,
      },
      'sondes-et-ressources': {
        title: 'Probes and resources: what Kubernetes needs to know',
        objectives: ['Set a readiness probe and a liveness probe', 'Set requests and limits from measurements'],
        contentMd: `## Why

Without probes, Kubernetes sends traffic to a pod that is still starting, and leaves a stuck pod running. Without requests, the scheduler piles pods onto a node until it is exhausted.

## How

\`\`\`yaml
readinessProbe:            # removes the pod from the Service while it fails
  httpGet: { path: /health/ready, port: 8080 }
  periodSeconds: 5
livenessProbe:             # restarts the container if it stops answering
  httpGet: { path: /health/live, port: 8080 }
  initialDelaySeconds: 20
  failureThreshold: 3
resources:
  requests: { cpu: 200m, memory: 256Mi }
  limits:   { memory: 512Mi }
\`\`\`

Start from measured consumption (\`kubectl top pods\`): request close to usual use, memory limit with a margin.

## When

On every container of a deployed application.

## Risks

A liveness probe that tests the database restarts every pod as soon as the database slows down: it must only check the process itself. A CPU limit that is too low slows the application down without a clear message.

## Alternatives

A startup probe (\`startupProbe\`) protects applications that are slow to start without lengthening the liveness probe's delay.`,
      },
      'mise-a-jour-et-retour': {
        title: 'Update without downtime, and roll back',
        objectives: ['Follow a rolling update', 'Go back to the previous revision'],
        contentMd: `## Why

A failed update must be reversible in one command, without rebuilding an image or hunting for the old version.

## How

\`\`\`bash
kubectl set image deployment/api api=registre.exemple.fr/api:2.2.0
kubectl rollout status deployment/api --timeout=5m
kubectl rollout history deployment/api
kubectl rollout undo deployment/api             # goes back to the previous revision
\`\`\`

The \`RollingUpdate\` strategy (\`maxUnavailable: 0\`, \`maxSurge: 1\`) adds a new pod, waits until it is **ready**, then removes an old one. It is the readiness probe that protects the update.

## When

On every deployment: \`rollout status\` in the pipeline makes the delivery fail if the new pods do not become ready.

## Risks

A rollback does not undo a database migration that has already run: migrations must stay compatible with the previous version.

## Alternatives

Canary deployments (Argo Rollouts, Flagger) first send a small share of traffic to the new version and roll back on their own if the metrics degrade.`,
      },
      'pod-qui-ne-demarre-pas': {
        title: 'The pod does not start: read its state',
        objectives: ['Match a pod state to a family of causes', 'Read the events and the previous container’s logs'],
        contentMd: `## Why

The state shown by \`kubectl get pods\` already says where to look. The rest is in the events and the logs.

## How

| State | Lead | Command |
|---|---|---|
| Pending | no suitable node: resources, taint, volume | \`kubectl describe pod\` (events) |
| ImagePullBackOff | image name, tag, registry secret | \`kubectl describe pod\` |
| CrashLoopBackOff | the application stops | \`kubectl logs --previous\` |
| Running but 0/1 Ready | readiness probe failing | \`kubectl describe pod\` (Readiness probe failed) |
| OOMKilled | memory limit exceeded | \`kubectl describe pod\` (Last State) |

\`\`\`bash
kubectl describe pod api-7c9f8-x2k4p | sed -n '/Events/,$p'
kubectl logs api-7c9f8-x2k4p --previous
kubectl get events --sort-by=.lastTimestamp -n boutique | tail -20
\`\`\`

## When

For any pod that does not reach the ready state.

## Risks

Deleting the pod to “restart it” erases its events and the previous instance's logs: read first.

## Alternatives

\`kubectl debug\` adds an ephemeral container with diagnostic tools to a pod whose image has no shell.`,
      },
      'service-sans-trafic': {
        title: 'Case: the Service does not answer',
        objectives: ['Work back from the client to the pod, step by step', 'Think of NetworkPolicies'],
        contentMd: `## Why

The pods are running and ready, but \`curl http://api\` from another pod times out. In between, four things can be missing.

## How

1. **Endpoints**: \`kubectl get endpoints api\`. Empty? The Service's selector does not match the pods' labels.
2. **Ports**: is the Service's \`targetPort\` the port the container actually listens on?
3. **DNS**: from a pod, \`nslookup api\` (same namespace) or \`api.boutique.svc.cluster.local\`.
4. **NetworkPolicy**: \`kubectl get networkpolicy -n boutique\`. A “deny all” policy with no allow rule cuts traffic without a message.

Test as close as possible:

\`\`\`bash
kubectl run test --rm -it --image=busybox:1.36 -n boutique -- wget -qO- http://api/health/ready
kubectl port-forward deploy/api 8080:8080     # bypasses the Service: does the application answer?
\`\`\`

## When

For any “the service does not answer” inside the cluster.

## Risks

Deleting a NetworkPolicy to test opens the whole namespace: prefer adding a precise rule and removing it afterwards.

## Alternatives

For traffic coming from outside, add the Ingress (or Gateway) and its controller to the chain; its logs tell you which route was chosen.`,
      },
    },
  },
};
