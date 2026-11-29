import type { AnalyzeResponse, AssistantAnswer, AssistantSource, AssistantStep } from '@sysmaster/contracts';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { AnswerView } from '../src/components/assistant-answer';
import { DiagnosticResult } from '../src/components/diagnostic-result';
import { ApiClient, ApiError, OfflineError, SignInRequiredError, TimeoutError } from '../src/lib/api';
import { failureMessage, sourceTarget, turnsFrom } from '../src/lib/assistant';
import { ContentCache, MemoryStore, isCacheable } from '../src/lib/cache';

jest.mock('expo-router', () => ({ useRouter: () => ({ navigate: jest.fn() }) }));
jest.mock('expo-web-browser', () => ({ openBrowserAsync: jest.fn() }));

const step = (over: Partial<AssistantStep> = {}): AssistantStep => ({
  title: 'Supprimer les journaux', why: 'Libérer le disque.', how: 'Avec rm.', command: 'rm -rf /var/log/old', shell: 'bash',
  when: 'Disque plein.', risk: 'critical', riskNote: 'suppression définitive', alternatives: [], maskedUntilRisksRead: true,
  copyAllowed: false, flaggedBy: ['rm -rf'], ...over,
});
const answer = (over: Partial<AssistantAnswer> = {}): AssistantAnswer => ({
  summary: 'Le disque est plein', explanation: 'Les journaux occupent la place.', steps: [step()],
  sources: [{ ref: 1, title: 'rm', url: '/commandes/rm', kind: 'kb_command', slug: 'rm' }], checkQuestions: ['Que fait -r ?'],
  verified: true, outOfScope: false, notes: [], ...over,
});

describe('AnswerView (règle P-2)', () => {
  it('masque une commande dangereuse jusqu’à la lecture des risques, sans la rendre copiable', async () => {
    await render(<AnswerView answer={answer()} agent="tutor" />);
    expect(screen.queryByText('rm -rf /var/log/old')).toBeNull();
    expect(screen.getByText(/suppression définitive/)).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'J’ai lu les risques, afficher la commande' }));
    const code = screen.getByText('rm -rf /var/log/old');
    expect(code.props.selectable).toBe(false);
    expect(screen.getByText('Signalée par les garde-fous : rm -rf.')).toBeOnTheScreen();
  });

  it('affiche une commande sûre directement, copiable si permis, et signale une réponse non vérifiée', async () => {
    await render(<AnswerView answer={answer({ verified: false, steps: [step({ command: 'df -h', risk: 'none', maskedUntilRisksRead: false, copyAllowed: true, flaggedBy: [] })] })} agent="diagnostician" />);
    expect(screen.getByText('df -h').props.selectable).toBe(true);
    expect(screen.getByText('Non vérifiée')).toBeOnTheScreen();
    expect(screen.getByText('Diagnostic')).toBeOnTheScreen();
    expect(screen.getByText('Aucun risque')).toBeOnTheScreen();
  });

  it('enregistre l’avis et le montre choisi', async () => {
    const onRate = jest.fn(async () => undefined);
    await render(<AnswerView answer={answer()} agent={null} onRate={onRate} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Utile' }));
    expect(onRate).toHaveBeenCalledWith(1);
    expect(screen.getByRole('button', { name: 'Utile' }).props.accessibilityState.selected).toBe(true);
  });
});

