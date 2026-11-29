/**
 * Lien vers le contact commercial, ou mention à compléter tant qu'il n'est pas configuré. L'adresse vient
 * du serveur (`salesContact()` de `@/lib/site-info`), transmise en propriété aux composants clients.
 */
export function SalesContact({ email, subject = 'Demande de devis SysMaster' }: { email: string | null; subject?: string }) {
  if (!email) return <span>[adresse de contact commercial à renseigner]</span>;
  return (
    <a href={`mailto:${email}?subject=${encodeURIComponent(subject)}`} className="link">
      {email}
    </a>
  );
}
