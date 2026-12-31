import { children, inGroup, isDir, type MachineState } from './machine';
import type { ShellResult } from './shell';

/**
 * Serveur SSH simulé : configuration effective et droit de se connecter. Règle d'OpenSSH, source
 * de bien des durcissements sans effet : pour chaque mot-clé, la PREMIÈRE valeur lue l'emporte. Un
 * fichier inclus en tête de sshd_config bat donc ce qui est écrit plus bas.
 */

export const SSHD_CONFIG = '/etc/ssh/sshd_config';

export type SshdSettings = Record<string, string>;

const KEYWORDS = [
  'AcceptEnv', 'AddressFamily', 'AllowGroups', 'AllowTcpForwarding', 'AllowUsers', 'AuthenticationMethods', 'AuthorizedKeysFile', 'Banner',
  'ChallengeResponseAuthentication', 'ClientAliveCountMax', 'ClientAliveInterval', 'DenyGroups', 'DenyUsers', 'HostKey', 'Include',
  'KbdInteractiveAuthentication', 'ListenAddress', 'LoginGraceTime', 'LogLevel', 'Match', 'MaxAuthTries', 'MaxSessions', 'MaxStartups',
  'PasswordAuthentication', 'PermitEmptyPasswords', 'PermitRootLogin', 'Port', 'PrintMotd', 'PubkeyAuthentication', 'StrictModes',
  'Subsystem', 'SyslogFacility', 'UseDNS', 'UsePAM', 'X11Forwarding',
];
const KNOWN = new Set(KEYWORDS.map((k) => k.toLowerCase()));

const DEFAULTS: SshdSettings = {
  port: '22', permitrootlogin: 'prohibit-password', pubkeyauthentication: 'yes', passwordauthentication: 'yes',
  kbdinteractiveauthentication: 'yes', permitemptypasswords: 'no', strictmodes: 'yes', maxauthtries: '6', x11forwarding: 'no',
};

const YES_NO = ['pubkeyauthentication', 'passwordauthentication', 'kbdinteractiveauthentication', 'permitemptypasswords', 'strictmodes', 'x11forwarding'];
const ROOT_LOGIN = ['yes', 'no', 'prohibit-password', 'without-password', 'forced-commands-only'];

