'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { getSession, useSession } from 'next-auth/react';
import { useCallback, useEffect, useRef, useState, useTransition } from 'react';
import type { CertificationDto, CouponCheckDto, ExamResultDto, ExamSessionDto, RedirectDto } from '@sysmaster/contracts';
import { CouponField } from '@/components/coupon-field';
import { formatPrice } from '@/lib/billing';
import { Markdown } from '@/components/markdown';
import { InlineText } from '@/components/inline-text';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { ApiError, apiRequest } from '@/lib/client-api';
import { useI18n } from '@/i18n/client';
import { INTL_LOCALE } from '@/i18n/config';

function Countdown({ deadline, onExpire }: { deadline: string; onExpire: () => void }) {
  const [left, setLeft] = useState(() => Date.parse(deadline) - Date.now());
  useEffect(() => {
    const t = setInterval(() => {
      const l = Date.parse(deadline) - Date.now();
      setLeft(l);
      if (l <= 0) {
        clearInterval(t);
        onExpire();
      }
    }, 1000);
    return () => clearInterval(t);
  }, [deadline, onExpire]);
  const s = Math.max(0, Math.floor(left / 1000));
  return (
    <span className={s < 120 ? 'font-semibold text-red-600 dark:text-red-400' : 'font-semibold'} aria-live="off">
      {String(Math.floor(s / 60)).padStart(2, '0')}:{String(s % 60).padStart(2, '0')}
    </span>
  );
}

