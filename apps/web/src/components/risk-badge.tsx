'use client';

import type { RiskLevel } from '@sysmaster/contracts';
import { Badge } from '@/components/ui/badge';
import { riskMeta } from '@/lib/labels';
import { cn } from '@/lib/utils';
import { useI18n } from '@/i18n/client';

export function RiskBadge({ level, className }: { level: RiskLevel; className?: string }) {
  const { t } = useI18n();
  return <Badge className={cn(riskMeta[level].className, className)}>{t.risk[level]}</Badge>;
}
