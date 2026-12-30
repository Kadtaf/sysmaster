import { children, isDir, type MachineState, type SimService } from './machine';

/**
 * Unités systemd de la machine simulée : fichier livré par le paquet, puis fichiers de surcharge
 * (« drop-ins ») appliqués par ordre alphabétique, le dernier l'emportant. Comme en vrai, un fichier
 * modifié ne prend effet qu'après « systemctl daemon-reload », et une directive écrite dans la
 * mauvaise section est ignorée.
 */

const LIB = '/lib/systemd/system';
const ETC = '/etc/systemd/system';

/** Réglages de la section [Service] ; clés telles qu'écrites dans la documentation de systemd. */
export type UnitSettings = Record<string, string>;

/** Fichiers qui composent l'unité, dans l'ordre d'application. Vide si le lab ne décrit pas d'unité. */
export function unitFiles(state: MachineState, service: string): string[] {
  const main = [`${ETC}/${service}.service`, `${LIB}/${service}.service`].find((p) => state.files[p]);
  if (!main) return [];
  // Même nom des deux côtés : la version de /etc remplace celle de /lib.
  const dropins = new Map<string, string>();
  for (const base of [LIB, ETC]) {
    const dir = `${base}/${service}.service.d`;
    if (!isDir(state, dir)) continue;
    for (const n of children(state, dir)) if (n.endsWith('.conf') && state.files[`${dir}/${n}`]) dropins.set(n, `${dir}/${n}`);
  }
  return [main, ...[...dropins.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([, p]) => p)];
}

/** Réglages [Service] lus sur le disque. */
export function settingsOnDisk(state: MachineState, service: string): UnitSettings {
  const out: UnitSettings = {};
  for (const path of unitFiles(state, service)) {
    let section = '';
    for (const raw of (state.files[path].content ?? '').split('\n')) {
      const l = raw.trim();
      if (!l || l.startsWith('#') || l.startsWith(';')) continue;
      const header = /^\[(.+)\]$/.exec(l);
      if (header) {
        section = header[1];
        continue;
      }
      const eq = l.indexOf('=');
      if (section !== 'Service' || eq < 1) continue;
      const key = l.slice(0, eq).trim();
      const value = l.slice(eq + 1).trim();
      // « Clé= » vide rétablit la valeur par défaut.
      if (value) out[key] = value;
      else delete out[key];
    }
  }
  return out;
}

/** Réglages connus de systemd : ceux du dernier daemon-reload. */
export function loadedSettings(state: MachineState, service: string): UnitSettings {
  return state.services[service]?.loaded ?? settingsOnDisk(state, service);
}

export function needsReload(state: MachineState, service: string): boolean {
  const canon = (s: UnitSettings) => JSON.stringify(Object.entries(s).sort());
  return canon(loadedSettings(state, service)) !== canon(settingsOnDisk(state, service));
}

export function daemonReload(state: MachineState): MachineState {
  const services = Object.fromEntries(
    Object.entries(state.services).map(([n, s]) => [n, unitFiles(state, n).length ? { ...s, loaded: settingsOnDisk(state, n) } : s]),
  );
  return { ...state, services };
}

/** Taille façon systemd : 256M, 1G, 1536M, infinity, ou un nombre d'octets. NaN si illisible. */
export function parseSize(v: string | undefined): number {
  if (v === undefined || v === 'infinity') return Infinity;
  const m = /^(\d+(?:\.\d+)?)([KMGT]?)$/.exec(v);
  if (!m) return NaN;
  return Number(m[1]) * 1024 ** ['', 'K', 'M', 'G', 'T'].indexOf(m[2]);
}

/** Limite de descripteurs : « souple:stricte » ou une seule valeur. 1024 par défaut, comme systemd. */
export function parseNofile(v: string | undefined): number {
  if (v === undefined) return 1024;
  return parseSize(v.split(':')[0]);
}

const TRUE = ['yes', 'true', 'on', '1'];
const FALSE = ['no', 'false', 'off', '0'];
const canonical = (v: string) => (TRUE.includes(v.toLowerCase()) ? 'yes' : FALSE.includes(v.toLowerCase()) ? 'no' : v);

/** Le réglage respecte-t-il les bornes ? Une valeur illisible, ou absente quand une valeur précise est attendue, ne passe pas. */
export function settingOk(settings: UnitSettings, key: string, want: { min?: string; max?: string; oneOf?: string[] }): boolean {
  const raw = settings[key];
  if (want.oneOf) return raw !== undefined && want.oneOf.map(canonical).includes(canonical(raw));
  const value = key === 'LimitNOFILE' ? parseNofile(raw) : parseSize(raw);
  if (Number.isNaN(value)) return false;
  return (want.min === undefined || value >= parseSize(want.min)) && (want.max === undefined || value <= parseSize(want.max));
}

/** Ce que les réglages chargés empêchent : null si le programme peut tourner. */
export function resourceFailure(s: SimService, settings: UnitSettings): { result: 'oom-kill' | 'exit-code'; lines: string[] } | null {
  const mem = parseSize(settings.MemoryMax);
  if (s.needs?.memoryMb && mem < s.needs.memoryMb * 1024 ** 2) return { result: 'oom-kill', lines: [] };
  const files = parseNofile(settings.LimitNOFILE);
  if (s.needs?.openFiles && files < s.needs.openFiles) {
    return { result: 'exit-code', lines: [`accept4() failed (24: Too many open files), limit ${files}`] };
  }
  return null;
}
