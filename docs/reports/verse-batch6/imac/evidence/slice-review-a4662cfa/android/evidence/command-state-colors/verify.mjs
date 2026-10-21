// Read-only receipt audit; no device or network operations.
import assert from 'node:assert/strict';
import {readFileSync,readdirSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
const dir=fileURLToPath(new URL('.',import.meta.url)),json=n=>JSON.parse(readFileSync(dir+n,'utf8'));
const hash=b=>createHash('sha256').update(b).digest('hex'),git=(...args)=>execFileSync('git',args);
const source='f5e58bc76cb78325fad2ad48547226fac0f3d7e6',reviewed='33140e421e87ad3996753f6cf3daf07f6f0194b3',review='b10e91595f59b9116263533ead6d753304254073';
const checks=[];function check(name,condition){assert.ok(condition,name);checks.push(name);}
for(const [p,h] of [['slice-review-33140e42.md','b0300e574001d1c1bd389c6c4e3ad70f8e2a9dfe2f5e83b828c2b5835716453f'],['evidence/slice-review-33140e42/review-verification.json','56c9a628afa0ee4bc21ee56eb34afc11b1a7df26322355366344a083ca4818d2'],['evidence/slice-review-33140e42/expiry-verification.json','c6e361505ba6aed08f6b624514394882d9b28736594171fe817ffde55c312cb9']])check(p+' validated',hash(git('show',`${review}:docs/reports/verse-batch6/imac/${p}`))===h);
const trees={};for(const path of ['rora-frontend','rora-frontend/src','rora-frontend/android','rora-frontend/ios','backend-logic','shared']){trees[path]=git('rev-parse',`${source}:${path}`).toString().trim();check(path+' matches build',trees[path]===git('rev-parse',`HEAD:${path}`).toString().trim());}
const productDelta=git('diff','--name-only',reviewed,source,'--','rora-frontend/src','rora-frontend/android','rora-frontend/ios','backend-logic','shared').toString().trim().split('\n');check('only two CSS product files',JSON.stringify(productDelta)===JSON.stringify(['rora-frontend/src/verse-channel-hub.css','rora-frontend/src/verse-reader-phone.css']));
const audit=json('static-audit.json');check('all Command literals mapped and fallback equal',audit.colorDeclarations===348&&audit.opacityDeclarations===14&&audit.fallbackCssEqual);
const expected=['index','overview','insights','logs','resources','recipe','analytics','members','moderation','design','setup','diagnostics','state-samples','identity-editor'];
const sweeps=[];
for(const palette of ['night','daylight'])for(const scale of [100,200]){
 const browser=json(`browser-${palette}-${scale}.json`),native=json(`${palette}-${scale}-sweep.json`);
 for(const [kind,sweep] of [['browser',browser],['A16',native]]){
  check(`${palette}/${scale}/${kind} all surfaces`,JSON.stringify(sweep.results.map(r=>r.name))===JSON.stringify(expected));
  for(const r of sweep.results){check(`${palette}/${scale}/${kind}/${r.name} containment`,r.failures.length===0);check(`${palette}/${scale}/${kind}/${r.name} every text AA`,r.contrast.rows.length>0&&!r.contrast.failures.length&&!r.contrast.unsupported.length&&r.contrast.rows.every(t=>Number.isFinite(t.ratio)&&t.ratio>=4.5));}
 }
 for(const page of expected)check(`${palette}/${scale}/${page} A16 screenshot`,readFileSync(dir+`${palette}-${scale}-${page}.png`).subarray(1,4).toString()==='PNG');
 const setting=json(`${palette}-${scale}-scale-${scale}.json`),restore=json(`${palette}-${scale}-scale-restore.json`);
 check(`${palette}/${scale} measured text scale and unchanged system`,setting.measuredPx===16*scale/100&&setting.viewport.scale===1&&!setting.systemSettingsChanged);
 check(`${palette}/${scale} scale restored`,restore.measuredPx===16&&restore.properties.every(([,v])=>v===''));
 const summarize=sweep=>({surfaces:sweep.results.length,textRoles:sweep.results.reduce((s,r)=>s+r.contrast.rows.length,0),minimumContrast:Math.min(...sweep.results.flatMap(r=>r.contrast.rows.map(t=>t.ratio))),stateMinimum:Math.min(...sweep.results.find(r=>r.name==='state-samples').contrast.rows.map(t=>t.ratio)),failedBodies:sweep.results.filter(r=>['insights','moderation','diagnostics'].includes(r.name)).map(r=>({page:r.name,roles:r.contrast.rows.filter(t=>t.chain.some(c=>String(c.class).includes('is-tone-failed'))).map(t=>({text:t.text,ratio:t.ratio}))}))});
 sweeps.push({palette,scale,browser:summarize(browser),A16:summarize(native)});
}
const ordinarySha=hash(readFileSync('output/b6-unit-b-ordinary.apk')),fixtureSha=hash(readFileSync('output/b6-unit-b-fixture.apk')),installedSha=hash(readFileSync('output/b6-colors-installed.apk'));
check('ordinary installed exact artifact',ordinarySha===installedSha);
for(const n of ['build-fixture.txt','build-ordinary.txt']){const text=readFileSync(dir+n,'utf8');check(n+' mandatory checks',text.includes('17 files clean')&&text.includes('18/18 checks passed')&&text.includes('9568/9568 passed')&&text.includes('BUILD SUCCESSFUL'));}
check('signer unchanged',readFileSync(dir+'signer.txt','utf8').includes('2883ac8742823ca3e64e997597c4c6de5fca8b08052b011807841744a28b1556'));
const scan=json('artifact-scan.json');check('ordinary fixture absent',scan.apkSha256===ordinarySha&&scan.hostname==='localhost'&&!scan.fixtureMarkers.length);
const events=readFileSync(dir+'phone-events.jsonl','utf8').trim().split('\n').map(JSON.parse);check('four final-source native capture configurations',new Set(events.filter(r=>r.evidence==='source-binding'&&r.source===source&&r.fixtureSha256===fixtureSha).map(r=>r.palette+'/'+r.scale)).size===4);
let active;const captureProvenance={};for(const event of events){if(event.evidence==='source-binding')active=event;else if(event.file?.endsWith('.png')&&active)captureProvenance[event.file.replaceAll('\\','/').split('/').at(-1)]={source:active.source,artifact:active.fixtureSha256,at:event.at};}
for(const file of readdirSync(dir).filter(n=>n.endsWith('.png')))check(file+' exact capture source',captureProvenance[file]?.source===source&&captureProvenance[file]?.artifact===fixtureSha);
const before=json('before.json');for(const n of ['pre-fixture-preservation.json','interim-preservation.json','after.json']){const x=json(n);check(n+' whole journal/account/durable equality',JSON.stringify(x.accountIds)==='["30"]'&&x.journalHash===before.journalHash&&JSON.stringify(x.rows)===JSON.stringify(before.rows)&&JSON.stringify(x.localStorage)===JSON.stringify(before.localStorage));}
const ordinary=JSON.parse(json('ordinary-readback.json').value);check('ordinary clean origin and scale',ordinary.origin==='https://localhost'&&!ordinary.fixture&&ordinary.adjust===''&&ordinary.scale===null&&ordinary.zoom===1);
const final=json('final-status.json');check('launcher lock and forwards clear',final.topActivity.includes('launcher')&&!final.screen.keyboardShown&&!final.lock&&!final.forwards);
const files=readdirSync(dir).filter(n=>n!=='verification.json').sort().map(name=>({name,sha256:hash(readFileSync(dir+name))}));
const compact=x=>({at:x.at,accountIds:x.accountIds,drafts:x.rows.filter(r=>r.type==='draft').length,actions:x.rows.filter(r=>r.type!=='draft').length,journalHash:x.journalHash});
const result={source,reviewedSource:reviewed,reviewSource:review,trees,productDelta,staticAudit:audit,sweeps,captureProvenance,artifacts:{ordinarySha,fixtureSha,installedSha},checks:{passed:checks.length,names:checks},preservation:{before:compact(before),after:compact(json('after.json'))},finalSurface:final.topActivity,limits:['Isolated CSS text scaling, not system font settings','Telemetry components plus isolated CSS state specimens; not all command operation contracts','Configured cream/dark fixtures without arbitrary uploaded media behind text','Current iPhone colour-delta review pending; prior SLICE-01 through SLICE-04 passes carried'],followUp:'I6-C-CMD-01 engineering copy and legacy worded controls remain Unit C',ownerAccepted:false,files};
writeFileSync(dir+'verification.json',JSON.stringify(result,null,2)+'\n');process.stdout.write(JSON.stringify({source,checks:checks.length,files:files.length,sweeps,artifacts:result.artifacts})+'\n');
