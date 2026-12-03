-- =============================================================================
-- Outils autorisés par profil d'agent (docs/01 §8).
-- Les colonnes tools, rag_filters et model_tier existaient depuis le schéma initial sans être lues.
-- Elles le sont désormais par le service IA, et se modifient dans le back-office comme les consignes.
--  - tools : kb.search (fiches), rag.search (documentation officielle), deduction.rank (moteur de
--    diagnostic). Ceux de la mission et du domaine s'additionnent.
--  - rag_filters : {"sources": [...]} — documentation officielle consultée en priorité par un domaine
--    (identifiants de services/ai/sources.toml). L'ancienne clé « publisher » ne correspondait à rien
--    dans l'index : elle est remplacée.
-- (Le script de migration ouvre lui-même la transaction.)
-- =============================================================================

-- Profils que le routeur choisit : on ne garde que les outils connus (les autres, hérités du schéma
-- initial — logs.analyze, quiz.generate… — n'ont jamais existé côté service), et le diagnosticien,
-- qui n'avait pas les fiches quand aucun domaine n'est détecté, les reçoit.
UPDATE ai.agent_profiles
   SET tools = ARRAY(SELECT t FROM unnest(tools) WITH ORDINALITY AS u(t, n)
                      WHERE t IN ('kb.search', 'rag.search', 'deduction.rank') ORDER BY n)
 WHERE code IN ('tutor', 'diagnostician', 'windows_expert', 'linux_expert', 'devops_expert', 'network_expert');
UPDATE ai.agent_profiles SET tools = array_prepend('kb.search', tools)
 WHERE code = 'diagnostician' AND NOT 'kb.search' = ANY(tools);

-- Documentation prioritaire de chaque domaine, à la place de l'ancienne clé « publisher ».
UPDATE ai.agent_profiles p SET rag_filters = jsonb_build_object('sources', to_jsonb(v.sources))
  FROM (VALUES
    ('windows_expert', ARRAY['microsoft-learn-windows-commands']),
    ('linux_expert',   ARRAY['ubuntu-server']),
    ('devops_expert',  ARRAY['docker', 'kubernetes'])
  ) AS v(code, sources)
 WHERE p.code = v.code AND (p.rag_filters = '{}'::jsonb OR p.rag_filters ? 'publisher');
UPDATE ai.agent_profiles SET rag_filters = '{}'::jsonb WHERE rag_filters ? 'publisher';
