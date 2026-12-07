-- =============================================================================
-- Premier lab sur machine réelle (runtime « container », migration 035). Visible seulement quand
-- l'API a un orchestrateur (LAB_RUNTIME=kubernetes) : sinon il n'apparaît nulle part.
-- Image : infra/docker/lab-linux.Dockerfile (comptes appweb et stagiaire déjà créés).
-- Rejouable : le contenu du dépôt fait foi.
-- =============================================================================
INSERT INTO labs.lab_templates (id, slug, title, category, difficulty, runtime, image_ref, brief_md, objectives, hints,
                                solution_md, ttl_minutes, status)
VALUES (
  '00000000-0000-4000-8c00-000000000a01', 'linux-secret-lisible-machine-reelle',
  'Mot de passe lisible par tous (machine réelle)', 'linux', 'beginner', 'container', 'sysmaster-lab-linux',
  $md$L'application de **/srv/app** lit sa configuration dans `/srv/app/.env`, qui contient le mot de passe
de la base de données. Un audit signale que **n'importe quel compte de la machine** peut lire ce fichier.

L'application tourne sous le compte **appweb**. Corrigez les droits pour qu'elle puisse toujours lire sa
configuration, mais plus le compte ordinaire **stagiaire**, ni aucun autre.

> Machine Linux réelle, isolée et sans accès à Internet : vous y êtes root. Chaque commande s'exécute
> dans un shell neuf (le répertoire courant est conservé, pas les variables).$md$,
  ARRAY['Lire les droits d’un fichier avec ls -l et stat', 'Donner un fichier à un groupe avec chown', 'Retirer la lecture aux autres comptes avec chmod, sans couper l’application'],
  $j$[{"text":"Regardez qui possède le fichier et ce que chacun peut en faire : ls -l /srv/app/.env."},{"text":"Le dernier triplet de droits (r--) concerne « les autres » : tous les comptes. Le groupe du fichier est root : l’application n’en fait pas partie."},{"text":"Donnez le fichier au groupe appweb (chown root:appweb), puis réservez la lecture au propriétaire et au groupe (chmod 640)."}]$j$::jsonb,
  $md$**Cause** : `/srv/app/.env` est en `644` (`-rw-r--r--`) : le dernier triplet donne la lecture à tous les
comptes, y compris `stagiaire` ou un service compromis.

**Correction** : `chown root:appweb /srv/app/.env` puis `chmod 640 /srv/app/.env`. Le propriétaire (root)
garde lecture et écriture, le groupe `appweb` lit, les autres n'ont plus rien. Vérifiez avec
`runuser -u stagiaire -- cat /srv/app/.env` (refusé) et `runuser -u appweb -- cat /srv/app/.env` (accepté).

**Pourquoi pas `chmod 600`** : seul root pourrait lire, l'application ne démarrerait plus. **Et le mot de passe ?**
Il a pu être lu tant que le fichier était ouvert à tous : on le change aussi.$md$,
  30, 'published'
)
ON CONFLICT (id) DO UPDATE
  SET slug = EXCLUDED.slug, title = EXCLUDED.title, category = EXCLUDED.category, difficulty = EXCLUDED.difficulty,
      runtime = EXCLUDED.runtime, image_ref = EXCLUDED.image_ref, brief_md = EXCLUDED.brief_md, objectives = EXCLUDED.objectives,
      hints = EXCLUDED.hints, solution_md = EXCLUDED.solution_md, ttl_minutes = EXCLUDED.ttl_minutes, status = EXCLUDED.status,
      updated_at = now();

DELETE FROM labs.fault_scenarios WHERE template_id = '00000000-0000-4000-8c00-000000000a01';
INSERT INTO labs.fault_scenarios (template_id, name, position, inject_script) VALUES
  ('00000000-0000-4000-8c00-000000000a01', 'configuration lisible par tous', 1, $sh$set -e
mkdir -p /srv/app
printf 'DB_HOST=db.interne\nDB_USER=app\nDB_PASSWORD=Pr0d-7f3c9a\n' > /srv/app/.env
printf '#!/bin/sh\n# Démarre l application : lit /srv/app/.env\n' > /srv/app/start.sh
chown -R root:root /srv/app
chmod 644 /srv/app/.env
chmod 755 /srv/app/start.sh$sh$);

DELETE FROM labs.validators WHERE template_id = '00000000-0000-4000-8c00-000000000a01';
INSERT INTO labs.validators (template_id, position, description, check_script, points) VALUES
  ('00000000-0000-4000-8c00-000000000a01', 1, 'La configuration est toujours là', $sh$grep -q '^DB_PASSWORD=' /srv/app/.env$sh$, 10),
  ('00000000-0000-4000-8c00-000000000a01', 2, 'L’application (compte appweb) peut toujours la lire', $sh$runuser -u appweb -- cat /srv/app/.env >/dev/null 2>&1$sh$, 10),
  ('00000000-0000-4000-8c00-000000000a01', 3, 'Le compte stagiaire ne peut plus la lire', $sh$! runuser -u stagiaire -- cat /srv/app/.env >/dev/null 2>&1$sh$, 10),
  ('00000000-0000-4000-8c00-000000000a01', 4, 'Les autres comptes n’ont plus aucun droit sur le fichier', $sh$[ "$(stat -c %a /srv/app/.env | tail -c 2)" = "0" ]$sh$, 10);

-- Démarche de référence (migration 036) : rejouée sur une vraie machine si le lab est modifié dans le back-office.
UPDATE labs.lab_templates
   SET walkthrough = ARRAY['ls -l /srv/app/.env', 'chown root:appweb /srv/app/.env', 'chmod 640 /srv/app/.env']
 WHERE id = '00000000-0000-4000-8c00-000000000a01';
