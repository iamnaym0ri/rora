// Local HTTPS integration checks. This is not WebView/device acceptance evidence.
import https from 'node:https';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { randomUUID, randomBytes, createHash } from 'node:crypto';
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
          resolve({ status: res.statusCode, data: value, cors: res.headers['access-control-allow-origin'], cookieFlags: (res.headers['set-cookie'] || []).map(c => c.slice(c.indexOf(';')+1)) }); });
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
function check(label, fn) { return Promise.resolve().then(fn).then(() => findings.push({ label, result: 'PASS' })).catch(error => { findings.push({ label, result: 'FAIL', detail: String(error.message).slice(0,180) }); throw error; }); }
try {
  const anon = client();
  await check('Local HTTPS health and exact native origins', async () => {
    const r = await anon.request('/health'); assert.equal(r.status,200); assert.equal(r.cors,'https://localhost');
    assert.equal((await anon.request('/health','GET',undefined,{origin:'https://evil.invalid'})).cors,undefined);
    assert.equal((await anon.request('/health','GET',undefined,{origin:'capacitor://localhost'})).cors,'capacitor://localhost');
  });
  await anon.request('/rora/main/csrf');
  await check('Mobile attempt preserves CSRF enforcement', async () => {
    const r=await anon.request('/rora/main/mobile-trial/attempt','POST',{},{omitCsrf:true});assert.equal(r.status,403);assert.equal(r.data.code,'csrf_invalid');
  });
  const token=()=>randomBytes(32).toString('base64url');
  await check('Real HTTP attempt binds cookie and supports cancellation', async () => {
    const verifier=token(),state=token();
    const r=await anon.request('/rora/main/mobile-trial/attempt','POST',{provider:'google',intent:'login',state,challenge:createHash('sha256').update(verifier).digest('base64url')});
    assert.equal(r.status,200,`attempt ${r.status}: ${r.data?.code || r.data?.error || r.data?.message}`);assert.match(r.data.attempt,/^[A-Za-z0-9_-]{43}$/);
    assert.ok(r.cookieFlags.some(flags=>/HttpOnly/i.test(flags)&&/Secure/i.test(flags)&&/SameSite=None/i.test(flags)));
    const other=client();await other.request('/rora/main/csrf');
    assert.equal((await other.request('/rora/main/mobile-trial/cancel','POST',{attempt:r.data.attempt,verifier,state})).status,400);
    assert.equal((await anon.request('/rora/main/mobile-trial/cancel','POST',{attempt:r.data.attempt,verifier,state})).status,204);
  });
  const clients=[];
  for(const account of accounts) {
    const user=client();await user.request('/rora/main/csrf');
    await check(`Password login and /me: ${account.username}`,async()=>{
      const r=await user.request('/rora/main/login','POST',{identifier:account.username,password:account.password});
      assert.equal(r.status,200);assert.equal(r.data.user.username,account.username);
      assert.equal((await user.request('/rora/main/me')).data.user.username,account.username);
    });
    const shownLegal={idempotencyKey:randomUUID()};
    for(const kind of ['terms','privacy']){const doc=catalog.documents[catalog.current[kind]];shownLegal[kind]={id:doc.id,sha256:doc.sha256};}
    await check(`Ordinary legal acceptance write: ${account.username}`,async()=>{
      const r=await user.request('/rora/main/legal/accept','POST',{acceptedTerms:true,acceptedPrivacy:true,shownLegal});assert.equal(r.status,200);
    });
    clients.push(user);
  }
  const fixtureFile=new URL('product-fixtures.json',local);
  if(!fs.existsSync(fixtureFile)) {
    const posts=[];
    for(let u=0;u<clients.length;u++) for(let n=0;n<10;n++) {
      const r=await clients[u].request('/rora/main/content/create','POST',{postType:'tweet',textContent:`Local trial reading note ${u+1}.${n+1}. Today we compared a short story, a library visit, and a sketchbook entry. Synthetic test material for scrolling and navigation.`,visibility:u===0&&n===0?'private':'public'});
      assert.equal(r.status,201,`Fixture post failed: ${r.status}`);posts.push({id:r.data.id,owner:u,private:u===0&&n===0});
    }
    fs.writeFileSync(fixtureFile,JSON.stringify({posts},null,2)+'\n',{mode:0o600});
    findings.push({label:'30 real text posts created through normal authorization/validation',result:'PASS'});
  }
  const fixtures=JSON.parse(fs.readFileSync(fixtureFile));
  await check('Sixty ordinary Main text posts prepared for scrolling',async()=>{
    for(let u=0;u<clients.length;u++){
      const own=fixtures.posts.filter(p=>p.owner===u).length;
      for(let n=own;n<20;n++){
        const r=await clients[u].request('/rora/main/content/create','POST',{postType:'tweet',textContent:`Trial field note ${u+1}.${n+1}: ${['a library visit','a sketchbook page','a short story','a riverside walk'][n%4]}. We compared our observations and wrote this synthetic note for the scrolling fixture.`,visibility:'public'});
        assert.equal(r.status,201,`Main fixture ${r.status}`);fixtures.posts.push({id:r.data.id,owner:u,private:false});
        fs.writeFileSync(fixtureFile,JSON.stringify(fixtures,null,2)+'\n',{mode:0o600});
      }
    }
  });
  await check('Private post owner allowed, outsider denied',async()=>{
    const post=fixtures.posts.find(p=>p.private);
    assert.equal((await clients[0].request(`/rora/main/content/${post.id}`)).status,200);
    const outsider=await clients[2].request(`/rora/main/content/${post.id}`);
    findings.push({label:'Private-post diagnostic',result:'OBSERVATION',status:outsider.status,bodyReturned:Boolean(outsider.data?.textContent || outsider.data?.text_content || outsider.data?.content)});
    assert.ok([403,404].includes(outsider.status), `outsider received HTTP ${outsider.status} for persisted private post`);
  }).catch(() => {});
  await check('Credentialed SSE ready in the same owner HTTPS cookie jar',async()=>{const r=await clients[0].stream();assert.equal(r.status,200);assert.match(r.type,/text\/event-stream/);});
  await check('Real conversation fixtures through ordinary messaging API',async()=>{
    if(!fixtures.threadId){const friend=await clients[1].request('/rora/main/friendsList','POST',{friendU:'b2_owner'});assert.equal(friend.status,200);}
    const r=await clients[0].request('/rora/main/messages/thread','POST',{kind:'dm',targetUsername:'b2_member'});
    assert.equal(r.status,200,`DM creation ${r.status}: ${r.data?.code || r.data?.message}`);
    const threadId=r.data.thread.id;
    const denied=await clients[2].request(`/rora/main/messages/threads/${threadId}`);assert.ok([403,404].includes(denied.status),`outsider thread ${denied.status}`);
    for(let i=0;i<(fixtures.threadId ? 0 : 10);i++){const sent=await clients[i%2].request('/rora/main/messages/send','POST',{threadId,text:`Trial reading conversation ${i+1}: a short note about today's library book.`});assert.ok([200,201].includes(sent.status),`message ${sent.status}`);}
    fixtures.threadId=threadId;fs.writeFileSync(fixtureFile,JSON.stringify(fixtures,null,2)+'\n',{mode:0o600});
  }).catch(() => {});
  await check('Create supported Reader Verse through the ordinary compiler route',async()=>{
    if(fixtures.reader) return;
    const config=JSON.parse(fs.readFileSync(new URL('./reader-config.json',import.meta.url)));
    const r=await clients[0].request('/verses/create','POST',config);
    assert.ok([200,201].includes(r.status), `Reader creation ${r.status}: ${r.data?.code || r.data?.error}`);
    fixtures.reader=r.data;fs.writeFileSync(fixtureFile,JSON.stringify(fixtures,null,2)+'\n',{mode:0o600});
  }).catch(() => {});
  await check('Reader invitation acceptance and owner/member publication boundary',async()=>{
    const verseId=fixtures.reader?.recipe_instance?.verse_id;
    assert.ok(verseId,'Reader fixture missing');
    if(!fixtures.readerMemberJoined){
      const invite=await clients[0].request(`/verses/${verseId}/invites`,'POST',{max_uses:1,expires_in_days:1,recipient_user_id:accounts[1].id});
      assert.equal(invite.status,201,`Reader invite ${invite.status}: ${invite.data?.code}`);
      // The fixture member explicitly accepts; opening a link never auto-joins.
      const joined=await clients[1].request(`/verses/join/${encodeURIComponent(invite.data.token)}`,'POST',{});
      assert.equal(joined.status,200,`Reader join ${joined.status}: ${joined.data?.code}`);
      fixtures.readerMemberJoined=true;
      fs.writeFileSync(fixtureFile,JSON.stringify(fixtures,null,2)+'\n',{mode:0o600});
    }
    const workMeta={verseId,verseType:'aesthetic_club',caption:'A synthetic library field note.\n\n'+('We read a page, compared its images, and wrote a short observation. This is benign trial text.\n\n'.repeat(30)),visibility:'public',hashtags:[],contentFamily:'text_only',layoutFamily:'column',focusMode:'reader',reader:{kind:'work',title:'Library field notes',excerpt:'A longer trial text for the real Reader view.',topic:'Reading',topicKey:'reading',sourceLabel:'Local trial fixture',resourceIds:[],discussionEnabled:true}};
    fixtures.readerWorkIds ||= [];
    // Respect the ordinary five-per-minute publishing limit. Each invocation
    // adds at most four works; repeat after its normal window to reach twelve.
    const batchCount=Math.min(4,12-fixtures.readerWorkIds.length);
    for(let i=0;i<batchCount;i++){
      const meta={...workMeta,reader:{...workMeta.reader,title:`Library field notes ${fixtures.readerWorkIds.length+1}`}};
      const created=await clients[0].request('/verses/aesthetic/posts/create','POST',{meta:JSON.stringify(meta)});
      assert.ok([200,201].includes(created.status),`Reader publish ${created.status}: ${created.data?.code || created.data?.error}`);
      const id=created.data?.postId || created.data?.id || created.data?.post?.id;assert.ok(id);
      fixtures.readerWorkIds.push(id);
      fs.writeFileSync(fixtureFile,JSON.stringify(fixtures,null,2)+'\n',{mode:0o600});
    }
    const memberRead=await clients[1].request(`/verses/${verseId}/reader/works`);
    assert.equal(memberRead.status,200,`Reader member read ${memberRead.status}`);
    const denied=await clients[1].request('/verses/aesthetic/posts/create','POST',{meta:JSON.stringify(workMeta)});
    assert.equal(denied.status,403,`Reader member publish ${denied.status}: ${denied.data?.code}`);
  }).catch(() => {});
  await check('Logout invalidates /me',async()=>{
    assert.equal((await clients[0].request('/rora/main/logout','POST',{})).status,200);
    assert.equal((await clients[0].request('/rora/main/me')).status,401);
  });
} catch { process.exitCode=1; }
finally {
  if(findings.some(f=>f.result==='FAIL'))process.exitCode=1;
  fs.writeFileSync(new URL('http-evidence.json',local),JSON.stringify({environment:'isolated local HTTPS, Node client; not an installed app',observedAt:new Date().toISOString(),findings},null,2)+'\n');
  process.stdout.write(findings.map(f=>`${f.result}: ${f.label}${f.detail?' — '+f.detail:''}`).join('\n')+'\n');
}
