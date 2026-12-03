'use client';

import { maskPersonalData, type MaskedText } from '@sysmaster/contracts';

/** Rapport de l'application de bureau (apps/desktop/src-tauri/src/probe). */
export interface MachineSection {
  id: string;
  title: string;
  command: string;
  output: string;
  ok: boolean;
}

export interface MachineReport {
  platform: 'windows' | 'macos' | 'linux';
  sections: MachineSection[];
  /** Déjà masqué par l'application : nom de compte, nom de machine, adresses MAC. */
  masked: { user: number; host: number; mac: number };
}

type TauriWindow = Window & { __TAURI_INTERNALS__?: { invoke: (cmd: string, args?: Record<string, unknown>) => Promise<unknown> } };

/** Vrai dans l'application de bureau SysMaster (fenêtre Tauri), faux dans un navigateur. */
export function inDesktopApp(): boolean {
  return typeof window !== 'undefined' && typeof (window as TauriWindow).__TAURI_INTERNALS__?.invoke === 'function';
}

/**
 * Demande à l'application de lire l'état de la machine. Elle demande d'abord confirmation dans une
 * fenêtre du système ; null si la personne refuse.
 */
export async function collectMachineReport(): Promise<MachineReport | null> {
  const tauri = (window as TauriWindow).__TAURI_INTERNALS__;
  if (!tauri) throw new Error('Disponible seulement dans l’application de bureau.');
  return (await tauri.invoke('collect_report')) as MachineReport | null;
}

/** Second masquage, celui des captures : e-mails, secrets, jetons, numéros de carte… */
export function maskSections(report: MachineReport): { sections: MachineSection[]; counts: MaskedText['counts'] } {
  const counts: MaskedText['counts'] = {};
  const sections = report.sections.map((s) => {
    const m = maskPersonalData(s.output);
    for (const [k, n] of Object.entries(m.counts) as [keyof MaskedText['counts'], number][]) counts[k] = (counts[k] ?? 0) + n;
    return { ...s, output: m.text };
  });
  return { sections, counts };
}

export function reportText(platform: MachineReport['platform'], sections: MachineSection[]): string {
  const os = { windows: 'Windows', macos: 'macOS', linux: 'Linux' }[platform];
  return [
    `--- État de la machine (${os}), lu par l'application SysMaster ---`,
    ...sections.map((s) => `### ${s.title}\n$ ${s.command}\n${s.output}`),
  ].join('\n\n');
}
