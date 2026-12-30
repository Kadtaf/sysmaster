'use client';

import { DIFFICULTIES, LAB_CATEGORIES, LAB_IMAGES, type LabCheck, type LabContainer, type LabContent } from '@sysmaster/contracts';
import { useState } from 'react';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { useI18n } from '@/i18n/client';
import { cn } from '@/lib/utils';
import { Field, FormProps, inputClass, LinesInput, ListEditor } from './form-kit';

type Validator = LabContent['validators'][number];
type SetupScript = LabContainer['setup'][number];
type CheckScript = LabContainer['checks'][number];

const emptyContainer: LabContainer = { imageRef: 'sysmaster-lab-linux', setup: [], checks: [] };

const CHECK_KINDS: LabCheck['kind'][] = [
  'service_active', 'service_enabled', 'disk_usage_below', 'path_exists', 'host_reachable', 'name_resolves', 'file_has_line',
  'container_running', 'container_autostart', 'http_ok', 'file_mode_at_most', 'file_readable_by', 'firewall_allows',
  'reachable_after_reboot', 'unit_setting', 'ssh_login', 'vg_free_at_least', 'device_has_signature',
];

const defaultCheck = (kind: LabCheck['kind']): LabCheck => {
  switch (kind) {
    case 'service_active': return { kind, service: '' };
    case 'service_enabled': return { kind, service: '', expected: true };
    case 'disk_usage_below': return { kind, mount: '/', percent: 90 };
    case 'path_exists': return { kind, path: '/', expected: true };
    case 'host_reachable': return { kind, target: '' };
    case 'name_resolves': return { kind, name: '' };
    case 'file_has_line': return { kind, path: '/etc/', line: '', expected: true };
    case 'container_running': return { kind, name: '', expected: true };
    case 'container_autostart': return { kind, name: '', expected: false };
    case 'http_ok': return { kind, url: 'http://localhost:8080', contains: '' };
    case 'file_mode_at_most': return { kind, path: '/etc/', mode: '640' };
    case 'file_readable_by': return { kind, path: '/etc/', user: 'www-data', expected: true };
    case 'firewall_allows': return { kind, from: '', port: 22, expected: false };
    case 'reachable_after_reboot': return { kind, target: '' };
    case 'unit_setting': return { kind, service: '', key: 'MemoryMax', min: '512M' };
    case 'ssh_login': return { kind, user: '', method: 'publickey', expected: true };
    case 'vg_free_at_least': return { kind, vg: '', gib: 10 };
    case 'device_has_signature': return { kind, device: '/dev/sdb', signature: 'ext4' };
  }
};

const emptyValidator: Validator = { description: '', check: { kind: 'service_active', service: '' } };

