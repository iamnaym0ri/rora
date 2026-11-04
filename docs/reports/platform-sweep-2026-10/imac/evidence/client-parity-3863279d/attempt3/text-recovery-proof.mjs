import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
const source=fs.readFileSync(path.join(process.argv[2] || process.cwd(),'rora-frontend/src/platform/useComposerStages.js'),'utf8');
const begin=source.indexOf('async post(endpoint, form, config) {');
const end=source.indexOf('\n    },',begin);
assert(begin>=0&&end>begin);
const method=source.slice(begin,end)+'\n}';
let calls=[],freezes=0;
const axios={post:async(endpoint,body)=>{calls.push({endpoint,body});throw Object.assign(new Error('fixture unknown delivery'),{code:'ERR_CANCELED'});}};
const actual=Function('enabled','axios','composerStages','return (async function '+method.slice(6)+');')(true,axios,{freeze(){freezes++;}});
const meta={verseId:1,verseType:'aesthetics',caption:'[sweep-test] fixture only',visibility:'only_me',mediaMeta:[]};
for(let i=0;i<2;i++){const form=new FormData();form.append('meta',JSON.stringify(meta));await assert.rejects(actual('/verses/aesthetic/posts/create',form,{}),/fixture unknown delivery/);}
assert.equal(calls.length,2);assert.notEqual(calls[0].body,calls[1].body);assert.equal(freezes,0);
console.log(JSON.stringify({proof:'source/fixture, no HTTP or phone writes',realHookMethod:true,enabled:true,zeroFiles:true,attempts:2,directAxiosCalls:calls.length,distinctFormData:true,durableFreezeCalls:freezes,unknownPropagatesToCaller:true,verdict:'text-only path bypasses media recovery before every direct create'},null,2));
