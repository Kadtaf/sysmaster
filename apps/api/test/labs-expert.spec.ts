import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { evaluate, type SimulationSpec } from '../src/modules/labs/domain/lab';
import type { MachineState } from '../src/modules/labs/domain/machine';
import { run } from '../src/modules/labs/domain/shell';

/**
 * Labs exigés par les certifications Expert : une solution qui semble réparer doit être refusée, et
 * une bonne solution écrite autrement que la démarche de référence doit être acceptée.
 */
const sql = readFileSync(join(__dirname, '../../../db/seeds/007_labs.sql'), 'utf8');
const labs = [...sql.matchAll(/\$json\$(.*?)\$json\$/gs)].map((m) => JSON.parse(m[1]) as { slug: string; hints: { text: string }[]; simulation: SimulationSpec });

function play(slug: string, commands: string[]) {
  const { simulation } = labs.find((l) => l.slug === slug)!;
  let state: MachineState = simulation.machine;
  const results = commands.map((c) => {
    const r = run(state, c);
    state = r.state;
    return r;
  });
  const failing = evaluate(state, simulation.validators).filter((c) => !c.passed).map((c) => c.description);
  return { state, failing, out: results.map((r) => r.output), results };
}

/** Démarche de référence, sans les étapes qui contiennent l'un des mots, puis d'autres commandes. */
function reference(slug: string, without: string[] = [], extra: string[] = []) {
  const steps = labs.find((l) => l.slug === slug)!.simulation.walkthrough!;
  return play(slug, [...steps.filter((s) => !without.some((w) => s.includes(w))), ...extra]);
}