function CheckEditor({ check, set, ro }: { check: LabCheck; set: (c: LabCheck) => void; ro: boolean }) {
  const small = 'max-w-full rounded-md border bg-background px-2 py-1 text-xs';
  const { t: all } = useI18n();
  const t = all.editorial.lab;
  const yes = t.yes;
  const no = t.no;
  const pick = (v: typeof yes) =>
    check.kind === 'firewall_allows' ? v.firewall : check.kind === 'file_readable_by' ? v.readable : check.kind === 'service_active' || check.kind === 'container_running' ? v.running : check.kind === 'service_enabled' || check.kind === 'ssh_login' || check.kind === 'container_autostart' ? v.yes : v.present;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <select aria-label={t.checkType} value={check.kind} disabled={ro} onChange={(e) => set(defaultCheck(e.target.value as LabCheck['kind']))} className={small}>
        {CHECK_KINDS.map((k) => <option key={k} value={k}>{t.checks[k]}</option>)}
      </select>
      {(check.kind === 'service_active' || check.kind === 'service_enabled' || check.kind === 'unit_setting') && (
        <input aria-label={t.service} placeholder="nginx" value={check.service} disabled={ro} onChange={(e) => set({ ...check, service: e.target.value })} className={cn(small, 'font-mono')} />
      )}
      {check.kind === 'disk_usage_below' && (
        <>
          <input aria-label={t.mount} value={check.mount} disabled={ro} onChange={(e) => set({ ...check, mount: e.target.value })} className={cn(small, 'font-mono')} />
          <input aria-label={t.threshold} type="number" min={1} max={100} value={check.percent} disabled={ro} onChange={(e) => set({ ...check, percent: Number(e.target.value) })} className={cn(small, 'w-20')} />
        </>
      )}
      {(check.kind === 'path_exists' || check.kind === 'file_has_line' || check.kind === 'file_mode_at_most' || check.kind === 'file_readable_by') && (
        <input aria-label={t.path} value={check.path} disabled={ro} onChange={(e) => set({ ...check, path: e.target.value })} className={cn(small, 'font-mono')} />
      )}
      {check.kind === 'file_has_line' && (
        <input aria-label={t.line} placeholder="gateway 10.0.0.1" value={check.line} disabled={ro} onChange={(e) => set({ ...check, line: e.target.value })} className={cn(small, 'font-mono')} />
      )}
      {check.kind === 'file_mode_at_most' && (
        <input aria-label={t.modeAtMost} placeholder="640" maxLength={3} value={check.mode} disabled={ro} onChange={(e) => set({ ...check, mode: e.target.value })} className={cn(small, 'w-16 font-mono')} />
      )}
      {check.kind === 'file_readable_by' && (
        <input aria-label={t.account} placeholder="www-data" value={check.user} disabled={ro} onChange={(e) => set({ ...check, user: e.target.value })} className={cn(small, 'font-mono')} />
      )}
      {check.kind === 'firewall_allows' && (
        <>
          <input aria-label={t.fromAddress} placeholder="203.0.113.45" value={check.from} disabled={ro} onChange={(e) => set({ ...check, from: e.target.value })} className={cn(small, 'font-mono')} />
          <input aria-label={t.port} type="number" min={1} max={65535} value={check.port} disabled={ro} onChange={(e) => set({ ...check, port: Number(e.target.value) })} className={cn(small, 'w-24')} />
        </>
      )}
      {check.kind === 'unit_setting' && (
        <>
          <input aria-label={t.directive} placeholder="MemoryMax" value={check.key} disabled={ro} onChange={(e) => set({ ...check, key: e.target.value })} className={cn(small, 'font-mono')} />
          <input aria-label={t.minimum} placeholder={t.minimum} value={check.min ?? ''} disabled={ro} onChange={(e) => set({ ...check, min: e.target.value || undefined })} className={cn(small, 'w-24 font-mono')} />
          <input aria-label={t.maximum} placeholder={t.maximum} value={check.max ?? ''} disabled={ro} onChange={(e) => set({ ...check, max: e.target.value || undefined })} className={cn(small, 'w-24 font-mono')} />
          <input
            aria-label={t.allowedValues} placeholder={t.allowedValues} value={check.oneOf?.join(', ') ?? ''} disabled={ro}
            onChange={(e) => set({ ...check, oneOf: e.target.value ? e.target.value.split(',').map((x) => x.trimStart()) : undefined })}
            className={cn(small, 'font-mono')}
          />
        </>
      )}
      {check.kind === 'ssh_login' && (
        <>
          <input aria-label={t.account} placeholder="claire" value={check.user} disabled={ro} onChange={(e) => set({ ...check, user: e.target.value })} className={cn(small, 'font-mono')} />
          <select aria-label={t.sshMethod} value={check.method} disabled={ro} onChange={(e) => set({ ...check, method: e.target.value as typeof check.method })} className={small}>
            {(['publickey', 'password', 'any'] as const).map((m) => <option key={m} value={m}>{t.sshMethods[m]}</option>)}
          </select>
        </>
      )}
      {check.kind === 'vg_free_at_least' && (
        <>
          <input aria-label={t.volumeGroup} placeholder="vg_data" value={check.vg} disabled={ro} onChange={(e) => set({ ...check, vg: e.target.value })} className={cn(small, 'font-mono')} />
          <input aria-label={t.freeGib} type="number" min={1} value={check.gib} disabled={ro} onChange={(e) => set({ ...check, gib: Number(e.target.value) })} className={cn(small, 'w-20')} />
        </>
      )}
      {check.kind === 'device_has_signature' && (
        <>
          <input aria-label={t.device} placeholder="/dev/sdc" value={check.device} disabled={ro} onChange={(e) => set({ ...check, device: e.target.value })} className={cn(small, 'font-mono')} />
          <input aria-label={t.signature} placeholder="ext4" value={check.signature} disabled={ro} onChange={(e) => set({ ...check, signature: e.target.value })} className={cn(small, 'w-24 font-mono')} />
        </>
      )}
      {(check.kind === 'host_reachable' || check.kind === 'reachable_after_reboot') && (
        <input aria-label={t.host} placeholder="deb.debian.org" value={check.target} disabled={ro} onChange={(e) => set({ ...check, target: e.target.value })} className={cn(small, 'font-mono')} />
      )}
      {check.kind === 'name_resolves' && (
        <input aria-label={t.name} placeholder="depot.exemple.fr" value={check.name} disabled={ro} onChange={(e) => set({ ...check, name: e.target.value })} className={cn(small, 'font-mono')} />
      )}
      {(check.kind === 'container_running' || check.kind === 'container_autostart') && (
        <input aria-label={t.container} placeholder="projet-app-1" value={check.name} disabled={ro} onChange={(e) => set({ ...check, name: e.target.value })} className={cn(small, 'font-mono')} />
      )}
      {check.kind === 'http_ok' && (
        <>
          <input aria-label={t.url} value={check.url} disabled={ro} onChange={(e) => set({ ...check, url: e.target.value })} className={cn(small, 'font-mono')} />
          <input aria-label={t.expectedText} placeholder={t.expectedTextPlaceholder} value={check.contains ?? ''} disabled={ro} onChange={(e) => set({ ...check, contains: e.target.value || undefined })} className={small} />
        </>
      )}
      {(check.kind === 'service_active' || check.kind === 'ssh_login' || check.kind === 'service_enabled' || check.kind === 'path_exists' || check.kind === 'file_has_line' || check.kind === 'container_running' || check.kind === 'container_autostart' || check.kind === 'firewall_allows' || check.kind === 'file_readable_by') && (
        <select aria-label={t.expected} value={String(check.expected ?? true)} disabled={ro} onChange={(e) => set({ ...check, expected: e.target.value === 'true' })} className={small}>
          <option value="true">{pick(yes)}</option>
          <option value="false">{pick(no)}</option>
        </select>
      )}
    </div>
  );
}

