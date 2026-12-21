-- Graphe de compétences initial : ce qu'il vaut mieux connaître avant (docs/03 §2.2).
-- Les prérequis des cours s'en déduisent. Ensuite, on le modifie dans le back-office
-- (/editorial/competences) : ce seed n'ajoute que des arêtes manquantes, il n'en retire jamais.
INSERT INTO skills.prerequisites (skill_id, requires_skill)
SELECT s.id, r.id
  FROM (VALUES
    ('linux.permissions', 'linux.shell'),
    ('linux.processes',   'linux.shell'),
    ('linux.systemd',     'linux.shell'),
    ('linux.systemd',     'linux.processes'),
    ('linux.journald',    'linux.systemd'),
    ('linux.network',     'linux.shell'),
    ('linux.storage',     'linux.shell'),
    ('linux.storage',     'linux.permissions'),
    ('docker.containers', 'linux.shell'),
    ('docker.containers', 'linux.processes'),
    ('windows.network',   'windows.eventlog'),
    ('windows.disk',      'windows.eventlog'),
    ('windows.ad',        'windows.network'),
    ('windows.ad',        'network.dns'),
    ('windows.gpo',       'windows.ad'),
    ('windows.shares',    'windows.ad'),
    ('windows.shares',    'windows.disk'),
    ('windows.backup',    'windows.disk'),
    ('docker.images',     'docker.containers'),
    ('docker.compose',    'docker.containers'),
    ('kubernetes.workloads', 'docker.images'),
    ('kubernetes.troubleshooting', 'kubernetes.workloads'),
    ('network.switching', 'network.addressing'),
    ('network.services',  'network.addressing'),
    ('network.firewall',  'network.addressing')
  ) AS e(skill, requires)
  JOIN skills.skills s ON s.code = e.skill
  JOIN skills.skills r ON r.code = e.requires
ON CONFLICT DO NOTHING;
