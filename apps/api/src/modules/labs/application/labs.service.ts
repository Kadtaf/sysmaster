import { randomUUID } from 'node:crypto';
import {
  BadRequestException, ConflictException, ForbiddenException, GoneException, HttpException, HttpStatus, Injectable, Logger,
  NotFoundException, ServiceUnavailableException,
} from '@nestjs/common';
import type {
  LabCheckResultDto,
  LabCommandResultDto,
  LabDetailDto,
  LabInstanceDto,
  LabSummaryDto,
  LabTranscriptEntry,
} from '@sysmaster/contracts';
import { BillingService } from '../../billing/application/billing.service';
import { PaymentGateway } from '../../billing/application/ports';
import { labLocked } from '../../billing/domain/marketplace';
import { leaderboardName } from '../../gamification/domain/rules';
import { hasAnyRole, type AuthenticatedUser } from '../../iam/domain/identity';
import {
  ContainerState, initialContainerState, isContainerState, MAX_COMMAND, splitOutput, timeoutNotice, wrapCommand,
} from '../domain/container';
import { evaluate, labScore } from '../domain/lab';
import type { MachineState } from '../domain/machine';
import { run } from '../domain/shell';
import { LabInstance, LabRepository, LabSaleState, LabTemplate, LabViewer } from './ports';
import { LabRuntime, RuntimeBusyError } from './runtime';

/** Historique gardé par instance, et taille maximale d'une sortie enregistrée. */
export const MAX_TRANSCRIPT = 200;
export const MAX_OUTPUT = 8000;

export function prompt(state: MachineState | ContainerState): string {
  return `root@${state.hostname}:${state.cwd === '/root' ? '~' : state.cwd}#`;
}

/** Relecteurs et administrateurs ouvrent tous les labs, vendus compris. */
const viewer = (user: AuthenticatedUser): LabViewer => ({ id: user.id, staff: hasAnyRole(user, ['reviewer', 'admin']) });

/** Lab vendu, sans accès : 402, avec de quoi proposer l'achat. */
function paywall(labSlug: string, sale: LabSaleState): HttpException {
  return new HttpException(
    { message: 'Ce lab est vendu sur la marketplace : achetez-le pour ouvrir sa machine.', labSlug, priceCents: sale.priceCents },
    HttpStatus.PAYMENT_REQUIRED,
  );
}

@Injectable()
export class LabsService {
  private readonly log = new Logger(LabsService.name);

  constructor(
    private readonly repo: LabRepository,
    private readonly billing: BillingService,
    private readonly gateway: PaymentGateway,
    private readonly runtime: LabRuntime,
  ) {}

  /** Labs ouverts : les labs sur machine réelle n'apparaissent que si un orchestrateur est configuré. */
  async list(): Promise<LabSummaryDto[]> {
    return (await this.repo.list()).filter((l) => l.runtime === 'simulation' || (l.runtime === 'container' && this.runtime.enabled));
  }

  async detail(slug: string, user: AuthenticatedUser | null = null): Promise<LabDetailDto> {
    const t = await this.template(slug);
    const sale = await this.repo.sale(t.id, user ? viewer(user) : null);
    return {
      slug: t.slug, title: t.title, category: t.category, difficulty: t.difficulty, runtime: t.runtime,
      ttlMinutes: t.ttlMinutes, objectives: t.objectives, briefMd: t.briefMd, hintCount: t.hints.length,
      checks: t.simulation?.validators.map((v) => v.description) ?? t.container?.checks.map((c) => c.description) ?? [],
      examFor: t.examFor,
      priceCents: sale?.onSale ? sale.priceCents : null,
      sale: sale && {
        productId: sale.productId, priceCents: sale.priceCents, currency: sale.currency, onSale: sale.onSale,
        seller: leaderboardName(sale.sellerName), hasAccess: sale.hasAccess, paymentEnabled: this.gateway.enabled,
      },
    };
  }

  /** Démarre le lab, ou reprend l'instance encore ouverte. `fresh` repart d'une machine neuve. */
  async start(user: AuthenticatedUser, slug: string, fresh = false): Promise<LabInstanceDto> {
    const t = await this.template(slug);
    if (!t.simulation && !t.container) throw new ConflictException('Ce lab demande un environnement réel, pas encore disponible.');
    const sale = await this.assertAccess(user, t);
    const current = await this.repo.active(user.id, t.id);
    if (current && !fresh) return this.view(current, t);
    // Reprendre une session ouverte reste possible ; en ouvrir une nouvelle suit les plafonds de l'offre,
    // sauf pour un lab vendu : il est payé à part.
    if (!sale) await this.billing.assertLabAllowed(user.id, t.category);
    if (current) await this.closeInstance(current);
    if (!t.container) return this.view(await this.repo.create(user.id, t), t);
    return this.view(await this.startMachine(user, t), t);
  }

