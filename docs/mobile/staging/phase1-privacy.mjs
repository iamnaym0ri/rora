// Local HTTPS integration checks. This is not WebView/device acceptance evidence.
import https from 'node:https';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { randomUUID, randomBytes, createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const local = new URL('./.local/', import.meta.url);
const ca = fs.readFileSync(new URL('trial-root.crt', local));
const accounts = JSON.parse(fs.readFileSync(new URL('accounts.json', local)));
const catalog = JSON.parse(fs.readFileSync(new URL('../../../shared/legal/catalog.json', import.meta.url)));
const findings = [];
function client() {
  const jar = new Map();
  let csrf = '';
  async function request(path, method = 'GET', data, { omitCsrf = false, origin = 'https://localhost' } = {}) {
    const body = data ? JSON.stringify(data) : null;
    return new Promise((resolve, reject) => {
      const req = https.request({ hostname: '127.0.0.1', port: 8443, servername: 'api.rora-trial.test', ca, method, path,
        headers: { host: 'api.rora-trial.test:8443', origin, cookie: [...jar].map(([k,v])=>`${k}=${v}`).join('; '), ...(csrf && !omitCsrf ? { 'x-csrf-token': csrf } : {}), ...(body ? { 'content-type': 'application/json', 'content-length': Buffer.byteLength(body) } : {}) } }, res => {
        for (const cookie of res.headers['set-cookie'] || []) { const pair = cookie.split(';')[0]; const i = pair.indexOf('='); jar.set(pair.slice(0,i),pair.slice(i+1)); }
        const chunks = [];
        res.on('data', chunk => chunks.push(chunk));
        res.on('end', () => { let value; try { value = JSON.parse(Buffer.concat(chunks)); } catch { value = null; }
          if (path === '/rora/main/csrf') csrf = value?.token;
          resolve({ status: res.statusCode, data: value, headers: res.headers, cors: res.headers['access-control-allow-origin'], cookieFlags: (res.headers['set-cookie'] || []).map(c => c.slice(c.indexOf(';')+1)) }); });
      });
      req.on('error', reject); req.setTimeout(15000, () => req.destroy(new Error('timeout'))); req.end(body);
    });
  }
  async function stream() {
    return new Promise((resolve,reject)=>{
      const req=https.request({hostname:'127.0.0.1',port:8443,servername:'api.rora-trial.test',ca,path:'/rora/realtime/v1/stream?topics=inbox',headers:{host:'api.rora-trial.test:8443',origin:'https://localhost',cookie:[...jar].map(([k,v])=>`${k}=${v}`).join('; ')}},res=>{
        let text='';res.on('data',chunk=>{text+=chunk.toString();if(/event: ready/.test(text)){resolve({status:res.statusCode,type:res.headers['content-type']});req.destroy();}else if(text.length>32768){reject(new Error('No bounded ready frame'));req.destroy();}});
      });req.on('error',reject);req.setTimeout(5000,()=>req.destroy(new Error('SSE ready timeout')));req.end();
    });
  }
  return { request, stream };
}

// This proof only mutates the named isolated Compose database. Never reads .env
// or accepts a database URL. Visibility has no Main update endpoint, so local
// fixture transitions use SQL and keep the production API contract unchanged.
function sql(query) {
  return execFileSync('docker', ['compose', '--env-file', '.local/compose.env', 'exec', '-T', 'db',
    'psql', '-X', '-A', '-t', '-v', 'ON_ERROR_STOP=1', '-U', 'postgres', '-d', 'postgres', '-c', query],
    { cwd: fileURLToPath(new URL('./', import.meta.url)), encoding: 'utf8' }).trim();
}
async function check(label, fn) {
  try { await fn(); findings.push({label, result:'PASS'}); }
  catch(error) { findings.push({label, result:'FAIL', detail:error.message.slice(0,240)}); }
}
const denied = r => assert.ok([403,404].includes(r.status), `denial expected; status ${r.status}: ${JSON.stringify(r.data).slice(0,150)}`);
const clients=[];
const fixturePath=new URL('phase1-fixtures.json',local);
const fixture=fs.existsSync(fixturePath)?JSON.parse(fs.readFileSync(fixturePath)):{};
try {
  assert.equal(sql("select count(*) from rora where username in ('b2_owner','b2_member','b2_outsider')"),'3');
  for(const account of accounts) {
    const c=client(); await c.request('/rora/main/csrf');
    assert.equal((await c.request('/rora/main/login','POST',{identifier:account.username,password:account.password})).status,200);
    clients.push(c);
  }
  const [owner,member,outsider]=clients; const anon=client();
  if(!fixture.postId) {
    const r=await owner.request('/rora/main/content/create','POST',{postType:'tweet',textContent:'P1 synthetic audience reference',visibility:'private',userId:accounts[2].id,verse_type:'forged'});
    assert.equal(r.status,201);fixture.postId=r.data.id;
    fs.writeFileSync(fixturePath,JSON.stringify(fixture),{mode:0o600});
  }
  const id=Number(fixture.postId);assert.ok(Number.isSafeInteger(id)&&id>0);
  const detail=c=>c.request(`/rora/main/content/${id}`);
  const transition=v=>sql(`update rora_posts set visibility='${v}' where id=${id}`);
  transition('private');
  await check('persisted private post: owner allowed, member/outsider denied, anonymous remains authenticated-only',async()=>{
    assert.equal(sql(`select user_id||':'||coalesce(verse_type,'main')||':'||visibility from rora_posts where id=${id}`),'1:main:private');
    assert.equal((await detail(owner)).status,200);denied(await detail(member));denied(await detail(outsider));assert.equal((await detail(anon)).status,401);
  });
  await check('canonical/legacy/V2 parent interactions and share/save deny without side effects',async()=>{
    const snapshot=()=>sql(`select row_to_json(t) from (select like_count,comment_count,share_count,(select count(*) from rora_post_likes where post_id=${id}) likes,(select count(*) from rora_comments where post_id=${id}) comments,(select count(*) from main_messages) messages,(select count(*) from main_message_threads) threads,(select count(*) from saved_content where content_id='${id}') saves from rora_posts where id=${id}) t`);
    const before=snapshot();
    for(const prefix of ['content','posts','feed/posts']) {
      denied(await outsider.request(`/rora/main/${prefix}/${id}/interactions`));
      denied(await outsider.request(`/rora/main/${prefix}/${id}/like`,'POST',{}));
      denied(await outsider.request(`/rora/main/${prefix}/${id}/interaction`,'POST',{text:'unauthorized synthetic comment'}));
    }
    denied(await outsider.request(`/rora/main/content/${id}/likes`));
    denied(await owner.request('/rora/main/feed/share','POST',{friendId:2,contentId:id,contentType:'post',contentPreview:'forged snapshot'}));
    denied(await owner.request('/rora/main/feed/share/external','POST',{contentId:id,contentType:'post'}));
    denied(await outsider.request('/rora/main/saved/toggle','POST',{contentId:id,contentType:'main_post',sourceVerseKey:'forged',titleSnapshot:'forged'}));
    assert.equal(snapshot(),before);
  });
  await check('persisted followers audience uses mutual acceptance; reverse-only relation never grants access',async()=>{
    transition('followers');
    const prior=sql('select exists(select 1 from friends where user_id=1 and friend_id=2)');
    try {
      sql('delete from friends where user_id=1 and friend_id=2');
      denied(await detail(member));
      sql('insert into friends(user_id,friend_id) values(1,2) on conflict do nothing');
      assert.equal((await detail(member)).status,200);denied(await detail(outsider));
    } finally {if(prior==='f')sql('delete from friends where user_id=1 and friend_id=2');}
  });
  await check('public behavior, public share, V2 response contract and strict persisted ownership',async()=>{
    transition('public');assert.equal((await detail(outsider)).status,200);
    const r=await anon.request(`/api/share/resolve/post/${id}`);assert.equal(r.status,200,JSON.stringify(r.data));assert.match(r.headers['cache-control'],/no-store/);
    const comment=await outsider.request(`/rora/main/feed/posts/${id}/interaction`,'POST',{text:'authorized P1 reply'});
    assert.equal(comment.status,201);assert.equal(comment.data.comment.userId,3);assert.equal(comment.data.comment.subaccountId,null);
    const like=await outsider.request(`/rora/main/feed/posts/${id}/like`,'POST',{});assert.equal(like.status,200);assert.equal(like.data.subaccountId,null);

  });
  await check('Main friends request persists the established followers value',async()=>{
    if(!fixture.friendPostId) {
      const r=await owner.request('/rora/main/content/create','POST',{postType:'tweet',textContent:'P1 friends fixture',visibility:'friends'});
      assert.equal(r.status,201,JSON.stringify(r.data));fixture.friendPostId=Number(r.data.id);
      fs.writeFileSync(fixturePath,JSON.stringify(fixture),{mode:0o600});
    }
    assert.equal(sql(`select visibility from rora_posts where id=${fixture.friendPostId}`),'followers');
    denied(await outsider.request(`/rora/main/content/${fixture.friendPostId}`));
  });
  await check('moderation, deletion and parent ownership remain enforced in addition to audience',async()=>{
    transition('public');
    try {
      sql(`insert into moderation_subject_state(subject_type,subject_id,origin_architecture,owner_user_id,visibility_state) values('post','${id}','main',1,'quarantined') on conflict(subject_type,subject_id) do update set visibility_state='quarantined'`);
      denied(await detail(outsider));denied(await outsider.request(`/rora/main/content/${id}/like`,'POST',{}));
      denied(await anon.request(`/api/share/resolve/post/${id}`));
    } finally {sql(`update moderation_subject_state set visibility_state='visible',decision_state='clean' where subject_type='post' and subject_id='${id}'`);}
    const reply=await owner.request('/rora/main/content/1/interaction','POST',{text:'synthetic private parent'});
    assert.equal(reply.status,201);const before=sql(`select count(*) from rora_comments where post_id=${id}`);
    denied(await outsider.request(`/rora/main/content/${id}/interaction`,'POST',{text:'wrong parent',parent_comment_id:reply.data.interaction.id}));
    assert.equal(sql(`select count(*) from rora_comments where post_id=${id}`),before);
    const removed=await owner.request('/rora/main/content/create','POST',{postType:'tweet',textContent:'P1 deletion fixture',visibility:'public'});
    assert.equal(removed.status,201);assert.equal((await owner.request(`/rora/main/content/${removed.data.id}`,'DELETE')).status,200);
    denied(await outsider.request(`/rora/main/content/${removed.data.id}`));
  });
  await check('owned media uses current post audience; visibility changes advance cache generation',async()=>{
    const objectId=randomUUID();
    sql(`insert into owned_media_objects(id,bucket,object_key,owner_user_id) values('${objectId}','rora-media','p1-synthetic-${objectId}',1)`);
    try {
      sql(`update rora_posts set media='{"storageBucket":"rora-media","storageObjectKey":"p1-synthetic-${objectId}"}'::jsonb,visibility='public' where id=${id}`);
      assert.equal(sql(`select count(*) from authorize_owned_media('${objectId}',null)`),'1');
      const generation=BigInt(sql('select media_delivery_generation_v1()'));
      transition('private');
      assert.ok(BigInt(sql('select media_delivery_generation_v1()'))>generation);
      assert.equal(sql(`select count(*) from authorize_owned_media('${objectId}',null)`),'0');
      assert.equal(sql(`select count(*) from authorize_owned_media('${objectId}',3)`),'0');
      assert.equal(sql(`select count(*) from authorize_owned_media('${objectId}',1)`),'1');
      transition('public');assert.equal(sql(`select count(*) from authorize_owned_media('${objectId}',null)`),'1');
    } finally {sql(`update rora_posts set media=null where id=${id}; delete from owned_media_objects where id='${objectId}'`);}
  });
  await check('pagination filters private rows before limit/cursor and profile counts reflect audience',async()=>{
    transition('private');
    const r=await outsider.request('/rora/main/content/list?authorUserId=1&limit=2');assert.equal(r.status,200);assert.equal(r.data.items.length,2);assert.ok(!r.data.items.some(p=>Number(p.id)===id||Number(p.id)===1));
    const second=await outsider.request('/rora/main/content/list?authorUserId=1&limit=2&before='+encodeURIComponent(r.data.nextCursor));assert.equal(second.status,200);assert.equal(second.data.items.length,2);assert.ok(!second.data.items.some(p=>Number(p.id)===id||Number(p.id)===1));
    for (const p of second.data.items) assert.ok(!r.data.items.some(x=>x.id===p.id));
    const legacy=await outsider.request('/rora/main/posts?limit=80');assert.equal(legacy.status,200,'legacy list');assert.ok(!JSON.stringify(legacy.data).includes('P1 synthetic audience reference'));
    const pvt=await outsider.request('/rora/main/profile/resolve/b2_owner');assert.equal(pvt.status,200);
    transition('public');const pub=await outsider.request('/rora/main/profile/resolve/b2_owner');assert.equal(pub.status,200);
    // Profile DTO has a stable count path; compare the actual field below.
    assert.equal(pub.data.profile.publicCounts.contentCount, pvt.data.profile.publicCounts.contentCount + 1);
  });
  await check('saved cards and historical DM/thread previews revalidate after public/private flips',async()=>{
    transition('public');
    sql(`delete from saved_content where user_id=3 and content_id='${id}'`);
    assert.equal((await outsider.request('/rora/main/saved/toggle','POST',{contentId:id,contentType:'main_post',titleSnapshot:'spoofed title',mediaSnapshot:{url:'https://evil.invalid/fake'}})).status,200);
    const saved=await outsider.request('/rora/main/saved');assert.equal(saved.status,200);assert.ok(JSON.stringify(saved.data).includes('P1 synthetic audience reference'));assert.ok(!JSON.stringify(saved.data).includes('evil.invalid'));
    const shared=await owner.request('/rora/main/feed/share','POST',{friendId:2,contentId:id,contentType:'post',contentPreview:'P1 synthetic audience reference'});assert.equal(shared.status,200,JSON.stringify(shared.data));
    const threadId=JSON.parse(fs.readFileSync(new URL('product-fixtures.json',local))).threadId;
    const visible=await member.request(`/rora/main/messages/threads/${threadId}`);assert.equal(visible.status,200);assert.ok(JSON.stringify(visible.data).includes('P1 synthetic audience reference'));
    transition('private');
    const hidden=await outsider.request('/rora/main/saved');assert.equal(hidden.status,200);assert.ok(!hidden.data.items.some(x=>String(x.contentId)===String(id)));
    for(const path of [`/rora/main/messages/threads/${threadId}`,'/rora/main/messages/threads','/rora/main/inbox']) {
      const r=await member.request(path);assert.equal(r.status,200,path);assert.ok(!JSON.stringify(r.data).includes('P1 synthetic audience reference'),path);
    }
    denied(await anon.request(`/api/share/resolve/post/${id}`));
    transition('public');assert.equal((await detail(outsider)).status,200);
  });
} catch(error) {findings.push({label:'fixture/setup',result:'FAIL',detail:error.message.slice(0,240)});}
finally {
  if(fixture.postId) sql(`update rora_posts set visibility='private' where id=${Number(fixture.postId)}`);
  const result={environment:'isolated local HTTPS and synthetic Compose database only',observedAt:new Date().toISOString(),findings};
  fs.writeFileSync(new URL('phase1-privacy-evidence.json',local),JSON.stringify(result,null,2)+'\n');
  process.stdout.write(findings.map(f=>`${f.result}: ${f.label}${f.detail?' — '+f.detail:''}`).join('\n')+'\n');
  if(findings.some(f=>f.result==='FAIL'))process.exitCode=1;
}
