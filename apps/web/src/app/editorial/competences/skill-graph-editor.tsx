'use client';

import { useState } from 'react';
import { useSession } from 'next-auth/react';
import { Loader2 } from 'lucide-react';
import type { SkillNodeDto } from '@sysmaster/contracts';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { apiRequest } from '@/lib/client-api';
import { useI18n } from '@/i18n/client';

/** Liste des compétences par domaine ; un relecteur coche ce qu'il faut connaître avant. */
export function SkillGraphEditor({ skills: initial, canEdit }: { skills: SkillNodeDto[]; canEdit: boolean }) {
  const { data: session } = useSession();
  const { t: all } = useI18n();
  const t = all.editorial.skills;
  const platformLabel = all.labels.platform as Record<string, string>;
  const [skills, setSkills] = useState(initial);
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ code: string; text: string; error: boolean } | null>(null);
  const names = new Map(skills.map((s) => [s.code, s.name]));
  const platforms = [...new Set(skills.map((s) => s.platform))];

  async function save(code: string) {
    setSaving(true);
    setMessage(null);
    try {
      const updated = await apiRequest<SkillNodeDto>('PUT', `/learning/skills/${encodeURIComponent(code)}/prerequisites`, session?.accessToken, { requires: draft });
      setSkills((list) => list.map((s) => (s.code === code ? updated : s)));
      setEditing(null);
      setMessage({ code, text: t.saved, error: false });
    } catch (e) {
      setMessage({ code, text: e instanceof Error ? e.message : t.saveFailed, error: true });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      {platforms.map((platform) => (
        <section key={platform} aria-labelledby={`skills-${platform}`}>
          <h2 id={`skills-${platform}`} className="text-xl font-semibold">{platformLabel[platform]}</h2>
          <Card className="mt-3 p-0">
            <ul className="divide-y">
              {skills.filter((s) => s.platform === platform).map((s) => (
                <li key={s.code} className="space-y-2 p-4">
                  <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    <span className="font-medium">{s.name}</span>
                    <code className="font-mono text-xs text-muted-foreground">{s.code}</code>
                    <span className="text-xs text-muted-foreground">
                      {t.lessons(s.lessonCount)}
                    </span>
                    {canEdit && editing !== s.code && (
                      <Button
                        variant="outline"
                        className="ml-auto"
                        onClick={() => { setEditing(s.code); setDraft(s.requires); setMessage(null); }}
                        aria-label={t.editLabel(s.name)}
                      >
                        {t.edit}
                      </Button>
                    )}
                  </div>
                  <p className="text-sm text-muted-foreground">
                    {s.requires.length ? t.before(s.requires.map((r) => names.get(r) ?? r).join(', ')) : t.none}
                  </p>
                  {editing === s.code && (
                    <fieldset className="space-y-3 rounded-md border p-3">
                      <legend className="px-1 text-sm font-medium">{t.legend(s.name)}</legend>
                      <div className="grid gap-1 sm:grid-cols-2">
                        {skills.filter((o) => o.code !== s.code).map((o) => (
                          <label key={o.code} className="flex cursor-pointer items-center gap-2 text-sm">
                            <input
                              type="checkbox"
                              checked={draft.includes(o.code)}
                              onChange={() => setDraft((d) => (d.includes(o.code) ? d.filter((x) => x !== o.code) : [...d, o.code]))}
                            />
                            {o.name} <span className="text-xs text-muted-foreground">({platformLabel[o.platform]})</span>
                          </label>
                        ))}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Button onClick={() => void save(s.code)} disabled={saving}>
                          {saving && <Loader2 className="size-4 animate-spin" aria-hidden />} {t.save}
                        </Button>
                        <Button variant="outline" onClick={() => setEditing(null)} disabled={saving}>{t.cancel}</Button>
                      </div>
                    </fieldset>
                  )}
                  {message?.code === s.code && (
                    <p role={message.error ? 'alert' : 'status'} className={message.error ? 'text-sm text-red-600 dark:text-red-400' : 'text-sm text-emerald-700 dark:text-emerald-400'}>
                      {message.text}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          </Card>
        </section>
      ))}
    </div>
  );
}
