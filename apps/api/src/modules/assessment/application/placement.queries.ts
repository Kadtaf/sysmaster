import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import type { PlacementResultDto } from '@sysmaster/contracts';
import { PlacementService } from './placement.service';

/** Derniers résultats de positionnement d'un apprenant (un par domaine), lus par le tableau de bord. */
export class MyPlacementResultsQuery {
  constructor(readonly userId: string) {}
}

@QueryHandler(MyPlacementResultsQuery)
export class MyPlacementResultsHandler implements IQueryHandler<MyPlacementResultsQuery, PlacementResultDto[]> {
  constructor(private readonly placement: PlacementService) {}
  execute({ userId }: MyPlacementResultsQuery): Promise<PlacementResultDto[]> {
    return this.placement.mine(userId);
  }
}
