import { readFileSync } from 'node:fs';
import { request as httpsRequest } from 'node:https';
import { Logger } from '@nestjs/common';
import WebSocket from 'ws';
import { DisabledLabRuntime, ExecResult, LabRuntime, MachineSpec, RuntimeBusyError } from '../application/runtime';
import { hostnameFor, imageFor } from '../domain/container';

/**
 * Machines de lab dans Kubernetes : un pod par session, dans un namespace dédié, sous un runtime
 * isolant (gVisor ou Kata : l'apprenant y est root). Le namespace porte le reste du cloisonnement
 * (réseau fermé, quotas) : voir infra/helm/sysmaster/templates/labs.yaml.
 */
export interface KubeLabConfig {
  apiUrl: string;
  /** Jeton relu à chaque appel (les jetons projetés tournent). */
  token: () => string;
  ca?: Buffer;
  namespace: string;
  runtimeClass: string;
  imageRegistry: string;
  imageTag: string;
}

const MANAGED_BY = 'sysmaster-api';
const READY_TIMEOUT_MS = 90_000;
const EXEC_TIMEOUT_MS = 30_000;

/** Pod d'une session : aucun accès à l'API du cluster, ressources bornées, durée de vie plafonnée. */
export function labPod(spec: MachineSpec, image: string, cfg: Pick<KubeLabConfig, 'runtimeClass'>): Record<string, unknown> {
  return {
    apiVersion: 'v1',
    kind: 'Pod',
    metadata: {
      name: podName(spec.instanceId),
      labels: { 'app.kubernetes.io/managed-by': MANAGED_BY, 'sysmaster.dev/lab-instance': spec.instanceId, 'sysmaster.dev/lab': hostnameFor(spec.labSlug) },
    },
    spec: {
      runtimeClassName: cfg.runtimeClass,
      hostname: hostnameFor(spec.labSlug),
      automountServiceAccountToken: false,
      enableServiceLinks: false,
      restartPolicy: 'Never',
      // Filet de sécurité : le cluster arrête la machine à la fin de la session, même si l'API l'oublie.
      activeDeadlineSeconds: spec.ttlMinutes * 60,
      terminationGracePeriodSeconds: 0,
      containers: [
        {
          name: 'lab',
          image,
          imagePullPolicy: 'IfNotPresent',
          command: ['sleep', 'infinity'],
          resources: {
            requests: { cpu: '100m', memory: '128Mi', 'ephemeral-storage': '256Mi' },
            limits: { cpu: '500m', memory: '512Mi', 'ephemeral-storage': '1Gi' },
          },
          securityContext: {
            privileged: false,
            allowPrivilegeEscalation: false,
            seccompProfile: { type: 'RuntimeDefault' },
            // Root dans la machine (c'est l'exercice), avec les seules capacités d'un administrateur de fichiers et de services.
            capabilities: { drop: ['ALL'], add: ['CHOWN', 'DAC_OVERRIDE', 'FOWNER', 'SETUID', 'SETGID', 'KILL', 'NET_BIND_SERVICE'] },
          },
        },
      ],
    },
  };
}

export function podName(instanceId: string): string {
  return `lab-${instanceId.toLowerCase().replace(/[^a-z0-9-]/g, '')}`.slice(0, 63);
}

/** Trame du protocole v4.channel.k8s.io : 1 = stdout, 2 = stderr, 3 = statut final (JSON). */
export function decodeFrame(frame: Buffer): { channel: number; data: Buffer } {
  return { channel: frame[0], data: frame.subarray(1) };
}

/** Code de sortie d'un statut d'exec Kubernetes. */
export function exitCodeOf(status: { status?: string; reason?: string; details?: { causes?: { reason?: string; message?: string }[] } }): number {
  if (status.status === 'Success') return 0;
  const cause = status.details?.causes?.find((c) => c.reason === 'ExitCode');
  const code = Number(cause?.message);
  return Number.isInteger(code) ? code : 1;
}

export class KubernetesLabRuntime extends LabRuntime {
  readonly enabled = true;
  private readonly log = new Logger('LabRuntime');

