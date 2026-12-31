import type { LabCategory, LabSummaryDto, LabTranscriptEntry, Difficulty } from '@sysmaster/contracts';
import type { ContainerState } from '../domain/container';
import type { SimulationSpec } from '../domain/lab';
import type { MachineState } from '../domain/machine';

/** Lab sur machine réelle : image (nom logique), mise en panne et vérifications, scripts lancés dans la machine. */
export interface ContainerSpec {
  imageRef: string;
  setup: string[];
  /** Chaque vérification passe si son script sort avec le code 0. */
  checks: { description: string; script: string }[];
}

export interface LabTemplate extends LabSummaryDto {
  id: string;
  category: LabCategory;
  difficulty: Difficulty;
  briefMd: string;
  hints: string[];
  solutionMd: string | null;
  /** Certifications qui n'acceptent ce lab que réussi sans indice. */
  examFor: { code: string; title: string }[];
  simulation: SimulationSpec | null;
  container: ContainerSpec | null;
}

/** Qui consulte : un compte, et s'il fait partie de l'équipe (relecture, administration). */
export interface LabViewer {
  id: string;
  staff: boolean;
}

/** Lab vendu sur la marketplace (mise en vente publiée, ou retirée : les acheteurs gardent l'accès). */
export interface LabSaleState {
  productId: string;
  priceCents: number;
  currency: string;
  onSale: boolean;
  sellerName: string;
  /** null sans compte. Vrai pour le vendeur, l'équipe, et les personnes qui ont un accès. */
  hasAccess: boolean | null;
}

export interface LabInstance {
  id: string;
  templateId: string;
  userId: string;
  status: 'running' | 'solved' | 'expired';
  /** Machine simulée, ou ce qu'on garde d'une machine réelle (répertoire courant). */
  state: MachineState | ContainerState;
  /** Référence de la machine réelle (nom du pod) ; « simulation » sinon. */
  nodeRef: string | null;
  transcript: LabTranscriptEntry[];
  commandCount: number;
  hintsUsed: number;
  score: number | null;
  expiresAt: Date;
}

/** Port de persistance des labs (Postgres en production, mémoire possible en test). */
export abstract class LabRepository {
  abstract list(): Promise<LabSummaryDto[]>;
  abstract find(slug: string): Promise<LabTemplate | null>;
  abstract findById(templateId: string): Promise<LabTemplate | null>;
  abstract sale(templateId: string, viewer: LabViewer | null): Promise<LabSaleState | null>;
  /** Instance encore ouverte de cet apprenant pour ce lab (les expirées sont closes au passage). */
  abstract active(userId: string, templateId: string): Promise<LabInstance | null>;
  /** Ouvre une session. Machine réelle : son identifiant et sa référence sont fixés avant, à la création de la machine. */
  abstract create(userId: string, template: LabTemplate, machine?: { id: string; nodeRef: string; state: ContainerState }): Promise<LabInstance>;
  abstract get(id: string): Promise<LabInstance | null>;
  /**
   * Enregistre une commande. Écriture optimiste : renvoie false si une autre commande est
   * passée entre-temps (`expectedCount` ne correspond plus).
   */
  abstract saveCommand(id: string, expectedCount: number, state: MachineState | ContainerState, transcript: LabTranscriptEntry[]): Promise<boolean>;
  abstract useHint(id: string): Promise<number>;
  /** Passe l'instance à « résolue » et publie `labs.lab.solved.v1` dans la même transaction. */
  abstract solve(instance: LabInstance, labSlug: string, score: number): Promise<boolean>;
  abstract close(id: string): Promise<void>;
}
