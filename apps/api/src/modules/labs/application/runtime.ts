/**
 * Port des machines réelles (runtime « container »). Fermé par défaut : sans configuration,
 * les labs sur machine réelle n'apparaissent pas et ne démarrent pas.
 */

/** Machine à créer : image, scripts de mise en panne (lancés en silence au démarrage) et durée de vie. */
export interface MachineSpec {
  instanceId: string;
  labSlug: string;
  imageRef: string;
  setup: string[];
  ttlMinutes: number;
}

export interface ExecResult {
  output: string;
  exitCode: number;
}

/** Plus de machine disponible (quota du cluster atteint) : réessayer plus tard. */
export class RuntimeBusyError extends Error {}

export abstract class LabRuntime {
  /** Vrai quand un orchestrateur est configuré. */
  abstract readonly enabled: boolean;
  /** Crée la machine, attend qu'elle soit prête et la met en panne. Renvoie sa référence. */
  abstract provision(spec: MachineSpec): Promise<string>;
  /** Exécute un script dans la machine (sh -c), sortie bornée à `maxOutput` caractères. */
  abstract exec(ref: string, script: string, maxOutput: number): Promise<ExecResult>;
  /** Détruit la machine (sans erreur si elle n'existe plus). */
  abstract destroy(ref: string): Promise<void>;
}

/** Aucun orchestrateur : les labs sur machine réelle restent fermés. */
export class DisabledLabRuntime extends LabRuntime {
  readonly enabled = false;
  provision(): Promise<string> {
    return Promise.reject(new Error('Runtime de labs réels non configuré'));
  }
  exec(): Promise<ExecResult> {
    return Promise.reject(new Error('Runtime de labs réels non configuré'));
  }
  async destroy(): Promise<void> {}
}
