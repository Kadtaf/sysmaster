'use client';

import { signIn } from 'next-auth/react';
import { Button } from '@/components/ui/button';
import { useI18n } from '@/i18n/client';

export function SignInButton({ callbackUrl }: { callbackUrl: string }) {
  const { locale, t } = useI18n();
  return (
    // Libellé long (surtout traduit) : il passe à la ligne à 320 px au lieu de faire défiler la page.
    <Button size="lg" className="h-auto min-h-12 whitespace-normal py-2 text-center" onClick={() => signIn('keycloak', { callbackUrl }, { ui_locales: locale })}>
      {t.signIn.continue}
    </Button>
  );
}
