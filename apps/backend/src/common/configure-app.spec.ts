import { validateProductionEnvironment } from './configure-app';
const valid = { NODE_ENV: 'production', CORS_ORIGINS: 'https://exam.example.edu.vn', JWT_SECRET: 'a8c4e2'.repeat(12), JWT_EXPIRES_IN: '1h' };
describe('production release configuration', () => {
  it('accepts separate strong credentials and exact HTTPS origins', () => {
    expect(() => validateProductionEnvironment(valid)).not.toThrow();
  });
  it.each(['*','http://exam.example.edu.vn','https://exam.example.edu.vn/path','https://exam.example.edu.vn/'])('rejects ambiguous/insecure origin %s', (origin) => {
    expect(() => validateProductionEnvironment({ ...valid, CORS_ORIGINS: origin })).toThrow('CORS_ORIGINS');
  });
  it.each(['', 'short', 'replace-with-a-random-secret-before-deploying'])('rejects missing/placeholder secret %s', (secret) => {
    expect(() => validateProductionEnvironment({ ...valid, JWT_SECRET: secret })).toThrow('JWT_SECRET');
  });
  it.each(['','0s','-1h','2d','365d','forever'])('rejects invalid/unbounded JWT lifetime %s', (lifetime) => {
    expect(() => validateProductionEnvironment({ ...valid, JWT_EXPIRES_IN: lifetime })).toThrow('JWT_EXPIRES_IN');
  });
});
