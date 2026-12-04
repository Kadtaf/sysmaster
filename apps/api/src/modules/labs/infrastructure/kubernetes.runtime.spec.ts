import { DisabledLabRuntime } from '../application/runtime';
import { decodeFrame, exitCodeOf, KubernetesLabRuntime, labPod, podName } from './kubernetes.runtime';

const spec = { instanceId: '3f2a9c1e-0000-4000-8000-000000000001', labSlug: 'linux-secret', imageRef: 'sysmaster-lab-linux', setup: [], ttlMinutes: 30 };

describe('runtime Kubernetes des labs', () => {
  it('pod isolé : runtime dédié, sans jeton du cluster, ressources et durée bornées, sans privilège', () => {
    const pod = labPod(spec, 'ghcr.io/kadtaf/sysmaster-lab-linux:sha-1', { runtimeClass: 'gvisor' }) as any;
    expect(pod.metadata.name).toBe(podName(spec.instanceId));
    expect(pod.spec).toMatchObject({
      runtimeClassName: 'gvisor', automountServiceAccountToken: false, enableServiceLinks: false, restartPolicy: 'Never', activeDeadlineSeconds: 1800,
    });
    expect(pod.spec.hostNetwork).toBeUndefined();
    const c = pod.spec.containers[0];
    expect(c.resources.limits).toEqual({ cpu: '500m', memory: '512Mi', 'ephemeral-storage': '1Gi' });
    expect(c.securityContext).toMatchObject({ privileged: false, allowPrivilegeEscalation: false, seccompProfile: { type: 'RuntimeDefault' } });
    expect(c.securityContext.capabilities.drop).toEqual(['ALL']);
    expect(c.securityContext.capabilities.add).not.toContain('SYS_ADMIN');
  });

  it('trames et statut d’exec', () => {
    expect(decodeFrame(Buffer.from([1, 0x6f, 0x6b]))).toEqual({ channel: 1, data: Buffer.from('ok') });
    expect(exitCodeOf({ status: 'Success' })).toBe(0);
    expect(exitCodeOf({ status: 'Failure', reason: 'NonZeroExitCode', details: { causes: [{ reason: 'ExitCode', message: '2' }] } })).toBe(2);
    expect(exitCodeOf({ status: 'Failure', reason: 'InternalError' })).toBe(1);
  });

  it('fermé sans configuration complète', () => {
    expect(KubernetesLabRuntime.fromEnv({})).toBeInstanceOf(DisabledLabRuntime);
    expect(KubernetesLabRuntime.fromEnv({ LAB_RUNTIME: 'kubernetes', LAB_IMAGE_REGISTRY: 'r', LAB_IMAGE_TAG: 't' })).toBeInstanceOf(DisabledLabRuntime);
    expect(KubernetesLabRuntime.fromEnv({ LAB_RUNTIME: 'kubernetes', LAB_RUNTIME_CLASS: 'gvisor', LAB_IMAGE_REGISTRY: 'r', LAB_IMAGE_TAG: 't' }).enabled).toBe(false);
    const on = KubernetesLabRuntime.fromEnv({
      LAB_RUNTIME: 'kubernetes', LAB_RUNTIME_CLASS: 'gvisor', LAB_IMAGE_REGISTRY: 'r', LAB_IMAGE_TAG: 't', KUBERNETES_SERVICE_HOST: '10.0.0.1',
    });
    expect(on.enabled).toBe(true);
  });

  it('refuse une image hors de la plateforme avant tout appel au cluster', async () => {
    const rt = new KubernetesLabRuntime({ apiUrl: 'https://127.0.0.1:1', token: () => 't', namespace: 'n', runtimeClass: 'gvisor', imageRegistry: 'r', imageTag: 't' });
    await expect(rt.provision({ ...spec, imageRef: 'docker.io/x/y' })).rejects.toThrow(/Image de lab refusée/);
  });
});
