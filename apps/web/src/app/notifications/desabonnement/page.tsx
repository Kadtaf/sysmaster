import type { Metadata } from 'next';
import { getI18n } from '@/i18n/server';
import { Unsubscribe } from './unsubscribe';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.unsubscribe.title, robots: { index: false } };
}

type Props = { searchParams: Promise<{ token?: string }> };

/**
 * Lien de désabonnement des e-mails. On demande un clic : un simple affichage de la page (par un
 * antivirus qui suit les liens, par exemple) ne désabonne personne.
 */
export default async function UnsubscribePage({ searchParams }: Props) {
  const [{ token }, { t }] = await Promise.all([searchParams, getI18n()]);
  return (
    <div className="mx-auto max-w-lg space-y-4">
      <h1 className="text-2xl font-bold">{t.unsubscribe.heading}</h1>
      <Unsubscribe token={token ?? ''} />
    </div>
  );
}
