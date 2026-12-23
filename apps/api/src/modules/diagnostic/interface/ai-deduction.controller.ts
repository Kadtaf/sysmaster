import { BadRequestException, Body, Controller, Headers, HttpCode, Post } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { AiDeductionRequestSchema } from '@sysmaster/contracts';
import { assertServiceToken } from '../../../shared/security/service-token';
import { Public } from '../../iam/interface/auth.decorators';
import { DiagnosticKnowledgePort } from '../application/ports';
import { DeductionEngine } from '../domain/deduction-engine';
import { extractSymptoms } from '../domain/symptom-extractor';

export interface DeductionForAi {
  symptoms: string[];
  confidence: number;
  hypotheses: { label: string; probability: number; explanation: string; reasoning: string[]; actionPlan: { step: string; why: string; risk: string }[] }[];
}

/**
 * Outil « deduction.rank » de l'assistant (docs/01 §8) : le service IA fait classer par le moteur de
 * diagnostic les causes probables d'une panne décrite dans une question, puis les donne au modèle
 * comme contexte. Repérage par synonymes seulement (pas d'appel au modèle), et rien n'est enregistré :
 * ce n'est pas une session de diagnostic de l'utilisateur.
 */
@ApiExcludeController()
@Controller('ai')
export class AiDeductionController {
  constructor(private readonly knowledge: DiagnosticKnowledgePort) {}

  @Public()
  @Post('deduction')
  @HttpCode(200)
  async rank(@Headers('x-ai-token') given: string | undefined, @Body() body: unknown): Promise<DeductionForAi> {
    assertServiceToken(given);
    const parsed = AiDeductionRequestSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.issues.map((i) => i.message));
    // Sans plateforme, Windows : c'est la seule dont le moteur a aujourd'hui des causes.
    const kb = await this.knowledge.load(parsed.data.platform ?? 'windows', parsed.data.language);
    const codes = extractSymptoms(parsed.data.text, kb.symptoms);
    if (!codes.length) return { symptoms: [], confidence: 0, hypotheses: [] };
    const result = new DeductionEngine(kb, parsed.data.language).rank(codes, parsed.data.text);
    return {
      symptoms: codes.map((c) => kb.symptoms.find((s) => s.code === c)?.label ?? c),
      confidence: result.confidence,
      hypotheses: result.hypotheses.slice(0, 3).map((h) => ({
        label: h.cause.label,
        probability: Math.round(h.probability * 1000) / 1000,
        explanation: h.cause.explanation,
        reasoning: h.reasoning,
        actionPlan: h.cause.actionPlan,
      })),
    };
  }
}
