import type { ScreenshotReadingDto } from '@sysmaster/contracts';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { ScreenshotAi } from '../src/components/screenshot-ai';
import { ApiClient } from '../src/lib/api';
import { ContentCache, MemoryStore } from '../src/lib/cache';
import { prepareForVision } from '../src/lib/screenshot';

const mockResize = jest.fn();
const mockSaveAsync = jest.fn(async () => ({ uri: 'file:///cache/reduite.png', width: 1568, height: 980 }));
jest.mock('expo-image-manipulator', () => {
  const context = { resize: (size: unknown) => (mockResize(size), context), renderAsync: async () => ({ saveAsync: mockSaveAsync }) };
  return { ImageManipulator: { manipulate: jest.fn(() => context) }, SaveFormat: { PNG: 'png', JPEG: 'jpeg' } };
});
const mockLaunch = jest.fn();
jest.mock('expo-image-picker', () => ({ launchImageLibraryAsync: (...a: unknown[]) => mockLaunch(...a) }));

const reading: ScreenshotReadingDto = {
  visibleText: 'Erreur 0x80070005 : accès refusé.\nContact : [e-mail masqué]',
  description: 'Boîte de dialogue d’erreur Windows.',
  isScreenshot: true,
  masked: { email: 1 },
  remainingToday: 4,
};

function client(response: Response) {
  const calls: { url: string; init: RequestInit }[] = [];
  const http = jest.fn(async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return response;
  }) as unknown as typeof fetch;
  const api = new ApiClient({ baseUrl: 'https://api.test/api/v1', cache: new ContentCache(new MemoryStore()), http, accessToken: async () => 'jeton' });
  return { api, calls };
}

beforeEach(() => {
  mockResize.mockClear();
  mockSaveAsync.mockClear();
  mockLaunch.mockReset();
});

describe('préparation de la capture', () => {
  it('réduit le plus grand côté à 1568 px et réenregistre en PNG (sans métadonnées)', async () => {
    expect(await prepareForVision({ uri: 'file:///photo.jpg', width: 1200, height: 3000 })).toBe('file:///cache/reduite.png');
    expect(mockResize).toHaveBeenCalledWith({ height: 1568 });
    expect(mockSaveAsync).toHaveBeenCalledWith({ format: 'png' });
  });

  it('ne grossit pas une petite capture', async () => {
    await prepareForVision({ uri: 'file:///petite.png', width: 800, height: 600 });
    expect(mockResize).not.toHaveBeenCalled();
  });
});

describe('ScreenshotAi', () => {
  it('connecté : rien ne part au choix de l’image ; à la demande, envoi en multipart et lecture ajoutée au journal', async () => {
    mockLaunch.mockResolvedValue({ canceled: false, assets: [{ uri: 'file:///capture.png', width: 2400, height: 1500 }] });
    const { api, calls } = client(new Response(JSON.stringify(reading), { status: 201, headers: { 'content-type': 'application/json' } }));
    const onText = jest.fn();
    await render(<ScreenshotAi api={api} signedIn platform="windows" onText={onText} />);
    expect(screen.getByText(/Anthropic/)).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'Choisir une capture' }));
    expect(mockLaunch).toHaveBeenCalledWith(expect.objectContaining({ mediaTypes: ['images'], exif: false }));
    expect(calls).toHaveLength(0);

    await fireEvent.press(await screen.findByRole('button', { name: 'Faire lire la capture par l’IA' }));
    await waitFor(() => expect(onText).toHaveBeenCalled());
    expect(onText.mock.calls[0][0]).toBe('--- Capture lue par l’IA ---\nBoîte de dialogue d’erreur Windows.\nErreur 0x80070005 : accès refusé.\nContact : [e-mail masqué]');
    expect(calls).toHaveLength(1);
    const [call] = calls as [{ url: string; init: RequestInit }];
    expect(call.url).toBe('https://api.test/api/v1/diagnostic/screenshot');
    expect(call.init.body).toBeInstanceOf(FormData);
    expect((call.init.headers as Record<string, string>)['Content-Type']).toBeUndefined();
    expect((call.init.headers as Record<string, string>).Authorization).toBe('Bearer jeton');
    expect(screen.getByText(/Masqué : 1 e-mail\. Il vous reste 4 demande/)).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Faire lire la capture par l’IA' })).toBeNull();
  });

  it('quota atteint : le message de l’API est affiché, rien n’est ajouté', async () => {
    mockLaunch.mockResolvedValue({ canceled: false, assets: [{ uri: 'file:///capture.png', width: 800, height: 600 }] });
    const { api } = client(new Response(JSON.stringify({ message: 'Vous avez fait 30 demandes à l’IA en 24 heures.' }), { status: 429 }));
    const onText = jest.fn();
    await render(<ScreenshotAi api={api} signedIn platform="windows" onText={onText} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Choisir une capture' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'Faire lire la capture par l’IA' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/30 demandes/);
    expect(onText).not.toHaveBeenCalled();
  });

  it('déconnecté : seulement l’invitation à se connecter', async () => {
    const { api } = client(new Response('{}'));
    await render(<ScreenshotAi api={api} signedIn={false} platform="windows" onText={jest.fn()} />);
    expect(screen.getByText(/Connectez-vous/)).toBeOnTheScreen();
    expect(screen.queryByRole('button')).toBeNull();
  });
});