/** Examen : démarrage, questions, minuteur, remise. Les réponses ne sont corrigées que côté serveur. */
export function ExamPanel({ certification: c }: { certification: CertificationDto }) {
  const { data: session } = useSession();
  const { t: all, locale } = useI18n();
  const t = all.certs;
  const intl = INTL_LOCALE[locale];
  const when = (iso: string) => new Date(iso).toLocaleString(intl, { dateStyle: 'long', timeStyle: 'short' });
  const router = useRouter();
  const [exam, setExam] = useState<ExamSessionDto | null>(null);
  const [answers, setAnswers] = useState<Record<string, string[]>>({});
  const [result, setResult] = useState<ExamResultDto | null>(null);
  const [error, setError] = useState<{ message: string; reasons: string[] } | null>(null);
  const [coupon, setCoupon] = useState<CouponCheckDto | null>(null);
  // Même calcul que le serveur (qui refait la vérification) : remise de l'offre, puis code promo.
  const price = coupon ? Math.max(0, Math.round((c.payment.amountCents * (100 - coupon.percentOff)) / 100)) : c.payment.amountCents;
  const [pending, startTransition] = useTransition();
  const integrity = useRef({ tabSwitches: 0, pastes: 0 });
  const submitted = useRef(false);

  useEffect(() => {
    if (!exam) return;
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') integrity.current.tabSwitches++;
    };
    const onPaste = () => {
      integrity.current.pastes++;
    };
    document.addEventListener('visibilitychange', onVisibility);
    document.addEventListener('paste', onPaste);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      document.removeEventListener('paste', onPaste);
    };
  }, [exam]);

  const failedText = t.failed;
  const fail = useCallback((e: unknown) => {
    const reasons = e instanceof ApiError && Array.isArray(e.body.reasons) ? (e.body.reasons as string[]) : [];
    setError({ message: e instanceof Error ? e.message : failedText, reasons });
  }, [failedText]);

  const start = () =>
    startTransition(async () => {
      setError(null);
      try {
        setExam(await apiRequest<ExamSessionDto>('POST', `/certifications/${c.code}/exam`, session?.accessToken));
      } catch (e) {
        fail(e);
      }
    });

  /** Paiement d'une tentative chez Stripe (redirection complète), puis retour sur cette page. */
  const pay = () =>
    startTransition(async () => {
      setError(null);
      try {
        const { url } = await apiRequest<RedirectDto>('POST', `/certifications/${c.code}/purchase`, session?.accessToken, coupon ? { couponCode: coupon.code } : {});
        window.location.assign(url);
      } catch (e) {
        fail(e);
      }
    });

  const submit = useCallback(() => {
    if (!exam || submitted.current) return;
    submitted.current = true;
    startTransition(async () => {
      try {
        // Un examen dure plus longtemps que le jeton d'accès (5 min) : on relit la session juste avant la
        // remise, ce qui le rafraîchit au besoin (onglet en arrière-plan, minuteurs ralentis par le navigateur).
        const token = (await getSession())?.accessToken ?? session?.accessToken;
        setResult(await apiRequest<ExamResultDto>('POST', `/exam-sessions/${exam.id}/submit`, token, { answers, integrity: integrity.current }));
        setExam(null);
        router.refresh();
      } catch (e) {
        submitted.current = false;
        fail(e);
      }
    });
  }, [exam, answers, session?.accessToken, router, fail]);

  const toggle = (qid: string, choice: string, multiple: boolean) =>
    setAnswers((a) => {
      const cur = a[qid] ?? [];
      const next = multiple ? (cur.includes(choice) ? cur.filter((x) => x !== choice) : [...cur, choice]) : [choice];
      return { ...a, [qid]: next };
    });

  if (result) {
    return (
      <Card className="space-y-3" role="status">
        <CardTitle>{result.passed ? t.passedExam : t.failedExam}</CardTitle>
        <p>
          {t.score(result.correctCount, result.total, result.score, result.passScore)}
          {result.late && t.late}
        </p>
        {result.certificate && (
          <p>
            {t.issued} <Link href={`/verify/${result.certificate.serial}`} className="font-medium underline">{result.certificate.serial}</Link>.
          </p>
        )}
        {result.nextAttemptAt && (
          <CardDescription>
            {t.nextAttempt(when(result.nextAttemptAt))}
          </CardDescription>
        )}
      </Card>
    );
  }

  if (exam) {
    const answered = exam.questions.filter((q) => (answers[q.id] ?? []).length > 0).length;
    return (
      <section className="space-y-6" aria-label={t.inProgress}>
        <div className="sticky top-16 z-10 flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-background p-3 text-sm">
          <span>{t.timeLeft} <Countdown deadline={exam.deadlineAt} onExpire={submit} /></span>
          <span>{t.answered(answered, exam.questions.length)}</span>
          <Button onClick={submit} disabled={pending}>{t.submit}</Button>
        </div>
        <p className="text-sm text-muted-foreground">
          {t.integrity}
        </p>
        <ol className="space-y-6">
          {exam.questions.map((q, i) => (
            <li key={q.id}>
              <Card className="space-y-3">
                <div className="text-sm text-muted-foreground">{t.question(i + 1, q.type === 'multiple')}</div>
                <Markdown>{q.promptMd}</Markdown>
                <fieldset className="space-y-2">
                  <legend className="sr-only">{t.answers}</legend>
                  {q.choices.map((ch) => (
                    <label key={ch.id} className="flex items-start gap-2 text-sm">
                      <input
                        type={q.type === 'multiple' ? 'checkbox' : 'radio'}
                        name={q.id}
                        checked={(answers[q.id] ?? []).includes(ch.id)}
                        onChange={() => toggle(q.id, ch.id, q.type === 'multiple')}
                        className="mt-1"
                      />
                      <span><InlineText>{ch.text}</InlineText></span>
                    </label>
                  ))}
                </fieldset>
              </Card>
            </li>
          ))}
        </ol>
        {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error.message}</p>}
      </section>
    );
  }

  const me = c.me!;
  if (me.certificate?.status === 'valid') {
    return (
      <Card>
        <CardTitle>{t.certObtained}</CardTitle>
        <p className="mt-2">
          {t.certificate} <Link href={`/verify/${me.certificate.serial}`} className="font-medium underline">{me.certificate.serial}</Link>{t.printable}
        </p>
      </Card>
    );
  }

  return (
    <Card className="space-y-3">
      <CardTitle>{t.exam}</CardTitle>
      {me.openSession ? (
        <CardDescription>{t.openSession(when(me.openSession.deadlineAt))}</CardDescription>
      ) : me.reasons.length > 0 ? (
        <ul className="list-disc space-y-1 pl-5 text-sm">{me.reasons.map((r) => <li key={r}>{r}</li>)}</ul>
      ) : (
        <CardDescription>
          {t.timerNote(Math.round(c.exam.timeLimitS / 60))}
        </CardDescription>
      )}
      {!me.openSession && c.payment.required && !me.paid ? (
        <>
          <Button onClick={pay} disabled={pending || !me.eligible}>
            {pending ? t.openingPayment
              : price === 0 ? t.freeExam
              : t.payExam(formatPrice(price, 'EUR', intl))}
          </Button>
          <CouponField use="exam" onChange={setCoupon} />
          <p className="text-xs text-muted-foreground">
            {t.payNote}
          </p>
        </>
      ) : (
        <Button onClick={start} disabled={pending || (!me.eligible && !me.openSession)}>
          {me.openSession ? t.resume : t.begin}
        </Button>
      )}
      {!me.openSession && me.paid && <p className="text-xs text-muted-foreground">{t.paidAttempt}</p>}
      {error && (
        <div role="alert" className="text-sm text-red-600 dark:text-red-400">
          <p>{error.message}</p>
          {error.reasons.length > 0 && <ul className="mt-1 list-disc pl-5">{error.reasons.map((r) => <li key={r}>{r}</li>)}</ul>}
        </div>
      )}
    </Card>
  );
}
