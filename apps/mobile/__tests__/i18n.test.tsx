import { describeMasked, type CommandDetail } from '@sysmaster/contracts';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';
import { CommandView } from '../src/components/command-view';
import { Button } from '../src/components/ui';
import { currentLocale, deviceLocale, I18nProvider, LOCALE_KEY, useI18n, type LocaleStore } from '../src/i18n';
import { en } from '../src/i18n/en';
import { fr } from '../src/i18n/fr';
import { ApiClient, OfflineError } from '../src/lib/api';
import { failureMessage } from '../src/lib/assistant';
import { ContentCache, MemoryStore } from '../src/lib/cache';
import { levelText } from '../src/lib/placement';

const command: CommandDetail = {
  slug: 'rm', name: 'rm', platform: 'linux', summary: 'Supprime des fichiers.', difficulty: 'beginner', riskLevel: 'critical',
  shell: 'bash', history: null, internals: null, syntax: 'rm [options] fichier', why: 'Libérer de la place.', whenToUse: 'Fichier inutile.',
  context: null, bestPractices: [], commonErrors: [], risks: [{ level: 'critical', text: 'Suppression définitive.' }],
  requiresAdmin: true, maskedUntilRisksRead: true, copyAllowed: false, parameters: [], examples: [], alternatives: [], sources: [],
  contentLocale: 'fr', translation: null,
};

function memoryStore(initial: Record<string, string> = {}): LocaleStore & { map: Map<string, string> } {
  const map = new Map(Object.entries(initial));
  return { map, get: async (k) => map.get(k) ?? null, set: async (k, v) => void map.set(k, v) };
}

function LocaleSwitch() {
  const { t, setLocale } = useI18n();
  return (
    <>
      <Text>{t.account.title}</Text>
      <Button title="English" onPress={() => setLocale('en')} />
    </>
  );
}

describe('langue de l’application', () => {
  it('suit la langue du téléphone : anglais si demandé, français sinon', () => {
    expect(deviceLocale('en-US')).toBe('en');
    expect(deviceLocale('en_GB')).toBe('en');
    expect(deviceLocale('fr-CA')).toBe('fr');
    expect(deviceLocale('de-DE')).toBe('fr');
    expect(deviceLocale('')).toBe('fr');
  });

  it('affiche les écrans en anglais, contenus compris dans leur langue', async () => {
    await render(<I18nProvider initial="en"><CommandView command={command} /></I18nProvider>);
    expect(screen.getAllByText('Critical risk').length).toBeGreaterThan(0);
    expect(screen.getByText('Administrator rights')).toBeOnTheScreen();
    expect(screen.getByText('Suppression définitive.')).toBeOnTheScreen();
    expect(screen.getByText('This sheet has not been translated yet: it is shown in French.')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'I have read the risks, show the command' }));
    expect(screen.getByText('rm [options] fichier')).toBeOnTheScreen();
  });

  it('signale une fiche traduite et pas encore relue', async () => {
    const translated = { ...command, summary: 'Deletes files.', contentLocale: 'en' as const, translation: { locale: 'en' as const, reviewed: false, outdated: false } };
    await render(<I18nProvider initial="en"><CommandView command={translated} /></I18nProvider>);
    expect(screen.getByText('Translated from French, not yet reviewed by an expert.')).toBeOnTheScreen();
    await render(<I18nProvider initial="en"><CommandView command={{ ...translated, translation: { ...translated.translation, reviewed: true } }} /></I18nProvider>);
    expect(screen.queryByText('Translated from French, not yet reviewed by an expert.')).toBeNull();
  });

  it('garde le choix fait dans Compte, qui l’emporte ensuite sur la langue du téléphone', async () => {
    const store = memoryStore();
    await render(<I18nProvider store={store} initial="fr"><LocaleSwitch /></I18nProvider>);
    expect(screen.getByText('Compte')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'English' }));
    expect(screen.getByText('Account')).toBeOnTheScreen();
    expect(store.map.get(LOCALE_KEY)).toBe('en');
    expect(currentLocale()).toBe('en');

    await render(<I18nProvider store={memoryStore({ [LOCALE_KEY]: 'en' })} initial="fr"><LocaleSwitch /></I18nProvider>);
    expect(await screen.findByText('Account')).toBeOnTheScreen();
  });

  it('demande à l’API ses messages dans la langue de l’application', async () => {
    const calls: RequestInit[] = [];
    const http = jest.fn(async (_url: string, init: RequestInit) => {
      calls.push(init);
      return new Response('[]', { status: 200, headers: { 'Content-Type': 'application/json' } });
    }) as unknown as typeof fetch;
    let lang = 'fr';
    const api = new ApiClient({
      baseUrl: 'https://api.test/api/v1', cache: new ContentCache(new MemoryStore()), http, accessToken: async () => null, acceptLanguage: () => lang,
    });
    await api.get('/kb/commands');
    lang = 'en';
    await api.get('/kb/commands');
    expect(calls.map((c) => (c.headers as Record<string, string>)['Accept-Language'])).toEqual(['fr', 'en']);
  });

  it('traduit les messages construits hors des écrans', () => {
    expect(failureMessage(new OfflineError('x'), 'diagnostic', en.errors)).toBe('No connection: this feature needs the network.');
    expect(failureMessage(new OfflineError('x'), 'diagnostic')).toBe(fr.errors.needsNetwork);
    expect(levelText({ level: 'intermediate' }, en)).toBe('intermediate level reached');
    expect(levelText({ level: 'intermediate' })).toBe('niveau intermédiaire acquis');
    expect(describeMasked({ email: 2, url_password: 1 }, 'en')).toBe('2 email addresses, 1 password');
    expect(describeMasked({ email: 2, url_password: 1 })).toBe('2 e-mails, 1 mot de passe');
  });
});
