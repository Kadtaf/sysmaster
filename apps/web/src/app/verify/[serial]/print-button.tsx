'use client';

import { Printer } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useI18n } from '@/i18n/client';

export function PrintButton() {
  const { t } = useI18n();
  return (
    <Button variant="outline" onClick={() => window.print()} className="print:hidden">
      <Printer className="size-4" aria-hidden /> {t.verify.print}
    </Button>
  );
}
