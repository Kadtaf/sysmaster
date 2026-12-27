'use client';

import { Check, Copy, Share2, UserPlus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button, buttonVariants } from '@/components/ui/button';
import { useI18n } from '@/i18n/client';

interface Props {
  /** Adresse publique stable de la page de vérification. */
  url: string;
  serial: string;
  title: string;
  issuedAt: string;
  expiresAt: string | null;
}

/** Mois et année (UTC) au format attendu par LinkedIn. */
function ym(iso: string): { year: string; month: string } {
  const d = new Date(iso);
  return { year: String(d.getUTCFullYear()), month: String(d.getUTCMonth() + 1) };
}

/** Lien « ajouter au profil » de LinkedIn : la certification, l'émetteur et l'adresse de vérification. */
export function linkedinAddUrl({ url, serial, title, issuedAt, expiresAt }: Props): string {
  const issued = ym(issuedAt);
  const p = new URLSearchParams({
    startTask: 'CERTIFICATION_NAME', name: title, organizationName: 'SysMaster',
    issueYear: issued.year, issueMonth: issued.month, certId: serial, certUrl: url,
  });
  if (expiresAt) {
    const e = ym(expiresAt);
    p.set('expirationYear', e.year);
    p.set('expirationMonth', e.month);
  }
  return `https://www.linkedin.com/profile/add?${p.toString()}`;
}

/**
 * Partage d'un certificat valide : toujours par son adresse publique de vérification (stable, et
 * qui fait foi), jamais par le PDF. Copie du lien, LinkedIn, et le partage du système quand il existe.
 */
export function ShareActions(props: Props) {
  const { t: all } = useI18n();
  const t = all.verify;
  const [copied, setCopied] = useState<'ok' | 'failed' | null>(null);
  const [canShare, setCanShare] = useState(false);
  useEffect(() => setCanShare(typeof navigator !== 'undefined' && typeof navigator.share === 'function'), []);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(props.url);
      setCopied('ok');
    } catch {
      setCopied('failed');
    }
  };
  const link = buttonVariants({ variant: 'outline', size: 'sm' });

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" size="sm" onClick={() => void copy()}>
          {copied === 'ok' ? <Check className="size-4" aria-hidden /> : <Copy className="size-4" aria-hidden />} {t.copyLink}
        </Button>
        <a className={link} href={linkedinAddUrl(props)} target="_blank" rel="noopener noreferrer">
          <UserPlus className="size-4" aria-hidden /> {t.linkedin}
        </a>
        <a className={link} href={`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(props.url)}`} target="_blank" rel="noopener noreferrer">
          <Share2 className="size-4" aria-hidden /> {t.linkedinShare}
        </a>
        {canShare && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => void navigator.share({ title: props.title, text: t.shareText(props.title), url: props.url }).catch(() => undefined)}
          >
            <Share2 className="size-4" aria-hidden /> {t.shareOther}
          </Button>
        )}
      </div>
      <p role="status" aria-live="polite" className="min-h-5 text-sm text-muted-foreground">
        {copied === 'ok' ? t.copied : copied === 'failed' ? t.copyFailed : ''}
      </p>
    </div>
  );
}
