import { CheckCircle2, Circle, Lock } from 'lucide-react';
import type { LessonStatus } from '@sysmaster/contracts';

const meta: Record<LessonStatus, { icon: typeof Circle; className: string }> = {
  completed: { icon: CheckCircle2, className: 'text-emerald-600 dark:text-emerald-400' },
  available: { icon: Circle, className: 'text-primary' },
  locked: { icon: Lock, className: 'text-muted-foreground' },
};

/** `labels` : libellés traduits par l'appelant (t.labels.lessonStatus), lus par les lecteurs d'écran. */
export function LessonStatusIcon({ status, labels }: { status: LessonStatus | null; labels: Record<LessonStatus, string> }) {
  if (!status) return <Circle className="size-4 text-muted-foreground" aria-hidden />;
  const { icon: Icon, className } = meta[status];
  const label = labels[status];
  return (
    <>
      <Icon className={`size-4 shrink-0 ${className}`} aria-hidden />
      <span className="sr-only">{label}</span>
    </>
  );
}
