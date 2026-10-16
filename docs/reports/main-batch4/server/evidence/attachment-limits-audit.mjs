// B4-S09: bounded read-only catalog/configuration audit. Never uploads a file,
// calls a social endpoint, dispatches a worker, changes variables or migrates.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../../../../../', import.meta.url));
const HERE = new URL('./', import.meta.url);
const require = createRequire(new URL('../../../../../backend-logic/package.json', import.meta.url));
const credentials = require('dotenv').parse(fs.readFileSync(process.env.RORA_B4_AUDIT_ENV || '/home/iamnaym0ri/projects/rora/backend-logic/.env'));
const project = '694d97d3-76cc-4fac-a1e0-1c376221b722';
const environment = '85b92c97-449a-42ec-9919-0be2d81e43b8';
const ids = { api: '6c69ae7e-7a42-40a1-9cf7-45936d7e298c', worker: '93baea88-56c5-4451-b0dd-e87c3256c05a' };
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const git = (...args) => execFileSync('git', args, { cwd: ROOT, maxBuffer: 8 * 1024 * 1024 });
function railway(args) {
  try {
    // Raw configuration exists only in process memory; emit only allowlisted
    // bucket names and numeric processing limits below, never credentials.
    return JSON.parse(execFileSync('railway', args, { cwd: ROOT, encoding: 'utf8', timeout: 30000, stdio: ['ignore', 'pipe', 'pipe'] }));
  } catch { throw new Error('Read-only Railway query failed; raw output withheld'); }
}

const out = {
  atUtc: new Date().toISOString(), source: git('rev-parse', 'HEAD').toString().trim(),
  sourcePublication: '99b30458b3574cf52412f2976a231bba22259b4c',
  readOnly: true, applicationSessionsCreated: 0, socialWrites: 0, uploads: 0,
  method: 'Railway status/variable list only; allowlisted configuration output. Repeatable-read READ ONLY database transaction under service_role; catalog/bucket metadata and SELECT 1 LIMIT 1 runtime reads. Anonymous health GET. No application mutation or worker dispatch.',
};
const status = railway(['status', '--project', project, '--environment', environment, '--json']);
const instances = status.environments.edges.find(r => r.node.id === environment).node.serviceInstances.edges.map(r => r.node);
out.deployments = Object.entries(ids).map(([role, id]) => {
  const s = instances.find(r => r.serviceId === id); assert(s);
  return { role, serviceId: id, name: s.serviceName, deploymentId: s.latestDeployment?.id, status: s.latestDeployment?.status, commit: s.latestDeployment?.meta?.commitHash };
});
const selected = {};
const allowed = ['SUPABASE_MEDIA_BUCKET', 'SUPABASE_CHANNEL_HUB_PRIVATE_BUCKET', 'RORA_SCAN_MAX_INLINE_BYTES',
  'RORA_VIDEO_INLINE_MAX_BYTES', 'RORA_VISION_REQUEST_BUDGET_BYTES', 'RORA_ANIMATED_FRAME_LIMIT',
  'RORA_RENDITION_MAX_PIXELS', 'RORA_VIDEO_OPERATION_WINDOW_SECONDS'];
