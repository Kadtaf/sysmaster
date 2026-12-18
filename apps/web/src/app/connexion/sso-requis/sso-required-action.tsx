'use client';

import { federatedSignOut } from '@/components/auth-button';
import { Button } from '@/components/ui/button';

export function SsoRequiredAction() {
  return (
    <Button onClick={() => void federatedSignOut('/connexion?entreprise=requis')}>
      Se déconnecter et continuer avec mon établissement
    </Button>
  );
}
