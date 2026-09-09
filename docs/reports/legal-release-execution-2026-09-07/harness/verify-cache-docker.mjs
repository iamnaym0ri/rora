// The real built image, synthetic configuration, no external network or secrets.
import fs from 'node:fs';import path from 'node:path';import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';import {createHash} from 'node:crypto';
const root=path.resolve(new URL('../../../../',import.meta.url).pathname);
const image='rora-legal-release:20260909';
const docker=(args,options={})=>execFileSync('docker',args,{encoding:'utf8',timeout:45000,stdio:['ignore','pipe','pipe'],...options}).trim();
const sha=b=>createHash('sha256').update(b).digest('hex');
const inspection=JSON.parse(docker(['image','inspect',image]))[0];
assert.equal(inspection.Config.WorkingDir,'/app/backend-logic');assert.deepEqual(inspection.Config.Cmd,['node','server.js']);
assert.ok(inspection.Config.Env.every(x=>/^(PATH|NODE_VERSION|YARN_VERSION|NODE_ENV)=/.test(x)));
const common=['--network','none','--cpus','1','--cpuset-cpus','0','--memory','512m','--memory-swap','512m'];
const env=['-e','PORT=5000','-e','SUPABASE_URL=http://127.0.0.1:9','-e','SUPABASE_SERVICE_ROLE_KEY=synthetic-docker-service-role','-e','ALLOW_INSECURE_LOCAL_COOKIES=1'];
const secret=['-e','SESSION_SECRET=synthetic-docker-session-secret'];
const checks=[];let sourceFiles=[];
function one(name,args){return docker(['run','--rm',...common,'--name','rora-closure-'+name,...args]);}
const paths=one('contents',[image,'node','--input-type=module','-e',`
 import fs from 'node:fs';import {createHash} from 'node:crypto';
 const files=[];const dirs=['/app'];
 while(dirs.length){const d=dirs.pop();for(const e of fs.readdirSync(d,{withFileTypes:true})){
  const p=d+'/'+e.name;if(e.name==='node_modules')continue;
  if(e.isSymbolicLink())throw Error('unexpected source symlink');
  if(e.isDirectory()){dirs.push(p);continue;}
  if(/^\\.env|\\.(?:pem|key|dump|log)$/.test(e.name)||/\\/(?:docs|uploads|tests|scripts\\/sql)\\//.test(p))throw Error('private or excluded path');
  const b=fs.readFileSync(p);files.push({path:p.slice(5),sha256:createHash('sha256').update(b).digest('hex'),bytes:b.length});
 }}
 console.log(JSON.stringify(files));
`]);
sourceFiles=JSON.parse(paths).sort((a,b)=>a.path.localeCompare(b.path));
for(const f of sourceFiles)assert.equal(f.sha256,sha(fs.readFileSync(path.join(root,f.path))),f.path);
for(const p of ['backend-logic/server.js','backend-logic/mediaArch/mediaOperatorAlert.js','backend-logic/priv-portal-dist/index.html','shared/legal/catalog.json','shared/legal/release.json','shared/auth/birthdayPolicy.js'])assert.ok(sourceFiles.some(x=>x.path===p),p);
checks.push({name:'image source contents match reviewed files; required shared/admin included; private source paths excluded',passed:true,files:sourceFiles.length});
const deps=JSON.parse(one('dependencies',[image,'npm','ls','--omit=dev','--json']));assert.ok(deps.dependencies.express&&deps.dependencies.bcrypt);assert.ok(!deps.problems?.length);checks.push({name:'installed production dependencies resolve from lock',passed:true});
assert.equal(deps.dependencies.multer.version,'2.3.0');
one('upload-parser',[image,'node','--input-type=module','-e',fs.readFileSync(path.join(root,'backend-logic/tests/mediaUploadDependencies.contract.mjs'),'utf8')]);
checks.push({name:'patched production upload/query parser acceptance, limits and malformed-input survival',passed:true});
one('catalog',[image,'node','--input-type=module','-e',`import assert from 'node:assert/strict';import {assertLegalArtifactIntegrity,assertLegalReleaseReady} from '../shared/legal/releaseGuard.mjs';assertLegalArtifactIntegrity({verifySources:false});assert.throws(()=>assertLegalReleaseReady(),/not ready/);`]);
checks.push({name:'current selected catalog valid; future collection readiness remains blocked',passed:true});
const name='rora-closure-startup';
try{
 docker(['run','-d',...common,'--name',name,...env,...secret,image]);
 let listening=false;
 for(let i=0;i<60;i++){
  const log=docker(['logs',name]);if(log.includes('Server listening')){listening=true;break;}
  await new Promise(r=>setTimeout(r,250));
 }
 assert.ok(listening,'image must start');
 const health=JSON.parse(docker(['exec',name,'node','--input-type=module','-e',`const r=await fetch('http://127.0.0.1:5000/health');console.log(JSON.stringify({status:r.status,body:await r.json()}));`]));
 assert.equal(health.status,503);assert.equal(health.body.status,'degraded');assert.equal(health.body.checks.supabase,'unhealthy');assert.equal(health.body.checks.sessionStore,'unhealthy');
 checks.push({name:'direct image startup; unavailable dependencies honestly degraded',passed:true});
 const runtime=JSON.parse(docker(['inspect',name]))[0];assert.equal(runtime.HostConfig.NetworkMode,'none');assert.equal(runtime.HostConfig.Memory,536870912);
 docker(['stop','--time','12',name]);const stopped=JSON.parse(docker(['inspect',name]))[0];assert.equal(stopped.State.ExitCode,0);assert.equal(stopped.State.OOMKilled,false);
 checks.push({name:'SIGTERM clean shutdown',passed:true});
}finally{docker(['rm','-f',name]);}
for(const [name,withSecret,code,pattern] of [
 ['missing-secret',false,null,/SESSION_SECRET is required/],
 ['uncaught',true,"await import('./server.js');setTimeout(()=>{throw Error('synthetic-fatal-proof')},100)",/Uncaught Exception/],
 ['rejection',true,"await import('./server.js');setTimeout(()=>{Promise.reject(Error('synthetic-fatal-proof'))},100)",/Unhandled Rejection/],
]){
 let status=0,output='';
 try{output=one(name,[...env,...(withSecret?secret:[]),image,...(code?['node','--input-type=module','-e',code]:[])]);}
 catch(e){status=e.status;output=String(e.stdout||'')+String(e.stderr||'');}
 assert.equal(status,1,name);assert.match(output,pattern);
 if(withSecret)assert.match(output,/Backend shutdown started/);
 checks.push({name,passed:true,exitCode:status});
}
const report={at:new Date().toISOString(),imageId:inspection.Id,imageTag:image,imageBytes:inspection.Size,dockerfile:'infra/legal-release/backend.Dockerfile',dockerfileSha256:sha(fs.readFileSync(path.join(root,'infra/legal-release/backend.Dockerfile'))),ignoreSha256:sha(fs.readFileSync(path.join(root,'infra/legal-release/backend.Dockerfile.dockerignore'))),sourceDigest:sha(JSON.stringify(sourceFiles)),sourceFiles,workingDirectory:inspection.Config.WorkingDir,command:inspection.Config.Cmd,checks,syntheticOnly:true,network:'none',productionCredentialsPassed:false,codeDeployed:false,builderEvidence:'predeployment-builder-limits.json'};
fs.writeFileSync(new URL('../predeployment-docker-proof.json',import.meta.url),JSON.stringify(report,null,2)+'\n');
process.stdout.write(JSON.stringify({imageId:report.imageId,sourceDigest:report.sourceDigest,checks:checks.length,sourceFiles:sourceFiles.length,passed:true})+'\n');