  /** Machine réelle : créée et mise en panne avant d'ouvrir la session ; détruite si la session ne s'ouvre pas. */
  private async startMachine(user: AuthenticatedUser, t: LabTemplate): Promise<LabInstance> {
    const id = randomUUID();
    let nodeRef: string;
    try {
      nodeRef = await this.runtime.provision({ instanceId: id, labSlug: t.slug, imageRef: t.container!.imageRef, setup: t.container!.setup, ttlMinutes: t.ttlMinutes });
    } catch (e) {
      if (e instanceof RuntimeBusyError) throw new ServiceUnavailableException('Toutes les machines de lab sont occupées : réessayez dans quelques minutes.');
      this.log.error(`Machine du lab ${t.slug} non démarrée : ${String(e)}`);
      throw new ServiceUnavailableException('La machine du lab n’a pas pu démarrer : réessayez dans quelques minutes.');
    }
    try {
      return await this.repo.create(user.id, t, { id, nodeRef, state: initialContainerState(t.slug) });
    } catch (e) {
      await this.runtime.destroy(nodeRef);
      throw e;
    }
  }

  private async closeInstance(i: LabInstance): Promise<void> {
    await this.repo.close(i.id);
    if (isContainerState(i.state) && i.nodeRef) await this.runtime.destroy(i.nodeRef).catch(() => undefined);
  }

  async get(user: AuthenticatedUser, id: string): Promise<LabInstanceDto> {
    const { instance, template } = await this.owned(user, id);
    return this.view(instance, template);
  }

  async command(user: AuthenticatedUser, id: string, line: string): Promise<LabCommandResultDto> {
    const { instance } = await this.owned(user, id, true);
    if (isContainerState(instance.state)) return this.commandOnMachine(instance, instance.state, line);
    const r = run(instance.state, line);
    const entry: LabTranscriptEntry = {
      command: line.trim(),
      output: r.output.length > MAX_OUTPUT ? `${r.output.slice(0, MAX_OUTPUT)}\n[… sortie tronquée]` : r.output,
      exitCode: r.exitCode,
      ...(r.warning ? { warning: r.warning } : {}),
    };
    const transcript = [...instance.transcript, entry].slice(-MAX_TRANSCRIPT);
    const saved = await this.repo.saveCommand(instance.id, instance.commandCount, r.state, transcript);
    if (!saved) throw new ConflictException('Une autre commande vient d’être exécutée sur ce lab : rechargez la page.');
    return { ...entry, prompt: prompt(r.state) };
  }

  private async commandOnMachine(instance: LabInstance, state: ContainerState, line: string): Promise<LabCommandResultDto> {
    const command = line.trim();
    if (!command) return { command, output: '', exitCode: 0, prompt: prompt(state) };
    if (command.length > MAX_COMMAND || /[\r\n]/.test(command)) throw new BadRequestException('Une seule ligne de commande à la fois, de 2 000 caractères au plus.');
    const r = await this.machine(instance, wrapCommand(command));
    const { output, cwd } = splitOutput(r.output, state.cwd);
    const notice = timeoutNotice(r.exitCode);
    const entry: LabTranscriptEntry = { command, output: notice ? `${output}${output && !output.endsWith('\n') ? '\n' : ''}${notice}` : output, exitCode: r.exitCode };
    const next: ContainerState = { ...state, cwd };
    const transcript = [...instance.transcript, entry].slice(-MAX_TRANSCRIPT);
    const saved = await this.repo.saveCommand(instance.id, instance.commandCount, next, transcript);
    if (!saved) throw new ConflictException('Une autre commande vient d’être exécutée sur ce lab : rechargez la page.');
    return { ...entry, prompt: prompt(next) };
  }

  /** Exécute dans la machine réelle ; une machine disparue (fin de session côté cluster) ferme la session. */
  private async machine(instance: LabInstance, script: string) {
    try {
      return await this.runtime.exec(instance.nodeRef!, script, MAX_OUTPUT);
    } catch (e) {
      this.log.warn(`Machine ${instance.nodeRef} injoignable : ${String(e)}`);
      await this.closeInstance(instance);
      throw new GoneException('La machine de ce lab ne répond plus : redémarrez le lab.');
    }
  }

