// Independent consumer-boundary test. Uses real compiler and actual client callbacks;
// no DOM, production service, database, or physical evidence.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import path from 'node:path';
const root=process.cwd();
const checkout=path.join(root,'.b6-builds/client-review-c0d3fcfe');
const require=createRequire(import.meta.url);
const {compileVersePayload}=require(path.join(checkout,'backend-logic/verseArch/templateCompiler/compiler.cjs'));
const {sourceFunction}=await import(path.join(checkout,'rora-frontend/tests/contracts/cpSourceHarness.mjs'));
const fixtures=JSON.parse(readFileSync(path.join(checkout,'rora-frontend/tests/fixtures/verse-cp0607-payloads.json')));
for(const [recipe,payload] of Object.entries(fixtures))test(`${recipe}: compiled Design update preserves description/archetype/navigation without live builder_config`,()=>{
 const config={...payload.manifest.builderSurface,tagline:'Current saved tagline',description:'Current saved description'};
 const result=compileVersePayload('aesthetic_club',config,{verseId:9700});
 assert.equal(result.valid,true,JSON.stringify(result.errors));
 let raw={verse:structuredClone(payload)};
 const apply=sourceFunction('verseNav.jsx','applyVerseUpdate',{setRawPayload:fn=>{raw=fn(raw);}});
 apply({compiled_payload:result.payload,builder_config:{tagline:'FROZEN',description:'FROZEN',archetype:'FROZEN',designProfile:{navigationSkin:'FROZEN'}}});
 assert.equal(Object.hasOwn(raw.verse,'builder_config'),false);
 const manifest=raw.verse.manifest;
 const description=sourceFunction('commands/commandInformation.js','verseDescription');
 assert.equal(description(raw,manifest),'Current saved tagline');
 for(const name of ['resolveArchetype','resolveNavigationSkin']){
  const value=sourceFunction('commands/commandRegistry.js',name)({manifest,rawPayload:raw});
  assert.ok(value,name);assert.notEqual(value,'FROZEN');
 }
 assert.deepEqual(manifest.recipe.designProfile,result.payload.manifest.recipe.designProfile);
});
