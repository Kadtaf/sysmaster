import { humanSize, isDir, type MachineState, normalize } from './machine';
import type { ShellResult } from './shell';

/**
 * Stockage simulé : disques, LVM et agrandissement des systèmes de fichiers. Trois tailles
 * distinctes, comme en vrai : le disque, le volume logique, et le système de fichiers posé dessus
 * (la taille du montage). Agrandir le volume ne change rien à « df » tant que le dernier n'a pas suivi.
 */

export interface SimDisk {
  /** Chemin du périphérique : /dev/sdb. */
  device: string;
  sizeBytes: number;
  /** Ce qui est écrit dessus : « ext4 », « xfs », « LVM2_member »… Absent : disque vierge. */
  signature?: string;
  label?: string;
  /** Point de montage direct, s'il y en a un (hors LVM). */
  mount?: string;
}

export interface SimLogicalVolume {
  name: string;
  vg: string;
  sizeBytes: number;
  fs: 'ext4' | 'xfs';
  mount?: string;
}

export interface SimStorage {
  disks: SimDisk[];
  /** Volumes physiques : périphérique → groupe (« » si aucun). */
  physicalVolumes: Record<string, string>;
  logicalVolumes: SimLogicalVolume[];
}

const G = 1024 ** 3;
const EXTENT = 4 * 1024 ** 2;

const ok = (state: MachineState, output = ''): ShellResult => ({ state, output, exitCode: 0 });
const err = (state: MachineState, output: string, exitCode = 5): ShellResult => ({ state, output, exitCode });

/** Place utile d'un volume physique : un « extent » part en métadonnées. */
const usable = (bytes: number) => Math.floor(bytes / EXTENT) * EXTENT - EXTENT;

export function vgSize(s: SimStorage, vg: string): number {
  return s.disks.filter((d) => s.physicalVolumes[d.device] === vg).reduce((n, d) => n + usable(d.sizeBytes), 0);
}

export function vgFree(s: SimStorage, vg: string): number {
  return vgSize(s, vg) - s.logicalVolumes.filter((l) => l.vg === vg).reduce((n, l) => n + l.sizeBytes, 0);
}

/** « <50.00g » quand l'arrondi dépasse la valeur réelle, comme les outils LVM. */
function lvmSize(bytes: number): string {
  if (bytes === 0) return '0 ';
  const v = (bytes / G).toFixed(2);
  return `${Number(v) * G > bytes ? '<' : ''}${v}g`;
}

const vgsOf = (s: SimStorage) => [...new Set(Object.values(s.physicalVolumes).filter(Boolean))];

function findLv(s: SimStorage, arg: string): SimLogicalVolume | undefined {
  return s.logicalVolumes.find((l) => [`/dev/${l.vg}/${l.name}`, `/dev/mapper/${l.vg}-${l.name}`, `${l.vg}/${l.name}`].includes(arg));
}

function lsblk(state: MachineState, s: SimStorage, args: string[]): ShellResult {
  const fs = args.some((a) => a === '-f' || a === '--fs');
  const row = (name: string, size: number, type: string, sig: string, label: string, mount: string) =>
    fs ? `${name.padEnd(24)} ${sig.padEnd(12)} ${label.padEnd(16)} ${mount}` : `${name.padEnd(24)} ${humanSize(size).padStart(6)} ${type.padEnd(5)} ${mount}`;
  const out = [fs ? `${'NAME'.padEnd(24)} ${'FSTYPE'.padEnd(12)} ${'LABEL'.padEnd(16)} MOUNTPOINTS` : `${'NAME'.padEnd(24)}   SIZE TYPE  MOUNTPOINTS`];
  for (const d of s.disks) {
    out.push(row(d.device.slice(5), d.sizeBytes, 'disk', d.signature ?? '', d.label ?? '', d.mount ?? ''));
    const vg = s.physicalVolumes[d.device];
    if (vg) for (const l of s.logicalVolumes.filter((x) => x.vg === vg)) out.push(row(`└─${l.vg}-${l.name}`, l.sizeBytes, 'lvm', l.fs, '', l.mount ?? ''));
  }
  return ok(state, out.map((l) => l.trimEnd()).join('\n'));
}