/** Lit la configuration : réglages effectifs, ou première erreur de syntaxe. */
export function readSshd(state: MachineState): { settings: SshdSettings; error: string | null } {
  const found: SshdSettings = {};
  let error: string | null = null;
  const read = (path: string, depth: number) => {
    let inMatch = false;
    (state.files[path]?.content ?? '').split('\n').forEach((raw, i) => {
      const l = raw.replace(/#.*/, '').trim();
      if (!l || error) return;
      const m = /^(\S+?)(?:\s*=\s*|\s+)(.+)$/.exec(l);
      const key = (m?.[1] ?? l).toLowerCase();
      if (!KNOWN.has(key)) {
        error = `${path}: line ${i + 1}: Bad configuration option: ${m?.[1] ?? l}\n${path}: terminating, 1 bad configuration options`;
        return;
      }
      if (!m) {
        error = `${path} line ${i + 1}: Missing argument.`;
        return;
      }
      const value = m[2].trim();
      if ((YES_NO.includes(key) && !['yes', 'no'].includes(value)) || (key === 'permitrootlogin' && !ROOT_LOGIN.includes(value))) {
        error = `${path} line ${i + 1}: Bad ${YES_NO.includes(key) ? 'yes/no' : 'yes/without-password/forced-commands-only/no'} argument: ${value}`;
        return;
      }
      // Un bloc Match ne vaut que pour certaines connexions : il ne change pas les réglages généraux.
      if (key === 'match') inMatch = value.toLowerCase() !== 'all';
      else if (inMatch) return;
      else if (key === 'include') {
        if (depth < 3) for (const p of includes(state, value)) read(p, depth + 1);
      } else if (key === 'challengeresponseauthentication') found.kbdinteractiveauthentication ??= value;
      else if (['allowusers', 'allowgroups', 'denyusers', 'denygroups'].includes(key)) found[key] = found[key] ? `${found[key]} ${value}` : value;
      else found[key] ??= value;
    });
  };
  read(SSHD_CONFIG, 0);
  return { settings: { ...DEFAULTS, ...found }, error };
}

function includes(state: MachineState, pattern: string): string[] {
  const path = pattern.startsWith('/') ? pattern : `/etc/ssh/${pattern}`;
  if (!path.includes('*')) return state.files[path] ? [path] : [];
  const dir = path.slice(0, path.lastIndexOf('/'));
  const suffix = path.slice(path.indexOf('*') + 1);
  if (!isDir(state, dir)) return [];
  return children(state, dir).filter((n) => !n.startsWith('.') && n.endsWith(suffix)).map((n) => `${dir}/${n}`).filter((p) => state.files[p]);
}

/** Réglages appliqués par le service en cours : ceux de son dernier démarrage ou rechargement. */
export function runningSshd(state: MachineState): SshdSettings {
  return state.sshdLoaded ?? readSshd(state).settings;
}

const words = (v: string | undefined) => (v ?? '').split(/\s+/).filter(Boolean);

function account(state: MachineState, user: string): { uid: number; home: string; shell: string } | null {
  for (const l of (state.files['/etc/passwd']?.content ?? '').split('\n')) {
    const f = l.split(':');
    if (f[0] === user && f.length >= 7) return { uid: Number(f[2]), home: f[5], shell: f[6].trim() };
  }
  return null;
}

/** Mot de passe utilisable : compte non verrouillé dans /etc/shadow (sans fichier shadow décrit : oui). */
function hasPassword(state: MachineState, user: string): boolean {
  const shadow = state.files['/etc/shadow']?.content;
  if (shadow === undefined) return true;
  const hash = shadow.split('\n').map((l) => l.split(':')).find((f) => f[0] === user)?.[1];
  return !!hash && !hash.startsWith('!') && !hash.startsWith('*');
}

/** Clé enregistrée et acceptée : StrictModes refuse un fichier modifiable par d'autres, ou à quelqu'un d'autre. */
function hasUsableKey(state: MachineState, user: string, home: string, strict: boolean): boolean {
  const f = state.files[`${home}/.ssh/authorized_keys`];
  if (!f || !(f.content ?? '').split('\n').some((l) => /^(ssh-|ecdsa-|sk-)/.test(l.trim()))) return false;
  if (!strict) return true;
  return (parseInt(f.mode ?? '644', 8) & 0o022) === 0 && ['root', user].includes(f.owner ?? 'root');
}

/**
 * Ce compte peut-il ouvrir une session SSH avec cette méthode, d'après la configuration en service ?
 * À croiser avec loginAllowedAfterRestart : une correction non rechargée ne protège pas encore.
 */
export function loginAllowed(state: MachineState, user: string, method: 'password' | 'publickey' | 'any'): boolean {
  if (method === 'any') return loginAllowed(state, user, 'password') || loginAllowed(state, user, 'publickey');
  return loginWith(state, runningSshd(state), user, method);
}

/** La même question, posée à la configuration écrite sur le disque (celle du prochain démarrage). */
export function loginAllowedAfterRestart(state: MachineState, user: string, method: 'password' | 'publickey' | 'any'): boolean {
  if (method === 'any') return loginAllowedAfterRestart(state, user, 'password') || loginAllowedAfterRestart(state, user, 'publickey');
  const { settings, error } = readSshd(state);
  return !error && loginWith(state, settings, user, method);
}

function loginWith(state: MachineState, c: SshdSettings, user: string, method: 'password' | 'publickey'): boolean {
  const a = account(state, user);
  if (!a || /(nologin|false)$/.test(a.shell)) return false;
  const inAny = (groups: string[]) => groups.some((g) => inGroup(state, user, g));
  if (words(c.denyusers).includes(user) || inAny(words(c.denygroups))) return false;
  if (c.allowusers && !words(c.allowusers).includes(user)) return false;
  if (c.allowgroups && !inAny(words(c.allowgroups))) return false;
  // Tout compte d'UID 0 est root pour sshd, quel que soit son nom.
  if (a.uid === 0 && c.permitrootlogin !== 'yes' && !(method === 'publickey' && c.permitrootlogin !== 'no')) return false;
  if (method === 'publickey') return c.pubkeyauthentication === 'yes' && hasUsableKey(state, user, a.home, c.strictmodes === 'yes');
  // Avec PAM, « keyboard-interactive » demande aussi le mot de passe.
  return (c.passwordauthentication === 'yes' || c.kbdinteractiveauthentication === 'yes') && hasPassword(state, user);
}

export function sshd(state: MachineState, args: string[]): ShellResult {
  const { settings, error } = readSshd(state);
  if (args[0] !== '-t' && args[0] !== '-T') return { state, output: 'sshd : formes simulées : sshd -t (contrôle), sshd -T (configuration effective du disque)', exitCode: 1 };
  if (error) return { state, output: error, exitCode: 255 };
  if (args[0] === '-t') return { state, output: '', exitCode: 0 };
  const out = Object.entries(settings).sort(([a], [b]) => (a < b ? -1 : 1))
    .flatMap(([k, v]) => (['allowusers', 'allowgroups', 'denyusers', 'denygroups'].includes(k) ? words(v).map((w) => `${k} ${w}`) : [`${k} ${v === 'prohibit-password' ? 'without-password' : v}`]));
  return { state, output: out.join('\n'), exitCode: 0 };
}

// --- Comptes ----------------------------------------------------------------------------

const ok = (state: MachineState, output = ''): ShellResult => ({ state, output, exitCode: 0 });
const err = (state: MachineState, output: string, exitCode = 1): ShellResult => ({ state, output, exitCode });

function editFile(state: MachineState, path: string, edit: (lines: string[]) => string[]): MachineState {
  const f = state.files[path];
  if (!f) return state;
  const content = edit((f.content ?? '').split('\n')).join('\n');
  return { ...state, files: { ...state.files, [path]: { ...f, content, size: content.length } } };
}

export function id(state: MachineState, args: string[]): ShellResult {
  const user = args.find((a) => !a.startsWith('-')) ?? 'root';
  const a = account(state, user);
  if (!a) return err(state, `id: '${user}': no such user`);
  const groups = (state.files['/etc/group']?.content ?? '').split('\n').map((l) => l.split(':'))
    .filter((f) => f.length >= 4 && (f[0] === user || f[3].split(',').includes(user))).map((f) => `${f[2]}(${f[0]})`);
  return ok(state, `uid=${a.uid}(${user}) groups=${groups.join(',') || `${a.uid}(${user})`}`);
}

export function usermod(state: MachineState, args: string[]): ShellResult {
  const user = args[args.length - 1];
  if (args.length < 2) return err(state, 'usermod : formes simulées : usermod -aG GROUPE COMPTE, usermod -L COMPTE, usermod -U COMPTE', 2);
  if (!account(state, user)) return err(state, `usermod: user '${user}' does not exist`, 6);
  if (args[0] === '-L' || args[0] === '-U') {
    return ok(editFile(state, '/etc/shadow', (ls) => ls.map((l) => {
      const f = l.split(':');
      if (f[0] !== user) return l;
      const bare = f[1].replace(/^!+/, '');
      return [f[0], args[0] === '-L' ? `!${bare}` : bare, ...f.slice(2)].join(':');
    })));
  }
  const append = args[0] === '-aG' || (args[0] === '-a' && args[1] === '-G') || (args[0] === '-G' && args[1] === '-a');
  if (args[0] === '-G' && !append) return err(state, 'usermod : -G sans -a retirerait le compte de tous ses autres groupes ; seule la forme -aG est simulée.', 2);
  if (!append) return err(state, 'usermod : formes simulées : usermod -aG GROUPE COMPTE, usermod -L COMPTE, usermod -U COMPTE', 2);
  const wanted = args[args.length - 2].split(',');
  const existing = (state.files['/etc/group']?.content ?? '').split('\n').map((l) => l.split(':')[0]);
  const unknown = wanted.find((g) => !existing.includes(g));
  if (unknown) return err(state, `usermod: group '${unknown}' does not exist`, 6);
  return ok(editFile(state, '/etc/group', (ls) => ls.map((l) => {
    const f = l.split(':');
    if (!wanted.includes(f[0])) return l;
    const members = (f[3] ?? '').split(',').filter(Boolean);
    return members.includes(user) ? l : [f[0], f[1], f[2], [...members, user].join(',')].join(':');
  })));
}

/** userdel : retire le compte de passwd, shadow et group ; son répertoire personnel reste (pas de -r). */
export function userdel(state: MachineState, args: string[]): ShellResult {
  if (args.length !== 1 || args[0].startsWith('-')) return err(state, 'userdel : forme simulée : userdel COMPTE (le répertoire personnel est conservé)', 2);
  const user = args[0];
  if (user === 'root') return err(state, 'userdel: user root is currently used by process 1', 8);
  if (!account(state, user)) return err(state, `userdel: user '${user}' does not exist`, 6);
  let next = state;
  for (const p of ['/etc/passwd', '/etc/shadow']) next = editFile(next, p, (ls) => ls.filter((l) => l.split(':')[0] !== user));
  next = editFile(next, '/etc/group', (ls) => ls.map((l) => {
    const f = l.split(':');
    return f.length < 4 ? l : [f[0], f[1], f[2], f[3].split(',').filter((m) => m !== user).join(',')].join(':');
  }));
  return ok(next);
}
