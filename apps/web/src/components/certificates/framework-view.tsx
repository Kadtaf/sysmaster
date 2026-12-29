import type { PublicFrameworkDto } from '@sysmaster/contracts';
import type { Messages } from '@/i18n/messages';

/** Compétences d'un référentiel publié, avec la façon dont chacune est évaluée. */
export function FrameworkView({ framework, t }: { framework: PublicFrameworkDto; t: Messages['framework'] }) {
  return (
    <div className="space-y-4 text-sm">
      <p className="text-xs text-muted-foreground">{t.version(framework.version)} · <span className="font-mono">{framework.label}</span></p>
      {framework.domains.map((d) => (
        <div key={d.title}>
          <p className="font-medium">{d.title}</p>
          <ul className="mt-1 list-disc space-y-1 pl-5 text-muted-foreground">
            {d.skills.map((s) => (
              <li key={s.statement}>
                {s.statement}
                <span className="block text-xs">{[s.exam && t.byExam, s.labs.length > 0 && t.byLabs(s.labs.join(', '))].filter(Boolean).join(' · ')}</span>
              </li>
            ))}
          </ul>
        </div>
      ))}
      <p className="text-xs text-muted-foreground">{t.drawNote}</p>
    </div>
  );
}