function pvcreate(state: MachineState, s: SimStorage, args: string[]): ShellResult {
  const device = args.find((a) => !a.startsWith('-'));
  const force = args.some((a) => /^-(y|f|ff|yf|fy|ffy|yff)$/.test(a) || a === '--yes' || a === '--force');
  if (!device) return err(state, '  Please enter a physical volume path.', 3);
  const d = s.disks.find((x) => x.device === device);
  if (!d) return err(state, `  No device found for ${device}.`);
  if (d.mount) return err(state, `  Can't open ${device} exclusively.  Mounted filesystem?`);
  if (s.physicalVolumes[device]) return err(state, `  Can't initialize physical volume "${device}" of volume group "${s.physicalVolumes[device]}" without -ff`);
  if (device in s.physicalVolumes) return ok(state, `  Physical volume "${device}" successfully created.`);
  if (d.signature && !force) {
    return {
      state,
      output: `WARNING: ${d.signature} signature detected on ${device} at offset ${d.signature === 'xfs' ? 0 : 1080}. Wipe it? [y/n]: n\n  Aborted wiping of ${d.signature}.\n  1 existing signature left on the device.\n  Aborting pvcreate on ${device}.`,
      exitCode: 5,
      warning: `${device} contient déjà un système de fichiers ${d.signature}${d.label ? ` nommé « ${d.label} »` : ''} : l’initialiser effacerait ses données. Vérifiez que c’est bien le bon disque.`,
    };
  }
  const disks = s.disks.map((x) => (x.device === device ? { ...x, signature: 'LVM2_member', label: undefined } : x));
  const wiped = d.signature ? `  Wiping ${d.signature} signature on ${device}.\n` : '';
  return ok(set(state, { ...s, disks, physicalVolumes: { ...s.physicalVolumes, [device]: '' } }), `${wiped}  Physical volume "${device}" successfully created.`);
}

function vgextend(state: MachineState, s: SimStorage, args: string[]): ShellResult {
  const [vg, device] = args.filter((a) => !a.startsWith('-'));
  if (!vg || !device) return err(state, '  Usage : vgextend GROUPE /dev/PÉRIPHÉRIQUE', 3);
  if (!vgsOf(s).includes(vg)) return err(state, `  Volume group "${vg}" not found\n  Cannot process volume group ${vg}`);
  let next = state;
  let head = '';
  if (s.physicalVolumes[device]) return err(state, `  Physical volume '${device}' is already in volume group '${s.physicalVolumes[device]}'\n  Unable to add physical volume '${device}' to volume group '${vg}'`);
  if (!(device in s.physicalVolumes)) {
    // Comme en vrai, vgextend initialise le disque au passage.
    const r = pvcreate(state, s, args.filter((a) => a !== vg));
    if (r.exitCode !== 0) return r;
    next = r.state;
    head = `${r.output}\n`;
  }
  const cur = next.storage!;
  return ok(set(next, { ...cur, physicalVolumes: { ...cur.physicalVolumes, [device]: vg } }), `${head}  Volume group "${vg}" successfully extended`);
}

const UNIT: Record<string, number> = { m: 1024 ** 2, g: G, t: 1024 * G };

