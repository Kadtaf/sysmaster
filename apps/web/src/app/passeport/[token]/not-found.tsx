import Link from 'next/link';
import { buttonVariants } from '@/components/ui/button';
import { getI18n } from '@/i18n/server';

/** Adresse inconnue ou passeport désactivé : la page ne dit pas lequel des deux. */
export default async function PassportNotFound() {
  const { t } = await getI18n();
  return (
    <div className="mx-auto max-w-xl space-y-4 py-12 text-center">
      <h1 className="text-2xl font-bold">{t.passport.notFound}</h1>
      <p className="text-muted-foreground">{t.passport.notFoundLead}</p>
      <Link href="/certifications" className={buttonVariants({ variant: 'outline' })}>{t.verify.notFoundHome}</Link>
    </div>
  );
}
