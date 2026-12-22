import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { SessionFeedback } from '../src/components/session-feedback';
import { ApiClient } from '../src/lib/api';
import { ContentCache, MemoryStore } from '../src/lib/cache';

function client() {
  const calls: { url: string; init: RequestInit }[] = [];
  const http = jest.fn(async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return new Response(JSON.stringify({ sessionId: 's1', resolved: true, causeCode: 'psu_failure', recordedAt: '2026-12-22T10:00:00Z' }), {
      status: 201,
      headers: { 'Content-Type': 'application/json' },
    });
  }) as unknown as typeof fetch;
  const api = new ApiClient({ baseUrl: 'https://api.test/api/v1', cache: new ContentCache(new MemoryStore()), http, accessToken: async () => 'jeton' });
  return { api, calls };
}

const hypotheses = [
  { cause: 'overheating', label: 'Surchauffe' },
  { cause: 'psu_failure', label: 'Alimentation' },
];

describe('SessionFeedback', () => {
  it('envoie la piste qui a résolu', async () => {
    const { api, calls } = client();
    await render(<SessionFeedback api={api} signedIn sessionId="s1" hypotheses={hypotheses} />);
    await fireEvent.press(screen.getByText('Oui, c’était « Alimentation »'));
    await fireEvent.press(screen.getByText('Envoyer mon retour'));
    await waitFor(() => expect(screen.getByText('Merci, retour enregistré.')).toBeTruthy());
    expect(calls[0]!.url).toBe('https://api.test/api/v1/diagnostic/sessions/s1/feedback');
    expect(JSON.parse(String(calls[0]!.init.body))).toEqual({ resolved: true, causeCode: 'psu_failure' });
  });

  it('« pas encore résolu » n’envoie aucune piste', async () => {
    const { api, calls } = client();
    await render(<SessionFeedback api={api} signedIn sessionId="s1" hypotheses={hypotheses} />);
    await fireEvent.press(screen.getByText('Non, pas encore résolu'));
    await fireEvent.press(screen.getByText('Envoyer mon retour'));
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(JSON.parse(String(calls[0]!.init.body))).toEqual({ resolved: false, causeCode: null });
  });

  it('invite à se connecter sans compte', async () => {
    const { api } = client();
    await render(<SessionFeedback api={api} signedIn={false} sessionId="s1" hypotheses={hypotheses} />);
    expect(screen.getByText(/Connectez-vous pour dire quelle piste/)).toBeTruthy();
    expect(screen.queryByText('Envoyer mon retour')).toBeNull();
  });
});