function lvextend(state: MachineState, s: SimStorage, args: string[]): ShellResult {
  let spec: { kind: 'L' | 'l'; value: string } | null = null;
  let resizeFs = false;
  const rest: string[] = [];
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '-r' || a === '--resizefs') resizeFs = true;
    else if (/^-r?[Ll]$/.test(a)) {
      resizeFs ||= a.includes('r');
      spec = { kind: a.slice(-1) as 'L' | 'l', value: args[++i] ?? '' };
    } else if (/^-[Ll]./.test(a)) spec = { kind: a[1] as 'L' | 'l', value: a.slice(2) };
    else if (a.startsWith('--size=')) spec = { kind: 'L', value: a.slice(7) };
    else if (a.startsWith('--extents=')) spec = { kind: 'l', value: a.slice(10) };
    else rest.push(a);
  }
  const lv = rest[0] ? findLv(s, rest[0]) : undefined;
  if (!rest[0]) return err(state, '  Please provide a logical volume path. Ex. : lvextend -L +10G /dev/GROUPE/VOLUME', 3);
  if (!lv) return err(state, `  Failed to find logical volume "${rest[0]}"`);
  const free = vgFree(s, lv.vg);
  let target = NaN;
  if (spec?.kind === 'L') {
    const m = /^(\+?)(\d+(?:\.\d+)?)([mgt])(?:i?b)?$/i.exec(spec.value);
    if (m) target = (m[1] ? lv.sizeBytes : 0) + Number(m[2]) * UNIT[m[3].toLowerCase()];
  } else if (spec) {
    const pct = /^\+(\d+)%FREE$/i.exec(spec.value);
    const ext = /^(\+?)(\d+)$/.exec(spec.value);
    if (pct && Number(pct[1]) <= 100) target = lv.sizeBytes + (free * Number(pct[1])) / 100;
    else if (ext) target = (ext[1] ? lv.sizeBytes : 0) + Number(ext[2]) * EXTENT;
  }
  if (Number.isNaN(target)) return err(state, '  Taille non comprise. Formes simulées : -L +10G, -L 60G, -l +100%FREE, -l +50%FREE', 3);
  target = Math.ceil(target / EXTENT) * EXTENT;
  if (/%/.test(spec!.value)) target = Math.min(target, lv.sizeBytes + free);
  if (target === lv.sizeBytes) return err(state, '  New size matches existing size.');
  if (target < lv.sizeBytes) return err(state, '  New size given is not larger than existing size: lvextend only grows a volume.', 3);
  const need = target - lv.sizeBytes;
  if (need > free) return err(state, `  Insufficient free space: ${need / EXTENT} extents needed, but only ${free / EXTENT} available`);
  const next = set(state, { ...s, logicalVolumes: s.logicalVolumes.map((l) => (l === lv ? { ...l, sizeBytes: target } : l)) });
  const out = `  Size of logical volume ${lv.vg}/${lv.name} changed from ${lvmSize(lv.sizeBytes)} to ${lvmSize(target)}.\n  Logical volume ${lv.vg}/${lv.name} successfully resized.`;
  if (!resizeFs) return ok(next, out);
  const g = grow(next, { ...lv, sizeBytes: target });
  return ok(g.state, `${out}\n${g.output}`);
}

/** Étend le système de fichiers à toute la taille du volume. */
function grow(state: MachineState, lv: SimLogicalVolume): ShellResult {
  const m = state.mounts.find((x) => x.target === lv.mount);
  if (!m) return err(state, 'Système de fichiers non monté : montez-le d’abord.', 1);
  const same = m.sizeBytes === lv.sizeBytes;
  const blocks = lv.sizeBytes / 4096;
  const next = { ...state, mounts: state.mounts.map((x) => (x === m ? { ...x, sizeBytes: lv.sizeBytes } : x)) };
  if (lv.fs === 'xfs') return ok(next, same ? `data size unchanged, skipping` : `data blocks changed from ${m.sizeBytes / 4096} to ${blocks}`);
  return ok(next, same
    ? `The filesystem is already ${blocks} (4k) blocks long.  Nothing to do!`
    : `Filesystem at /dev/mapper/${lv.vg}-${lv.name} is mounted on ${m.target}; on-line resizing required\nThe filesystem on /dev/mapper/${lv.vg}-${lv.name} is now ${blocks} (4k) blocks long.`);
}

function set(state: MachineState, storage: SimStorage): MachineState {
  return { ...state, storage };
}

export const STORAGE_COMMANDS = ['lsblk', 'blkid', 'pvs', 'vgs', 'lvs', 'pvcreate', 'vgextend', 'lvextend', 'resize2fs', 'xfs_growfs', 'wipefs', 'mkfs'] as const;

