import { describeMasked, maskPersonalData } from '@sysmaster/contracts';

/**
 * Masquage côté navigateur du texte lu sur une capture d'écran (packages/contracts/src/pii.ts).
 * Mêmes cas que le service IA (services/ai/tests/test_pii.py) : les deux listes doivent rester alignées.
 */
describe('masquage des données personnelles', () => {
  it.each([
    ["Contactez jean.dupont@exemple.fr pour l'accès", 'jean.dupont@exemple.fr', 'email'],
    ['DATABASE_URL=postgres://app:S3cr3t!x@db:5432/app', 'S3cr3t!x', 'url_password'],
    ['password=hunter2 et le reste', 'hunter2', 'assignment'],
    ['"client_secret": "a1b2c3d4"', 'a1b2c3d4', 'assignment'],
    ['mot de passe : Azerty123', 'Azerty123', 'assignment'],
    ['Authorization: Bearer abc.def-ghi_123', 'abc.def-ghi_123', 'auth_header'],
    ['export ANTHROPIC_API_KEY=sk-ant-api03-abcdefghijklmnop', 'sk-ant-api03-abcdefghijklmnop', 'api_key'],
    ['aws_access_key_id = AKIAIOSFODNN7EXAMPLE', 'AKIAIOSFODNN7EXAMPLE', 'api_key'],
    [
      'jeton eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.dozjgNryP4J3jVmNHl0w5N_XgL0n3I9PlFUP0THsR8U',
      'eyJhbGci',
      'jwt',
    ],
    ['carte 4111 1111 1111 1111 refusée', '4111 1111 1111 1111', 'card'],
    ['IBAN FR76 3000 6000 0112 3456 7890 189', 'FR76 3000', 'iban'],
    ['appelez le 06 12 34 56 78', '06 12 34 56 78', 'phone'],
    ['-----BEGIN OPENSSH PRIVATE KEY-----\nb3BlbnNzaC1rZXktdjEAAAA\n-----END OPENSSH PRIVATE KEY-----', 'b3BlbnNzaC1rZXk', 'private_key'],
  ])('%s', (text, hidden, kind) => {
    const r = maskPersonalData(text);
    expect(r.text).not.toContain(hidden);
    expect(r.counts).toEqual({ [kind]: 1 });
  });

  it.each([
    'ssh root@srv01 puis ping 192.168.1.10',
    "journalctl -u nginx --since '2026-11-26 10:00:00'",
    'Error 0x80070005 dans C:\\Windows\\System32\\config',
    'ls -la /etc/passwd && cat /etc/shadow',
    'PID 4111111111111112 introuvable', // échoue au test de Luhn : ce n'est pas une carte
    'inode 1234567890123',
    'le champ password est vide',
  ])('laisse intact : %s', (text) => {
    expect(maskPersonalData(text)).toEqual({ text, counts: {} });
  });

  it('garde le préfixe utile et dit ce qui a été retiré', () => {
    const r = maskPersonalData('Utilisateur a@b.fr, c@d.fr ; Authorization: Bearer xyz ; password=1234');
    expect(r.text).toBe('Utilisateur [e-mail masqué], [e-mail masqué] ; Authorization: Bearer [jeton masqué] ; password=[masqué]');
    expect(describeMasked(r.counts)).toBe('1 jeton, 1 secret, 2 e-mails');
  });
});
