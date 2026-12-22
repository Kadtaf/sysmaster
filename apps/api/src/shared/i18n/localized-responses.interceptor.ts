import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { map, Observable } from 'rxjs';
import { localizeBody, requestLocale } from './localize';

/**
 * Les réponses réussies portent aussi des messages produits par les règles (pourquoi on ne peut pas
 * répondre à un sujet, rejoindre un groupe, passer un examen…) : traduits comme les erreurs.
 */
@Injectable()
export class LocalizedResponsesInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') return next.handle();
    const http = context.switchToHttp();
    const locale = requestLocale(http.getRequest<{ headers: Record<string, string | string[] | undefined> }>().headers['accept-language']);
    const res = http.getResponse<{ vary?: (field: string) => void }>();
    res.vary?.('Accept-Language');
    if (locale === 'fr') return next.handle();
    return next.handle().pipe(map((body) => localizeBody(body, locale)));
  }
}
