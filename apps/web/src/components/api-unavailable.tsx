import { getI18n } from '@/i18n/server';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';

export async function ApiUnavailable() {
  const { t } = await getI18n();
  return (
    <Card className="border-amber-400">
      <CardTitle>{t.apiUnavailable.title}</CardTitle>
      <CardDescription>
        {t.apiUnavailable.startStack} <code className="font-mono">docker compose up</code> {t.apiUnavailable.or}{' '}
        <code className="font-mono">pnpm dev</code>{t.apiUnavailable.thenReload}
      </CardDescription>
    </Card>
  );
}