/**
 * La machine est éditée en JSON : c'est l'outil le plus direct pour décrire fichiers, montages et
 * services. Le texte n'est repris dans le contenu que s'il est du JSON valide ; la forme précise
 * est vérifiée à l'enregistrement.
 */
function MachineEditor({ value, onChange, ro, issue }: { value: LabContent['machine']; onChange: (m: LabContent['machine']) => void; ro: boolean; issue: boolean }) {
  const [text, setText] = useState(() => JSON.stringify(value, null, 2));
  const [error, setError] = useState<string | null>(null);
  const { t: all } = useI18n();
  const t = all.editorial.lab;
  return (
    <Field
      label={t.machine}
      hint={t.machineHint}
      issue={issue}
    >
      <textarea
        aria-label={t.machineLabel}
        rows={18}
        value={text}
        disabled={ro}
        spellCheck={false}
        onChange={(e) => {
          setText(e.target.value);
          try {
            onChange(JSON.parse(e.target.value));
            setError(null);
          } catch (err) {
            setError(err instanceof Error ? err.message : t.invalidJson);
          }
        }}
        className={cn(inputClass, 'font-mono text-xs')}
      />
      {error && <span role="alert" className="mt-1 block text-xs text-red-600 dark:text-red-400">{t.invalidJsonIgnored(error)}</span>}
    </Field>
  );
}

