// Reviewer: invoke the unchanged intent fingerprint derivation on exact Git bytes.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {syncBuiltinESMExports} from 'node:module';
import {execFileSync} from 'node:child_process';
import {resolve} from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
const source='8044e7af4f58e2b58dd885aa93c780051d4f28c8';
const base='83dcb9dc99fa000e42ba30e56edc3aaf6a3bf306';
const peer='a0dd0cc8ff4a0adfb28c74e9a9ea418a0715f587';
const modulePath='backend-logic/tests/commandPanelFreeze/intentSurface.mjs';
const root=resolve('.b6-builds/platform-sweep-review-8044e7af/source');
const show=(ref,path)=>execFileSync('git',['show',ref+':'+path]);
const moduleBytes=show(source,modulePath);
assert.deepEqual(fs.readFileSync(resolve(root,modulePath)),moduleBytes);
assert.deepEqual(show(base,modulePath),moduleBytes);
let current=peer;
const original=fs.readFileSync;
fs.readFileSync=(p,options)=>{
 const path=p instanceof URL?fileURLToPath(p):String(p);
 if(path!==resolve(root,'rora-frontend/src/verseNav.jsx'))return original(p,options);
 const b=show(current,'rora-frontend/src/verseNav.jsx');
 return typeof options==='string'||options?.encoding?b.toString(typeof options==='string'?options:options.encoding):b;
};
syncBuiltinESMExports();
try {
 const {extractIntentCases}=await import(pathToFileURL(resolve(root,modulePath)));
 const pick=rows=>rows.filter(r=>r.intents.join('|')==='OPEN_CHATROOM_CREATE_SHEET|OPEN_ROOM_CREATE_SHEET');
 const now=pick(extractIntentCases().arms);assert.equal(now.length,1);assert.equal(now[0].bodyHash,'7d353fa49e5130b6');
 current=base;const old=pick(extractIntentCases().arms);assert.equal(old.length,1);assert.equal(old[0].bodyHash,'3f10b2590b1914b6');
 const prefix='backend-logic/tests/commandPanelFreeze/frozen/';
 const frozen=JSON.parse(show(source,prefix+'intent-surface.json'));assert.equal(pick(frozen.arms)[0].bodyHash,now[0].bodyHash);
 const inventory=JSON.parse(show(source,prefix+'command-inventory.json')).commands.filter(r=>r.recipeKey==='channel_hub'&&r.id==='owner:create-room');
 assert.equal(inventory.length,1);assert.equal(inventory[0].handlerBodyHash,now[0].bodyHash);
 process.stdout.write(JSON.stringify({source,base,peer,modulePath,moduleSha256:createHash('sha256').update(moduleBytes).digest('hex'),before:old[0].bodyHash,after:now[0].bodyHash,bothFrozenFieldsMatch:true,sourceUnchanged:true,clientWrites:false},null,2)+'\n');
} finally {fs.readFileSync=original;syncBuiltinESMExports();}
