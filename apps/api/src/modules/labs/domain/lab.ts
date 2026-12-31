import { canRead, isDir, MachineState, mountUsage } from './machine';
import { autostarts } from './docker';
import { observationIssues } from './observe';
import { reachable, reachableAfterReboot, resolve } from './network';
import { httpGet } from './network-commands';
import { firewallAllows, modeAtMost, modeOf } from './security';
import { loginAllowed, loginAllowedAfterRestart, SSHD_CONFIG } from './sshd';
import { storageIssues, vgFree } from './storage';
import { loadedSettings, settingOk, settingsOnDisk, unitFiles } from './units';

/**
 * Validateurs déclaratifs : ils lisent l'état final de la machine simulée. Un lab réussi est
 * un lab où tous les validateurs passent, quelle que soit la suite de commandes employée.
 */
export type Check =
  /** Service démarré ; « expected: false » : arrêté (cas d'un programme malveillant). */
  | { kind: 'service_active'; service: string; expected?: boolean }
  | { kind: 'service_enabled'; service: string; expected: boolean }
  | { kind: 'disk_usage_below'; mount: string; percent: number }
  | { kind: 'path_exists'; path: string; expected: boolean }
  /** Le nom (ou l'adresse) répond au ping de bout en bout : résolution puis routage. */
  | { kind: 'host_reachable'; target: string }
  | { kind: 'name_resolves'; name: string }
  /** Le nom répondra encore après un redémarrage : routes relues dans /etc/network/interfaces. */
  | { kind: 'reachable_after_reboot'; target: string }
  /** Une ligne active (hors commentaire, espaces ignorés) est présente, ou absente, dans le fichier. */
  | { kind: 'file_has_line'; path: string; line: string; expected: boolean }
  /** Conteneur démarré (et pas en boucle de redémarrage). */
  | { kind: 'container_running'; name: string; expected: boolean }
  /** Le conteneur repartira au prochain démarrage de la machine (politique de redémarrage). */
  | { kind: 'container_autostart'; name: string; expected: boolean }
  /** L'URL répond en 2xx, et contient le texte s'il est donné. */
  | { kind: 'http_ok'; url: string; contains?: string }
  /** Le fichier existe et ses droits n'accordent rien de plus que « mode » (ex. 640 au plus). */
  | { kind: 'file_mode_at_most'; path: string; mode: string }
  /** Le pare-feu laisse passer (ou non) une connexion venant de « from » vers ce port local. */
  | { kind: 'firewall_allows'; from: string; port: number; expected: boolean }
  /** Le compte peut (ou ne peut pas) lire le fichier : droits, propriétaire, groupe et /etc/group. */
  | { kind: 'file_readable_by'; path: string; user: string; expected: boolean }
  /**
   * Réglage [Service] d'une unité systemd, surcharges comprises : entre min et max (tailles façon
   * systemd), ou l'une des valeurs de oneOf. Il doit être chargé ET écrit sur le disque.
   */
  | { kind: 'unit_setting'; service: string; key: string; min?: string; max?: string; oneOf?: string[] }
  /** Le compte peut (ou ne peut pas) se connecter en SSH ainsi, maintenant et après un redémarrage. */
  | { kind: 'ssh_login'; user: string; method: 'password' | 'publickey' | 'any'; expected: boolean }
  /** Place encore libre dans un groupe de volumes LVM, en Gio. */
  | { kind: 'vg_free_at_least'; vg: string; gib: number }
  /** Le périphérique porte toujours ce contenu (« ext4 »…) : il n'a pas été effacé. */
  | { kind: 'device_has_signature'; device: string; signature: string };

export interface Validator {
  description: string;
  check: Check;
}

export interface SimulationSpec {
  /** Machine dans son état de panne, telle que l'apprenant la reçoit. */
  machine: MachineState;
  validators: Validator[];
  /** Démarche de référence, rejouée avant publication (back-office). */
  walkthrough?: string[];
}

