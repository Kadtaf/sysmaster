-- Marketplace de démonstration (docs/03 §2.11) : un cours écrit par Nadia (mentor@, autrice), relu par
-- l'administrateur, mis en vente à 19 € et validé. Alice n'y a pas accès : la page du cours montre l'aperçu
-- et l'encadré d'achat. Sert aussi à l'audit d'accessibilité (apps/web/a11y). Rejouable.

INSERT INTO learning.courses (id, slug, title, summary, platform, difficulty, status, is_premium) VALUES
  ('00000000-0000-4000-8300-000000000901', 'scripts-bash-production', 'Scripts Bash pour la production',
   'Écrire des scripts qui échouent proprement, se relancent sans danger et laissent des traces lisibles.', 'linux', 'intermediate', 'published', false)
ON CONFLICT (id) DO NOTHING;

INSERT INTO learning.modules (id, course_id, title, position) VALUES
  ('00000000-0000-4000-8400-000000000901', '00000000-0000-4000-8300-000000000901', 'Échouer proprement', 0),
  ('00000000-0000-4000-8400-000000000902', '00000000-0000-4000-8300-000000000901', 'Relancer sans danger', 1)
ON CONFLICT (id) DO NOTHING;

INSERT INTO learning.lessons (id, module_id, slug, title, type, est_minutes, position, objectives, content_md) VALUES
  ('00000000-0000-4000-8500-000000000901', '00000000-0000-4000-8400-000000000901', 'mode-strict', 'Le mode strict : set -euo pipefail', 'reading', 10, 0,
   ARRAY['Comprendre ce que change chaque option du mode strict'],
   E'## Pourquoi\nUn script qui continue après une erreur peut faire bien plus de dégâts que l''erreur elle-même.\n\n## Comment\n```bash\nset -euo pipefail\n```\n- `-e` : arrêt à la première commande en échec ;\n- `-u` : une variable non définie est une erreur ;\n- `-o pipefail` : un tube échoue si l''une de ses commandes échoue.'),
  ('00000000-0000-4000-8500-000000000902', '00000000-0000-4000-8400-000000000901', 'nettoyer-avec-trap', 'Nettoyer avec trap', 'reading', 10, 1,
   ARRAY['Libérer fichiers temporaires et verrous même en cas d''erreur'],
   E'## Pourquoi\nUn fichier temporaire oublié remplit le disque ; un verrou oublié bloque l''exécution suivante.\n\n## Comment\n```bash\ntmp=$(mktemp)\ntrap ''rm -f "$tmp"'' EXIT\n```'),
  ('00000000-0000-4000-8500-000000000903', '00000000-0000-4000-8400-000000000902', 'idempotence', 'Des scripts idempotents', 'reading', 15, 0,
   ARRAY['Écrire un script que l''on peut relancer sans risque'],
   E'## Pourquoi\nUn script relancé après une panne ne doit ni dupliquer ni casser ce qu''il a déjà fait.\n\n## Comment\nVérifiez l''état avant d''agir : `mkdir -p`, `grep -q … || echo … >>`, `id -u nom || useradd nom`.')
ON CONFLICT (id) DO NOTHING;

-- Première version publiée, écrite par Nadia et relue par l'administrateur : c'est ce qui fait d'elle l'autrice.
INSERT INTO editorial.revisions (id, kind, course_id, is_new, content, status, author_id, reviewer_id, submitted_at, reviewed_at)
SELECT '00000000-0000-4000-8a00-000000000901', 'course', '00000000-0000-4000-8300-000000000901', true,
       jsonb_build_object('slug', 'scripts-bash-production', 'title', 'Scripts Bash pour la production',
                          'summary', 'Écrire des scripts qui échouent proprement, se relancent sans danger et laissent des traces lisibles.',
                          'platform', 'linux', 'difficulty', 'intermediate', 'isPremium', false, 'modules', '[]'::jsonb),
       'published', '00000000-0000-4000-8000-000000000004', '00000000-0000-4000-8000-000000000001', now(), now()
ON CONFLICT (id) DO NOTHING;

INSERT INTO billing.sellers (user_id, revenue_share_pct) VALUES ('00000000-0000-4000-8000-000000000004', 70)
ON CONFLICT (user_id) DO NOTHING;

INSERT INTO billing.marketplace_products (id, seller_id, course_id, price_cents, status, reviewed_by, reviewed_at, published_at) VALUES
  ('00000000-0000-4000-8b00-000000000901', '00000000-0000-4000-8000-000000000004', '00000000-0000-4000-8300-000000000901', 1900,
   'published', '00000000-0000-4000-8000-000000000001', now(), now())
ON CONFLICT (id) DO NOTHING;
