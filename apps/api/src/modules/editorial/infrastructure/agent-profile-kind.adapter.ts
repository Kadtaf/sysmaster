import { Injectable } from '@nestjs/common';
import { AGENT_MODEL_TIERS, AGENT_TOOLS, AgentProfileContentSchema, type AgentProfileContent, type AgentTool, type ContentIssue } from '@sysmaster/contracts';
import type { PoolClient } from 'pg';
import { Database } from '../../../shared/database.module';
import { ContentKindAdapter, KeyTakenError, Schema } from '../application/ports';
import { agentProfileIssues } from '../domain/agent-profile-rules';
import { isUniqueViolation } from './pg-revision.repository';

/**
 * Profil d'agent IA (schéma ai). Réservé aux administrateurs, à la rédaction comme à la relecture :
 * ce texte guide le modèle pour tous les apprenants. Chaque publication incrémente la version.
 */
@Injectable()
export class AgentProfileKindAdapter implements ContentKindAdapter<AgentProfileContent> {
  readonly kind = 'agent_profile' as const;
  readonly schema: Schema<AgentProfileContent> = AgentProfileContentSchema;
  readonly noun = 'profil d’agent';
  readonly publishedEvent = 'ai.agent_profile.published.v1';
  readonly restrictedTo = ['admin' as const];

  constructor(private readonly db: Database) {}

  blank = (): AgentProfileContent => ({
    code: '', name: '', mission: '', systemPrompt: '', enabled: true, tools: [], docSources: [], modelTier: 'standard',
  });
  key = (c: AgentProfileContent) => c.code;
  title = (c: AgentProfileContent) => c.name;

  async issues(c: AgentProfileContent, targetId: string | null): Promise<ContentIssue[]> {
    return agentProfileIssues(c, targetId === null);
  }

  async published(code: string): Promise<{ targetId: string; content: AgentProfileContent } | null> {
    const { rows } = await this.db.query<Record<string, any>>(
      `SELECT code, name, mission, system_prompt, enabled, tools, rag_filters, model_tier FROM ai.agent_profiles WHERE code = $1`,
      [code],
    );
    const p = rows[0];
    if (!p) return null;
    return { targetId: p.code, content: toContent(p) };
  }

  async apply(tx: PoolClient, c: AgentProfileContent, targetId: string | null): Promise<string> {
    if (targetId) {
      await tx.query(
        `UPDATE ai.agent_profiles SET name = $1, mission = $2, system_prompt = $3, enabled = $4, tools = $5, rag_filters = $6,
                model_tier = $7, version = version + 1, updated_at = now()
          WHERE code = $8`,
        [c.name, c.mission, c.systemPrompt, c.enabled, c.tools, ragFilters(c), c.modelTier, targetId],
      );
      return targetId;
    }
    try {
      await tx.query(
        `INSERT INTO ai.agent_profiles (code, name, mission, system_prompt, enabled, tools, rag_filters, model_tier)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [c.code, c.name, c.mission, c.systemPrompt, c.enabled, c.tools, ragFilters(c), c.modelTier],
      );
    } catch (err) {
      if (isUniqueViolation(err, 'agent_profiles_pkey')) throw new KeyTakenError();
      throw err;
    }
    return c.code;
  }
}

const ragFilters = (c: AgentProfileContent) => (c.docSources.length ? { sources: c.docSources } : {});

/** Ligne de la base → contenu éditable. Les outils inconnus (hérités du schéma initial) sont ignorés. */
export function toContent(p: Record<string, any>): AgentProfileContent {
  const sources = (p.rag_filters as { sources?: unknown })?.sources;
  return {
    code: p.code,
    name: p.name,
    mission: p.mission,
    systemPrompt: p.system_prompt,
    enabled: p.enabled,
    tools: ((p.tools ?? []) as string[]).filter((t): t is AgentTool => (AGENT_TOOLS as readonly string[]).includes(t)),
    docSources: Array.isArray(sources) ? sources.filter((x): x is string => typeof x === 'string') : [],
    modelTier: (AGENT_MODEL_TIERS as readonly string[]).includes(p.model_tier) ? p.model_tier : 'standard',
  };
}
