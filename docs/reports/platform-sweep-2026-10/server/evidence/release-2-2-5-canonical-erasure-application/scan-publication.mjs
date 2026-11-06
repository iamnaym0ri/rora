// Scan only the intended docs publication. Secret values are compared in memory, never emitted.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { env, require } from '../release-2-2-5-application/tools/db.mjs';
const BASE=new URL('.',import.meta.url).pathname;
const dotenv=require('dotenv');
const root='/home/iamnaym0ri/rora-ps-release22/wt/docs/reports/platform-sweep-2026-10/server';
const targets=[path.join(root,'evidence/release-2-2-5-canonical-erasure-application.md'),path.join(root,'evidence/release-2-2-5-canonical-erasure-application'),path.join(root,'evidence/release-2-2-5-canonical-erasure/ci-final.json'),path.join(root,'evidence/release-2-2-5-canonical-erasure/handoff.json')];
const secrets=new Set();
function add(value){ if(typeof value==='string'&&value.length>=16) secrets.add(value); }
for(const [k,v] of Object.entries({...env(),...dotenv.parse(fs.readFileSync('/home/iamnaym0ri/.config/rora-sweep/audit-db.env'))})){
 if(/TOKEN|SECRET|PASSWORD|KEY|DATABASE_URL|CONNECTION_STRING/i.test(k)) {
  add(v);
  try {const u=new URL(v); add(decodeURIComponent(u.password));}catch{}
 }
}
function authValues(o){if(!o||typeof o!=='object')return;for(const[k,v]of Object.entries(o)){if(/token|secret|password/i.test(k))add(v);if(v&&typeof v==='object')authValues(v);}}
for(const p of ['/home/iamnaym0ri/.railway/config.json','/home/iamnaym0ri/.local/share/com.vercel.cli/auth.json']) authValues(JSON.parse(fs.readFileSync(p,'utf8')));
add(fs.readFileSync('/home/iamnaym0ri/.config/rora-release/github-token','utf8').trim());
const key=fs.readFileSync('/home/iamnaym0ri/.config/rora-release/fingerprint-key');
add(key.toString('utf8').trim());add(key.toString('hex'));add(key.toString('base64'));
const patterns=[['private-key',/-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/],['github-token',/\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{50,})\b/],['jwt',/\beyJ[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}\b/],['postgres-credential',/postgres(?:ql)?:\/\/[^\s/:@]+:[^\s@]+@/]];
const files=[];
function walk(p){if(fs.lstatSync(p).isSymbolicLink())throw Error('Publication includes symlink');if(fs.statSync(p).isDirectory()){for(const n of fs.readdirSync(p))walk(path.join(p,n));}else files.push(p);}
for(const p of targets)walk(p);
const hits=[];
for(const p of files){const b=fs.readFileSync(p),s=b.toString('utf8');if([...secrets].some(v=>b.includes(Buffer.from(v))))hits.push({file:path.relative(root,p),rule:'known-secret-value'});for(const[name,rx]of patterns)if(rx.test(s))hits.push({file:path.relative(root,p),rule:name});}
const result={at:new Date().toISOString(),files:files.length,knownCredentialValues:secrets.size,patternChecks:patterns.length,findings:hits,pass:hits.length===0};
fs.writeFileSync(path.join(BASE,'publication-secret-scan.json'),JSON.stringify(result,null,2)+'\n');
process.stdout.write(JSON.stringify(result)+'\n');
if(hits.length)process.exitCode=1;
