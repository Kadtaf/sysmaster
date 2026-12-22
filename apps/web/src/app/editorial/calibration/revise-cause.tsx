'use client';

import { useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { useState, useTransition } from 'react';
import type { RevisionDto } from '@sysmaster/contracts';
import { Button } from '@/components/ui/button';
import { useI18n } from '@/i18n/client';
import { apiRequest } from '@/lib/client-api';

/** Ouvre une révision de la cause (circuit éditorial habituel : relecture, cas de référence rejoués). */
export function ReviseCause({ code }: { code: string }) {
  const { data: session } = useSession();
  const router = useRouter();
  const { t } = useI18n();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  return (
    <span className="inline-flex flex-col items-end gap-1">
      <Button
        size="sm"
        variant="outline"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            setError(null);
            try {
              const r = await apiRequest<RevisionDto>('POST', '/editorial/revisions', session?.accessToken, { kind: 'diagnostic_cause', from: code });
              router.push(`/editorial/${r.id}`);
            } catch (e) {
              setError(e instanceof Error ? e.message : t.editorial.createFailed);
            }
          })
        }
      >
        {t.editorial.calibration.revise}
      </Button>
      {error && <span role="alert" className="text-xs text-red-700">{error}</span>}
    </span>
  );
}