for (const [role, id] of Object.entries(ids)) {
  const all = railway(['variable', 'list', '--project', project, '--environment', environment, '--service', id, '--json']);
  selected[role] = Object.fromEntries(allowed.map(key => [key, { present: Object.hasOwn(all, key), value: all[key] ?? null }]));
  for (const [key, { value }] of Object.entries(selected[role])) {
    if (value !== null) assert(key.includes('BUCKET') ? /^[a-zA-Z0-9_-]{1,128}$/.test(value) : /^\d+$/.test(value));
  }
}
out.configuredValues = selected;
out.configurationLimit = 'Configured service variables were read, not the running process environment. Effective-default statements are source/configuration inferences; sealed values are not inferred.';
const mainBucket = selected.api.SUPABASE_MEDIA_BUCKET.value || 'rora-media';
const hubBucket = selected.api.SUPABASE_CHANNEL_HUB_PRIVATE_BUCKET.value;
assert(hubBucket, 'Live API Channel Hub bucket not readable');
out.localCredentialFileHasChannelHubBucket = Boolean(credentials.SUPABASE_CHANNEL_HUB_PRIVATE_BUCKET);
out.bucketSelection = { main: mainBucket, channelHub: hubBucket, source: 'Live Railway API configuration; not the incomplete local credential file' };
const db = new (require('pg').Client)({ connectionString: credentials.DATABASE_URL, statement_timeout: 10000, connectionTimeoutMillis: 10000 });
try {
  await db.connect();
  await db.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
  await db.query('SET LOCAL ROLE service_role');
  const transaction = (await db.query("SELECT current_setting('transaction_read_only') read_only,current_user role")).rows[0];
  assert.equal(transaction.read_only, 'on'); assert.equal(transaction.role, 'service_role');
  out.transaction = transaction;
  out.buckets = (await db.query('SELECT id,public,file_size_limit,allowed_mime_types FROM storage.buckets WHERE id=ANY($1::text[]) ORDER BY id LIMIT 2', [[mainBucket, hubBucket]])).rows;
  assert.equal(out.buckets.length, 2); assert(out.buckets.every(b => b.public === false));
  const names = ['channel_hub_attachment_stages', 'channel_hub_message_attachments', 'media_upload_stages'];
  const constraints = (await db.query("SELECT t.relname table_name,c.conname,pg_get_constraintdef(c.oid) definition FROM pg_constraint c JOIN pg_class t ON t.oid=c.conrelid JOIN pg_namespace n ON n.oid=t.relnamespace WHERE n.nspname='public' AND t.relname=ANY($1::text[]) AND c.contype='c' ORDER BY t.relname,c.conname LIMIT 40", [names])).rows;
  out.constraints = constraints.filter(c => /size_bytes|ordinal|mime_type/.test(c.definition));
  out.tables = (await db.query("SELECT relname,relrowsecurity,has_table_privilege(current_user,oid,'SELECT') runtime_select FROM pg_class WHERE oid=ANY($1::regclass[]) ORDER BY relname", [names.map(n => 'public.' + n)])).rows;
  for (const name of names) {
    // Identifiers are the fixed allowlist above, not external input.
    await db.query(`SELECT 1 FROM public.${name} LIMIT 1`);
    out.tables.find(t => t.relname === name).runtimeReadPassed = true;
  }
  const functions = (await db.query("SELECT p.proname,pg_get_function_identity_arguments(p.oid) arguments,pg_get_functiondef(p.oid) definition FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname=ANY($1::text[]) ORDER BY p.proname LIMIT 5", [['allocate_channel_hub_attachment_stage', 'reserve_media_upload_v1', 'mark_channel_hub_attachment_verified']])).rows;
  assert.equal(functions.length, 3);
  out.functions = functions.map(f => ({ name: f.proname, arguments: f.arguments, sha256: sha(f.definition),
    byteChecks: f.definition.split('\n').filter(line => /10485760|size.*[<>]|p_size.*BETWEEN/.test(line)).map(s => s.trim()) }));
  await db.query('ROLLBACK');
} finally { await db.end(); }

const response = await fetch('https://api.rorasocial.com/health', { redirect: 'error', signal: AbortSignal.timeout(15000) });
const health = await response.json();
out.health = { status: response.status, health: health.status, deployedSha: health.deployedSha,
  server: response.headers.get('server'), cloudflareRayPresent: response.headers.has('cf-ray'), railwayEdgePresent: response.headers.has('x-railway-edge') };
assert.equal(response.status, 200); assert.equal(health.status, 'ok');
assert.equal(health.deployedSha, out.deployments.find(d => d.role === 'api').commit);
const worker = out.deployments.find(d => d.role === 'worker').commit;
out.workerSourceHashes = Object.fromEntries(['embed-worker/safety_providers.py', 'embed-worker/media_rendition.py', 'embed-worker/video_probe.py'].map(p => {
  const deployed = git('show', `${worker}:${p}`); assert.equal(sha(deployed), sha(fs.readFileSync(new URL(p, new URL('../../../../../', import.meta.url)))));
  return [p, sha(deployed)];
}));
out.unverified = ['Storage service global FILE_SIZE_LIMIT and private proxy configuration were not read.',
  'Cloudflare current zone plan/max_upload setting is not available through the existing credentials; headers only establish proxy presence.',
  'No large production upload or provider screening request was sent; source/configuration does not prove deployed 50 MB throughput.',
  'No changed schema/environment was prepared as an applied migration; release dependencies are report-only.'];
fs.writeFileSync(new URL('attachment-limits-live.json', HERE), JSON.stringify(out, null, 2) + '\n');
process.stdout.write(JSON.stringify({ readOnly: true, buckets: out.buckets.map(b => ({ id: b.id, bytes: b.file_size_limit })),
  runtimeReads: out.tables.length, functionDefinitionsHashed: out.functions.length, health: out.health.status,
  apiSha: health.deployedSha, workerSha: worker, uploads: 0 }) + '\n');
