import { BookOpen, FlaskConical, GraduationCap, MessageSquareText, Stethoscope } from 'lucide-react';
import { Hero } from '@/components/home/hero';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { getI18n } from '@/i18n/server';

export default async function HomePage() {
  const { t } = await getI18n();
  const p = t.home.pillars;
  const pillars = [
    { icon: BookOpen, ...p.academy },
    { icon: Stethoscope, ...p.diagnostic },
    { icon: FlaskConical, ...p.labs },
    { icon: MessageSquareText, ...p.assistant },
    { icon: GraduationCap, ...p.certifications },
  ];
  return (
    <>
      <Hero />
      <section aria-labelledby="piliers" className="py-8">
        <h2 id="piliers" className="text-2xl font-semibold">{t.home.pillarsTitle}</h2>
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {pillars.map(({ icon: Icon, title, text }) => (
            <Card key={title}>
              <Icon className="size-6 text-primary" aria-hidden />
              <CardTitle className="mt-3">{title}</CardTitle>
              <CardDescription>{text}</CardDescription>
            </Card>
          ))}
        </div>
      </section>
      <section aria-labelledby="philosophie" className="py-8">
        <h2 id="philosophie" className="text-2xl font-semibold">{t.home.philosophyTitle}</h2>
        <p className="mt-2 max-w-2xl text-muted-foreground">{t.home.philosophyText}</p>
        <ul className="mt-6 flex flex-wrap gap-2">
          {t.home.questions.map((q) => (
            <li key={q} className="rounded-full border px-4 py-1.5 text-sm">{q}</li>
          ))}
        </ul>
      </section>
    </>
  );
}
