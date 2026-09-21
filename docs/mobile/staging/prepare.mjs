import { randomBytes, createHmac } from 'node:crypto';
import { mkdirSync, writeFileSync, existsSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
const dir = fileURLToPath(new URL('./.local/', import.meta.url));
mkdirSync(dir, { recursive: true, mode: 0o700 });
if (existsSync(resolve(dir, 'compose.env'))) throw new Error('Existing local keys preserved. Use the existing setup; do not regenerate in place.');
const secret = () => randomBytes(32).toString('hex');
const password = secret(), jwtSecret = secret();
const jwt = role => {
  const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url');
  const parts = `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode({ role, iss: 'rora-b2-local', iat: Math.floor(Date.now()/1000), exp: Math.floor(Date.now()/1000)+86400*90 })}`;
  return `${parts}.${createHmac('sha256', jwtSecret).update(parts).digest('base64url')}`;
};
const serviceKey = jwt('service_role'), anonKey = jwt('anon');
const write = (name, entries) => writeFileSync(resolve(dir, name), Object.entries(entries).map(([k,v])=>`${k}=${v}`).join('\n')+'\n', { mode: 0o600 });
write('compose.env', { TRIAL_DB_PASSWORD: password, TRIAL_JWT_SECRET: jwtSecret, TRIAL_SERVICE_KEY: serviceKey, TRIAL_ANON_KEY: anonKey, TRIAL_BACKEND_NODE_MODULES: realpathSync(fileURLToPath(new URL('../../../backend-logic/node_modules', import.meta.url))) });
const env = {
  NODE_ENV: 'production', RORA_DEPLOYMENT_TIER: 'staging', PORT: '5000',
  DATABASE_URL: `postgres://postgres:${password}@db:5432/postgres?sslmode=disable`,
  SUPABASE_URL: 'http://gateway:8000', SUPABASE_SERVICE_ROLE_KEY: serviceKey,
  REDIS_URL: 'redis://redis:6379', SESSION_SECRET: secret(),
  RORA_PUBLIC_MEDIA_ORIGIN: 'https://api.rora-trial.test:8443', PUBLIC_API_URL: 'https://api.rora-trial.test:8443',
  RORA_REALTIME_ENABLED: '1', VARIANT_CONFIG_CORE_ROUTES_ENABLED: '1', VARIANT_ID_FIRST_ENABLED: '1',
  VARIANT_AUTHORITY_AWARE_WRITERS_ENABLED: '1', VARIANT_CANONICAL_PROVIDER_ENABLED: '1',
  FRONTEND_URL: 'https://rora-trial.test:8443', FRONTEND_ORIGIN: 'https://rora-trial.test:8443',
  FRONTEND_ALLOWED_ORIGINS: 'https://localhost,capacitor://localhost',
  RORA_PROTECTED_FIELDS: 'sealed', RORA_PROTECTED_CONVERSATIONS: 'sealed',
  RORA_ACCOUNT_LIFECYCLE_SCHEDULER: 'false', RORA_MEDIA_CLEANUP_SCHEDULER: 'false',
  DISABLE_PLATFORM_TELEMETRY_WRITERS: '1', RORA_MOBILE_TRIAL_ENABLED: '1',
  RORA_MOBILE_TRIAL_API_ORIGIN: 'https://api.rora-trial.test:8443',
  RORA_MOBILE_TRIAL_CALLBACK: 'roratrial://oauth/return',
};
for (const family of ['DATA','INDEX','VERIFIER']) { env[`RORA_${family}_KEY_ACTIVE`] = 'trial1'; env[`RORA_${family}_KEY_TRIAL1`] = randomBytes(32).toString('base64'); }
write('backend.env', env);
writeFileSync(resolve(dir, 'accounts.json'), JSON.stringify(['owner','member','outsider'].map(role => ({ username: `b2_${role}`, name: `Trial ${role}`, password: randomBytes(24).toString('base64url') })), null, 2)+'\n', { mode: 0o600 });
mkdirSync(resolve(dir, 'associations/.well-known'), { recursive: true, mode: 0o700 });
// No placeholder association claims: empty resources until actual team/certificate exists.
writeFileSync(resolve(dir,'associations/.well-known/apple-app-site-association'), '{"applinks":{"details":[]}}\n');
writeFileSync(resolve(dir,'associations/.well-known/assetlinks.json'), '[]\n');
process.stdout.write('Fresh local-only keys prepared; values were not printed.\n');
