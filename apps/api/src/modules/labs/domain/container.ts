/**
 * Labs sur machine réelle (runtime « container ») : règles indépendantes de l'orchestrateur.
 *
 * Chaque commande s'exécute dans un shell neuf du conteneur. Pour que `cd` se comporte comme dans
 * un terminal, le répertoire courant est relu avant la commande et noté après, dans un fichier de
 * la machine ; il revient à la fin de la sortie après un séparateur que l'on retire.
 */

/** Machine réelle : ce qu'il faut garder entre deux commandes (le reste vit dans le conteneur). */
export interface ContainerState {
  container: true;
  hostname: string;
  cwd: string;
}

export const CONTAINER_HOME = '/root';
const CWD_FILE = '/tmp/.sysmaster-cwd';
/** Séparateur (caractère « record separator ») entre la sortie et le répertoire courant. */
const MARK = '\u001e';
/** Une commande ne bloque pas le terminal : au-delà, elle est tuée dans la machine. */
export const COMMAND_TIMEOUT_S = 20;
/** Plus longue ligne acceptée (une commande, pas un script). */
export const MAX_COMMAND = 2000;

export function initialContainerState(labSlug: string): ContainerState {
  return { container: true, hostname: hostnameFor(labSlug), cwd: CONTAINER_HOME };
}

export function isContainerState(s: unknown): s is ContainerState {
  return !!s && typeof s === 'object' && (s as ContainerState).container === true;
}

/** Nom de machine lisible tiré du lab (63 caractères au plus, lettres, chiffres, tirets). */
export function hostnameFor(labSlug: string): string {
  return labSlug.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 63) || 'lab';
}

/** Citation POSIX d'une chaîne pour sh : tout entre apostrophes, les apostrophes échappées. */
export function shQuote(s: string): string {
  return `'${s.replace(/'/g, `'\\''`)}'`;
}

/**
 * Script lancé pour une ligne de l'apprenant : revenir au répertoire courant, exécuter la ligne
 * dans un sous-shell borné dans le temps (stderr mêlé à stdout, comme dans un terminal), puis
 * renvoyer le code de sortie et le nouveau répertoire.
 */
export function wrapCommand(line: string, timeoutS = COMMAND_TIMEOUT_S): string {
  const inner = `cd "$(cat ${CWD_FILE} 2>/dev/null || echo ${CONTAINER_HOME})" 2>/dev/null || cd ${CONTAINER_HOME} 2>/dev/null || cd /; ${line}
__rc=$?; pwd > ${CWD_FILE}; exit $__rc`;
  return `timeout -s KILL ${timeoutS} sh -c ${shQuote(inner)} 2>&1; __rc=$?; printf '${MARK}%s' "$(cat ${CWD_FILE} 2>/dev/null || echo ${CONTAINER_HOME})"; exit $__rc`;
}

/** Sépare la sortie de l'apprenant et le répertoire courant. Sans séparateur : répertoire inchangé. */
export function splitOutput(raw: string, previousCwd: string): { output: string; cwd: string } {
  const i = raw.lastIndexOf(MARK);
  if (i < 0) return { output: raw, cwd: previousCwd };
  const cwd = raw.slice(i + 1).trim();
  return { output: raw.slice(0, i), cwd: cwd.startsWith('/') ? cwd : previousCwd };
}

/**
 * Commande arrêtée après le délai : on le dit plutôt que de laisser un code muet. Selon la version de
 * coreutils, `timeout -s KILL` rend 124 (délai dépassé) ou 137 (128 + SIGKILL).
 */
export function timeoutNotice(exitCode: number, timeoutS = COMMAND_TIMEOUT_S): string | null {
  return exitCode === 124 || exitCode === 137 ? `[commande arrêtée après ${timeoutS} s : elle ne rendait pas la main (utilisez par exemple tail -n plutôt que tail -f)]` : null;
}

/** Image d'un lab : un nom logique « sysmaster-lab-… », résolu dans le registre configuré. */
export function imageFor(imageRef: string, registry: string, tag: string): string | null {
  if (!/^sysmaster-lab-[a-z0-9-]{1,40}$/.test(imageRef)) return null;
  return `${registry.replace(/\/+$/, '')}/${imageRef}:${tag}`;
}

/** Répétition d'un lab sur machine réelle avant publication (application/rehearsal.ts). */
export interface RehearsalReport {
  /** Vérifications sur la machine tout juste mise en panne : au moins une doit échouer. */
  atStart: { description: string; passed: boolean }[];
  /** Démarche de référence, commande par commande. */
  steps: { command: string; output: string; exitCode: number }[];
  /** Vérifications après la démarche : toutes doivent passer. */
  afterFix: { description: string; passed: boolean }[];
}
