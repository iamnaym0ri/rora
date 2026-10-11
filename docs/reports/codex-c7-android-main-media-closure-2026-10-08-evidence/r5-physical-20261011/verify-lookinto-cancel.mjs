import { readFileSync } from 'node:fs';
import { connect, finish, snapshot, assert } from './common.mjs';
const [entryFile, outputFile] = process.argv.slice(2);
assert.ok(entryFile && outputFile);
const before = JSON.parse(readFileSync(new URL(entryFile, import.meta.url)));
const out = { atUtc: new Date().toISOString(), case: 'LOOK-INTO-OWNER-CANCEL', build: 'pr-15', revision: 5,
  cancellationMethod: 'Controller ADB coordinate tap; owner separately confirmed closed-start action visibility', messageId: before.messageId, thread: before.thread, entryEvidence: entryFile };
let d;
try {
  d = await connect(out);
  out.editorGone = await d.ev(`!document.querySelector('.main-chat-inline-edit')`);
  out.messageHash = await d.ev(`(async()=>{
    const row=[...document.querySelectorAll('.main-chat-row.is-self')].find(r=>{let f=r[Object.keys(r).find(k=>k.startsWith('__reactFiber$'))];for(let i=0;f&&i<8;i++,f=f.return){if(f.key==='wrap-${before.messageId}')return true;}return false;});
    const text=row?.querySelector('.main-chat-text')?.textContent?.trim();if(typeof text!=='string')throw Error('Expected owned row unavailable');
    return [...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text)))].map(x=>x.toString(16).padStart(2,'0')).join('');
  })()`);
  out.originalTextUnchanged = out.messageHash === before.originalTextSha256;
  assert.ok(out.editorGone && out.originalTextUnchanged);
  out.state = await snapshot(d);
  assert.equal(out.state.actions, 0);
  const sorted = rows => [...rows].sort((a,b)=>a.keySha256.localeCompare(b.keySha256));
  assert.deepEqual(sorted(out.state.drafts), sorted(before.before.drafts));
  out.result = 'PASS_CONTROLLER_CANCEL_UNCHANGED';
} catch (error) { out.error = error.message; process.exitCode = 1; }
finally { finish(d,out,outputFile); }
process.stdout.write(JSON.stringify({result:out.result,error:out.error,editorGone:out.editorGone,unchanged:out.originalTextUnchanged})+'\n');
