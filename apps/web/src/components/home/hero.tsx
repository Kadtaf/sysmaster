'use client';

import Link from 'next/link';
import { motion, useReducedMotion } from 'framer-motion';
import { buttonVariants } from '@/components/ui/button';
import { useI18n } from '@/i18n/client';

export function Hero() {
  const reduce = useReducedMotion();
  const { t } = useI18n();
  const fade = (delay: number) =>
    reduce ? {} : { initial: { opacity: 0, y: 12 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.5, delay } };

  return (
    <section className="py-10 sm:py-16">
      <motion.p {...fade(0)} className="text-sm font-medium uppercase tracking-wider text-primary">
        {t.hero.kicker}
      </motion.p>
      <motion.h1 {...fade(0.1)} className="mt-3 max-w-3xl text-4xl font-bold tracking-tight sm:text-5xl">
        {t.hero.title}
      </motion.h1>
      <motion.p {...fade(0.2)} className="mt-4 max-w-2xl text-lg text-muted-foreground">
        {t.hero.lead}
      </motion.p>
      <motion.div {...fade(0.3)} className="mt-8 flex flex-wrap gap-3">
        <Link href="/diagnostic" className={buttonVariants({ size: 'lg' })}>
          {t.hero.diagnose}
        </Link>
        <Link href="/parcours" className={buttonVariants({ size: 'lg', variant: 'outline' })}>
          {t.hero.paths}
        </Link>
      </motion.div>
    </section>
  );
}
