import { createHash } from 'node:crypto';
import { children, isDir, type MachineState, normalize, parentOf } from './machine';
import type { ShellResult } from './shell';

/** Copier, déplacer, chercher des fichiers, et voir ceux que des processus gardent ouverts. */

const ok = (state: MachineState, output = ''): ShellResult => ({ state, output, exitCode: 0 });
const err = (state: MachineState, output: string, exitCode = 1): ShellResult => ({ state, output, exitCode });

export function mkdir(state: MachineState, args: string[]): ShellResult {
  const parents = args.includes('-p');
  const targets = args.filter((a) => !a.startsWith('-'));
  if (!targets.length) return err(state, 'mkdir: missing operand');
  let dirs = state.dirs;
  for (const t of targets) {
    const path = normalize(t, state.cwd);
    if (state.files[path] || dirs.includes(path) || path === '/') {
      if (parents && !state.files[path]) continue;
      return err(state, `mkdir: cannot create directory '${t}': File exists`);
    }
    const missing: string[] = [];
    for (let p = parentOf(path); p !== '/' && !dirs.includes(p); p = parentOf(p)) missing.unshift(p);
    if (missing.length && !parents) return err(state, `mkdir: cannot create directory '${t}': No such file or directory`);
    dirs = [...dirs, ...missing, path];
  }
  return ok({ ...state, dirs });
}

/** cp et mv de fichiers (cp -r ou -a pour un répertoire). `sources` sont déjà développées (motifs *). */
export function copy(state: MachineState, cmd: 'cp' | 'mv', opts: string[], sources: string[], target: string): ShellResult {
  const recursive = opts.some((o) => /^-\w*[raR]/.test(o) || o === '--archive' || o === '--recursive');
  const keepsMode = cmd === 'mv' || opts.some((o) => /^-\w*[pa]/.test(o) || o.startsWith('--preserve') || o === '--archive');
  const dest = normalize(target, state.cwd);
  const intoDir = isDir(state, dest);
  if (sources.length > 1 && !intoDir) return err(state, `${cmd}: target '${target}': ${state.files[dest] ? 'Not a directory' : 'No such file or directory'}`);
  let next = state;
  for (const src of sources) {
    const final = intoDir ? `${dest === '/' ? '' : dest}/${src.split('/').pop()}` : dest;
    if (final === src) return err(state, `${cmd}: '${src}' and '${target}' are the same file`);
    if (isDir(next, src)) {
      if (cmd === 'mv') return err(state, 'mv : seuls les fichiers se déplacent dans ce lab');
      if (!recursive) return err(state, `cp: -r not specified; omitting directory '${src}'`);
      if (final.startsWith(`${src}/`)) return err(state, `cp: cannot copy a directory, '${src}', into itself, '${final}'`);
      const move = (p: string) => final + p.slice(src.length);
      const dirs = next.dirs.filter((d) => d === src || d.startsWith(`${src}/`)).map(move);
      const files = Object.entries(next.files).filter(([p]) => p.startsWith(`${src}/`)).map(([p, f]) => [move(p), f] as const);
      next = { ...next, dirs: [...new Set([...next.dirs, ...dirs])], files: { ...next.files, ...Object.fromEntries(files) } };
      continue;
    }
    const f = next.files[src];
    if (!f) return err(state, `${cmd}: cannot stat '${src}': No such file or directory`);
    if (!isDir(next, parentOf(final))) return err(state, `${cmd}: cannot create regular file '${target}': No such file or directory`);
    // Écraser un fichier garde ses droits (cp simple) ; un nouveau fichier appartient à root.
    const old = next.files[final];
    const copied = keepsMode ? f : { ...f, owner: old?.owner, group: old?.group, mode: old?.mode ?? f.mode };
    const files = { ...next.files, [final]: copied };
    if (cmd === 'mv') delete files[src];
    next = { ...next, files };
  }
  return ok(next);
}

const SIZE_UNIT: Record<string, number> = { k: 1024, M: 1024 ** 2, G: 1024 ** 3 };

