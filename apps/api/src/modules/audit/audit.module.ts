import { BadRequestException, Controller, Get, Module, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuditPageDto } from '@sysmaster/contracts';
import { Database } from '../../shared/database.module';
import { Roles } from '../iam/interface/auth.decorators';

const PAGE = 50;

/**
 * Lecture du journal d'audit (platform.audit_log), réservée aux administrateurs. En lecture seule :
 * chaque module y écrit ses actions sensibles dans la même transaction que l'action elle-même.
 */
@ApiTags('journal d’audit')
@ApiBearerAuth()
@Roles('admin')
@Controller('admin/audit-log')
export class AuditController {
  constructor(private readonly db: Database) {}

  @Get()
  @ApiOperation({ summary: 'Journal d’audit, du plus récent au plus ancien : ?area=assessment&target=<identifiant exact>&before=<nextBefore>' })
  async list(@Query('area') area?: string, @Query('target') target?: string, @Query('before') before?: string): Promise<AuditPageDto> {
    if (area && !/^[a-z_]{1,40}$/.test(area)) throw new BadRequestException('Filtre du journal invalide.');
    if (before && !/^\d{1,18}$/.test(before)) throw new BadRequestException('Filtre du journal invalide.');
    const [entries, areas] = await Promise.all([
      this.db.query<Record<string, any>>(
        `SELECT a.id::text AS id, a.created_at, a.actor_id, u.display_name, a.action, a.target_type, a.target_id, a.metadata
           FROM platform.audit_log a LEFT JOIN iam.users u ON u.id = a.actor_id
          WHERE ($1::text IS NULL OR split_part(a.action, '.', 1) = $1)
            AND ($2::text IS NULL OR a.target_id = $2)
            AND ($3::bigint IS NULL OR a.id < $3::bigint)
          ORDER BY a.id DESC LIMIT ${PAGE + 1}`,
        [area || null, target?.trim().slice(0, 200) || null, before || null],
      ),
      this.db.query<{ area: string }>(`SELECT DISTINCT split_part(action, '.', 1) AS area FROM platform.audit_log ORDER BY 1`),
    ]);
    const items = entries.rows.slice(0, PAGE).map((r) => ({
      id: r.id, at: r.created_at.toISOString(), actor: r.display_name ? { id: r.actor_id, name: r.display_name } : null,
      action: r.action, targetType: r.target_type, targetId: r.target_id, metadata: r.metadata,
    }));
    return { items, nextBefore: entries.rows.length > PAGE ? items[items.length - 1].id : null, areas: areas.rows.map((r) => r.area) };
  }
}

@Module({ controllers: [AuditController] })
export class AuditModule {}
