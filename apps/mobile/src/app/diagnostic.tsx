import type { AnalyzeResponse, SymptomDto } from '@sysmaster/contracts';
import { useState } from 'react';
import { Pressable, Switch, Text, View } from 'react-native';
import { DiagnosticResult } from '../components/diagnostic-result';
import { ScreenshotAi } from '../components/screenshot-ai';
import { SessionFeedback } from '../components/session-feedback';
import { Body, Button, ErrorView, Field, Loading, Screen, Title } from '../components/ui';
import { useI18n } from '../i18n';
import { failureMessage } from '../lib/assistant';
import { useAuth } from '../lib/auth/auth-context';
import { useTheme } from '../lib/theme';
import { useApi } from '../lib/use-api';

/** Plateformes que le moteur connaît (mêmes exemples que sur le site, textes dans i18n). */
const PLATFORMS = [
  { value: 'windows', short: 'Windows' },
  { value: 'linux', short: 'Linux' },
  { value: 'docker', short: 'Docker' },
] as const;
type Platform = (typeof PLATFORMS)[number]['value'];

/** Diagnostic (Windows, Linux, Docker, comme sur le site). Anonyme possible ; connecté, il rejoint l'historique du compte. */
export default function Diagnostic() {
  const t = useTheme();
  const { api, status } = useAuth();
  const { t: m } = useI18n();
  const signedIn = status === 'signedIn';
  const [platform, setPlatform] = useState<Platform>('windows');
  const current = { ...PLATFORMS.find((p) => p.value === platform)!, ...m.diagnostic.platforms[platform] };
  const symptoms = useApi<SymptomDto[]>(`/diagnostic/symptoms?platform=${platform}`);
  const [description, setDescription] = useState('');
  const [evidence, setEvidence] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [useAi, setUseAi] = useState(false);
  const [result, setResult] = useState<AnalyzeResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggle = (code: string) => setSelected((s) => (s.includes(code) ? s.filter((c) => c !== code) : [...s, code]));
  const canAnalyze = Boolean(description.trim() || evidence.trim() || selected.length);

  const analyze = async (extra: string[] = []) => {
    const all = [...new Set([...selected, ...extra])];
    setSelected(all);
    setBusy(true);
    setError(null);
    try {
      setResult(await api.post<AnalyzeResponse>('/diagnostic/analyze', {
        platform,
        description: description.trim() || undefined,
        symptoms: all,
        evidence: evidence.trim() || undefined,
        useAi: useAi && signedIn,
      }, { timeoutMs: 60_000 }));
    } catch (e) {
      setError(failureMessage(e, 'diagnostic', m.errors));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <Title>{m.diagnostic.title}</Title>
      <Body muted>{m.diagnostic.intro}</Body>
      {m.diagnostic.engineTranslated ? <Body muted>{m.diagnostic.engineTranslated}</Body> : null}

      <Text style={{ color: t.text, fontSize: 16, fontWeight: '600' }}>{m.diagnostic.target}</Text>
      <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {PLATFORMS.map((p) => {
          const on = platform === p.value;
          return (
            <Pressable
              key={p.value}
              onPress={() => {
                // Symptômes et causes changent avec la plateforme : on repart de zéro.
                setPlatform(p.value);
                setSelected([]);
                setResult(null);
              }}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              accessibilityLabel={m.diagnostic.platforms[p.value].label}
              style={{ minHeight: 44, paddingHorizontal: 14, borderRadius: 8, justifyContent: 'center', borderWidth: 2, borderColor: t.primary, backgroundColor: on ? t.primary : 'transparent' }}
            >
              <Text style={{ color: on ? t.onPrimary : t.primary, fontSize: 15 }}>{m.diagnostic.platforms[p.value].label}</Text>
            </Pressable>
          );
        })}
      </View>

      <Field label={m.diagnostic.what} value={description} onChangeText={setDescription} multiline maxLength={5000} placeholder={current.example} />
      <Button title={m.diagnostic.useExample(current.exampleName)} variant="secondary" onPress={() => setDescription(current.example)} />

      <Text style={{ color: t.text, fontSize: 16, fontWeight: '600' }}>{m.diagnostic.symptoms(current.short)}</Text>
      {symptoms.loading && !symptoms.data && <Loading />}
      {symptoms.error && <ErrorView error={symptoms.error} onRetry={symptoms.reload} />}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {symptoms.data?.map((s) => {
          const on = selected.includes(s.code);
          return (
            <Pressable
              key={s.code}
              onPress={() => toggle(s.code)}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on }}
              accessibilityLabel={s.label}
              style={{ minHeight: 44, paddingHorizontal: 14, borderRadius: 999, justifyContent: 'center', borderWidth: 2, borderColor: t.primary, backgroundColor: on ? t.primary : 'transparent' }}
            >
              <Text style={{ color: on ? t.onPrimary : t.primary, fontSize: 15 }}>{s.label}</Text>
            </Pressable>
          );
        })}
      </View>

      <Field
        label={m.diagnostic.evidence}
        value={evidence}
        onChangeText={setEvidence}
        multiline
        mono
        autoCapitalize="none"
        autoCorrect={false}
        maxLength={100_000}
        placeholder={current.evidence}
        hint={m.diagnostic.evidenceHint}
      />

      <ScreenshotAi api={api} signedIn={signedIn} platform={platform} onText={(text) => setEvidence((e) => [e.trim(), text].filter(Boolean).join('\n\n'))} />

      <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
        <Switch
          value={useAi && signedIn}
          onValueChange={setUseAi}
          disabled={!signedIn}
          accessibilityLabel={m.diagnostic.useAi}
          trackColor={{ true: t.primary, false: t.border }}
        />
        <View style={{ flex: 1 }}>
          <Body>{m.diagnostic.useAi}</Body>
          <Body muted style={{ fontSize: 14 }}>{signedIn ? m.diagnostic.useAiText : m.diagnostic.useAiSignIn}</Body>
        </View>
      </View>

      <Button title={m.diagnostic.analyze} onPress={() => void analyze()} busy={busy} disabled={!canAnalyze} />
      {error && <Body accessibilityRole="alert">{error}</Body>}
      {result && <DiagnosticResult result={result} busy={busy} onConfirm={(s) => void analyze([s])} />}
      {result?.sessionId && result.hypotheses.length > 0 && (
        <SessionFeedback
          key={result.sessionId}
          api={api}
          signedIn={signedIn}
          sessionId={result.sessionId}
          hypotheses={result.hypotheses.slice(0, 3).map((h) => ({ cause: h.cause, label: h.label }))}
        />
      )}
    </Screen>
  );
}
