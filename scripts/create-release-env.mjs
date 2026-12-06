import fs from 'node:fs';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
const [environment, domain, output] = process.argv.slice(2);
if (!['staging', 'production'].includes(environment) || !domain || !output) throw new Error('Usage: node scripts/create-release-env.mjs staging|production DOMAIN OUTPUT');
const url = new URL('https://' + domain);
if (url.hostname !== domain || url.port || domain.includes('*') || !domain.includes('.')) throw new Error('DOMAIN must be a hostname without port/path/wildcard');
const secret = () => randomBytes(32).toString('hex');
const body = { APP_DOMAIN: domain, RELEASE_TAG: 'release-' + new Date().toISOString().replace(/[^0-9]/g, ''), POSTGRES_ADMIN_PASSWORD: secret(), APP_DATABASE_PASSWORD: secret(), JWT_SECRET: secret(), JWT_EXPIRES_IN: '1h',
  SEED_ADMIN_EMAIL: 'admin@' + domain, SEED_ADMIN_PASSWORD: secret(), SEED_INSTRUCTOR_EMAIL: 'instructor@' + domain, SEED_INSTRUCTOR_PASSWORD: secret(), SEED_STUDENT_EMAIL: 'student@' + domain, SEED_STUDENT_PASSWORD: secret() };
fs.mkdirSync(path.dirname(path.resolve(output)), { recursive: true });
fs.writeFileSync(output, '# ' + environment + ' — private deployment configuration\n' + Object.entries(body).map(([key, value]) => key + '=' + value).join('\n') + '\n', { flag: 'wx', mode: 0o600 });
console.log('Created private ' + environment + ' configuration: ' + path.resolve(output) + '. Values are not logged. Existing files are never overwritten.');
