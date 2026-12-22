import { ArgumentsHost, Catch, ExceptionFilter, HttpException } from '@nestjs/common';
import { localizeBody, requestLocale } from './localize';

type Req = { headers: Record<string, string | string[] | undefined> };
type Res = { headersSent: boolean; status(code: number): Res; json(body: unknown): void; vary(field: string): void };

/**
 * Erreurs HTTP dans la langue du client. Même corps que le filtre par défaut de Nest
 * ({ statusCode, message } pour un message seul, l'objet tel quel sinon), messages traduits
 * quand Accept-Language préfère l'anglais. Les autres erreurs (500) restent au filtre par défaut.
 */
@Catch(HttpException)
export class LocalizedErrorsFilter implements ExceptionFilter {
  catch(exception: HttpException, host: ArgumentsHost) {
    if (host.getType() !== 'http') throw exception;
    const http = host.switchToHttp();
    const req = http.getRequest<Req>();
    const res = http.getResponse<Res>();
    if (res.headersSent) return;
    const status = exception.getStatus();
    const raw = exception.getResponse();
    const body = typeof raw === 'string' ? { statusCode: status, message: raw } : raw;
    res.vary('Accept-Language');
    res.status(status).json(localizeBody(body, requestLocale(req.headers['accept-language'])));
  }
}