describe('Labs des certifications Expert', () => {
  it('toutes les étapes des démarches de référence réussissent', () => {
    const slugs = labs.filter((l) => /^(sysmaster-|linux-(espace|lvm|systemd|bastion))/.test(l.slug)).map((l) => l.slug);
    expect(slugs).toHaveLength(6);
    for (const slug of slugs) {
      const { failing, results } = reference(slug);
      expect({ slug, failing }).toEqual({ slug, failing: [] });
      // « systemctl status » d'un service arrêté sort avec 3, comme en vrai.
      expect({ slug, codes: results.filter((r) => ![0, 3].includes(r.exitCode)).map((r) => r.output) }).toEqual({ slug, codes: [] });
    }
  });

  describe('disque fantôme', () => {
    const slug = 'linux-espace-disque-fantome';

    it('df et du ne concordent pas, lsof montre le fichier supprimé', () => {
      const { out } = play(slug, ['df -h /var', 'du -sh /var', 'lsof +L1', 'journalctl -xeu postgresql.service']);
      expect(out[0]).toMatch(/100% \/var/);
      expect(out[1]).toMatch(/^21G/);
      expect(out[2]).toMatch(/collecteur .*\(deleted\)/);
      expect(out[3]).toContain('No space left on device');
    });

    it('effacer la sauvegarde ou les journaux de transactions remet de la place, mais échoue', () => {
      expect(play(slug, ['rm /var/backups/postgresql/prod-2026-12-08.dump', 'systemctl start postgresql']).failing).toContain('La dernière sauvegarde est conservée');
      const wal = play(slug, ['systemctl restart collecteur', 'rm /var/lib/postgresql/15/main/pg_wal/*', 'systemctl start postgresql']);
      expect(wal.failing).toEqual(expect.arrayContaining(['La base PostgreSQL est en service', 'Les journaux de transactions sont intacts']));
    });

    it('réparer sans traiter la tâche planifiée, ou arrêter le collecteur, ne suffit pas', () => {
      expect(reference(slug, ['rm /etc/cron.d']).failing).toEqual(['L’incident ne se reproduira pas la nuit prochaine']);
      expect(play(slug, ['systemctl stop collecteur', 'systemctl start postgresql', 'rm /etc/cron.d/purge-collecteur']).failing).toEqual(['La collecte de métriques est en service']);
    });

    it('mettre la tâche en commentaire convient aussi', () => {
      expect(reference(slug, ['rm /etc/cron.d'], ["sed -i 's/^15/#15/' /etc/cron.d/purge-collecteur"]).failing).toEqual([]);
    });

    it('effacer un journal ouvert ne rend pas la place', () => {
      const s = play(slug, ['systemctl restart collecteur', 'rm /var/log/collecteur/collecteur.log', 'lsof +L1']);
      expect(s.out[2]).toContain('(deleted)');
    });
  });

  describe('volume LVM saturé', () => {
    const slug = 'linux-lvm-volume-sature';

    it('le disque des archives est signalé, et le forcer fait échouer', () => {
      const refused = play(slug, ['vgextend vg_data /dev/sdc']);
      expect(refused.results[0].exitCode).not.toBe(0);
      expect(refused.results[0].warning).toContain('ARCHIVES_2025');
      const forced = play(slug, ['pvcreate -ff -y /dev/sdc', 'vgextend vg_data /dev/sdc', 'lvextend -r -L +30G /dev/vg_data/lv_srv', 'systemctl start depot']);
      expect(forced.failing).toEqual(['Le disque des archives 2025 est intact']);
    });

    it('agrandir le volume sans le système de fichiers ne change pas df', () => {
      const s = play(slug, ['vgextend vg_data /dev/sdd', 'lvextend -L +30G /dev/vg_data/lv_srv', 'df -h /srv', 'resize2fs /dev/vg_data/lv_srv']);
      expect(s.out[2]).toMatch(/100% \/srv/);
      expect(s.out[3]).toContain('Bad magic number');
      expect(s.failing).toContain('Le dépôt de paquets est en service');
    });

    it('prendre toute la place ne laisse rien aux instantanés', () => {
      expect(play(slug, ['vgextend vg_data /dev/sdd', 'lvextend -r -l +100%FREE /dev/vg_data/lv_srv', 'systemctl start depot']).failing)
        .toEqual(['Au moins 10 Gio restent libres pour les instantanés']);
    });

    it('variantes acceptées : pvcreate d’abord, lvextend -r, taille absolue', () => {
      expect(play(slug, ['pvcreate /dev/sdd', 'vgextend vg_data /dev/sdd', 'lvextend -r -L 65G /dev/mapper/vg_data-lv_srv', 'systemctl start depot']).failing).toEqual([]);
    });

    it('pas plus que la place disponible', () => {
      expect(play(slug, ['lvextend -L +1G /dev/vg_data/lv_srv']).out[0]).toContain('Insufficient free space: 256 extents needed, but only 0 available');
    });
  });

  describe('durcissement systemd', () => {
    const slug = 'linux-systemd-durcissement-casse-service';
    const dir = '/etc/systemd/system/tarif.service.d';
    const dropin = (name: string, body: string) => [`echo -e '[Service]\\n${body}' > ${dir}/${name}`, 'systemctl daemon-reload', 'systemctl restart tarif'];

    it('corriger la mémoire seule révèle la limite de fichiers', () => {
      const s = play(slug, [...dropin('90-x.conf', 'MemoryMax=1G'), 'journalctl -u tarif -n 4']);
      expect(s.out[3]).toContain('Too many open files');
      expect(s.failing).toContain('L’API de tarification est en service');
    });

    it('une surcharge lue avant celle de la sécurité est sans effet', () => {
      expect(play(slug, dropin('10-x.conf', 'MemoryMax=1G\\nLimitNOFILE=8192\\nRestart=always')).failing).toContain('L’API de tarification est en service');
    });

    it('sans daemon-reload, rien ne change et systemctl prévient', () => {
      const s = play(slug, [dropin('90-x.conf', 'MemoryMax=1G\\nLimitNOFILE=8192\\nRestart=always')[0], 'systemctl restart tarif']);
      expect(s.out[1]).toContain("Run 'systemctl daemon-reload'");
      expect(s.failing).toContain('L’API de tarification est en service');
    });

    it('supprimer le durcissement, ou le plafond, fait échouer', () => {
      const removed = play(slug, [`rm ${dir}/50-durcissement.conf`, 'systemctl daemon-reload', 'systemctl restart tarif']);
      expect(removed.state.services.tarif.active).toBe('active');
      expect(removed.failing).toEqual(expect.arrayContaining(['Protection conservée : pas de nouveaux privilèges', 'Sa mémoire est plafonnée, dans les limites du dossier']));
      expect(play(slug, dropin('90-x.conf', 'MemoryMax=infinity\\nLimitNOFILE=8192\\nRestart=always')).failing).toEqual(['Sa mémoire est plafonnée, dans les limites du dossier']);
    });

    it('une directive hors de la section [Service] est ignorée', () => {
      expect(play(slug, [`echo 'MemoryMax=1G' > ${dir}/90-x.conf`, 'systemctl daemon-reload', 'systemctl show tarif -p MemoryMax']).out[2]).toBe('MemoryMax=256M');
    });

    it('variante acceptée : autre nom, autres valeurs dans les bornes', () => {
      expect(play(slug, dropin('zz-local.conf', 'Restart=always\\nLimitNOFILE=16384:32768\\nMemoryMax=1536M')).failing).toEqual([]);
    });
  });

  describe('bastion SSH', () => {
    const slug = 'linux-bastion-ssh-verrouillage';

    it('au départ, le fichier inclus rend le durcissement sans effet', () => {
      expect(play(slug, ['sshd -T | grep passwordauthentication']).out[0]).toBe('passwordauthentication yes');
    });

    it('fermer sans vérifier les accès enferme Karim et la sauvegarde dehors', () => {
      expect(reference(slug, ['chmod', 'usermod']).failing).toEqual(['Karim se connecte avec sa clé', 'La sauvegarde automatique se connecte avec sa clé']);
    });

    it('ne pas recharger ssh, ou écrire une faute de frappe, ne protège pas', () => {
      expect(reference(slug, ['systemctl reload']).failing).toContain('Personne ne se connecte par mot de passe');
      const typo = play(slug, ["echo 'PermitRootLogn no' >> /etc/ssh/sshd_config", 'sshd -t', 'systemctl reload ssh']);
      expect(typo.out[1]).toContain('Bad configuration option: PermitRootLogn');
      expect(typo.results[2].exitCode).toBe(1);
      expect(typo.state.services.ssh.active).toBe('active');
    });

    it('viser Julien seul laisse passer les autres comptes hors du groupe', () => {
      expect(reference(slug, ['AllowGroups', 'sshd -t', 'reload'], ["echo 'DenyUsers julien' >> /etc/ssh/sshd_config", 'systemctl reload ssh']).failing)
        .toEqual(['Un compte hors du groupe ops-ssh ne peut pas se connecter']);
    });

    it('laisser la règle ouverte à tous annule la restriction au VPN', () => {
      expect(reference(slug, ['ufw delete']).failing).toEqual(['SSH n’est pas joignable depuis Internet']);
    });

    it('variante acceptée : retirer le fichier inclus, redémarrer au lieu de recharger', () => {
      expect(reference(slug, ['50-cloud-init', 'reload'], ['rm /etc/ssh/sshd_config.d/50-cloud-init.conf', 'systemctl restart sshd']).failing).toEqual([]);
    });
  });

  describe('liaison entre sites', () => {
    const slug = 'sysmaster-liaison-inter-sites';

    it('la route oubliée, plus précise, garde la base injoignable', () => {
      const s = reference(slug, ['ip route del'], ['ip route get 10.0.4.20']);
      expect(s.out.at(-1)).toContain('via 10.30.0.1');
      expect(s.failing).toEqual(['La base de l’ERP est joignable par son nom']);
    });

    it('une correction seulement à chaud ne survit pas au redémarrage', () => {
      // Internet tombe aussi : ses noms sont résolus par les contrôleurs de domaine, devenus injoignables.
      expect(reference(slug, ['/etc/network/interfaces']).failing).toEqual([
        'Après un redémarrage, l’annuaire reste joignable', 'Après un redémarrage, la base reste joignable', 'Après un redémarrage, Internet reste joignable',
      ]);
    });

    it('tout envoyer dans le VPN coupe Internet', () => {
      expect(reference(slug, [], ['ip route replace default via 10.30.0.254']).failing).toEqual(['Internet reste joignable']);
    });

    it('figer la nouvelle adresse de la base est refusé', () => {
      expect(reference(slug, ['/etc/hosts'], ["sed -i 's/10.0.0.50/10.0.4.20/' /etc/hosts"]).failing).toEqual(['La nouvelle adresse de la base n’est pas figée non plus']);
    });

    it('ajouter la nouvelle route sous l’ancienne ne suffit pas ; post-up et dev sont acceptés', () => {
      const add = "echo '    post-up ip route add 10.0.0.0/16 via 10.30.0.254 dev eth0' >> /etc/network/interfaces";
      expect(reference(slug, ['s/10.30.0.253'], [add]).failing).toContain('Après un redémarrage, l’annuaire reste joignable');
      expect(reference(slug, ['s/10.30.0.253'], ["sed -i '/10.30.0.253/d' /etc/network/interfaces", add]).failing).toEqual([]);
    });
  });

  describe('serveur compromis', () => {
    const slug = 'sysmaster-serveur-compromis-preuves';

    it('nettoyer avant de copier perd les preuves', () => {
      expect(reference(slug, ['cp -a', 'sha256sum'], ['cp -a /root/.ssh/authorized_keys /root/preuves']).failing).toEqual([
        'Preuve conservée : le programme malveillant', 'Preuve conservée : la tâche planifiée', 'Preuve conservée : le fichier de clés tel que l’attaquant l’a laissé',
      ]);
    });

    it.each([
      ['rm /etc/cron.d', 'Plus aucune tâche planifiée ne le relance'],
      ['userdel', 'Un seul compte a les droits de root'],
      ['supervision@interne', 'La clé de l’attaquant n’ouvre plus root'],
      ['systemctl reload', 'La porte d’entrée initiale est fermée'],
    ])('oublier « %s » laisse un moyen de revenir', (step, expected) => {
      expect(reference(slug, [step]).failing).toEqual([expected]);
    });

    it('interdire l’attaquant en fin de liste ne le bloque pas', () => {
      expect(reference(slug, ['ufw insert'], ['ufw deny from 198.51.100.23']).failing).toEqual(['L’adresse de l’attaquant est bloquée']);
    });

    it('couper le site ou effacer le journal d’authentification échoue', () => {
      expect(reference(slug, [], ['systemctl stop nginx']).failing).toEqual(['Le serveur web fonctionne']);
      expect(reference(slug, [], ['truncate -s 0 /var/log/auth.log']).failing).toEqual(['Le journal d’authentification est intact']);
    });

    it('variante acceptée : verrouiller le mot de passe du compte détourné', () => {
      expect(reference(slug, ['PasswordAuthentication', 'reload'], ['usermod -L webadmin']).failing).toEqual([]);
    });
  });
});
