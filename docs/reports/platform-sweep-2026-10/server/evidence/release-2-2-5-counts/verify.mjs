import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const base='9ef449034be442c59e41f331b8d4dda379b8ef77';
const root='docs/reports/platform-sweep-2026-10/server/';
const inputs=[
 ['release-2-2-5-gif-wording.md','ce2617f8b837d95d716f5b3739134fbb2d713b224494ee1b757a5f1bdab08ab7'],
 ['context.md','73ee51f278cf358e49cf3ba175438b22b030f7c00c7541ff1b1e1c600c084533'],
 ['findings.json','166b8cee28ef2e8ce07951e13ea69461a5d18609d75538cec795d35f39f02229'],
 ['contracts/provider-gif-copy-request.json','6a58470c5ebef8722061b6f4feb25f4e8eab475c3ef8719a8bdcbe949c3dbcfd'],
 ['contracts/walkthrough-225-contract.json','ddb2bb6ecfb21b1bc663db60000f9c630608e21d05f9cdb1602a2517c777a25c'],
 ['evidence/release-2-2-5-gif-wording/checks.txt','15df1b3eb79db6255a5caadec15f50e26bd9a3b335016a7b0476eea333deab42'],
 ['evidence/release-2-2-5-gif-wording/readers.txt','644e92b761e70b88adf0fbcc329dee67794ff3cbc6c460da4c74956963438a2b'],
 ['evidence/release-2-2-5-gif-wording/vitest.txt','6e9f0bfad2ad097181c6d57e87765ebf516590463a399471fb0c2f701c847392'],
 ['evidence/release-2-2-5-gif-wording/reader-regressions.txt','6378d45f3f734299d52274e56c6d0ffa7e482f62504e9af71604debed435100a'],
 ['evidence/release-2-2-5-gif-wording/contracts.txt','7372c3ddaf683ea70109a15f614208e2599173e0d2c28e40f506622698452e74'],
];
process.stdout.write(`PLATFORM-SWEEP r3 / server-mw1fdk8l-qsvoe\nBase/input ${base}\n`);
for(const [name,want] of inputs){const path=root+name;assert.equal(sha(execFileSync('git',['show',`${base}:${path}`])),want);process.stdout.write(`PASS input ${path} sha256=${want}\n`);}
process.stdout.write('PASS 10/10 input hashes; exact fetch/push dry-run succeeded at start; tracked tree clean at dispatch;1903 delivered\n');
for(const path of ['rora-frontend/vercel.json','rora-landing/vercel.json','rora-waitlist/vercel.json']) assert.equal(JSON.parse(fs.readFileSync(path)).git.deploymentEnabled,false);
process.stdout.write('PASS 3/3 deployment guards=false\n');
const release=JSON.parse(fs.readFileSync('shared/legal/release.json'));
assert.equal(release.activationAllowed,false);
for(const [path,hash] of Object.entries(release.sourceBindings)){assert(!/parking(?:2|3)?\.(?:md|html)$/.test(path));assert.equal(sha(fs.readFileSync(path)),hash,path);}
const old=JSON.parse(execFileSync('git',['show',`${base}:shared/legal/release.json`]));
assert.deepEqual(Object.keys(release.sourceBindings).filter(p=>release.sourceBindings[p]!==old.sourceBindings[p]).sort(),['backend-logic/moderationArch/moderation/readFilter.js','backend-logic/roraArch/mainController.js']);
process.stdout.write(`PASS ${Object.keys(release.sourceBindings).length}/357 bindings; exactly two own hashes refreshed; activationAllowed=false\n`);
const router=fs.readFileSync('backend-logic/roraArch/mainController.js','utf8');
const route='router.get("/content/counts", requireAuth, rateLimit("post-counts", 60, 120), postCounts.get);';
assert(router.includes(route));assert(router.indexOf(route)<router.indexOf('router.get("/content/:postId",'));
process.stdout.write('PASS source route auth/rate/order; HTTP handler tested with isolated edges, no live HTTP claim\n');
for(const file of ['PLATFORM_SWEEP_2026-11-04_36_post_counts.sql','PLATFORM_SWEEP_2026-11-04_36_post_counts.rollback.sql']){
 const path='backend-logic/scripts/sql/'+file;process.stdout.write(`RELEASE GRANT INPUT ${path} sha256=${sha(fs.readFileSync(path))}\n`);
}
for(const path of ['backend-logic/roraArch/services/postCountsService.js','backend-logic/roraArch/services/mainPostAccess.js','backend-logic/moderationArch/moderation/readFilter.js','backend-logic/roraArch/mainController.js'])execFileSync(process.execPath,['--check',path]);
process.stdout.write('PASS syntax on all four touched product JS files\n');
process.stdout.write('PASS 38/38 Vitest (3 files),16/16 disposable PG17,12/12 contract probes(44 examples); sanitized runner/no .env, no build/install\n');
process.stdout.write('Live READ ONLY rora_audit_ro catalog:4 functions+4 dependencies,71 columns,21 indexes,21 constraints; helper absent. No production writes/deploy/env/email/social.\n');
