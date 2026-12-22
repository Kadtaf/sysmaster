'use client';

import { signIn } from 'next-auth/react';
import { useState } from 'react';
import type { SsoDiscoverDto } from '@sysmaster/contracts';
import { Button } from '@/components/ui/button';
import { useI18n } from '@/i18n/client';
import { apiPost } from '@/lib/client-api';

/**
 * Connexion par le compte d'un établissement : l'adresse désigne l'organisation, et Keycloak passe
 * directement à son fournisseur d'identité (kc_idp_hint) au lieu d'afficher le formulaire habituel.
 */
export function SsoSignIn({ callbackUrl, initialEmail = '' }: { callbackUrl: string; initialEmail?: string }) {
  const [email, setEmail] = useState(initialEmail);
  const { locale, t } = useI18n();
  const [message, setMessage] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);
    setPending(true);
    try {
      const found = await apiPost<SsoDiscoverDto>('/auth/sso/discover', undefined, { email });
      if (!found.idpHint) {
        setMessage(t.signIn.ssoNone);
        return;
      }
      // Après la connexion, la page des organisations propose de rejoindre celle de l'établissement.
      await signIn('keycloak', { callbackUrl }, { kc_idp_hint: found.idpHint, login_hint: email, ui_locales: locale });
    } catch {
      setMessage(t.signIn.ssoError);
    } finally {
      setPending(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-3">
      <label className="block text-sm font-medium">
        {t.signIn.ssoEmail}
        <input
          type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email"
          className="mt-1 w-full rounded-md border bg-card p-2 text-sm font-normal focus:outline-none focus:ring-2 focus:ring-ring"
        />
      </label>
      <Button type="submit" variant="outline" disabled={pending}>{t.signIn.ssoContinue}</Button>
      {message && <p role="status" className="text-sm text-muted-foreground">{message}</p>}
    </form>
  );
}
