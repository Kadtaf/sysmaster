import { passes, type Check } from './lab';
import type { MachineState } from './machine';

/**
 * Outils d'observation (vmstat, iostat, free…). Le simulateur ne calcule pas de charge : chaque lab
 * décrit les mesures de sa panne, et celles d'après la correction, choisies selon l'état de la machine.
 * Les options passées à la commande sont acceptées mais ne changent pas l'affichage.
 */
export const OBSERVED_COMMANDS = ['uptime', 'free', 'vmstat', 'mpstat', 'iostat', 'pidstat', 'iotop', 'top', 'dmesg'] as const;

export interface SimObservation {
  command: (typeof OBSERVED_COMMANDS)[number];
  /** Condition d'affichage ; absente : mesure par défaut. La première qui convient l'emporte. */
  when?: Check;
  output: string;
}

export function observe(state: MachineState, command: string): string | null {
  return state.observations?.find((o) => o.command === command && (!o.when || passes(state, o.when)))?.output ?? null;
}

export function observationIssues(state: MachineState): string[] {
  const all = state.observations ?? [];
  return [...new Set(all.map((o) => o.command))]
    .filter((c) => all.filter((o) => o.command === c).at(-1)!.when)
    .map((c) => `Mesures de ${c} : la dernière doit être sans condition, sinon la commande peut rester muette.`);
}
