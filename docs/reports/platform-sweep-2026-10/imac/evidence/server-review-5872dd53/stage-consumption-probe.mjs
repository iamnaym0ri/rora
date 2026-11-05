// Reviewer fixture: candidate JS resolver plus exact candidate PostgreSQL finalizer.
// Usage: node stage-consumption-probe.mjs <candidate/backend-logic> [guard]
// Reviewer delta: optional exact migration 26; assert one committed parent,
// including the losing insert rollback. No guard is the negative control.
// Only a fresh loopback PG18 cluster. Reference extraction is a fixture for explicit
// storageObjects; no full production schema, provider, Storage or phone is claimed.
import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';
const source = path.resolve(process.argv[2]);
const guarded = process.argv[3] === 'guard';
const expectedCount = guarded ? 1 : 2;
const require = createRequire(path.join(source, 'package.json'));
const pg = require('pg');
const bin = path.join(source, 'node_modules/@embedded-postgres/darwin-x64/native/bin');
const data = fs.mkdtempSync(path.join(source, '../../pg-stage-review-'));
const socket = net.createServer();
await new Promise(r => socket.listen(0, '127.0.0.1', r));
const port = socket.address().port;
await new Promise(r => socket.close(r));
let started = false, client;
const hash = x => createHash('sha256').update(x).digest('hex');
try {
  process.stdout.write(execFileSync(path.join(bin, 'postgres'), ['--version'], { encoding: 'utf8' }));
  execFileSync(path.join(bin, 'initdb'), ['-D', data, '-U', 'postgres', '-A', 'trust', '--no-locale', '-E', 'UTF8'], { stdio: 'pipe' });
  execFileSync(path.join(bin, 'pg_ctl'), ['-D', data, '-l', path.join(data, 'server.log'), '-o', `-h 127.0.0.1 -p ${port} -c unix_socket_directories=''`, '-w', 'start'], { stdio: 'pipe' });
  started = true;
  client = new pg.Client({ host: '127.0.0.1', port, user: 'postgres', database: 'postgres' });
  await client.connect();
  await client.query(`
    CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS;
    CREATE TABLE verse_chat_messages(id uuid PRIMARY KEY, user_id bigint, metadata jsonb);
    CREATE SCHEMA storage;
    CREATE TABLE storage.objects(bucket_id text, name text, metadata jsonb);
    CREATE TABLE media_upload_stages(id uuid PRIMARY KEY, request_key text, object_id uuid, bucket text,
      object_key text, owner_user_id bigint, authority text, intended_audience text, intended_use text,
      sha256 text, size_bytes bigint, mime_type text, status text, expires_at timestamptz, published_at timestamptz);
    CREATE TABLE rora_posts(id bigserial PRIMARY KEY, user_id bigint, metadata jsonb);
    CREATE FUNCTION protected_representation_only_v1(text,jsonb,jsonb) RETURNS boolean LANGUAGE sql AS $$ SELECT false $$;
    CREATE FUNCTION media_reference_row_v1(text,jsonb) RETURNS jsonb LANGUAGE sql AS $$
      SELECT jsonb_build_object('active',true,'owner',$2->'user_id','media',$2#>'{metadata,storageObjects}') $$;
    CREATE FUNCTION media_reference_keys_v1(jsonb) RETURNS TABLE(bucket text,object_key text) LANGUAGE sql AS $$
      SELECT value->>'bucket',value->>'objectKey' FROM jsonb_array_elements($1) $$;
  `);
  const sql = fs.readFileSync(path.join(source, 'scripts/sql/2026-09-13_protected_conversations.sql'), 'utf8');
  const start = sql.indexOf('CREATE OR REPLACE FUNCTION public.finalize_media_upload_reference_v1()');
  const end = sql.indexOf('$function$;', start) + '$function$;'.length;
  assert.ok(start > 0 && end > start);
  const finalizer = sql.slice(start, end);
  await client.query(finalizer);
  await client.query('CREATE TRIGGER media_upload_finalize AFTER INSERT OR UPDATE ON rora_posts FOR EACH ROW EXECUTE FUNCTION finalize_media_upload_reference_v1()');
  if (guarded) {
    const migration = fs.readFileSync(path.join(source,'scripts/sql/PLATFORM_SWEEP_2026-11-01_26_composer_stage_consumers.sql'),'utf8');
    await client.query(migration);
    process.stdout.write(`Migration26 sha256 ${hash(migration)}\n`);
  }
  process.env.SUPABASE_URL = 'http://127.0.0.1:9';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'fixture-key';
  const stage = await import(pathToFileURL(path.join(source, 'shared/composerStagedMedia.js')));
  const kind = 'verse_post', userId = 910001, scope = { verseType: 'self_verse' };
  const operationId = '11111111-2222-4333-8444-555555555555';
  const picked = { name: '[sweep-test] square.png', type: 'image/png', size: 32, sha256: 'a'.repeat(64) };
  const target = stage.composerStageBinding({ kind, userId, scope, operationId, slot: 0 });
  const key = target.folder + '/11111111-3333-4444-8555-666666666666.png';
  const intent = `${kind}-media-v1:${hash(JSON.stringify([picked.name,picked.type,picked.size,picked.sha256]))}:image`;
  await client.query(`INSERT INTO media_upload_stages VALUES
    ('11111111-3333-4444-8555-666666666666',$1,'11111111-3333-4444-8555-666666666666','rora-media',$2,$3,'owned','owner',$4,$5,32,'image/png','stored',now()+interval '1 day',null)`,
    [target.key,key,userId,intent,'b'.repeat(64)]);
  await client.query(`INSERT INTO storage.objects VALUES ('rora-media',$1,'{"size":32}')`, [key]);
  const db = {
    rpc: async name => { assert.equal(name, 'account_is_hidden'); return { data: false, error: null }; },
    from: table => {
      assert.equal(table, 'media_upload_stages');
      return { select: () => ({ eq: (_field, owner) => ({ in: async (_key, keys) => ({
        data: (await client.query('SELECT * FROM media_upload_stages WHERE owner_user_id=$1 AND request_key=ANY($2)', [owner,keys])).rows,
        error: null,
      }) }) }) };
    },
  };
  const request = { kind,userId,scope,stagedMedia:{operationId,items:[{slot:0,source:picked}]} };
  // Both create handlers resolve before either begins the insert. The resolver performs
  // no claim, so these are the real descriptors each handler retains across awaits.
  const [a,b] = await Promise.all([stage.resolveComposerMedia(request,{db}),stage.resolveComposerMedia(request,{db})]);
  assert.equal(a[0].objectKey,b[0].objectKey);
  const insert = async objects => client.query('INSERT INTO rora_posts(user_id,metadata) VALUES ($1,$2) RETURNING id',
    [userId,JSON.stringify({storageObjects:objects.map(x=>({bucket:x.bucket,objectKey:x.objectKey}))})]);
  await insert(a);
  assert.equal((await client.query('SELECT status FROM media_upload_stages')).rows[0].status,'published');
  if (guarded) await assert.rejects(insert(b), e => e.code === 'P0001' && e.message === 'media_upload_already_used');
  else await insert(b); // negative control: exact finalizer sees published and CONTINUEs
  const count = Number((await client.query('SELECT count(*) n FROM rora_posts')).rows[0].n);
  assert.equal(count,expectedCount);
  process.stdout.write(`${guarded ? 'FIX VERIFIED' : 'NEGATIVE CONTROL REPRODUCED'}: two pre-commit resolutions, ${count} committed post references to one stage.\n`);
  if(guarded) {
    const holders = (await client.query('SELECT parent_table,parent_id FROM composer_stage_consumers')).rows;
    assert.equal(holders.length,1);
    assert.equal(holders[0].parent_table,'rora_posts');
    assert.equal(holders[0].parent_id, '1');
    process.stdout.write('CONTROL PASS: one recorded holder; refused second insert leaves no row.\n');
  }
  await assert.rejects(stage.resolveComposerMedia(request,{db}), e => e.code === 'media_upload_transient');
  process.stdout.write('CONTROL PASS: a new resolve after publication is refused.\n');
  // Use a fresh expired stage: an already-consumed stage is refused earlier by
  // composer_stage_single_parent, so it cannot isolate the expiry guard.
  const expiryOperation = '11111111-2222-4333-8444-666666666666';
  const expiryTarget = stage.composerStageBinding({kind,userId,scope,operationId:expiryOperation,slot:0});
  const expiryKey = target.folder + '/11111111-3333-4444-8555-777777777777.png';
  await client.query(`INSERT INTO media_upload_stages
    SELECT '11111111-3333-4444-8555-777777777777',$1,'11111111-3333-4444-8555-777777777777',bucket,$2,owner_user_id,authority,
      intended_audience,intended_use,sha256,size_bytes,mime_type,'stored',now()-interval '1 second',null FROM media_upload_stages LIMIT 1`,
    [expiryTarget.key,expiryKey]);
  await client.query(`INSERT INTO storage.objects VALUES ('rora-media',$1,'{"size":32}')`,[expiryKey]);
  const expiryRequest = {...request,stagedMedia:{...request.stagedMedia,operationId:expiryOperation}};
  await assert.rejects(stage.resolveComposerMedia(expiryRequest,{db}), e => e.code === 'media_upload_expired');
  await assert.rejects(insert([{...a[0],objectKey:expiryKey}]), /media_upload_not_ready/);
  process.stdout.write('CONTROL PASS: expired stage rejected at resolver and finalizer; no extra post.\n');
  assert.equal(Number((await client.query('SELECT count(*) n FROM rora_posts')).rows[0].n),expectedCount);
  process.stdout.write(`Exact finalizer sha256 ${hash(finalizer)}\n`);
} finally {
  if(client) await client.end();
  if(started) execFileSync(path.join(bin,'pg_ctl'),['-D',data,'-m','immediate','-w','stop'],{stdio:'pipe'});
  fs.rmSync(data,{recursive:true,force:true});
}
