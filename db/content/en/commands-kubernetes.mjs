// Kubernetes command sheets, English translation (French is the reference; see index.mjs).
export default {
  'kubernetes-kubectl-describe': {
    summary: 'Shows the readable details of a Kubernetes resource and, above all, its recent events.',
    history: 'Available since the first versions of kubectl (2014).',
    internals: 'describe gathers the object and its related resources (containers, volumes, conditions) and adds the events the cluster recorded about it: scheduling, image download, probe failure, out-of-memory kill.',
    syntax: 'kubectl describe <type> <name> [-n namespace]',
    why: 'The STATUS column says a pod is unwell; the Events section says why: image not found, not enough memory, failing probe, no node available.',
    whenToUse: 'As soon as a pod is not Running or keeps restarting. For the application’s own output, kubectl logs.',
    context: 'RBAC read rights on the resource and on the namespace’s events.',
    bestPractices: [
      'Read the Events section at the bottom of the output first.',
      'Look at the containers’ Last State and Reason: OOMKilled, Error, Completed.',
      'Events expire (after one hour by default): describe the resource soon after the incident.',
    ],
    commonErrors: [
      { cause: 'Wrong image name or tag, unreachable registry or missing registry credentials.', fix: 'Check the exact image name and the imagePullSecrets secret; test the download from a node.' },
      { cause: 'No node has enough resources to satisfy the pod’s requests.', fix: 'Reduce the requests, free up room or add nodes.' },
    ],
    risks: ['Read only.'],
    parameters: [
      ['pod name', 'Details of a pod: containers, states, probes, events.'],
      ['deployment name', 'Deployment strategy, replicas, conditions.'],
      ['node name', 'Capacity, allocated resources, node conditions.'],
      ['-n namespace', 'Namespace.'],
    ],
    examples: [
      { title: 'Why is this pod stuck in a restart loop?', explanation: 'Last State gives the reason for the last stop (OOMKilled, Error with an exit code); the events show failing probes or successive restarts.' },
    ],
    alternatives: {
      'kubernetes-kubectl-logs': 'For what the application wrote before it stopped.',
      'docker-inspect': 'The equivalent for a standalone Docker container.',
    },
  },

  'kubernetes-kubectl-exec': {
    summary: 'Runs a command in a pod’s container, for example a shell to examine it from the inside.',
    history: 'Available since the first versions of kubectl (2014).',
    internals: 'The cluster API relays the request to the node’s kubelet, which starts the process in the container, with its namespaces, and forwards input and output.',
    syntax: 'kubectl exec -it <pod> [-c container] [-n namespace] -- command',
    why: 'Check from the application’s exact point of view: cluster DNS resolution, access to a service, mounted configuration files.',
    whenToUse: 'For a one-off diagnosis. Changes made in a pod disappear when it is recreated; for images without a shell, kubectl debug.',
    context: 'RBAC pods/exec right, often reserved for operations teams because it grants broad access.',
    bestPractices: [
      'Stick to observing; fix in the manifest or the image, then redeploy.',
      'Specify -c on pods with several containers.',
      'Put -- before the command to separate its options from kubectl’s.',
    ],
    commonErrors: [
      { cause: 'Minimal image without a shell.', fix: 'Use kubectl debug -it pod --image=busybox --target=container for a diagnostic container.' },
    ],
    risks: [
      'A read command changes nothing.',
      'Changes made by hand in a production pod are not recorded anywhere and disappear at the next restart.',
    ],
    parameters: [
      'Interactive session.',
      ['-c container', 'Target container in the pod.'],
      ['-- command', 'Command to run.'],
    ],
    examples: [
      { title: 'Can the pod reach the database service?', explanation: 'We test the resolution of the service name by the cluster DNS, then opening the port, from the pod itself: a failure here points to the service or a network policy.' },
    ],
    alternatives: {
      'docker-exec': 'The equivalent for a standalone Docker container.',
      'kubernetes-kubectl-logs': 'To read the logs without entering the pod.',
    },
  },

  'kubernetes-kubectl-get': {
    summary: 'Lists the resources of a Kubernetes cluster (pods, deployments, services, nodes) with their state.',
    history: 'kubectl has been Kubernetes’ official client since its first version (2014). get is the most used command day to day.',
    internals: 'kubectl reads the current context in ~/.kube/config (cluster, user, namespace), queries the cluster API and formats the response. -o yaml or -o json shows the complete object as the API stores it.',
    syntax: 'kubectl get <type> [name] [-n namespace] [-o wide|yaml] [-l label=value]',
    why: 'See in one command which pods are running, stuck in a restart loop or blocked, on which node, and since when.',
    whenToUse: 'At the start of any Kubernetes diagnosis. For the reason behind a state, kubectl describe; for the logs, kubectl logs.',
    context: 'A valid kubeconfig file and RBAC read rights on the namespace.',
    bestPractices: [
      'Check the target cluster with kubectl config current-context before you start.',
      'Always specify the namespace (-n), or use -A for all of them.',
      'Read the STATUS and RESTARTS columns: CrashLoopBackOff and a rising counter are signals.',
    ],
    commonErrors: [
      { cause: 'The resources are in another namespace.', fix: 'Add -n namespace, or -A to search everywhere.' },
      { cause: 'The account is not allowed to list this type of resource in this namespace (RBAC).', fix: 'Check your rights with kubectl auth can-i list pods -n namespace and request access if needed.' },
    ],
    risks: ['Read only. Check the current context: you may be looking at production while thinking you are in staging.'],
    parameters: [
      ['-n namespace / -A', 'Namespace, or all of them.'],
      'Adds the node and IP address of the pods.',
      'Shows the complete object.',
      ['-l key=value', 'Filters by label.'],
      'Follows changes live.',
    ],
    examples: [
      { title: 'Which of the application’s pods are unwell?', explanation: 'We first confirm the cluster, then spot the pods that are not Running or whose RESTARTS counter is rising, with the node hosting them.' },
    ],
    alternatives: {
      'kubernetes-kubectl-describe': 'For the reason behind an abnormal state (events).',
      'docker-ps': 'The equivalent for Docker containers without an orchestrator.',
    },
  },

  'kubernetes-kubectl-logs': {
    summary: 'Shows the output of a pod’s container, live or from the previous run.',
    history: 'Available since the first versions of kubectl (2014).',
    internals: 'The node’s kubelet reads the log files that the container engine writes for each container and returns them through the API. Only the last run and the previous one are kept on the node; central log collection is needed for history.',
    syntax: 'kubectl logs <pod> [-c container] [-n namespace] [-f] [--previous] [--since=10m]',
    why: 'Read the error the application wrote just before it crashed, without logging on to the node.',
    whenToUse: 'After kubectl describe, for the application-level cause of a stop. For history beyond the last restart, the central logging tool.',
    context: 'RBAC right on the pods/log subresource.',
    bestPractices: [
      'Add --previous when the pod has restarted: the cause is in the previous run.',
      'Specify -c when the pod has several containers.',
      'Limit with --since or --tail on a chatty service.',
      'For every pod of a deployment: -l app=name --prefix.',
    ],
    commonErrors: [
      { cause: 'The pod contains several containers.', fix: 'Add -c app (or --all-containers).' },
      { error: 'The log only shows the start-up, not the error', cause: 'The container restarted: you are reading the new run.', fix: 'Add --previous.' },
    ],
    risks: [
      'Read only.',
      'Application logs can contain personal data or tokens: do not share them without reviewing them.',
    ],
    parameters: [
      'Follows the log live.',
      'Log of the container’s previous run.',
      ['-c container', 'Target container in the pod.'],
      'Limits by time or number of lines.',
      'Every pod with a label, prefixed with its name.',
    ],
    examples: [
      { title: 'Read the error that crashed the pod', explanation: 'The last 50 lines of the run that crashed: they usually contain the exception or the missing-configuration message.' },
    ],
    alternatives: {
      'docker-logs': 'The equivalent for a standalone Docker container.',
      'kubernetes-kubectl-describe': 'For the reason for the stop as the cluster sees it (OOMKilled, probe).',
    },
  },

  'kubernetes-kubectl-rollout': {
    summary: 'Follows, restarts or rolls back the deployment of a new version of an application in Kubernetes.',
    history: 'Arrived with Deployment objects (Kubernetes 1.2, 2016), which keep a history of versions (ReplicaSets).',
    internals: 'Every change to the pod template creates a new ReplicaSet; the Deployment gradually replaces the old pods according to its strategy. rollout status waits for the end; rollout undo brings back the previous ReplicaSet; rollout restart forces the pods to be recreated with the same version.',
    syntax: 'kubectl rollout status|history|undo|restart deployment/<name> [-n namespace]',
    why: 'Know whether a release finished properly, and go back to the previous version in one command if it breaks something.',
    whenToUse: 'During and just after a deployment. For a lasting change, fix the source (Git repository, Helm chart): a manual undo will be overwritten at the next automated deployment.',
    context: 'RBAC rights to modify the namespace’s Deployments for undo and restart.',
    bestPractices: [
      'Follow every deployment with rollout status --timeout.',
      'Before an undo, check that no incompatible data migration has taken place.',
      'Carry any rollback over to the source (Git, Helm) so that the next deployment does not cancel it.',
    ],
    commonErrors: [
      { cause: 'The new pods never become ready (image, configuration, probe).', fix: 'kubectl describe and kubectl logs on a new pod; if the cause is not obvious, rollout undo while you investigate.' },
    ],
    risks: [
      'status and history only read.',
      'restart gradually recreates every pod: a brief loss of capacity, and an interruption if there is a single replica.',
      'undo brings back the old version, but not a database schema that has already been migrated: the old version may no longer work with it.',
    ],
    parameters: [
      'Waits for the deployment to finish, or fails after the timeout.',
      'Lists the versions kept.',
      'Goes back to the previous version, or to a given one.',
      'Gradually recreates every pod.',
    ],
    examples: [
      { title: 'The new version breaks payments: roll back', explanation: 'We see the failure, check the history, go back to the previous version, then wait for the pods to be ready. The rollback still has to be carried over to the deployment repository.' },
    ],
    alternatives: {
      'kubernetes-kubectl-get': 'To follow the pods’ state during the deployment.',
      'docker-compose': 'A simple equivalent on a single server, without an orchestrator.',
    },
  },

  'kubernetes-kubectl-top': {
    summary: 'Shows the current CPU and memory usage of nodes and pods.',
    history: 'Added in 2016 with Heapster, then based on metrics-server.',
    internals: 'kubectl top queries the metrics API, fed by metrics-server, which collects the usage measured by each kubelet every few tens of seconds. These are instant values, with no history.',
    syntax: 'kubectl top pods|nodes [-n namespace] [--containers] [--sort-by=memory|cpu]',
    why: 'Spot the pod that uses too much memory before it gets killed, or the saturated node that slows everything else down.',
    whenToUse: 'For an instant snapshot. For history and alerts, the cluster’s monitoring (Prometheus).',
    context: 'metrics-server installed in the cluster; read rights on metrics.',
    bestPractices: [
      'Compare usage with the pod’s limits (kubectl describe): close to the memory limit, it will be killed (OOMKilled).',
      'Sort with --sort-by to find the heaviest consumers.',
      'Add --containers for pods with several containers.',
    ],
    commonErrors: [
      { cause: 'metrics-server is not installed or not working.', fix: 'Install metrics-server or check its logs (kubectl logs -n kube-system deploy/metrics-server).' },
    ],
    risks: ['Read only.'],
    parameters: [
      'Usage of pods or nodes.',
      'Sorts by usage.',
      'Details per container.',
      'Every namespace.',
    ],
    examples: [
      { title: 'Which pod is nearing its memory limit?', explanation: 'The first pod in the list and its configured limit: if it is close, it may be killed; raise the limit or fix the leak.' },
    ],
    alternatives: {
      'docker-stats': 'The equivalent for standalone Docker containers.',
      'kubernetes-kubectl-describe': 'To see the limits and any OOMKilled stop.',
    },
  },
};
