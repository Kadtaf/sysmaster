import type { Metadata } from 'next';
import { SsoRequiredAction } from './sso-required-action';

export const metadata: Metadata = { title: 'Connexion par votre établissement' };

/** Atteinte quand l'API refuse une session : l'organisation de l'adresse exige son SSO. */
export default function SsoRequiredPage() {
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <h1 className="text-3xl font-bold">Connexion par votre établissement</h1>
      <p className="text-muted-foreground">
        Votre adresse appartient à une organisation qui exige la connexion par son propre compte (annuaire de l’entreprise ou de
        l’école). La session ouverte par mot de passe ou par un autre service ne donne donc accès à rien.
      </p>
      <p className="text-muted-foreground">
        Déconnectez-vous, puis choisissez « Connexion entreprise ou école » avec la même adresse. Votre progression est conservée.
      </p>
      <SsoRequiredAction />
    </div>
  );
}
