import { readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
const source=path.resolve(process.argv[2]);
assert.equal(execFileSync('git',['rev-parse','HEAD'],{cwd:source,encoding:'utf8'}).trim(),'9eea9318f00346b9be91948c2ade088aab3550ae');
const backend=path.join(source,'backend-logic'), local=path.dirname(fileURLToPath(import.meta.url));
const generated=path.join(backend,'.imac-review-fixtures');
mkdirSync(generated);
try {
 const fixture=readFileSync(path.join(backend,'tests/mainBatch5ChildSafety.test.mjs'),'utf8').replaceAll("'./helpers/","'../tests/helpers/");
 writeFileSync(path.join(generated,'history-boundaries.test.mjs'),fixture+readFileSync(path.join(local,'history-boundaries.append.mjs'),'utf8'));
 const r=spawnSync(process.execPath,[path.join(backend,'node_modules/vitest/vitest.mjs'),'run','.imac-review-fixtures','-t','REVIEW'],{cwd:backend,stdio:'inherit',env:{...process.env,NODE_ENV:'test',SUPABASE_URL:'http://127.0.0.1:9',SUPABASE_SERVICE_ROLE_KEY:'isolated-review-fixture'}});
 process.exitCode=r.status??1;
} finally {rmSync(generated,{recursive:true});}
