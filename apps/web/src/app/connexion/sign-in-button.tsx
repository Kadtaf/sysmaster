'use client';

import { signIn } from 'next-auth/react';
import { Button } from '@/components/ui/button';
import { useI18n } from '@/i18n/client';

export function SignInButton({ callbackUrl }: { callbackUrl: string }) {
  const { locale, t } = useI18n();
  return (
    <Button size="lg" onClick={() => signIn('keycloak', { callbackUrl }, { ui_locales: locale })}>
      {t.signIn.continue}
    </Button>
  );
}
