/** @type {import('jest').Config} */
module.exports = {
  testEnvironment: 'node',
  // Les suites e2e partagent une base et une file outbox : en parallèle, le relais d'une suite
  // traite les événements d'une autre (sans ses abonnés ni ses faux services), d'où des échecs
  // aléatoires. Une suite à la fois (environ 30 s en tout).
  maxWorkers: 1,
  roots: ['<rootDir>/src', '<rootDir>/test'],
  testMatch: ['**/*.spec.ts', '**/*.e2e-spec.ts'],
  transform: { '^.+\\.ts$': ['ts-jest', { tsconfig: 'tsconfig.json' }] },
};