  constructor(private readonly cfg: KubeLabConfig) {
    super();
  }

  /** Configuration lue dans l'environnement ; sans LAB_RUNTIME=kubernetes et un runtime isolant, fermé. */
  static fromEnv(env = process.env): LabRuntime {
    if (env.LAB_RUNTIME !== 'kubernetes') return new DisabledLabRuntime();
    const log = new Logger('LabRuntime');
    if (!env.LAB_RUNTIME_CLASS || !env.LAB_IMAGE_REGISTRY || !env.LAB_IMAGE_TAG) {
      log.error('LAB_RUNTIME=kubernetes exige LAB_RUNTIME_CLASS (gvisor, kata…), LAB_IMAGE_REGISTRY et LAB_IMAGE_TAG : labs réels fermés.');
      return new DisabledLabRuntime();
    }
    const inCluster = '/var/run/secrets/kubernetes.io/serviceaccount';
    const host = env.KUBERNETES_SERVICE_HOST;
    const apiUrl = env.LAB_KUBE_API_URL || (host ? `https://${host.includes(':') ? `[${host}]` : host}:${env.KUBERNETES_SERVICE_PORT ?? 443}` : '');
    const tokenFile = env.LAB_KUBE_TOKEN_FILE || `${inCluster}/token`;
    const caFile = env.LAB_KUBE_CA_FILE || `${inCluster}/ca.crt`;
    if (!apiUrl) {
      log.error('Aucune API Kubernetes (hors cluster : LAB_KUBE_API_URL, LAB_KUBE_TOKEN_FILE, LAB_KUBE_CA_FILE) : labs réels fermés.');
      return new DisabledLabRuntime();
    }
    let ca: Buffer | undefined;
    try {
      ca = readFileSync(caFile);
    } catch {
      ca = undefined; // API signée par une autorité publique
    }
    return new KubernetesLabRuntime({
      apiUrl, ca, token: () => readFileSync(tokenFile, 'utf8').trim(),
      namespace: env.LAB_NAMESPACE || 'sysmaster-labs', runtimeClass: env.LAB_RUNTIME_CLASS,
      imageRegistry: env.LAB_IMAGE_REGISTRY, imageTag: env.LAB_IMAGE_TAG,
    });
  }

  async provision(spec: MachineSpec): Promise<string> {
    const image = imageFor(spec.imageRef, this.cfg.imageRegistry, this.cfg.imageTag);
    if (!image) throw new Error(`Image de lab refusée : ${spec.imageRef}`);
    await this.sweep().catch((e) => this.log.warn(`Nettoyage des machines terminées impossible : ${String(e)}`));
    const name = podName(spec.instanceId);
    const created = await this.call('POST', `/api/v1/namespaces/${this.cfg.namespace}/pods`, labPod(spec, image, this.cfg));
    if (created.status === 403 && /exceeded quota/i.test(created.body)) throw new RuntimeBusyError('quota atteint');
    if (created.status >= 300) throw new Error(`Création de la machine refusée (${created.status}) : ${created.body.slice(0, 300)}`);
    try {
      await this.waitReady(name);
      for (const script of spec.setup) {
        const r = await this.exec(name, script, 4000);
        if (r.exitCode !== 0) throw new Error(`Mise en panne en échec (${r.exitCode}) : ${r.output.slice(0, 300)}`);
      }
      return name;
    } catch (e) {
      await this.destroy(name);
      throw e;
    }
  }