export function passes(state: MachineState, check: Check): boolean {
  switch (check.kind) {
    case 'service_active':
      return (state.services[check.service]?.active === 'active') === (check.expected ?? true);
    case 'service_enabled':
      return (state.services[check.service]?.enabled ?? false) === check.expected;
    case 'disk_usage_below': {
      const m = state.mounts.find((x) => x.target === check.mount);
      return !!m && mountUsage(state, m).percent < check.percent;
    }
    case 'path_exists':
      return (!!state.files[check.path] || isDir(state, check.path)) === check.expected;
    case 'host_reachable':
      return reachable(state, check.target);
    case 'reachable_after_reboot':
      return reachableAfterReboot(state, check.target);
    case 'name_resolves':
      return resolve(state, check.name).ok;
    case 'file_has_line': {
      const wanted = normalizeLine(check.line);
      const has = (state.files[check.path]?.content ?? '').split('\n').some((l) => normalizeLine(l) === wanted && !l.trim().startsWith('#'));
      return has === check.expected;
    }
    case 'container_running':
      return (state.docker?.containers[check.name]?.status === 'running') === check.expected;
    case 'container_autostart': {
      const c = state.docker?.containers[check.name];
      return (!!c && autostarts(c)) === check.expected;
    }
    case 'http_ok': {
      const r = httpGet(state, check.url);
      return r.ok && r.status >= 200 && r.status < 300 && (!check.contains || r.body.includes(check.contains));
    }
    case 'file_mode_at_most':
      return !!state.files[check.path] && modeAtMost(modeOf(state, check.path), check.mode);
    case 'firewall_allows':
      return firewallAllows(state, check.from, check.port) === check.expected;
    case 'file_readable_by':
      return canRead(state, check.path, check.user) === check.expected;
    case 'unit_setting':
      return settingOk(loadedSettings(state, check.service), check.key, check) && settingOk(settingsOnDisk(state, check.service), check.key, check);
    case 'ssh_login':
      return loginAllowed(state, check.user, check.method) === check.expected && loginAllowedAfterRestart(state, check.user, check.method) === check.expected;
    case 'vg_free_at_least':
      return !!state.storage && vgFree(state.storage, check.vg) >= check.gib * 1024 ** 3;
    case 'device_has_signature':
      return state.storage?.disks.find((d) => d.device === check.device)?.signature === check.signature;
  }
}

function normalizeLine(l: string): string {
  return l.trim().replace(/\s+/g, ' ');
}

export function evaluate(state: MachineState, validators: Validator[]): { description: string; passed: boolean }[] {
  return validators.map((v) => ({ description: v.description, passed: passes(state, v.check) }));
}

/**
 * Score sur 100 : chaque indice coûte 15 points, plancher à 40. Résoudre sans indice rapporte
 * plus, conformément à la règle « l'XP ne récompense jamais la vitesse ».
 */
export function labScore(hintsUsed: number): number {
  return Math.max(40, 100 - 15 * hintsUsed);
}

/** Erreurs de forme d'une spécification, pour le seed et un futur back-office. */
export function specIssues(spec: SimulationSpec): string[] {
  const issues: string[] = [];
  const m = spec.machine;
  if (!spec.validators.length) issues.push('Au moins un validateur est requis.');
  if (!m.mounts.some((x) => x.target === '/')) issues.push('La machine doit avoir un montage racine.');
  issues.push(...storageIssues(m), ...observationIssues(m));
  for (const v of spec.validators) {
    const c = v.check;
    if (c.kind === 'unit_setting' && (!m.services[c.service] || !unitFiles(m, c.service).length)) {
      issues.push(`Validateur « ${v.description} » : l’unité de ${c.service} n’est pas décrite (/lib/systemd/system).`);
    }
    if (c.kind === 'unit_setting' && !c.oneOf?.length && c.min === undefined && c.max === undefined) {
      issues.push(`Validateur « ${v.description} » : donnez une borne ou des valeurs attendues.`);
    }
    if (c.kind === 'ssh_login' && (!m.files[SSHD_CONFIG] || !m.files['/etc/passwd'])) {
      issues.push(`Validateur « ${v.description} » : il faut ${SSHD_CONFIG} et /etc/passwd dans la machine.`);
    }
    if (c.kind === 'vg_free_at_least' && !Object.values(m.storage?.physicalVolumes ?? {}).includes(c.vg)) {
      issues.push(`Validateur « ${v.description} » : groupe de volumes ${c.vg} inconnu.`);
    }
    if (c.kind === 'device_has_signature' && !m.storage?.disks.some((d) => d.device === c.device)) {
      issues.push(`Validateur « ${v.description} » : disque ${c.device} inconnu.`);
    }
    if ((c.kind === 'service_active' || c.kind === 'service_enabled') && !m.services[c.service]) {
      issues.push(`Validateur « ${v.description} » : service ${c.service} inconnu.`);
    }
    if ((c.kind === 'host_reachable' || c.kind === 'name_resolves' || c.kind === 'reachable_after_reboot') && !m.network) {
      issues.push(`Validateur « ${v.description} » : la machine n’a pas de réseau décrit.`);
    }
    if ((c.kind === 'container_running' || c.kind === 'container_autostart') && !m.docker) {
      issues.push(`Validateur « ${v.description} » : la machine n’a pas de Docker décrit.`);
    }
    if ((c.kind === 'file_mode_at_most' || c.kind === 'file_readable_by') && !m.files[c.path]) {
      issues.push(`Validateur « ${v.description} » : fichier ${c.path} absent de la machine.`);
    }
    if (c.kind === 'firewall_allows' && !m.firewall) {
      issues.push(`Validateur « ${v.description} » : la machine n’a pas de pare-feu décrit.`);
    }
    if (c.kind === 'disk_usage_below' && !m.mounts.some((x) => x.target === c.mount)) {
      issues.push(`Validateur « ${v.description} » : montage ${c.mount} inconnu.`);
    }
  }
  if (spec.validators.every((v) => passes(m, v.check))) issues.push('La machine de départ passe déjà tous les validateurs : il n’y a pas de panne.');
  return issues;
}
