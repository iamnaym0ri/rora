import {emitLegalCaseAlert} from '../shared/legalCaseAlerts.js';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {pruneClosedCaseSnapshots} from '../shared/legalCaseWorkflow.js';
import {assessCaseAlerts} from '../shared/legalCaseWatch.js';
import {logger} from '../shared/logger.js';
const directory=process.env.RORA_LEGAL_CASE_DIRECTORY;
try{
 const root=fileURLToPath(new URL('../../',import.meta.url));
 if(!path.isAbsolute(directory||'')||path.resolve(directory).startsWith(root))throw new Error('explicit_private_case_directory_required');
 const info=await fs.lstat(directory);if(!info.isDirectory()||info.isSymbolicLink()||(info.mode&0o077))throw new Error('private_case_directory_required');
 const read=async(name,fallback)=>{try{const file=path.join(directory,name),info=await fs.lstat(file);if(!info.isFile()||info.isSymbolicLink()||(info.mode&0o077))throw new Error('private_case_file_required');return await fs.readFile(file,'utf8');}catch(e){if(e.code==='ENOENT')return fallback;throw e;}};
 const expiry=await pruneClosedCaseSnapshots(directory);
 const items=(await read('cases.jsonl','')).split('\n').filter(Boolean).map(x=>JSON.parse(x));
 const prior=JSON.parse(await read('alert-state.json','{}'));
 const {state,summary}=await assessCaseAlerts(items,prior,{emit:emitLegalCaseAlert});
 const temp=path.join(directory,`alert-state.${process.pid}.tmp`);await fs.writeFile(temp,JSON.stringify(state)+'\n',{mode:0o600,flag:'wx'});await fs.rename(temp,path.join(directory,'alert-state.json'));
 const status={lastRunAt:new Date().toISOString(),nextDueAt:new Date(Date.now()+300000).toISOString(),...summary,...expiry};
 await fs.writeFile(path.join(directory,'watch-status.json'),JSON.stringify(status)+'\n',{mode:0o600});
 logger.info({...summary,...expiry,context:'legalCase.watch'},'Legal deadline check complete');
 if(summary.failed)process.exitCode=1;
}catch(error){
 // Parser/filesystem messages can contain private case text or paths.
 const safeCodes=new Set(['explicit_private_case_directory_required','private_case_directory_required','private_case_file_required','legal_case_index_busy']);
 const code=typeof error.code==='string'&&/^[A-Z0-9_]{1,40}$/.test(error.code)?error.code:safeCodes.has(error.message)?error.message:'legal_case_watch_failed';
 logger.error({code,context:'legalCase.watch'},'Legal deadline watcher failed; retry required');process.exitCode=1;
}
