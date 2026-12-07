import { randomUUID } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import { MAX_COMMAND, type RehearsalReport, splitOutput, timeoutNotice, wrapCommand } from '../domain/container';
import { LabRuntime } from './runtime';

/** Lab sur machine réelle à essayer avant publication (back-office). */
export interface RehearsalSpec {
  slug: string;
  imageRef: string;
  setup: string[];
  checks: { description: string; script: string }[];
  walkthrough: string[];
}

const MAX_OUTPUT = 4000;
/** Une répétition ne garde pas de machine : celle-ci disparaît d'elle-même si l'API s'arrête en route. */
const REHEARSAL_TTL_MINUTES = 10;

/**
 * Répétition d'un lab sur machine réelle : une vraie machine, mise en panne par les scripts du lab,
 * vérifiée, réparée par la démarche de référence, revérifiée, puis détruite. C'est l'équivalent, pour
 * une machine réelle, du rejeu de la démarche sur le simulateur.
 */
@Injectable()
export class LabRehearsal {
  private readonly log = new Logger(LabRehearsal.name);

  constructor(private readonly runtime: LabRuntime) {}

  get enabled(): boolean {
    return this.runtime.enabled;
  }

  /** @throws RuntimeBusyError si aucune machine n'est disponible ; toute autre erreur du runtime remonte. */
  async run(spec: RehearsalSpec): Promise<RehearsalReport> {
    const ref = await this.runtime.provision({
      instanceId: randomUUID(), labSlug: spec.slug || 'brouillon', imageRef: spec.imageRef, setup: spec.setup, ttlMinutes: REHEARSAL_TTL_MINUTES,
    });
    try {
      const atStart = await this.checks(ref, spec.checks);
      const steps: RehearsalReport['steps'] = [];
      let cwd = '/root';
      for (const command of spec.walkthrough) {
        if (!command.trim() || command.length > MAX_COMMAND || /[\r\n]/.test(command)) {
          steps.push({ command, output: 'commande refusée : une seule ligne non vide', exitCode: 2 });
          continue;
        }
        const r = await this.runtime.exec(ref, wrapCommand(command), MAX_OUTPUT);
        const split = splitOutput(r.output, cwd);
        cwd = split.cwd;
        const notice = timeoutNotice(r.exitCode);
        steps.push({ command, output: notice ? `${split.output}${notice}` : split.output, exitCode: r.exitCode });
      }
      const afterFix = await this.checks(ref, spec.checks);
      return { atStart, steps, afterFix };
    } finally {
      await this.runtime.destroy(ref).catch((e) => this.log.warn(`Machine de répétition ${ref} non détruite : ${String(e)}`));
    }
  }

  private async checks(ref: string, checks: RehearsalSpec['checks']) {
    const out = [];
    for (const c of checks) out.push({ description: c.description, passed: (await this.runtime.exec(ref, c.script, MAX_OUTPUT)).exitCode === 0 });
    return out;
  }
}