  exec(ref: string, script: string, maxOutput: number): Promise<ExecResult> {
    const q = new URLSearchParams({ container: 'lab', stdout: 'true', stderr: 'true' });
    for (const part of ['sh', '-c', script]) q.append('command', part);
    const url = `${this.cfg.apiUrl.replace(/^http/, 'ws')}/api/v1/namespaces/${this.cfg.namespace}/pods/${ref}/exec?${q}`;
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(url, ['v4.channel.k8s.io'], { headers: { Authorization: `Bearer ${this.cfg.token()}` }, ca: this.cfg.ca });
      let output = '';
      let truncated = false;
      let exitCode: number | null = null;
      const timer = setTimeout(() => {
        ws.terminate();
        reject(new Error('Délai dépassé pour la commande'));
      }, EXEC_TIMEOUT_MS);
      ws.on('message', (raw: Buffer) => {
        const { channel, data } = decodeFrame(raw);
        if (channel === 1 || channel === 2) {
          if (output.length < maxOutput) output += data.toString('utf8');
          else truncated = true;
        } else if (channel === 3) {
          try {
            exitCode = exitCodeOf(JSON.parse(data.toString('utf8')));
          } catch {
            exitCode = 1;
          }
        }
      });
      ws.on('error', (e) => {
        clearTimeout(timer);
        reject(e);
      });
      ws.on('close', () => {
        clearTimeout(timer);
        if (exitCode === null) return reject(new Error('Connexion à la machine interrompue'));
        resolve({ output: truncated ? `${output.slice(0, maxOutput)}\n[… sortie tronquée]` : output, exitCode });
      });
    });
  }

  async destroy(ref: string): Promise<void> {
    const r = await this.call('DELETE', `/api/v1/namespaces/${this.cfg.namespace}/pods/${ref}?gracePeriodSeconds=0`);
    if (r.status >= 300 && r.status !== 404) this.log.warn(`Suppression de ${ref} refusée (${r.status})`);
  }

  /** Supprime les machines arrêtées par le cluster (fin de session) : elles n'occupent plus le quota mais restent listées. */
  private async sweep(): Promise<void> {
    const selector = encodeURIComponent(`app.kubernetes.io/managed-by=${MANAGED_BY}`);
    const r = await this.call('GET', `/api/v1/namespaces/${this.cfg.namespace}/pods?labelSelector=${selector}`);
    if (r.status >= 300) return;
    const pods = (JSON.parse(r.body) as { items: { metadata: { name: string }; status?: { phase?: string } }[] }).items;
    for (const p of pods) if (p.status?.phase === 'Failed' || p.status?.phase === 'Succeeded') await this.destroy(p.metadata.name);
  }

  private async waitReady(name: string): Promise<void> {
    const deadline = Date.now() + READY_TIMEOUT_MS;
    while (Date.now() < deadline) {
      const r = await this.call('GET', `/api/v1/namespaces/${this.cfg.namespace}/pods/${name}`);
      if (r.status === 200) {
        const pod = JSON.parse(r.body) as { status?: { phase?: string; containerStatuses?: { ready?: boolean; state?: { waiting?: { reason?: string } } }[] } };
        if (pod.status?.phase === 'Running' && pod.status.containerStatuses?.every((c) => c.ready)) return;
        if (pod.status?.phase === 'Failed') throw new Error('La machine s’est arrêtée au démarrage');
        const waiting = pod.status?.containerStatuses?.[0]?.state?.waiting?.reason;
        if (waiting === 'ErrImagePull' || waiting === 'ImagePullBackOff' || waiting === 'InvalidImageName') throw new Error(`Image de lab introuvable (${waiting})`);
      }
      await new Promise((r2) => setTimeout(r2, 1000));
    }
    throw new Error('La machine n’a pas démarré à temps');
  }

  private call(method: string, path: string, body?: unknown): Promise<{ status: number; body: string }> {
    const url = new URL(path, this.cfg.apiUrl);
    const payload = body === undefined ? undefined : JSON.stringify(body);
    return new Promise((resolve, reject) => {
      const req = httpsRequest(
        url,
        {
          method,
          ca: this.cfg.ca,
          timeout: 15_000,
          headers: {
            Authorization: `Bearer ${this.cfg.token()}`,
            Accept: 'application/json',
            ...(payload ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) } : {}),
          },
        },
        (res) => {
          const chunks: Buffer[] = [];
          res.on('data', (c: Buffer) => chunks.push(c));
          res.on('end', () => resolve({ status: res.statusCode ?? 0, body: Buffer.concat(chunks).toString('utf8') }));
        },
      );
      req.on('timeout', () => req.destroy(new Error('API Kubernetes injoignable')));
      req.on('error', reject);
      if (payload) req.write(payload);
      req.end();
    });
  }
}