/** find CHEMIN [-type f|d] [-name MOTIF] [-size +N[kMG]] : fichiers cachés compris. */
export function find(state: MachineState, args: string[]): ShellResult {
  const start = args[0] && !args[0].startsWith('-') ? args[0] : '.';
  const tests = args.slice(start === args[0] ? 1 : 0);
  let type: string | undefined;
  let name: RegExp | undefined;
  let min: number | undefined;
  for (let i = 0; i < tests.length; i += 2) {
    const [test, value = ''] = [tests[i], tests[i + 1]];
    const size = /^\+(\d+)([kMG])$/.exec(value);
    if (test === '-type' && (value === 'f' || value === 'd')) type = value;
    else if (test === '-name' && value) name = new RegExp(`^${value.split('*').map((p) => p.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*')}$`);
    else if (test === '-size' && size) min = Number(size[1]) * SIZE_UNIT[size[2]];
    else return err(state, 'find : formes simulées : find CHEMIN [-type f|d] [-name MOTIF] [-size +100M]');
  }
  const root = normalize(start, state.cwd);
  if (!isDir(state, root) && !state.files[root]) return err(state, `find: '${start}': No such file or directory`);
  const out: string[] = [];
  const visit = (path: string) => {
    const f = state.files[path];
    const base = path.split('/').pop() ?? '';
    if ((!type || (type === 'f') === !!f) && (!name || name.test(base)) && (min === undefined || (f && f.size > min))) out.push(path);
    if (!f) for (const n of children(state, path)) visit(path === '/' ? `/${n}` : `${path}/${n}`);
  };
  visit(root);
  return ok(state, out.join('\n'));
}

export function sha256sum(state: MachineState, args: string[]): ShellResult {
  const targets = args.filter((a) => !a.startsWith('-'));
  if (!targets.length) return err(state, 'sha256sum: précisez un fichier');
  const out: string[] = [];
  for (const t of targets) {
    const f = state.files[normalize(t, state.cwd)];
    if (!f) return err(state, `sha256sum: ${t}: No such file or directory`);
    if (f.content === undefined && f.size > 0) return err(state, `sha256sum : le contenu de ${t} n’est pas simulé dans ce lab`);
    out.push(`${createHash('sha256').update(f.content ?? '').digest('hex')}  ${t}`);
  }
  return ok(state, out.join('\n'));
}

/**
 * lsof : fichiers ouverts par les services. « +L1 » ne montre que les fichiers supprimés mais encore
 * ouverts, dont la place n'est rendue qu'à la fermeture (redémarrage du service).
 */
export function lsof(state: MachineState, args: string[]): ShellResult {
  const onlyDeleted = args.includes('+L1') || args.some((a, i) => a === '+L' && args[i + 1] === '1');
  const paths = args.filter((a, i) => a.startsWith('/') && args[i - 1] !== '-c').map((a) => normalize(a, state.cwd));
  const rows: string[] = [];
  for (const s of Object.values(state.services)) {
    if (s.active !== 'active') continue;
    const open = [
      ...(onlyDeleted ? [] : (s.openFiles ?? []).filter((p) => state.files[p]).map((p) => ({ path: p, size: state.files[p].size, links: 1 }))),
      ...(s.deletedOpen ?? []).map((d) => ({ path: d.path, size: d.size, links: 0 })),
    ].filter((f) => !paths.length || paths.some((p) => f.path === p || f.path.startsWith(`${p === '/' ? '' : p}/`)));
    open.forEach((f, i) => rows.push(
      `${s.process.slice(0, 9).padEnd(10)} ${String(s.pid ?? 0).padStart(6)} ${(s.user ?? 'root').padEnd(9)} ${String(3 + i).padStart(3)}w  REG    8,2 ${String(f.size).padStart(12)} ${String(f.links).padStart(5)} ${f.path}${f.links ? '' : ' (deleted)'}`,
    ));
  }
  if (!rows.length) return err(state, '');
  return ok(state, [`${'COMMAND'.padEnd(10)}    PID ${'USER'.padEnd(9)}  FD   TYPE DEVICE     SIZE/OFF NLINK NAME`, ...rows].join('\n'));
}
