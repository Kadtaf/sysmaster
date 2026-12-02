-- Exercices de démonstration (quiz « exercices-disque-plein », db/seeds/001_demo.sql) reliés à la
-- fiche df : ils apparaissent sur /commandes/linux-df. Seed séparé, car la fiche n'existe qu'après 006.
INSERT INTO kb.command_links (command_id, target_type, target_id)
SELECT c.id, 'quiz', '00000000-0000-4000-8900-000000000002'
  FROM kb.commands c
 WHERE c.slug = 'linux-df'
   AND EXISTS (SELECT 1 FROM assessment.quizzes q WHERE q.id = '00000000-0000-4000-8900-000000000002')
ON CONFLICT DO NOTHING;
