/**
 * Lien vers le contact commercial, ou mention à compléter tant qu'il n'est pas configuré. L'adresse vient
 * du serveur (`salesContact()` de `@/lib/site-info`), transmise en propriété aux composants clients.
 */
export function SalesContact({ email, subject, missing = '[adresse de contact commercial à renseigner]' }: {
  email: string | null;
  subject?: string;
  /** Texte affiché tant que l'adresse n'est pas configurée (traduit par l'appelant). */
  missing?: string;
}) {
  if (!email) return <span>{missing}</span>;
  subject ??= 'Demande de devis SysMaster';
  return (
    <a href={`mailto:${email}?subject=${encodeURIComponent(subject)}`} className="link">
      {email}
    </a>
  );
}
