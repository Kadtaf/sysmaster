import { BadRequestException, HttpException, HttpStatus, ServiceUnavailableException } from '@nestjs/common';
import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import { PLATFORMS, SCREENSHOT_UPLOAD_MAX_BYTES, type Platform, type ScreenshotReadingDto } from '@sysmaster/contracts';
import { AiDiagnosticLimitError, AiQuota } from '../../assistant/application/ai-quota';
import { AiGateway, AiScreenshotRequest, AiUnavailableError, AiUsageRepository } from '../../assistant/application/ports';
import type { AuthenticatedUser } from '../../iam/domain/identity';

export interface UploadedImage {
  buffer: Buffer;
  mimetype: string;
  size: number;
}

export class ReadScreenshotCommand {
  constructor(
    readonly user: AuthenticatedUser,
    readonly platform: string | undefined,
    readonly image: UploadedImage | undefined,
    /** Langue de l'interface : celle de la description. */
    readonly locale: 'fr' | 'en' = 'fr',
  ) {}
}

/** Format réel d'après les premiers octets : le type annoncé par le navigateur ne suffit pas. */
export function sniffImage(buf: Buffer): AiScreenshotRequest['mediaType'] | null {
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.subarray(0, 4).toString('latin1') === 'RIFF' && buf.subarray(8, 12).toString('latin1') === 'WEBP') return 'image/webp';
  return null;
}

/**
 * Lecture d'une capture par le modèle de vision : plafond mensuel de diagnostics de l'offre, quota commun de l'IA, trace d'usage (agent
 * « screenshot_reader »). L'image n'est ni enregistrée ni journalisée : elle part au service IA,
 * puis il n'en reste que la réponse, déjà masquée par le service.
 */
@CommandHandler(ReadScreenshotCommand)
export class ReadScreenshotHandler implements ICommandHandler<ReadScreenshotCommand, ScreenshotReadingDto> {
  constructor(
    private readonly ai: AiGateway,
    private readonly quota: AiQuota,
    private readonly usage: AiUsageRepository,
  ) {}

  async execute({ user, platform, image, locale }: ReadScreenshotCommand): Promise<ScreenshotReadingDto> {
    if (!image?.buffer?.length) throw new BadRequestException('Ajoutez une image (champ « image »).');
    if (image.size > SCREENSHOT_UPLOAD_MAX_BYTES) throw new BadRequestException('Image trop lourde (5 Mo au plus).');
    const mediaType = sniffImage(image.buffer);
    if (!mediaType) throw new BadRequestException('Format non pris en charge : PNG, JPEG ou WebP.');
    const target: Platform = PLATFORMS.includes(platform as Platform) ? (platform as Platform) : 'windows';

    // Vérifications d'abord, quota ensuite : une image refusée ne coûte rien à l'apprenant.
    let remainingToday: number;
    try {
      remainingToday = await this.quota.reserveDiagnostic(user);
    } catch (err) {
      if (err instanceof AiDiagnosticLimitError) throw new HttpException({ message: err.message, upgrade: '/tarifs' }, HttpStatus.PAYMENT_REQUIRED);
      throw err;
    }
    try {
      const res = await this.ai.describeScreenshot({ platform: target, mediaType, imageBase64: image.buffer.toString('base64'), language: locale });
      await this.usage.record({
        userId: user.id, agentCode: 'screenshot_reader', model: res.model, latencyMs: res.latencyMs,
        outcome: res.outcome === 'refused' ? 'refused' : 'ok', usage: res.usage,
      });
      return { visibleText: res.visibleText, description: res.description, isScreenshot: res.isScreenshot, masked: res.masked, remainingToday };
    } catch (err) {
      if (!(err instanceof AiUnavailableError)) throw err;
      // L'essai compte : sans cela, une panne du service permettrait de dépasser le quota en boucle.
      await this.usage.record({ userId: user.id, agentCode: 'screenshot_reader', model: 'unknown', latencyMs: null, outcome: 'error', failure: err.message });
      throw new ServiceUnavailableException('La lecture par l’IA est momentanément indisponible. La lecture dans le navigateur reste possible.');
    }
  }
}
