import{execFileSync}from'node:child_process';import{readdirSync,readFileSync,writeFileSync}from'node:fs';import{createHash}from'node:crypto';
const root=new URL('../../../',import.meta.url),out=new URL('./',import.meta.url),prefix='docs/reports/codex-c7-client-batch-2026-10-12-evidence/';
const git=(...args)=>execFileSync('git',args,{cwd:root,maxBuffer:16*1024*1024});
const files=readdirSync(out).filter(name=>name!=='evidence-manifest.json').sort();
for(const name of files){if(!name.endsWith('.bundle')){const file=new URL(name,out);writeFileSync(file,readFileSync(file,'utf8').replace(/\r\n/g,'\n'))}if(name.endsWith('.json'))JSON.parse(readFileSync(new URL(name,out),'utf8'));}
git('add','--',prefix);
const entries=files.map(name=>{const path=prefix+name,bytes=git('show',':'+path);return{path,bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex'),git_blob:git('rev-parse',':'+path).toString().trim()}});
writeFileSync(new URL('evidence-manifest.json',out),JSON.stringify({source:'83cbad5a703c9b3f9600df0d21e36af24e942f06',convention:'Git-staged bytes; LF text, exact binary bundle; manifest excludes itself',entries},null,2)+'\n');
git('add','--',prefix+'evidence-manifest.json');
for(const entry of entries){const bytes=git('show',':'+entry.path);if(createHash('sha256').update(bytes).digest('hex')!==entry.sha256)throw Error(entry.path+' changed after hashing')}
