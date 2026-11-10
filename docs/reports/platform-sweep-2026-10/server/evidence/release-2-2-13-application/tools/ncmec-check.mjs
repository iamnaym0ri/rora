// Release 2.2.13 NCMEC reporter mode, names and log only (new). Runs R2.2.13's rel.mjs `envnames` for the three NCMEC
// names (booleans: present or absent; no value is read or printed) and, with a deployment id, `rel.mjs logs <id>` for the
// "NCMEC reporter partly configured" warning (a count). Output: deploy/ncmec-<label>.json.
//   node ncmec-check.mjs <label> <expect: absent|present> [deploymentId]
import {execFileSync} from 'node:child_process';import fs from 'node:fs';import {save} from './db.mjs';
const [label,expect,dep]=process.argv.slice(2);if(!/^[a-z0-9-]+$/.test(label||'')||!['absent','present'].includes(expect))throw Error('usage: <label> <absent|present> [deploymentId]');
const REL='/home/iamnaym0ri/rora-ps-release2213/src/infra/release/rel.mjs',NAMES=['NCMEC_CYBERTIP_USERNAME','NCMEC_CYBERTIP_PASSWORD','NCMEC_CYBERTIP_ENVIRONMENT'];
const run=a=>JSON.parse(execFileSync('node',[REL,...a],{encoding:'utf8',env:{...process.env,RAIL_TOKEN:'cli'},cwd:'/home/iamnaym0ri/rora-ps-release2213/src'}).trim().split('\n').pop());
const e=run(['envnames',...NAMES]);if(e.step==='FAIL')throw Error('Railway: '+e.error);
const o={at:new Date().toISOString(),label,expect,names:e.names};
o.namesPass=NAMES.every(n=>e.names[n]===(expect==='present'));
if(dep){const l=run(['logs',dep,'NCMEC reporter partly configured','NCMEC']);if(l.step==='FAIL')throw Error('Railway: '+l.error);
 o.logs={deploymentId:dep,lines:l.lines,first:l.first,last:l.last,partlyConfigured:l.counts['NCMEC reporter partly configured'],ncmecLines:l.counts['NCMEC']};} // counts only: no log text is kept
o.pass=o.namesPass&&(!o.logs||(o.logs.partlyConfigured===0&&o.logs.lines>0));
save('deploy/ncmec-'+label+'.json',o);console.log(JSON.stringify(o));if(!o.pass)process.exitCode=1;