/**
 * Machine réelle : l'image, les scripts qui la mettent en panne (root, au démarrage, dans l'ordre) et
 * les vérifications (un script qui sort avec 0 quand l'objectif est atteint).
 */
function ContainerEditor({ value, onChange, ro, issue }: { value: LabContainer; onChange: (v: LabContainer) => void; ro: boolean; issue: boolean }) {
  const code = cn(inputClass, 'font-mono text-xs');
  const { t: all } = useI18n();
  const t = all.editorial.lab;
  return (
    <div className="space-y-4">
      <Field label={t.image} hint={t.imageHint} issue={issue}>
        <select value={value.imageRef} disabled={ro} onChange={(e) => onChange({ ...value, imageRef: e.target.value as LabContainer['imageRef'] })} className={inputClass}>
          {LAB_IMAGES.map((i) => <option key={i} value={i}>{t.imageLabels[i] ?? i}</option>)}
        </select>
      </Field>
      <ListEditor<SetupScript>
        title={t.setup} hint={t.setupHint}
        issue={issue} addLabel={t.addSetup} items={value.setup} disabled={ro} empty={{ name: '', script: '' }}
        onChange={(setup) => onChange({ ...value, setup })}
        render={(f, upd) => (
          <div className="space-y-2">
            <input aria-label={t.setupName} placeholder={t.setupNamePlaceholder} value={f.name} disabled={ro} onChange={(e) => upd({ ...f, name: e.target.value })} className={inputClass} />
            <textarea aria-label={t.setupScript} rows={5} spellCheck={false} placeholder={'set -e\nchmod 644 /srv/app/.env'} value={f.script} disabled={ro} onChange={(e) => upd({ ...f, script: e.target.value })} className={code} />
          </div>
        )}
      />
      <ListEditor<CheckScript>
        title={t.checked}
        hint={t.containerChecksHint}
        issue={issue} addLabel={t.addCheck} items={value.checks} disabled={ro} empty={{ description: '', script: '' }}
        onChange={(checks) => onChange({ ...value, checks })}
        render={(v, upd) => (
          <div className="space-y-2">
            <input aria-label={all.editorial.form.description} placeholder={t.checkPlaceholder} value={v.description} disabled={ro} onChange={(e) => upd({ ...v, description: e.target.value })} className={inputClass} />
            <textarea aria-label={t.checkScript} rows={2} spellCheck={false} placeholder="! runuser -u stagiaire -- cat /srv/app/.env" value={v.script} disabled={ro} onChange={(e) => upd({ ...v, script: e.target.value })} className={code} />
          </div>
        )}
      />
    </div>
  );
}

