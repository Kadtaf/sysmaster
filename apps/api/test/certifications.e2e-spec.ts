import { INestApplication } from '@nestjs/common';
import { PDFDocument, PDFName, PDFString } from 'pdf-lib';
import { Pool } from 'pg';
import request from 'supertest';
import { createTestApp, newIdentity } from './helpers/test-app';

const describeDb = process.env.DATABASE_URL ? describe : describe.skip;
const CODE = 'LINUX-ADMIN';

describeDb('Certifications : examen, certificat signé, vérification, révocation (e2e)', () => {
  let app: INestApplication;
  let tokenFor: Awaited<ReturnType<typeof createTestApp>>['tokenFor'];
  let pool: Pool;
  const users: string[] = [];
  const http = () => request(app.getHttpServer());

  /** Utilisateur provisionné ; `labs` : réussit les labs exigés. */
  async function learner(labs: boolean, roles = ['learner']) {
    const identity = newIdentity();
    const token = await tokenFor(identity, roles);
    const as = (r: request.Test) => r.auth(token, { type: 'bearer' });
    await as(http().get('/api/v1/me')).expect(200);
    const id = (await pool.query(`SELECT id FROM iam.users WHERE idp_subject = $1`, [identity.sub])).rows[0].id as string;
    users.push(id);
    if (labs) {
      await pool.query(
        `INSERT INTO labs.instances (template_id, user_id, status, score, expires_at, ended_at)
         SELECT t.id, $1, 'solved', 100, now(), now() FROM labs.lab_templates t
          JOIN assessment.certifications c ON t.slug = ANY(c.required_labs) WHERE c.code = $2`,
        [id, CODE],
      );
    }
    return { id, as };
  }

  async function correctAnswers(questionIds: string[]) {
    const { rows } = await pool.query(`SELECT id, answer FROM assessment.questions WHERE id = ANY($1::uuid[])`, [questionIds]);
    // Certaines questions anciennes stockent une réponse unique en chaîne.
    return Object.fromEntries(rows.map((r) => [r.id, Array.isArray(r.answer) ? r.answer : [r.answer]]));
  }

  beforeAll(async () => {
    ({ app, tokenFor } = await createTestApp());
    pool = new Pool({ connectionString: process.env.DATABASE_URL });
  });
  afterAll(async () => {
    await pool.query(`DELETE FROM assessment.certificates WHERE user_id = ANY($1::uuid[])`, [users]);
    await pool.query(`DELETE FROM assessment.exam_sessions WHERE user_id = ANY($1::uuid[])`, [users]);
    await pool.query(`DELETE FROM labs.instances WHERE user_id = ANY($1::uuid[])`, [users]);
    await pool?.end();
    await app?.close();
  });

  it('certification Expert : un lab réussi avec des indices ne compte pas, sans indice il compte', async () => {
    const { id, as } = await learner(false);
    const slug = 'linux-lvm-volume-sature';
    const solve = (hints: number) => pool.query(
      `INSERT INTO labs.instances (template_id, user_id, status, score, hints_used, expires_at, ended_at)
       SELECT id, $1, 'solved', 70, $3, now(), now() FROM labs.lab_templates WHERE slug = $2`, [id, slug, hints]);
    const lab = async () => {
      const { body } = await as(http().get('/api/v1/certifications/LINUX-EXPERT')).expect(200);
      expect(body.requirements.filter((r: { kind: string }) => r.kind === 'lab')).toHaveLength(4);
      return { met: body.requirements.find((r: { ref: string }) => r.ref === slug), reasons: body.me.reasons.join(' ') };
    };
    await solve(1);
    const aided = await lab();
    expect(aided.met).toMatchObject({ met: false, withoutHints: true });
    expect(aided.reasons).toContain('sans indice : « Volume saturé');
    // Sans indice, par le vrai chemin : session, démarche de référence, vérification.
    const { rows } = await pool.query(`SELECT simulation->'walkthrough' AS steps FROM labs.lab_templates WHERE slug = $1`, [slug]);
    const { body: session } = await as(http().post(`/api/v1/labs/${slug}/instances?fresh=true`)).expect(200);
    for (const command of rows[0].steps) await as(http().post(`/api/v1/lab-instances/${session.id}/commands`)).send({ command }).expect(200);
    const checked = await as(http().post(`/api/v1/lab-instances/${session.id}/check`)).expect(200);
    expect(checked.body.checks.filter((c: { passed: boolean }) => !c.passed)).toEqual([]);
    const unaided = await lab();
    expect(unaided.met).toMatchObject({ met: true });
    expect(unaided.reasons).not.toContain('Volume saturé');

    // Les autres certifications gardent leur règle : l'aide y reste permise.
    const other = await as(http().get(`/api/v1/certifications/${CODE}`)).expect(200);
    expect(other.body.requirements.find((r: { kind: string }) => r.kind === 'lab')).toMatchObject({ withoutHints: false });

    // La page du lab prévient le candidat.
    const detail = await http().get(`/api/v1/labs/${slug}`).expect(200);
    expect(detail.body.examFor).toEqual([{ code: 'LINUX-EXPERT', title: 'Linux Server Expert' }]);
    expect((await http().get('/api/v1/labs/linux-port-80-occupe').expect(200)).body.examFor).toEqual([]);
  });

  it('un visiteur voit les certifications et leurs conditions, sans situation personnelle', async () => {
    const res = await http().get('/api/v1/certifications').expect(200);
    const linux = res.body.find((c: { code: string }) => c.code === CODE);
    expect(linux).toMatchObject({ me: null, exam: { questionCount: 10, available: true } });
    expect(linux.requirements.filter((r: { kind: string }) => r.kind === 'lab')).toHaveLength(2);
    // Banques Réseau, Docker et Cyber (seed 012) : examens ouverts.
    for (const code of ['NET-SPEC', 'DOCKER-SPEC', 'CYBER-SPEC']) {
      expect(res.body.find((c: { code: string }) => c.code === code)).toMatchObject({ exam: { questionCount: 15, available: true } });
    }
    expect(res.body.find((c: { code: string }) => c.code === 'WIN-TECH')).toMatchObject({ exam: { questionCount: 15, available: true } });
    expect(res.body.find((c: { code: string }) => c.code === 'WIN-ADMIN')).toMatchObject({ exam: { questionCount: 20, available: true } });
    // Toutes les certifications ont désormais une banque suffisante.
    for (const [code, n] of [['LINUX-EXPERT', 20], ['DEVOPS-SPEC', 20], ['PG-SPEC', 20], ['SYSMASTER-EXPERT', 40]] as const) {
      expect(res.body.find((c: { code: string }) => c.code === code)).toMatchObject({ exam: { questionCount: n, available: true } });
    }
    // Niveaux affichés, déduits de la difficulté (codes et titres inchangés).
    const tiers = Object.fromEntries(res.body.map((c: { code: string; level: string; tier: string }) => [c.code, [c.level, c.tier]]));
    expect(tiers).toMatchObject({
      'WIN-TECH': ['beginner', 'foundation'], [CODE]: ['intermediate', 'professional'], 'PG-SPEC': ['advanced', 'professional'], 'LINUX-EXPERT': ['expert', 'expert'],
    });
    expect(linux).toMatchObject({ title: 'Linux Administrator', description: expect.stringContaining('Administration Linux') });
  });

  it('catalogue en anglais : description traduite, même code, même niveau', async () => {
    const res = await http().get(`/api/v1/certifications/${CODE}`).set('Accept-Language', 'en-US,en;q=0.9').expect(200);
    expect(res.body).toMatchObject({
      code: CODE, title: 'Linux Administrator', level: 'intermediate', tier: 'professional',
      description: 'Linux administration: shell, systemd, storage, networking, security.',
    });
  });

  it('Linux Administrator ne tire jamais les questions de Linux Server Expert', async () => {
    const u = await learner(true);
    const exam = await u.as(http().post(`/api/v1/certifications/${CODE}/exam`)).expect(201);
    const ids = exam.body.questions.map((q: { id: string }) => q.id);
    const { rows } = await pool.query(`SELECT DISTINCT difficulty::text AS d FROM assessment.questions WHERE id = ANY($1::uuid[])`, [ids]);
    expect(rows.map((r) => r.d).filter((d) => !['beginner', 'intermediate'].includes(d))).toEqual([]);
    // L'examen reste ouvert : on le remet pour ne pas gêner les autres tests de ce compte.
    await u.as(http().post(`/api/v1/exam-sessions/${exam.body.id}/submit`).send({ answers: {} })).expect(200);
  });

  it('Windows Technician ne tire que les niveaux du poste de travail', async () => {
    const u = await learner(false);
    const exam = await u.as(http().post('/api/v1/certifications/WIN-TECH/exam')).expect(201);
    expect(exam.body.questions).toHaveLength(15);
    const ids = exam.body.questions.map((q: { id: string }) => q.id);
    const { rows } = await pool.query(`SELECT DISTINCT difficulty::text AS d FROM assessment.questions WHERE id = ANY($1::uuid[])`, [ids]);
    expect(rows.map((r) => r.d).filter((d) => !['beginner', 'intermediate'].includes(d))).toEqual([]);
  });

  it('examen refusé tant que les labs ne sont pas réussis, avec les raisons', async () => {
    const u = await learner(false);
    const res = await u.as(http().post(`/api/v1/certifications/${CODE}/exam`)).expect(403);
    expect(res.body.reasons.join(' ')).toContain('Lab pratique à réussir');
  });

  it('réussite : certificat signé, vérifiable publiquement, révocable par un administrateur', async () => {
    const u = await learner(true);
    const exam = await u.as(http().post(`/api/v1/certifications/${CODE}/exam`)).expect(201);
    expect(exam.body.questions).toHaveLength(10);
    expect(JSON.stringify(exam.body)).not.toContain('"answer"');
    // Reprise : même tirage.
    const again = await u.as(http().post(`/api/v1/certifications/${CODE}/exam`)).expect(201);
    expect(again.body.id).toBe(exam.body.id);

    const ids = exam.body.questions.map((q: { id: string }) => q.id);
    const result = await u.as(http().post(`/api/v1/exam-sessions/${exam.body.id}/submit`).send({ answers: await correctAnswers(ids), integrity: { tabSwitches: 2 } })).expect(200);
    expect(result.body).toMatchObject({ score: 100, passed: true, late: false, nextAttemptAt: null });
    const serial = result.body.certificate.serial as string;
    expect(serial).toMatch(/^SM-\d{4}-LINADM-[2-9A-Z]{6}$/);
    await u.as(http().post(`/api/v1/exam-sessions/${exam.body.id}/submit`).send({ answers: {} })).expect(410);

    const verified = await http().get(`/api/v1/certificates/${serial.toLowerCase()}`).expect(200);
    expect(verified.body).toMatchObject({
      serial, holderName: 'Test Utilisateur', status: 'valid', signatureValid: true, certification: { code: CODE },
      signatureFormat: 'SM-CERT-v2', signatureKeyId: expect.stringMatching(/^ed25519:[0-9a-f]{16}$/),
    });
    // Contenu signé v2 : clé désignée et connue, résultats et labs validés conservés.
    const stored = (await pool.query(
      `SELECT k.key_id, k.score, k.pass_score, k.validated_labs, k.exam_session_id, k.user_id, s.key_id IS NOT NULL AS key_known
         FROM assessment.certificates k LEFT JOIN assessment.signing_keys s ON s.key_id = k.key_id WHERE k.serial = $1`,
      [serial],
    )).rows[0];
    expect(stored).toMatchObject({ key_id: verified.body.signatureKeyId, score: 100, pass_score: 70, exam_session_id: exam.body.id, user_id: u.id, key_known: true });
    expect([...stored.validated_labs].sort()).toEqual(['linux-disque-plein-nginx', 'linux-port-80-occupe']);
    // Un score modifié en base ne passe plus la vérification.
    await pool.query(`UPDATE assessment.certificates SET score = 71 WHERE serial = $1`, [serial]);
    expect((await http().get(`/api/v1/certificates/${serial}`).expect(200)).body.signatureValid).toBe(false);
    await pool.query(`UPDATE assessment.certificates SET score = 100 WHERE serial = $1`, [serial]);
    // Une session ne délivre qu'un certificat.
    await expect(pool.query(
      `INSERT INTO assessment.certificates (serial, certification_code, user_id, holder_name, exam_session_id, signature) VALUES ('SM-TEST-DOUBLE', $1, $2, 'x', $3, 'x')`,
      [CODE, u.id, exam.body.id],
    )).rejects.toThrow(/certificates_one_per_session_idx/);
    const session = await pool.query(`SELECT integrity FROM assessment.exam_sessions WHERE id = $1`, [exam.body.id]);
    expect(session.rows[0].integrity).toEqual({ tabSwitches: 2, pastes: 0 });
    const events = await pool.query(`SELECT count(*)::int AS n FROM platform.outbox_events WHERE type = 'assessment.certificate.issued.v1' AND payload->>'serial' = $1`, [serial]);
    expect(events.rows[0].n).toBe(1);

    // Un nom modifié en base ne passe plus la vérification.
    // PDF public, téléchargeable, au nom du titulaire.
    const pdf = await http().get(`/api/v1/certificates/${serial.toLowerCase()}/pdf`).buffer(true).parse((res, cb) => {
      const chunks: Buffer[] = [];
      res.on('data', (c: Buffer) => chunks.push(c));
      res.on('end', () => cb(null, Buffer.concat(chunks)));
    }).expect(200);
    expect(pdf.headers['content-type']).toBe('application/pdf');
    expect(pdf.headers['content-disposition']).toBe(`attachment; filename="certificat-${serial}.pdf"`);
    expect((pdf.body as Buffer).subarray(0, 5).toString()).toBe('%PDF-');
    const fr = await PDFDocument.load(pdf.body as Buffer);
    expect(fr.getPage(0).getSize().width).toBeCloseTo(841.89, 1);
    expect(fr.getTitle()).toBe('Certificat Linux Administrator — Test Utilisateur');
    // Même certificat en anglais, sur papier US Letter : même identifiant, aucune nouvelle certification.
    const en = await http().get(`/api/v1/certificates/${serial}/pdf?lang=en&paper=letter`).buffer(true).parse((res, cb) => {
      const chunks: Buffer[] = [];
      res.on('data', (c: Buffer) => chunks.push(c));
      res.on('end', () => cb(null, Buffer.concat(chunks)));
    }).expect(200);
    expect(en.headers['content-disposition']).toBe(`attachment; filename="certificate-${serial}-letter.pdf"`);
    const enDoc = await PDFDocument.load(en.body as Buffer);
    expect(enDoc.getPage(0).getSize()).toEqual({ width: 792, height: 612 });
    expect(enDoc.getTitle()).toBe('Certificate Linux Administrator — Test Utilisateur');
    expect(enDoc.getSubject()).toBe(`Certificate ${serial}`);
    expect((enDoc.catalog.get(PDFName.of('Lang')) as PDFString).decodeText()).toBe('en-US');
    // Sans ?lang : la langue du navigateur.
    const byHeader = await http().get(`/api/v1/certificates/${serial}/pdf`).set('Accept-Language', 'en').expect(200);
    expect(byHeader.headers['content-disposition']).toBe(`attachment; filename="certificate-${serial}.pdf"`);
    expect((await http().get(`/api/v1/certificates/${serial}/pdf?lang=de`).expect(400)).body.message).toMatch(/fr ou en/);
    expect((await http().get(`/api/v1/certificates/${serial}/pdf?paper=a3`).set('Accept-Language', 'en').expect(400)).body.message).toBe('Unknown paper size: a4 or letter.');
    expect((await http().get(`/api/v1/certificates/${serial}`).expect(200)).body.certification).toMatchObject({ level: 'intermediate', tier: 'professional' });
    await http().get('/api/v1/certificates/SM-0000-NOPE-000000/pdf').expect(404);

    await pool.query(`UPDATE assessment.certificates SET holder_name = 'Quelqu’un d’autre' WHERE serial = $1`, [serial]);
    expect((await http().get(`/api/v1/certificates/${serial}`).expect(200)).body.signatureValid).toBe(false);
    // Signature fausse : pas de PDF propre pour un certificat falsifié.
    expect((await http().get(`/api/v1/certificates/${serial}/pdf`).expect(409)).body.message).toMatch(/signature/);
    await pool.query(`UPDATE assessment.certificates SET holder_name = 'Test Utilisateur' WHERE serial = $1`, [serial]);

    const mine = await u.as(http().get(`/api/v1/certifications/${CODE}`)).expect(200);
    expect(mine.body.me).toMatchObject({ eligible: false, certificate: { serial, status: 'valid' } });
    expect((await u.as(http().get('/api/v1/certificates/mine')).expect(200)).body[0].serial).toBe(serial);

    // Vérification publique : compétences, méthode d'évaluation (sans le score), nom publié par défaut.
    const pub = (await http().get(`/api/v1/certificates/${serial}`).expect(200)).body;
    expect(pub).toMatchObject({ holderName: 'Test Utilisateur', holderNamePublic: true, evaluation: { passScore: 70, labsSigned: true } });
    expect(pub.certification.description).toMatch(/Linux/);
    expect(pub.evaluation.labs.map((l: { slug: string }) => l.slug).sort()).toEqual(['linux-disque-plein-nginx', 'linux-port-80-occupe']);
    expect(pub.evaluation.labs.every((l: { title: string }) => l.title.length > 0)).toBe(true);
    expect(JSON.stringify(pub)).not.toMatch(/"score"|userId|examSession|@/);
    const pubEn = (await http().get(`/api/v1/certificates/${serial}`).set('Accept-Language', 'en').expect(200)).body;
    expect(pubEn.certification.description).not.toBe(pub.certification.description);
    expect(pubEn.serial).toBe(serial);
    // Saisie qui n'est pas un numéro : 404, sans erreur serveur.
    for (const bad of ['SM%202026', 'SM-2026-%27%3B', 'x']) await http().get(`/api/v1/certificates/${bad}`).expect(404);

    // Le titulaire masque son nom : la page publique ne le montre plus, la signature reste vérifiée.
    const other = await learner(false);
    await other.as(http().put(`/api/v1/certificates/${serial}/visibility`).send({ holderNamePublic: false })).expect(404);
    await http().put(`/api/v1/certificates/${serial}/visibility`).send({ holderNamePublic: false }).expect(401);
    await u.as(http().put(`/api/v1/certificates/${serial}/visibility`).send({ holderNamePublic: 'non' })).expect(400);
    await u.as(http().put(`/api/v1/certificates/${serial}/visibility`).send({ holderNamePublic: false })).expect(204);
    const hidden = (await http().get(`/api/v1/certificates/${serial}`).expect(200)).body;
    expect(hidden).toMatchObject({ holderName: null, holderNamePublic: false, status: 'valid', signatureValid: true });
    expect(JSON.stringify(hidden)).not.toContain('Test Utilisateur');
    expect((await u.as(http().get('/api/v1/certificates/mine')).expect(200)).body[0]).toMatchObject({ holderName: 'Test Utilisateur', holderNamePublic: false });
    // Le PDF porte le nom : seul le titulaire connecté le télécharge.
    expect((await http().get(`/api/v1/certificates/${serial}/pdf`).expect(403)).body.message).toMatch(/titulaire/);
    await other.as(http().get(`/api/v1/certificates/${serial}/pdf`)).expect(403);
    await u.as(http().get(`/api/v1/certificates/${serial}/pdf?lang=en`)).expect(200);
    // Un tiers confirme le nom qu'on lui a donné, sans que le nom enregistré soit renvoyé.
    const confirm = (name: unknown) => http().post(`/api/v1/certificates/${serial}/confirm-holder`).send({ name });
    expect((await confirm('utilisateur TEST').expect(200)).body).toEqual({ matches: true });
    expect((await confirm('Test Utilisatrice').expect(200)).body).toEqual({ matches: false });
    await confirm('').expect(400);
    await http().post('/api/v1/certificates/SM-0000-NOPE-000000/confirm-holder').send({ name: 'Test Utilisateur' }).expect(404);
    // Changement tracé, une fois ; le remettre public rend le nom à la page.
    await u.as(http().put(`/api/v1/certificates/${serial}/visibility`).send({ holderNamePublic: false })).expect(204);
    await u.as(http().put(`/api/v1/certificates/${serial}/visibility`).send({ holderNamePublic: true })).expect(204);
    const visAudit = await pool.query(
      `SELECT actor_id, metadata FROM platform.audit_log WHERE action = 'assessment.certificate_name_visibility' AND target_id = $1 ORDER BY id`,
      [serial],
    );
    expect(visAudit.rows.map((r) => r.metadata.holderNamePublic)).toEqual([false, true]);
    expect(visAudit.rows.every((r) => r.actor_id === u.id)).toBe(true);
    expect((await http().get(`/api/v1/certificates/${serial}`).expect(200)).body.holderName).toBe('Test Utilisateur');
    await http().get(`/api/v1/certificates/${serial}/pdf`).expect(200);

    // Passeport public : désactivé par défaut, seul son titulaire l'active, l'adresse est un jeton.
    const setPassport = (enabled: unknown) => u.as(http().put('/api/v1/me/skill-passport').send({ enabled }));
    expect((await u.as(http().get('/api/v1/me/skill-passport')).expect(200)).body).toEqual({ token: null });
    await http().put('/api/v1/me/skill-passport').send({ enabled: true }).expect(401);
    await setPassport('oui').expect(400);
    const first = (await setPassport(true).expect(200)).body.token as string;
    expect(first).toMatch(/^[A-Za-z0-9_-]{22}$/);
    expect((await setPassport(true).expect(200)).body.token).toBe(first);
    const passport = (await http().get(`/api/v1/skill-passports/${first}`).expect(200)).body;
    expect(passport).toMatchObject({ holderName: 'Test Utilisateur', certificates: [{ serial, certification: { code: CODE } }] });
    expect(passport.certificates[0].labs).toHaveLength(2);
    expect(JSON.stringify(passport)).not.toMatch(/score|userId|examSession|@/i);
    expect(JSON.stringify(passport)).not.toContain(u.id);
    // Nom masqué : le certificat quitte le passeport, qui ne montre plus aucun nom.
    await u.as(http().put(`/api/v1/certificates/${serial}/visibility`).send({ holderNamePublic: false })).expect(204);
    expect((await http().get(`/api/v1/skill-passports/${first}`).expect(200)).body).toEqual({ holderName: null, certificates: [] });
    await u.as(http().put(`/api/v1/certificates/${serial}/visibility`).send({ holderNamePublic: true })).expect(204);
    // Désactivé : l'ancien lien meurt, et réactiver en crée un autre. L'export contient le lien en vigueur.
    expect((await setPassport(false).expect(200)).body).toEqual({ token: null });
    expect((await http().get(`/api/v1/skill-passports/${first}`).set('Accept-Language', 'en').expect(404)).body.message).toMatch(/no longer public/);
    const second = (await setPassport(true).expect(200)).body.token as string;
    expect(second).not.toBe(first);
    await http().get(`/api/v1/skill-passports/${first}`).expect(404);
    await http().get('/api/v1/skill-passports/x').expect(404);
    expect((await u.as(http().get('/api/v1/me/privacy/export')).expect(200)).body.data.passeportCompetences).toMatchObject([{ token: second }]);
    // Tracé, une ligne par changement réel, sans le jeton.
    const passAudit = await pool.query(`SELECT metadata FROM platform.audit_log WHERE action = 'assessment.skill_passport_visibility' AND actor_id = $1 ORDER BY id`, [u.id]);
    expect(passAudit.rows.map((r) => r.metadata)).toEqual([{ enabled: true }, { enabled: false }, { enabled: true }]);
    // Compte suspendu : la page n'est plus servie.
    await pool.query(`UPDATE iam.users SET status = 'suspended' WHERE id = $1`, [u.id]);
    await http().get(`/api/v1/skill-passports/${second}`).expect(404);
    await pool.query(`UPDATE iam.users SET status = 'active' WHERE id = $1`, [u.id]);

    await u.as(http().post(`/api/v1/certificates/${serial}/revoke`).send({ reason: 'Fraude constatée' })).expect(403);
    const admin = await learner(false, ['admin']);
    await admin.as(http().post(`/api/v1/certificates/${serial}/revoke`).send({ reason: 'Fraude constatée à l’examen' })).expect(200);
    const revoked = await http().get(`/api/v1/certificates/${serial}`).expect(200);
    expect(revoked.body).toMatchObject({ status: 'revoked', revokeReason: 'Fraude constatée à l’examen' });
    expect((await http().get(`/api/v1/certificates/${serial}/pdf`).expect(409)).body.message).toMatch(/révoqué/);
    expect((await http().get(`/api/v1/skill-passports/${second}`).expect(200)).body.certificates).toEqual([]);
    // Révocation tracée : qui, quoi, pourquoi.
    const audit = await pool.query(
      `SELECT actor_id, metadata FROM platform.audit_log WHERE action = 'assessment.certificate_revoked' AND target_id = $1`,
      [serial],
    );
    expect(audit.rows).toHaveLength(1);
    expect(audit.rows[0]).toMatchObject({ actor_id: admin.id, metadata: { reason: 'Fraude constatée à l’examen', certificationCode: CODE } });
    expect((await http().get('/api/v1/certificates/public-key').expect(200)).text).toContain('BEGIN PUBLIC KEY');
    const keys = (await http().get('/api/v1/certificates/public-keys').expect(200)).body;
    expect(keys).toEqual(expect.arrayContaining([expect.objectContaining({ keyId: verified.body.signatureKeyId, active: true, algorithm: 'ed25519' })]));
  }, 30_000); // plusieurs PDF rendus : plus que les 5 s par défaut quand toute la suite tourne en parallèle

  it('ancien certificat (format v1, sans clé désignée) : toujours vérifiable, et falsifiable nulle part', async () => {
    const u = await learner(false);
    const issuedAt = new Date('2026-01-15T09:30:00.000Z');
    const serial = `SM-2026-LINADM-V1${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
    // Signé comme avant la migration 042 : clé de développement, contenu v1.
    const { canonical } = await import('../src/modules/assessment/domain/certification');
    const { Ed25519Signer, InMemorySigningKeyStore } = await import('../src/modules/assessment/infrastructure/ed25519-signer');
    const signature = new Ed25519Signer(new InMemorySigningKeyStore()).sign(canonical({ serial, code: CODE, holderName: 'Ancien Titulaire', issuedAt, expiresAt: null }));
    await pool.query(
      `INSERT INTO assessment.certificates (serial, certification_code, user_id, holder_name, issued_at, expires_at, signature) VALUES ($1, $2, $3, 'Ancien Titulaire', $4, NULL, $5)`,
      [serial, CODE, u.id, issuedAt, signature],
    );
    const res = await http().get(`/api/v1/certificates/${serial}`).expect(200);
    expect(res.body).toMatchObject({ status: 'valid', signatureValid: true, signatureFormat: 'SM-CERT-v1', holderNamePublic: true });
    // Ancien certificat : seuil non signé, labs = ceux qu'exige aujourd'hui la certification.
    expect(res.body.evaluation).toMatchObject({ passScore: null, labsSigned: false });
    expect(res.body.evaluation.labs).toHaveLength(2);
    await pool.query(`UPDATE assessment.certificates SET holder_name = 'Autre Nom' WHERE serial = $1`, [serial]);
    expect((await http().get(`/api/v1/certificates/${serial}`).expect(200)).body.signatureValid).toBe(false);
  });

  it('confirmation du nom : débit limité (on ne devine pas un nom par essais)', async () => {
    const u = await learner(false);
    const serial = 'SM-2026-LIMIT-' + Math.random().toString(36).slice(2, 8).toUpperCase();
    await pool.query(
      `INSERT INTO assessment.certificates (serial, certification_code, user_id, holder_name, signature) VALUES ($1, $2, $3, 'Nom Secret', 'x')`,
      [serial, CODE, u.id],
    );
    for (let i = 0; i < 10; i++) await u.as(http().post(`/api/v1/certificates/${serial}/confirm-holder`).send({ name: `Essai ${i}` })).expect(200);
    await u.as(http().post(`/api/v1/certificates/${serial}/confirm-holder`).send({ name: 'Nom Secret' })).expect(429);
  });

  it('échec : pas de certificat, et un délai avant de repasser', async () => {
    const u = await learner(true);
    const exam = await u.as(http().post(`/api/v1/certifications/${CODE}/exam`)).expect(201);
    const result = await u.as(http().post(`/api/v1/exam-sessions/${exam.body.id}/submit`).send({ answers: {} })).expect(200);
    expect(result.body).toMatchObject({ score: 0, passed: false, certificate: null });
    expect(result.body.nextAttemptAt).toBeTruthy();
    const retry = await u.as(http().post(`/api/v1/certifications/${CODE}/exam`)).expect(403);
    expect(retry.body.reasons.join(' ')).toContain('nouvelle tentative');
  });

  it('remise après l’échéance : réponses ignorées', async () => {
    const u = await learner(true);
    const exam = await u.as(http().post(`/api/v1/certifications/${CODE}/exam`)).expect(201);
    await pool.query(`UPDATE assessment.exam_sessions SET deadline_at = now() - interval '5 minutes' WHERE id = $1`, [exam.body.id]);
    const ids = exam.body.questions.map((q: { id: string }) => q.id);
    const result = await u.as(http().post(`/api/v1/exam-sessions/${exam.body.id}/submit`).send({ answers: await correctAnswers(ids) })).expect(200);
    expect(result.body).toMatchObject({ late: true, passed: false, score: 0 });
  });

  it('l’examen d’un autre est introuvable', async () => {
    const a = await learner(true);
    const b = await learner(false);
    const exam = await a.as(http().post(`/api/v1/certifications/${CODE}/exam`)).expect(201);
    await b.as(http().post(`/api/v1/exam-sessions/${exam.body.id}/submit`).send({ answers: {} })).expect(404);
  });
});