export function storage(state: MachineState, cmd: string, args: string[]): ShellResult {
  const s = state.storage;
  if (!s) return err(state, 'Cette machine simulée n’a pas de disques décrits dans ce lab.', 1);
  const target = args.find((a) => !a.startsWith('-'));
  switch (cmd) {
    case 'lsblk':
      return lsblk(state, s, args);
    case 'blkid': {
      const hits = s.disks.filter((d) => d.signature && (!target || d.device === target))
        .map((d) => `${d.device}: ${d.label ? `LABEL="${d.label}" ` : ''}TYPE="${d.signature}"`);
      const lvs = target ? [] : s.logicalVolumes.map((l) => `/dev/mapper/${l.vg}-${l.name}: TYPE="${l.fs}"`);
      return hits.length + lvs.length ? ok(state, [...hits, ...lvs].join('\n')) : err(state, '', 2);
    }
    case 'pvs':
      return ok(state, ['  PV         VG         Fmt  Attr PSize   PFree', ...s.disks.filter((d) => d.device in s.physicalVolumes).map((d) => {
        const vg = s.physicalVolumes[d.device];
        return `  ${d.device.padEnd(10)} ${vg.padEnd(10)} lvm2 ${vg ? 'a--' : '---'}  ${lvmSize(vg ? usable(d.sizeBytes) : d.sizeBytes).padStart(7)} ${lvmSize(pvFree(s, d)).padStart(7)}`;
      })].join('\n'));
    case 'vgs':
      return ok(state, ['  VG         #PV #LV #SN Attr   VSize   VFree', ...vgsOf(s).map((vg) =>
        `  ${vg.padEnd(10)} ${String(Object.values(s.physicalVolumes).filter((x) => x === vg).length).padStart(3)} ${String(s.logicalVolumes.filter((l) => l.vg === vg).length).padStart(3)}   0 wz--n- ${lvmSize(vgSize(s, vg)).padStart(7)} ${lvmSize(vgFree(s, vg)).padStart(7)}`)].join('\n'));
    case 'lvs':
      return ok(state, ['  LV         VG         Attr       LSize', ...s.logicalVolumes.map((l) => `  ${l.name.padEnd(10)} ${l.vg.padEnd(10)} -wi-ao---- ${lvmSize(l.sizeBytes).padStart(7)}`)].join('\n'));
    case 'pvcreate':
      return pvcreate(state, s, args);
    case 'vgextend':
      return vgextend(state, s, args);
    case 'lvextend':
      return lvextend(state, s, args);
    case 'resize2fs': {
      if (!target) return err(state, 'Usage : resize2fs /dev/GROUPE/VOLUME', 1);
      const lv = findLv(s, target);
      if (!lv) return err(state, `resize2fs: No such file or directory while opening ${target}`, 1);
      if (lv.fs !== 'ext4') return err(state, `resize2fs: Bad magic number in super-block while trying to open ${target}\nCouldn't find valid filesystem superblock.`, 1);
      return grow(state, lv);
    }
    case 'xfs_growfs': {
      if (!target) return err(state, 'Usage : xfs_growfs POINT_DE_MONTAGE', 1);
      const path = normalize(target, state.cwd);
      const lv = s.logicalVolumes.find((l) => l.mount === path) ?? findLv(s, target);
      if (!lv) return err(state, `xfs_growfs: ${target} is not a mounted XFS filesystem`, 1);
      if (lv.fs !== 'xfs') return err(state, `xfs_growfs: ${target} is not a mounted XFS filesystem`, 1);
      return grow(state, lv);
    }
    default:
      return {
        state, exitCode: 1, output: `${cmd} : refusé dans ce lab`,
        warning: `${cmd} efface ce que contient le périphérique. Rien, dans la situation décrite, ne demande de détruire des données.`,
      };
  }
}

/** Place libre d'un volume physique : les volumes logiques remplissent les disques dans l'ordre. */
function pvFree(s: SimStorage, d: SimDisk): number {
  const vg = s.physicalVolumes[d.device];
  if (!vg) return d.sizeBytes;
  let used = vgSize(s, vg) - vgFree(s, vg);
  for (const x of s.disks.filter((y) => s.physicalVolumes[y.device] === vg)) {
    const taken = Math.min(used, usable(x.sizeBytes));
    if (x.device === d.device) return usable(x.sizeBytes) - taken;
    used -= taken;
  }
  return 0;
}

/** Contrôles de cohérence d'un stockage décrit dans un lab. */
export function storageIssues(state: MachineState): string[] {
  const s = state.storage;
  if (!s) return [];
  const issues: string[] = [];
  for (const d of Object.keys(s.physicalVolumes)) if (!s.disks.some((x) => x.device === d)) issues.push(`Stockage : volume physique ${d} sans disque.`);
  for (const l of s.logicalVolumes) {
    if (l.mount && (!isDir(state, l.mount) || !state.mounts.some((m) => m.target === l.mount))) issues.push(`Stockage : le volume ${l.name} est monté sur ${l.mount}, absent de la machine.`);
  }
  for (const vg of vgsOf(s)) if (vgFree(s, vg) < 0) issues.push(`Stockage : les volumes de ${vg} dépassent la taille du groupe.`);
  return issues;
}
