import type { Metadata } from 'next';
import Link from 'next/link';
import { getI18n } from '@/i18n/server';
import { DiagnosticForm } from './diagnostic-form';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.diagnostic.title };
}

export default async function DiagnosticPage() {
  const { t } = await getI18n();
  const d = t.diagnostic;
  return (
    <>
      <h1 className="text-3xl font-bold">{d.title}</h1>
      <p className="mt-2 max-w-2xl text-muted-foreground">{d.lead}</p>
      {d.translationNote && <p className="mt-2 max-w-2xl rounded-md border p-3 text-sm">{d.translationNote}</p>}
      <p className="mt-2 text-sm">
        <Link href="/diagnostic/historique" className="link">{d.historyLink}</Link>{d.historyLinkText}
      </p>
      <DiagnosticForm />
    </>
  );
}
