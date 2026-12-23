// Docker command sheets, English translation (French is the reference; see index.mjs).
export default {
  'docker-build': {
    summary: 'Builds a container image from a Dockerfile.',
    history: 'Available since 2013. Since Docker 23 (2023), builds go through BuildKit (docker buildx), which is faster and safer.',
    internals: 'BuildKit runs the Dockerfile instructions; each step produces a cached layer. A step is only rerun if it or an earlier step has changed. The “context” (the directory sent to the daemon) is filtered by .dockerignore.',
    syntax: 'docker build -t name:tag [-f Dockerfile] [--build-arg …] directory',
    why: 'Produce a reproducible image of the application, the same in testing and in production.',
    whenToUse: 'In development and continuous integration. In production, deploy images built and scanned by CI, not built on the server.',
    context: 'Access to the Docker daemon.',
    bestPractices: [
      'Keep a .dockerignore (.git, .env, node_modules).',
      'Pass build secrets with --secret, never with COPY or --build-arg.',
      'Use multi-stage builds to ship only what is needed.',
      'Run the application as a non-root user (USER).',
    ],
    commonErrors: [
      { error: 'The build is very slow and sends hundreds of megabytes', cause: 'The context includes large folders (node_modules, .git).', fix: 'Add them to .dockerignore.' },
    ],
    risks: [
      'Building an image does not change running containers.',
      'A secret copied into the image (.env file, key) stays readable in its layers, even if it is deleted in a later step.',
    ],
    parameters: [
      ['-t name:tag', 'Names the image.'],
      ['-f file', 'Dockerfile to use.'],
      ['--secret id=…,src=…', 'Provides a secret to the build without leaving it in the image.'],
      'Rebuilds every step.',
      'Build variable (visible in the image history).',
    ],
    examples: [
      { title: 'Build the image without leaving a secret in it', explanation: 'The package registry token is only available during the step that needs it; docker history lets you check that nothing sensitive appears in the layers.' },
    ],
    alternatives: {
      'docker-run': 'To test the image you built.',
      'docker-system-prune': 'To clean up the build cache that piles up.',
    },
  },

  'docker-compose': {
    summary: 'Starts, stops and updates an application made of several containers described in a compose.yaml file.',
    history: 'Born from the Fig tool (2013), acquired by Docker, rewritten in Go and built into the client as “docker compose” (version 2, 2021).',
    internals: 'Compose reads the file, works out the desired state (services, networks, volumes) and compares it with what exists: it creates what is missing, recreates containers whose configuration has changed and leaves the others in place.',
    syntax: 'docker compose [-f file] up -d | ps | logs | pull | down',
    why: 'Deploy and update an application (web, database, cache) reproducibly, with a single command and a single versioned file.',
    whenToUse: 'On a server or a development machine. For several servers and high availability, an orchestrator (Kubernetes) takes over.',
    context: 'Access to the Docker daemon. Run it from the compose file’s directory (or with -f).',
    bestPractices: [
      'Validate the file before applying it: docker compose config.',
      'Never add -v to down without a verified backup of the volumes.',
      'Update in two steps: pull, then up -d.',
      'Keep secrets in an unversioned .env file or in Docker secrets.',
    ],
    commonErrors: [
      { cause: 'Another container or host service is already using that port.', fix: 'Find out who holds it (ss -ltnp or docker ps) and change the published port or stop the other service.' },
      { error: 'The database is empty after a restart', cause: 'docker compose down -v deleted the volume, or the data was not in a volume.', fix: 'Restore from the backup; declare a named volume for the data and stop using -v.' },
    ],
    risks: [
      'ps, logs and config only read.',
      'up -d recreates the containers whose configuration changed: a short interruption of the service concerned.',
      'down -v also deletes named volumes: the database data is erased.',
    ],
    parameters: [
      'Creates or updates the services, in the background.',
      'Service status, live logs.',
      'Downloads the new image versions.',
      'Shows the final configuration, after variables.',
      'Stops and removes containers and networks (not volumes).',
      'Also removes named volumes.',
    ],
    examples: [
      { title: 'Update an application without losing its data', explanation: 'We validate the file, fetch the new images, then up -d only recreates the modified services; the volumes stay in place. ps confirms everything is back up.' },
    ],
    alternatives: {
      'docker-ps': 'To see every container on the machine, not just the project’s.',
      'docker-logs': 'For the logs of a single container.',
    },
  },

  'docker-cp': {
    summary: 'Copies files between a container and the host, in either direction.',
    history: 'Available since 2013; copying from the host into the container was added in Docker 1.8 (2015).',
    internals: 'The daemon reads or writes directly in the container’s file system, even when it is stopped. Files copied into a container go into its writable layer: they disappear when the container is recreated.',
    syntax: 'docker cp container:/path destination   |   docker cp source container:/path',
    why: 'Retrieve a diagnostic file (log, export, dump) produced inside a container without installing any tool in it.',
    whenToUse: 'To retrieve a one-off file. For durable or shared data, a volume; to change the configuration, the image or the compose file.',
    context: 'Access to the Docker daemon.',
    bestPractices: [
      'Use docker cp mainly in the container-to-host direction.',
      'Carry any fix over to the image or the versioned configuration.',
      'Protect the retrieved files if they contain sensitive data.',
    ],
    commonErrors: [
      { cause: 'Wrong path, or the file is written elsewhere (often to standard output rather than to a file).', fix: 'Check the path with docker exec api ls /app/logs, or read docker logs if the application writes to standard output.' },
    ],
    risks: [
      'Copying from the container does not change it.',
      'Copying into a container overwrites existing files, and the change is lost when it is recreated: you think you fixed it, and the failure comes back.',
    ],
    parameters: [
      ['container:/path destination', 'Copies from the container to the host.'],
      ['source container:/path', 'Copies from the host to the container.'],
      'Keeps owner and group.',
    ],
    examples: [
      { title: 'Retrieve a memory dump produced by the application', explanation: 'The file is copied to the host to be analysed with the usual tools, without installing anything in the container.' },
    ],
    alternatives: {
      'docker-exec': 'To examine the file in place.',
      'docker-logs': 'When the application writes to standard output rather than to a file.',
    },
  },

  'docker-exec': {
    summary: 'Runs a command inside a running container, for example a shell to examine it.',
    history: 'Added in Docker 1.3 (2014), it replaced the nsenter workarounds for getting into a container.',
    internals: 'docker exec creates a new process in the container’s namespaces and control groups (cgroups): it sees the same file system, network and processes as the application.',
    syntax: 'docker exec [-it] [-u user] container command',
    why: 'Check from the inside what the application sees: its configuration, its DNS resolution, access to the database.',
    whenToUse: 'For a one-off diagnosis. A fix made inside a container disappears when it is recreated: carry it over to the image or the configuration.',
    context: 'Access to the Docker daemon. The container must be running. Minimal images sometimes have neither bash nor diagnostic tools.',
    bestPractices: [
      'Stick to observing; fix in the image, the compose file or the variables, then redeploy.',
      'Try sh if bash is missing.',
      'Avoid -u root unless necessary: stay as the application’s user.',
    ],
    commonErrors: [
      { cause: 'The image does not contain bash (Alpine, minimal image).', fix: 'Use sh, or start a diagnostic container on the same network (docker run --rm -it --network container:name tools-image).' },
      { cause: 'The container is stopped or in a restart loop.', fix: 'Read docker logs for the cause; exec only works on a running container.' },
    ],
    risks: [
      'A read command (cat, env, ls) changes nothing.',
      'Changes made inside act on the production application, leave no trace, and are lost when the container is recreated: you think you fixed it, and the failure comes back at the next deployment.',
    ],
    parameters: [
      'Interactive session with a terminal.',
      ['-u user', 'Runs as another user (root, for example).'],
      ['-e NAME=value', 'Adds an environment variable to this command.'],
      ['-w directory', 'Working directory.'],
    ],
    examples: [
      { title: 'Can the application reach its database from its container?', explanation: 'We test from the application’s exact point of view: resolving the service name and opening the port. A failure here but not from the host points to the Docker network.' },
    ],
    alternatives: {
      'docker-logs': 'To read what the application writes, without entering the container.',
      'docker-inspect': 'To read the configuration without running a command inside.',
    },
  },

  'docker-inspect': {
    summary: 'Shows the full configuration and state of a container, image, network or volume, as JSON.',
    history: 'Available since the first versions of Docker (2013).',
    internals: 'The daemon returns the complete object as it knows it: environment variables, mounts, networks and addresses, restart policy, state (exit code, out-of-memory kill, health). --format extracts one field with a Go template.',
    syntax: "docker inspect [--format '{{…}}'] object…",
    why: 'Answer precisely “why did this container stop?”, “which volume does it use?”, “what address does it have?” without entering it.',
    whenToUse: 'After docker ps, for the details. For the application’s logs, docker logs.',
    context: 'Access to the Docker daemon.',
    bestPractices: [
      'Extract only the useful field with --format.',
      'Mask the Config.Env section before sharing an output.',
      'For why it stopped: {{json .State}}.',
    ],
    commonErrors: [
      { cause: 'Wrong name or ID, or the object was deleted.', fix: 'Check the name with docker ps -a (containers), docker images or docker volume ls.' },
    ],
    risks: [
      'Read only.',
      'The output contains the environment variables, so often passwords and tokens: do not paste it as is into a ticket.',
    ],
    parameters: [
      'Extracts the state: exit code, OOMKilled, health, dates.',
      'Mounted volumes and directories.',
      'Networks and IP addresses.',
      'Specifies the object type if the name is ambiguous.',
    ],
    examples: [
      { title: 'Was the container killed for lack of memory?', explanation: 'OOMKilled=true and exit code 137 confirm it was stopped for lack of memory; the configured limit (in bytes, 0 = none) tells you whether to raise it or fix a leak.' },
    ],
    alternatives: {
      'docker-ps': 'For the overview before the details.',
      'docker-stats': 'For live memory usage.',
    },
  },

  'docker-logs': {
    summary: 'Shows a container’s standard output and error output.',
    history: 'Available since the first versions of Docker (2013).',
    internals: 'Reads the logging driver’s files (json-file by default, under /var/lib/docker/containers/<id>/).',
    syntax: 'docker logs [--tail N] [-f] [--since 10m] <container>',
    why: 'A container stuck in a restart loop almost always explains why in its logs.',
    whenToUse: 'When a container stops, restarts or responds badly.',
    context: 'Access to the Docker daemon (docker group or sudo).',
    bestPractices: [
      'Use --tail to avoid printing everything',
      'Configure rotation (max-size) so the disk does not fill up',
    ],
    commonErrors: [
      { cause: 'syslog/gelf driver configured', fix: 'Read the logs in the target system or enable dual logging' },
    ],
    risks: [
      'Read only. Logs can contain secrets (tokens, passwords): be careful before copying them into a ticket or a forum.',
    ],
    examples: [
      { title: 'Container stuck in a restart loop', explanation: 'The last 100 lines usually contain the fatal error.' },
    ],
    alternatives: {
      'linux-journalctl': 'If the Docker daemon uses the journald driver, container logs can also be read with journalctl CONTAINER_NAME=…',
    },
  },

  'docker-ps': {
    summary: 'Lists containers with their state, image, published ports and how long they have been running.',
    history: 'Available since the first versions of Docker (2013). Its name comes from the Unix ps command; docker container ls is the modern alias.',
    internals: 'The client queries the Docker daemon (dockerd) through its API. The daemon returns each container’s state: running, stopped with an exit code, restarting, or waiting for its health check.',
    syntax: 'docker ps [-a] [--filter …] [--format …]',
    why: 'Find out in one command whether an application’s container is running, stuck in a restart loop, or stopped and with which code.',
    whenToUse: 'At the start of any diagnosis of a containerised application. For the cause of a stop, docker logs; for configuration details, docker inspect.',
    context: 'Access to the Docker daemon: membership of the docker group, or sudo. Being in the docker group is equivalent to root rights on the machine.',
    bestPractices: [
      'Add -a to also see stopped containers: they are often the ones causing trouble.',
      'Read the STATUS column: “Restarting” or “Exited (137)” are signals worth digging into.',
      "Use --format for compact output: docker ps --format '{{.Names}}\\t{{.Status}}\\t{{.Ports}}'.",
    ],
    commonErrors: [
      { cause: 'The account has no access to the daemon (not in the docker group).', fix: 'Use sudo, or ask to be added to the docker group, knowing that it effectively grants root rights.' },
      { cause: 'The container was killed by signal 9: often a lack of memory (OOM) or a forced stop.', fix: 'Check with docker inspect (State.OOMKilled) and the container’s memory limit.' },
    ],
    risks: ['Read only.'],
    parameters: [
      'Includes stopped containers.',
      'Filters by state, name, image, label…',
      'Chooses the columns shown (Go template).',
      'Shows only the IDs.',
    ],
    examples: [
      { title: 'The application no longer responds: is its container running?', explanation: 'You see at a glance whether the container is running, stopped (with its exit code) or constantly restarting, and which port it is published on.' },
    ],
    alternatives: {
      'docker-logs': 'To understand why a container stopped.',
      'docker-inspect': 'For details of the state and configuration.',
    },
  },

  'docker-run': {
    summary: 'Creates and starts a container from an image, with its ports, volumes, variables and limits.',
    history: 'Docker’s signature command since 2013.',
    internals: 'docker run downloads the image if needed, creates a container (layered file system, namespaces, cgroups), connects it to the requested networks and volumes, then starts the image’s main process.',
    syntax: 'docker run [-d] [--name name] [-p host:container] [-v volume:/path] [-e VAR=…] image [command]',
    why: 'Quickly start an isolated service or tool, with exactly the version you want, without installing anything on the host.',
    whenToUse: 'For a trial or a one-off tool. For a lasting multi-container service, a versioned compose file is safer than a long command line.',
    context: 'Access to the Docker daemon (docker group or sudo, equivalent to root).',
    bestPractices: [
      'Publish administration ports on 127.0.0.1 only: -p 127.0.0.1:5432:5432.',
      'Use a precise image tag (postgres:17.2), never latest in production.',
      'Put the data in a named volume.',
      'Never use --privileged without a documented reason.',
      'Limit memory and CPU (--memory, --cpus).',
    ],
    commonErrors: [
      { cause: 'A container (often a stopped one) already has that name.', fix: 'Find it with docker ps -a, then remove it if it is no longer needed, or choose another name.' },
    ],
    risks: [
      'A container without a volume loses its data when it is removed.',
      '-p 5432:5432 publishes the port on every host interface, often bypassing the host firewall (ufw).',
      '--privileged or -v /:/host gives the container full control of the machine.',
    ],
    parameters: [
      'Runs in the background.',
      ['-p host:container', 'Publishes a port.'],
      ['-v volume:/path', 'Mounts a volume or a directory.'],
      'Restarts the container automatically.',
      'Resource limits.',
      'Removes almost all isolation.',
    ],
    examples: [
      { title: 'Start a test database reachable only locally', explanation: 'The port is only open on the machine itself, the data survives in a named volume, memory is capped and the version is pinned.' },
    ],
    alternatives: {
      'docker-compose': 'For a lasting service described in a versioned file.',
      'docker-ps': 'To check the state of the container you started.',
    },
  },

  'docker-stats': {
    summary: 'Shows live CPU, memory, network and disk usage for each container.',
    history: 'Added in Docker 1.5 (2015).',
    internals: 'The daemon reads each container’s control group (cgroup) counters and refreshes them every second. The MEM % column is calculated against the container’s limit, or against the host’s memory if it has none.',
    syntax: 'docker stats [--no-stream] [container…]',
    why: 'Find the container that saturates the CPU or nears its memory limit before it gets killed.',
    whenToUse: 'For live observation on one host. For history and alerts, real monitoring (Prometheus, cAdvisor).',
    context: 'Access to the Docker daemon.',
    bestPractices: [
      'Use --no-stream for a single measurement to attach to a ticket.',
      'Compare MEM USAGE with LIMIT: a container at 95% of its limit will soon be killed.',
      'Target suspect containers rather than showing everything on a busy host.',
    ],
    commonErrors: [
      { error: 'Very low MEM % although the container uses a lot', cause: 'No memory limit is set: the percentage is calculated against the host’s whole memory.', fix: 'Set a limit (mem_limit or --memory) to protect the host and make the measurement readable.' },
    ],
    risks: ['Read only.'],
    parameters: [
      'A single measurement, then stops.',
      'Includes stopped containers.',
      'Chooses the columns.',
    ],
    examples: [
      { title: 'Which container is slowing the server down?', explanation: 'A snapshot of each container’s usage: you spot the one hogging the CPU or close to its memory limit.' },
    ],
    alternatives: {
      'linux-top': 'For a view of the whole host, process by process.',
      'docker-inspect': 'For the configured memory limit and any OOM kill.',
    },
  },

  'docker-system-prune': {
    summary: 'Frees disk space by removing stopped containers, unused networks, dangling images and the build cache.',
    history: 'Added in Docker 1.13 (2017) together with docker system df, in response to disks filled by accumulated images and layers.',
    internals: 'The daemon removes objects that no running container references: stopped containers, networks without containers, “dangling” (unnamed) images and the build cache. -a extends this to unused images; --volumes to unattached volumes.',
    syntax: 'docker system df   |   docker system prune [-a] [--volumes] [--filter until=24h]',
    why: '/var/lib/docker grows with every deployment; a full disk stops every container and sometimes the system.',
    whenToUse: 'When docker system df shows a lot of reclaimable space. On a server, prefer targeted clean-ups (image prune, builder prune) to a global prune with --volumes.',
    context: 'Access to the Docker daemon.',
    bestPractices: [
      'Start with docker system df to see what takes up the space.',
      'Never add --volumes on a server without a verified backup.',
      'Limit it to old items: --filter until=168h only touches what is more than a week old.',
      'Prefer docker image prune and docker builder prune, which are more targeted.',
    ],
    commonErrors: [
      { error: 'A database’s data disappeared after a clean-up', cause: 'The database container was stopped and the prune included --volumes.', fix: 'Restore from the backup; stop using --volumes and clean volumes one at a time (docker volume ls, then docker volume rm).' },
    ],
    risks: [
      'Stopped containers are removed: a container stopped on purpose (one-off task, paused service) disappears along with its configuration.',
      '-a removes every unused image: the next restart will have to download them again, which fails if the registry cannot be reached.',
      '--volumes removes volumes not attached to a running container: the data of a database that happens to be stopped at that moment is lost.',
    ],
    parameters: [
      'Shows used and reclaimable space (separate command).',
      ['(no option)', 'Stopped containers, unused networks, dangling images, cache.'],
      'Every image not used by a container.',
      'Unattached volumes too.',
      'Only what is more than a week old.',
    ],
    examples: [
      { title: 'The Docker server’s disk is full', explanation: 'We measure, then remove only the build cache and the unused images older than a week. Volumes, and so the data, are never touched.' },
    ],
    alternatives: {
      'linux-du': 'To check what takes up /var/lib/docker and the rest of the disk.',
      'linux-df': 'For the partition’s free space before and after.',
    },
  },
};