describe('DiagnosticResult', () => {
  const result: AnalyzeResponse = {
    sessionId: null, detectedSymptoms: [{ code: 'reboot', label: 'Redémarrages' }],
    extraction: { method: 'rules', note: null, quotes: [], logFindings: [], remainingToday: null },
    matchedEvidence: [], confidence: 0.62,
    hypotheses: [{ cause: 'psu', label: 'Alimentation', probability: 0.55, explanation: 'Charge élevée.', reasoning: ['Survient en jeu.'], actionPlan: [{ step: 'Tester l’alimentation', why: 'Cause fréquente.', risk: 'low' }] }],
    clarifyingQuestions: [{ symptom: 'heat', question: 'Le PC chauffe-t-il ?' }],
  };

  it('classe les causes avec leur risque écrit et relance l’analyse sur un « oui »', async () => {
    const onConfirm = jest.fn();
    await render(<DiagnosticResult result={result} busy={false} onConfirm={onConfirm} />);
    expect(screen.getByText('Confiance : 62 %')).toBeOnTheScreen();
    expect(screen.getByText('Risque faible')).toBeOnTheScreen();
    expect(screen.queryByText('• Survient en jeu.')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Pourquoi ce classement ?' }));
    expect(screen.getByText('• Survient en jeu.')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Le PC chauffe-t-il ?' }));
    expect(onConfirm).toHaveBeenCalledWith('heat');
  });
});

describe('Sources et erreurs de l’assistant', () => {
  const src = (over: Partial<AssistantSource>): AssistantSource => ({ ref: 1, title: 'x', url: '', kind: 'kb_command', slug: null, ...over });

  it('ouvre une fiche dans l’application et une doc officielle seulement en HTTPS', () => {
    expect(sourceTarget(src({ slug: 'ls' }))).toEqual({ kind: 'app', route: '/commandes/ls' });
    expect(sourceTarget(src({ slug: '../me' }))).toBeNull();
    expect(sourceTarget(src({ kind: 'official_doc', url: 'https://learn.microsoft.com/x' }))).toEqual({ kind: 'web', url: 'https://learn.microsoft.com/x' });
    expect(sourceTarget(src({ kind: 'official_doc', url: 'javascript:alert(1)' }))).toBeNull();
    expect(sourceTarget(src({ kind: 'official_doc', url: 'http://exemple.org' }))).toBeNull();
  });

  it('explique chaque échec en clair', () => {
    expect(failureMessage(new ApiError(429, 'Quota du jour atteint.'), 'assistant')).toBe('Quota du jour atteint.');
    expect(failureMessage(new TimeoutError(''), 'assistant')).toMatch(/pas répondu à temps/);
    expect(failureMessage(new OfflineError(''), 'diagnostic')).toMatch(/besoin du réseau/);
    expect(failureMessage(new SignInRequiredError(''), 'assistant')).toMatch(/Connectez-vous/);
  });

  it('une question restée sans réponse ne peut pas être évaluée', () => {
    expect(turnsFrom([{ messageId: 'm1', question: 'q', reply: null, agent: null, createdAt: '' }])[0]?.messageId).toBeNull();
  });
});

describe('Confidentialité sur le téléphone', () => {
  it('ne garde ni les conversations ni les diagnostics', async () => {
    for (const p of ['/assistant/conversations', '/assistant/conversations/abc', '/diagnostic/symptoms?platform=windows']) expect(isCacheable(p)).toBe(false);
    const store = new MemoryStore();
    const http = jest.fn(async () => new Response(JSON.stringify([{ messageId: 'm' }]), { status: 200 })) as unknown as typeof fetch;
    const api = new ApiClient({ baseUrl: 'https://api.test', cache: new ContentCache(store), http, accessToken: async () => 'j' });
    await api.get('/assistant/conversations/abc');
    await api.post('/assistant/ask', { question: 'Pourquoi ?' });
    expect(store.map.size).toBe(0);
  });

  it('PUT envoie l’avis ; un délai dépassé est distingué d’une coupure réseau', async () => {
    const calls: RequestInit[] = [];
    const http = jest.fn(async (_u: string, init: RequestInit) => {
      calls.push(init);
      if (init.method === 'POST') {
        return new Promise<Response>((_r, reject) => init.signal?.addEventListener('abort', () => reject(new Error('aborted'))));
      }
      return new Response(null, { status: 204 });
    }) as unknown as typeof fetch;
    const api = new ApiClient({ baseUrl: 'https://api.test', cache: new ContentCache(new MemoryStore()), http, accessToken: async () => 'j' });
    await expect(api.put('/assistant/messages/m/feedback', { rating: 1 })).resolves.toBeNull();
    expect(calls[0]?.body).toBe('{"rating":1}');
    await expect(api.post('/assistant/ask', {}, { timeoutMs: 10 })).rejects.toBeInstanceOf(TimeoutError);
  });
});