  async hint(user: AuthenticatedUser, id: string): Promise<LabInstanceDto> {
    const { instance, template } = await this.owned(user, id, true);
    if (instance.hintsUsed >= template.hints.length) return this.view(instance, template);
    const used = await this.repo.useHint(instance.id);
    return this.view({ ...instance, hintsUsed: used }, template);
  }

  /** Vérifie l'état de la machine. Si tout passe, le lab est résolu et rapporte de l'XP. */
  async check(user: AuthenticatedUser, id: string): Promise<LabCheckResultDto> {
    const { instance, template } = await this.owned(user, id);
    const checks = isContainerState(instance.state)
      ? instance.status === 'running'
        ? await this.checkMachine(instance, template)
        : template.container!.checks.map((c) => ({ description: c.description, passed: instance.status === 'solved' }))
      : evaluate(instance.state, template.simulation!.validators);
    const solved = checks.every((c) => c.passed);
    let current = instance;
    if (solved && instance.status === 'running') {
      const score = labScore(instance.hintsUsed);
      const won = await this.repo.solve(instance, template.slug, score);
      // Deux vérifications simultanées : une seule passe l'instance à « résolue ».
      current = won ? { ...instance, status: 'solved', score } : ((await this.repo.get(id)) ?? instance);
      // Machine réelle : une fois le lab résolu, elle ne sert plus (la solution s'affiche, les commandes sont closes).
      if (won && isContainerState(instance.state) && instance.nodeRef) await this.runtime.destroy(instance.nodeRef).catch(() => undefined);
    }
    return { solved: solved || current.status === 'solved', checks, instance: this.view(current, template) };
  }

  /** Vérifications d'une machine réelle : chaque script, lancé dans la machine, doit sortir avec 0. */
  private async checkMachine(instance: LabInstance, t: LabTemplate) {
    const out = [];
    for (const c of t.container!.checks) out.push({ description: c.description, passed: (await this.machine(instance, c.script)).exitCode === 0 });
    return out;
  }

  private async template(slug: string): Promise<LabTemplate> {
    const t = await this.repo.find(slug);
    if (!t || (t.runtime === 'container' && !this.runtime.enabled)) throw new NotFoundException('Lab introuvable');
    return t;
  }

  /** Lab vendu : l'accès est exigé (402 sinon). Renvoie la vente, ou null pour un lab libre. */
  private async assertAccess(user: AuthenticatedUser, t: LabTemplate): Promise<LabSaleState | null> {
    const sale = await this.repo.sale(t.id, viewer(user));
    if (sale && labLocked({ forSale: true, hasAccess: sale.hasAccess === true })) throw paywall(t.slug, sale);
    return sale;
  }

  private async owned(user: AuthenticatedUser, id: string, mustRun = false): Promise<{ instance: LabInstance; template: LabTemplate }> {
    const instance = await this.repo.get(id);
    if (!instance) throw new NotFoundException('Session de lab introuvable');
    if (instance.userId !== user.id) throw new ForbiddenException('Cette session de lab appartient à un autre apprenant');
    const template = await this.repo.findById(instance.templateId);
    if (!template || (!template.simulation && !template.container)) throw new NotFoundException('Lab introuvable');
    // Un accès retiré (remboursement) ferme aussi la session en cours.
    await this.assertAccess(user, template);
    if (mustRun && instance.status === 'expired') throw new GoneException('Cette session a expiré : redémarrez le lab.');
    if (mustRun && instance.status === 'solved') throw new ConflictException('Ce lab est déjà résolu : redémarrez-le pour vous entraîner à nouveau.');
    return { instance, template };
  }

  private view(i: LabInstance, t: LabTemplate): LabInstanceDto {
    return {
      id: i.id,
      labSlug: t.slug,
      status: i.status,
      prompt: prompt(i.state),
      transcript: i.transcript,
      hints: t.hints.slice(0, i.hintsUsed),
      hintCount: t.hints.length,
      expiresAt: i.expiresAt.toISOString(),
      score: i.status === 'solved' ? i.score : null,
      // L'explication n'est donnée qu'après la réussite : avant, ce serait la réponse.
      solutionMd: i.status === 'solved' ? t.solutionMd : null,
    };
  }
}
