-- =============================================================================
-- Certifications : conditions d’examen et labs exigés (les banques de questions sont dans le seed 012).
-- Rejouable : les mises à jour réécrivent les mêmes valeurs.
-- =============================================================================

-- Banques et labs exigés des certifications pour lesquelles des contenus existent déjà.
UPDATE assessment.certifications SET exam_platforms = ARRAY['linux']::platform.os_platform[], exam_question_count = 10, exam_time_limit_s = 1200,
       required_labs = ARRAY['linux-disque-plein-nginx', 'linux-port-80-occupe'] WHERE code = 'LINUX-ADMIN';
UPDATE assessment.certifications SET exam_platforms = ARRAY['network']::platform.os_platform[],
       required_labs = ARRAY['reseau-dns-interne', 'reseau-route-par-defaut'] WHERE code = 'NET-SPEC';
UPDATE assessment.certifications SET exam_platforms = ARRAY['docker']::platform.os_platform[],
       required_labs = ARRAY['docker-variable-renommee', 'docker-port-deja-alloue'] WHERE code = 'DOCKER-SPEC';
UPDATE assessment.certifications SET exam_platforms = ARRAY['security']::platform.os_platform[],
       required_labs = ARRAY['cyber-ssh-force-brute', 'cyber-secrets-lisibles'] WHERE code = 'CYBER-SPEC';
UPDATE assessment.certifications SET exam_platforms = ARRAY['windows']::platform.os_platform[] WHERE code IN ('WIN-TECH', 'WIN-ADMIN');
-- Certifications Expert : labs à réussir sans indice (migration 047).
UPDATE assessment.certifications SET exam_platforms = ARRAY['linux']::platform.os_platform[], labs_without_hints = true,
       required_labs = ARRAY['linux-espace-disque-fantome', 'linux-lvm-volume-sature', 'linux-systemd-durcissement-casse-service', 'linux-bastion-ssh-verrouillage'] WHERE code = 'LINUX-EXPERT';
UPDATE assessment.certifications SET exam_platforms = ARRAY['devops', 'kubernetes']::platform.os_platform[] WHERE code = 'DEVOPS-SPEC';
UPDATE assessment.certifications SET exam_platforms = ARRAY['postgresql']::platform.os_platform[] WHERE code = 'PG-SPEC';
UPDATE assessment.certifications SET exam_platforms = ARRAY['windows', 'linux', 'network']::platform.os_platform[], exam_question_count = 40,
       exam_time_limit_s = 3600, labs_without_hints = true,
       required_labs = ARRAY['sysmaster-liaison-inter-sites', 'sysmaster-serveur-compromis-preuves'] WHERE code = 'SYSMASTER-EXPERT';

-- La banque Linux de départ, insérée ici à l'origine, est désormais générée avec les autres
-- banques d'examen depuis db/content/exam-banks.mjs (seed 012, mêmes identifiants).

-- Descriptions en anglais (certificats PDF en anglais, catalogue en anglais ; migration 043).
-- Les intitulés sont déjà en anglais : title reste NULL. Non relues : reviewed = false.
INSERT INTO assessment.certification_translations (certification_code, locale, description)
SELECT v.code, 'en', v.description
  FROM (VALUES
    ('CYBER-SPEC', 'Hardening, detection and incident response.'),
    ('DEVOPS-SPEC', 'CI/CD, infrastructure as code with Terraform, Kubernetes, observability.'),
    ('DOCKER-SPEC', 'Images, networks, volumes, security and running Docker in production.'),
    ('LINUX-ADMIN', 'Linux administration: shell, systemd, storage, networking, security.'),
    ('LINUX-EXPERT', 'High availability, performance, hardening, automation.'),
    ('NET-SPEC', 'TCP/IP, DNS, DHCP, VLANs, VPNs, firewalls, packet analysis.'),
    ('PG-SPEC', 'PostgreSQL administration, backup, replication and tuning.'),
    ('SYSMASTER-EXPERT', 'Cross-platform capstone certification.'),
    ('WIN-ADMIN', 'Windows Server, Active Directory, Group Policy, Hyper-V.'),
    ('WIN-TECH', 'Windows desktop support, troubleshooting and system repair.')
  ) AS v(code, description)
  JOIN assessment.certifications c ON c.code = v.code
ON CONFLICT (certification_code, locale) DO UPDATE SET description = EXCLUDED.description
  WHERE NOT assessment.certification_translations.reviewed;
