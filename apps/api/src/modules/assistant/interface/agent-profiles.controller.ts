import { Controller, Get, Headers } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { Database } from '../../../shared/database.module';
import { Public } from '../../iam/interface/auth.decorators';
import { assertServiceToken } from '../../../shared/security/service-token';
import { toContent } from '../../editorial/infrastructure/agent-profile-kind.adapter';
import type { AgentModelTier, AgentTool } from '@sysmaster/contracts';

export interface AgentProfileForAi {
  code: string;
  systemPrompt: string;
  version: number;
  tools: AgentTool[];
  docSources: string[];
  modelTier: AgentModelTier;
}

/**
 * Lecture des profils d'agents par le service IA, qui n'accède pas à la base. Même jeton partagé
 * que dans l'autre sens ; absent de la documentation publique. Seuls les profils actifs sont rendus :
 * pour un profil désactivé, le service revient à son texte intégré.
 */
@ApiExcludeController()
@Controller('ai')
export class AgentProfilesController {
  constructor(private readonly db: Database) {}

  @Public()
  @Get('profiles')
  async list(@Headers('x-ai-token') given = ''): Promise<AgentProfileForAi[]> {
    assertServiceToken(given);
    const { rows } = await this.db.query<Record<string, any>>(
      `SELECT code, name, mission, system_prompt, enabled, tools, rag_filters, model_tier, version FROM ai.agent_profiles WHERE enabled ORDER BY code`,
    );
    return rows.map((r) => {
      const c = toContent(r);
      return { code: c.code, systemPrompt: c.systemPrompt, version: r.version, tools: c.tools, docSources: c.docSources, modelTier: c.modelTier };
    });
  }
}
