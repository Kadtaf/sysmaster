'use client';

import Link from 'next/link';
import { useId, useState, useTransition } from 'react';
import type { DiagnosticFeedbackDto } from '@sysmaster/contracts';
import { Button } from '@/components/ui/button';
import { useI18n } from '@/i18n/client';
import { apiRequest } from '@/lib/client-api';

type Choice = { kind: 'cause'; code: string } | { kind: 'other' } | { kind: 'no' };
const encode = (c: Choice) => (c.kind === 'cause' ? `cause:${c.code}` : c.kind);
const decode = (v: string): Choice => (v.startsWith('cause:') ? { kind: 'cause', code: v.slice(6) } : { kind: v as 'other' | 'no' });

export interface SessionFeedbackProps {
  sessionId: string;
  hypotheses: { cause: string; label: string }[];
  token: string | undefined;
  initial?: { resolved: boolean; causeCode: string | null } | null;
  open?: boolean;
}

/**
 * « Cette piste a-t-elle résolu ? » : le retour sert aux relecteurs à recalibrer le moteur
 * (rien n'est ajusté automatiquement). Modifiable pendant 30 jours depuis « Mes diagnostics ».
 */
export function SessionFeedback({ sessionId, hypotheses, token, initial = null, open = true }: SessionFeedbackProps) {
  const id = useId();
  const f = useI18n().t.diagnostic.feedback;
  const toChoice = (f: SessionFeedbackProps['initial']): Choice | null =>
    !f ? null : !f.resolved ? { kind: 'no' } : f.causeCode ? { kind: 'cause', code: f.causeCode } : { kind: 'other' };
  const [choice, setChoice] = useState<Choice | null>(toChoice(initial));
  const [saved, setSaved] = useState<Choice | null>(toChoice(initial));
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  if (!token) {
    return (
      <p className="text-sm text-muted-foreground">
        <Link href="/connexion?callbackUrl=/diagnostic/historique" className="link">{f.signIn}</Link>
        {f.signInText}
      </p>
    );
  }
  if (!open) {
    return <p className="text-sm text-muted-foreground">{f.closed}</p>;
  }

  const send = () =>
    startTransition(async () => {
      if (!choice) return;
      setError(null);
      try {
        await apiRequest<DiagnosticFeedbackDto>('POST', `/diagnostic/sessions/${sessionId}/feedback`, token, {
          resolved: choice.kind !== 'no',
          causeCode: choice.kind === 'cause' ? choice.code : null,
        });
        setSaved(choice);
      } catch (e) {
        setError(e instanceof Error ? e.message : f.failed);
      }
    });

  const options: { value: Choice; label: string }[] = [
    ...hypotheses.map((h) => ({ value: { kind: 'cause', code: h.cause } as Choice, label: f.yesCause(h.label) })),
    { value: { kind: 'other' }, label: f.yesOther },
    { value: { kind: 'no' }, label: f.no },
  ];
  const unchanged = saved !== null && choice !== null && encode(saved) === encode(choice);

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        send();
      }}
      className="space-y-3"
    >
      <fieldset>
        <legend className="text-sm font-medium">{f.question}</legend>
        <div className="mt-2 space-y-1">
          {options.map((o) => {
            const v = encode(o.value);
            return (
              <label key={v} className="flex items-center gap-2 text-sm">
                <input type="radio" name={`${id}-feedback`} value={v} checked={choice !== null && encode(choice) === v} onChange={(e) => setChoice(decode(e.target.value))} />
                {o.label}
              </label>
            );
          })}
        </div>
      </fieldset>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" size="sm" disabled={pending || !choice || unchanged}>
          {saved ? f.update : f.send}
        </Button>
        <p role="status" className="text-sm text-muted-foreground">
          {pending ? f.sending : saved ? f.saved : ''}
        </p>
      </div>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    </form>
  );
}
