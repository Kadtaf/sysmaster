'use client';

import {
  AGENT_MODEL_TIERS, AGENT_TOOL_LABELS, AGENT_TOOLS, OFFICIAL_DOC_SOURCES, type AgentModelTier, type AgentProfileContent,
} from '@sysmaster/contracts';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { Field, FormProps, inputClass } from './form-kit';

const TIER_LABELS: Record<AgentModelTier, string> = {
  small: 'Légère (tâches simples, moins chère)',
  standard: 'Standard',
  large: 'Puissante (raisonnement poussé, plus chère)',
};

const toggle = <T,>(list: readonly T[], item: T, on: boolean): T[] => (on ? [...new Set([...list, item])] : list.filter((x) => x !== item));

/** Formulaire d'un profil d'agent IA : mission ou domaine, ajoutés au socle de sécurité de l'assistant. */
export function AgentProfileForm({ c, set, ro, flagged, isNew }: FormProps<AgentProfileContent>) {
  const isMission = c.code === 'tutor' || c.code === 'diagnostician';
  const tools = c.tools ?? [];
  const docSources = c.docSources ?? [];
  return (
    <Card className="space-y-4">
      <CardTitle>Profil</CardTitle>
      <CardDescription>
        Ces consignes s’ajoutent, pour chaque question, au socle de l’assistant : comprendre avant d’exécuter, citer ses sources,
        classer honnêtement les risques. Ce socle ne se modifie pas ici. Publiées, elles s’appliquent en une minute environ.
      </CardDescription>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Nom" issue={flagged('name')}>
          <input value={c.name} disabled={ro} onChange={(e) => set('name', e.target.value)} className={inputClass} />
        </Field>
        <Field label="Code" hint={isNew ? 'tutor, diagnostician, windows_expert, linux_expert, devops_expert, network_expert' : 'fixe pour un profil publié'} issue={flagged('code')}>
          <input value={c.code} disabled={ro || !isNew} onChange={(e) => set('code', e.target.value)} className={cn(inputClass, 'font-mono')} />
        </Field>
      </div>
      <Field label="Rôle" hint="Ce que fait l’agent, en une phrase. Affiché seulement, jamais envoyé au modèle." issue={flagged('mission')}>
        <input value={c.mission} disabled={ro} onChange={(e) => set('mission', e.target.value)} className={inputClass} />
      </Field>
      <Field label="Consignes au modèle" hint="Ce qui change pour cette mission ou ce domaine. Évitez de répéter le socle." issue={flagged('systemPrompt')}>
        <textarea rows={8} value={c.systemPrompt} disabled={ro} onChange={(e) => set('systemPrompt', e.target.value)} className={cn(inputClass, 'font-mono')} />
      </Field>
      <fieldset className={cn('space-y-2', flagged('tools') && 'rounded-md p-2 ring-2 ring-orange-500')} aria-describedby="tools-help">
        <legend className="text-sm font-medium">Outils autorisés</legend>
        <p id="tools-help" className="text-xs text-muted-foreground">
          Ce que l’assistant peut consulter avant de répondre. Ceux de la mission et du domaine s’additionnent ; aucun coché : les
          outils d’origine.
        </p>
        {AGENT_TOOLS.map((tool) => (
          <label key={tool} className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={tools.includes(tool)} disabled={ro} onChange={(e) => set('tools', toggle(tools, tool, e.target.checked))} />
            {AGENT_TOOL_LABELS[tool]}
          </label>
        ))}
      </fieldset>
      {!isMission && (
        <fieldset className={cn('space-y-2', flagged('docSources') && 'rounded-md p-2 ring-2 ring-orange-500')} aria-describedby="sources-help">
          <legend className="text-sm font-medium">Documentation officielle prioritaire</legend>
          <p id="sources-help" className="text-xs text-muted-foreground">
            Pour une question de ce domaine, ces sources sont consultées d’abord ; si elles ne donnent rien, toute la documentation.
          </p>
          {OFFICIAL_DOC_SOURCES.map((s) => (
            <label key={s.id} className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={docSources.includes(s.id)} disabled={ro} onChange={(e) => set('docSources', toggle(docSources, s.id, e.target.checked))} />
              {s.label}
            </label>
          ))}
        </fieldset>
      )}
      <Field label="Gamme de modèle" hint="La plus haute de la mission et du domaine s’applique. Le modèle de chaque gamme se règle sur le serveur (AI_MODEL_LARGE…)." issue={flagged('modelTier')}>
        <select value={c.modelTier ?? 'standard'} disabled={ro} onChange={(e) => set('modelTier', e.target.value as AgentModelTier)} className={inputClass}>
          {AGENT_MODEL_TIERS.map((t) => (
            <option key={t} value={t}>{TIER_LABELS[t]}</option>
          ))}
        </select>
      </Field>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={c.enabled} disabled={ro} onChange={(e) => set('enabled', e.target.checked)} />
        Actif (désactivé : l’assistant revient aux consignes d’origine)
      </label>
    </Card>
  );
}