/** Formulaire d'un lab : situation, machine en panne (simulée ou réelle), vérifications, démarche de référence, indices, solution. */
export function LabForm({ c, set, ro, flagged, isNew }: FormProps<LabContent>) {
  const { t: all } = useI18n();
  const f = all.editorial.form;
  const t = all.editorial.lab;
  return (
    <>
      <Card className="space-y-4">
        <CardTitle>{f.presentation}</CardTitle>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={f.title} issue={flagged('title')}><input value={c.title} disabled={ro} onChange={(e) => set('title', e.target.value)} className={inputClass} /></Field>
          <Field label={f.urlSlug} hint={isNew ? 'ex. linux-disque-plein-nginx' : t.fixed} issue={flagged('slug')}>
            <input value={c.slug} disabled={ro || !isNew} onChange={(e) => set('slug', e.target.value)} className={cn(inputClass, 'font-mono')} />
          </Field>
          <Field label={f.category}>
            <select value={c.category} disabled={ro} onChange={(e) => set('category', e.target.value as LabContent['category'])} className={inputClass}>
              {LAB_CATEGORIES.map((k) => <option key={k} value={k}>{all.labCategory[k]}</option>)}
            </select>
          </Field>
          <Field label={f.difficulty}>
            <select value={c.difficulty} disabled={ro} onChange={(e) => set('difficulty', e.target.value as LabContent['difficulty'])} className={inputClass}>
              {DIFFICULTIES.map((d) => <option key={d} value={d}>{all.labels.difficulty[d]}</option>)}
            </select>
          </Field>
          <Field label={t.ttl}>
            <input type="number" min={10} max={240} value={c.ttlMinutes} disabled={ro} onChange={(e) => set('ttlMinutes', Number(e.target.value))} className={inputClass} />
          </Field>
        </div>
        <Field label={t.brief} hint={t.briefHint} issue={flagged('briefMd')}>
          <textarea rows={6} value={c.briefMd} disabled={ro} onChange={(e) => set('briefMd', e.target.value)} className={inputClass} />
        </Field>
        <Field label={t.objectives} issue={flagged('objectives')}>
          <LinesInput label={t.objectivesLabel} value={c.objectives} disabled={ro} onChange={(v) => set('objectives', v)} />
        </Field>
      </Card>

      <Card className="space-y-4">
        <CardTitle>{t.fault}</CardTitle>
        <Field label={t.machineKind} hint={isNew ? undefined : t.fixed} issue={flagged('runtime')}>
          <select
            value={c.runtime} disabled={ro || !isNew}
            onChange={(e) => {
              const runtime = e.target.value as LabContent['runtime'];
              set('runtime', runtime);
              if (runtime === 'container' && !c.container) set('container', emptyContainer);
            }}
            className={inputClass}
          >
            <option value="simulation">{t.simulation}</option>
            <option value="container">{t.real}</option>
          </select>
        </Field>
        {c.runtime === 'container'
          ? <ContainerEditor value={c.container ?? emptyContainer} onChange={(v) => set('container', v)} ro={ro} issue={flagged('container')} />
          : (
            <>
        <CardDescription>{t.simulatedHelp}</CardDescription>
        <MachineEditor value={c.machine} onChange={(m) => set('machine', m)} ro={ro} issue={flagged('machine')} />
        <ListEditor<Validator>
          title={t.checked} hint={t.validatorsHint}
          issue={flagged('validators')} addLabel={t.addCheck} items={c.validators} disabled={ro} empty={emptyValidator}
          onChange={(v) => set('validators', v)}
          render={(v, upd) => (
            <div className="space-y-2">
              <input aria-label={f.description} placeholder={t.validatorPlaceholder} value={v.description} disabled={ro} onChange={(e) => upd({ ...v, description: e.target.value })} className={inputClass} />
              <CheckEditor check={v.check} set={(check) => upd({ ...v, check })} ro={ro} />
            </div>
          )}
        />
            </>
          )}
        <Field
          label={t.walkthrough}
          hint={c.runtime === 'container'
            ? t.walkthroughReal
            : t.walkthroughSimulated}
          issue={flagged('walkthrough')}
        >
          <LinesInput label={t.walkthroughLabel} rows={6} value={c.walkthrough} disabled={ro} onChange={(v) => set('walkthrough', v)} />
        </Field>
      </Card>

      <Card className="space-y-4">
        <CardTitle>{t.help}</CardTitle>
        <Field label={t.hints} hint={t.hintsHint} issue={flagged('hints')}>
          <LinesInput label={t.hintsLabel} rows={4} value={c.hints} disabled={ro} onChange={(v) => set('hints', v)} />
        </Field>
        <Field label={t.solution} hint={t.solutionHint} issue={flagged('solutionMd')}>
          <textarea rows={8} value={c.solutionMd} disabled={ro} onChange={(e) => set('solutionMd', e.target.value)} className={inputClass} />
        </Field>
      </Card>
    </>
  );
}
