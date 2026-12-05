import { execFileSync } from 'node:child_process';
import { hostnameFor, imageFor, initialContainerState, shQuote, splitOutput, timeoutNotice, wrapCommand } from './container';

/** Exécute le script enveloppé avec le vrai sh : c'est ce que fera la machine. */
function sh(script: string): { output: string; exitCode: number } {
  try {
    return { output: execFileSync('sh', ['-c', script], { encoding: 'utf8' }), exitCode: 0 };
  } catch (e) {
    const err = e as { stdout: string; status: number };
    return { output: err.stdout, exitCode: err.status };
  }
}

describe('labs sur machine réelle : commandes', () => {
  beforeEach(() => sh('rm -f /tmp/.sysmaster-cwd'));

  it('garde le répertoire courant d’une commande à l’autre, et mêle stderr à la sortie', () => {
    let cwd = '/root';
    let r = splitOutput(sh(wrapCommand('cd /tmp && echo ici')).output, cwd);
    expect(r).toEqual({ output: 'ici\n', cwd: '/tmp' });
    cwd = r.cwd;
    r = splitOutput(sh(wrapCommand('pwd; ls /inexistant')).output, cwd);
    expect(r.output).toMatch(/^\/tmp\n.*inexistant/s);
    expect(r.cwd).toBe('/tmp');
  });

  it('rend le code de sortie de la commande ; une commande trop longue est tuée et signalée', () => {
    expect(sh(wrapCommand('exit 3')).exitCode).toBe(3);
    const slow = sh(wrapCommand('sleep 5', 1));
    expect([124, 137]).toContain(slow.exitCode);
    expect(timeoutNotice(slow.exitCode, 1)).toMatch(/arrêtée après 1 s/);
    expect(timeoutNotice(0)).toBeNull();
  });

  it('cite les apostrophes ; la ligne de l’apprenant ne sort pas de son sous-shell', () => {
    expect(shQuote(`a'b`)).toBe(`'a'\\''b'`);
    expect(splitOutput(sh(wrapCommand(`echo 'l''apostrophe'`)).output, '/root').output).toBe('lapostrophe\n');
  });

  it('machine où le répertoire de départ est inaccessible : aucun bruit dans la sortie', () => {
    // Même enveloppe, répertoire de départ remplacé par un dossier interdit (cas d'un compte non root).
    const blocked = wrapCommand('echo ok').replaceAll('/root', '/inexistant-sysmaster');
    expect(splitOutput(sh(blocked).output, '/').output).toBe('ok\n');
  });

  it('sans séparateur (sortie coupée), le répertoire ne change pas', () => {
    expect(splitOutput('texte', '/srv')).toEqual({ output: 'texte', cwd: '/srv' });
  });

  it('noms de machine et images : seulement celles de la plateforme', () => {
    expect(hostnameFor('Linux_Secret lisible')).toBe('linux-secret-lisible');
    expect(initialContainerState('lab-x')).toEqual({ container: true, hostname: 'lab-x', cwd: '/root' });
    expect(imageFor('sysmaster-lab-linux', 'ghcr.io/kadtaf/', 'sha-1')).toBe('ghcr.io/kadtaf/sysmaster-lab-linux:sha-1');
    expect(imageFor('docker.io/attaquant/miner', 'ghcr.io/kadtaf', 'sha-1')).toBeNull();
    expect(imageFor('sysmaster-lab-linux:latest', 'ghcr.io/kadtaf', 'sha-1')).toBeNull();
  });
});
