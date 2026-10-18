import { readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
const source=path.resolve(process.argv[2]);
assert.equal(execFileSync('git',['rev-parse','HEAD'],{cwd:source,encoding:'utf8'}).trim(),'c27eca4c85f49fb0c5870e91fffe3cc37e6f6ac0');
const backend=path.join(source,'backend-logic'), local=path.dirname(fileURLToPath(import.meta.url));
const generated=path.join(backend,'.imac-review-fixtures');
mkdirSync(generated);
try {
 const fixture=readFileSync(path.join(backend,'tests/mainBatch5ChildSafety.test.mjs'),'utf8').replaceAll("'./helpers/","'../tests/helpers/");
 writeFileSync(path.join(generated,'child-safety.test.mjs'),fixture+readFileSync(path.join(local,'child-safety.append.mjs'),'utf8'));
 const share=readFileSync(path.join(backend,'tests/mainBatch5ShareAccess.test.mjs'),'utf8').replaceAll("'./helpers/","'../tests/helpers/")
  .replace('containedVerseIds: async () => new Set(h.contained)', 'containedVerseIds: async () => new Set(h.contained), containmentFor: async () => ({contained:false})');
 writeFileSync(path.join(generated,'share-link.test.mjs'),share+readFileSync(path.join(local,'share-link.append.mjs'),'utf8'));
 const r=spawnSync(process.execPath,[path.join(backend,'node_modules/vitest/vitest.mjs'),'run','.imac-review-fixtures','-t','REVIEW'],{cwd:backend,stdio:'inherit',env:{...process.env,NODE_ENV:'test',SUPABASE_URL:'http://127.0.0.1:9',SUPABASE_SERVICE_ROLE_KEY:'isolated-review-fixture'}});
 process.exitCode=r.status??1;
} finally {rmSync(generated,{recursive:true});}
