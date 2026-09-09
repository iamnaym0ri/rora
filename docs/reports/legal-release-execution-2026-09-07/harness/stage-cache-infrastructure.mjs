// Stage only. Never commit the Railway patch, deploy, purge or send mail.
import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
const dir=new URL('../',import.meta.url);
const privateRoot='/home/iamnaym0ri/.codex/rora-legal-release-2026-09-07/continuation-20260909/';
const project='694d97d3-76cc-4fac-a1e0-1c376221b722',environment='85b92c97-449a-42ec-9919-0be2d81e43b8',main='6c69ae7e-7a42-40a1-9cf7-45936d7e298c';
const cli=args=>JSON.parse(execFileSync('railway',args,{encoding:'utf8',timeout:45000,stdio:['ignore','pipe','pipe']}));
const savePrivate=(name,data)=>fs.writeFileSync(privateRoot+name,JSON.stringify(data,null,2)+'\n',{mode:0o600});
const staged=()=>cli(['api',`query { environmentStagedChanges(environmentId: "${environment}") { id status appliedAt patch(decryptVariables: false) } }`,'--compact']);
const before=cli(['environment','config','--environment',environment,'--json']);
savePrivate('predeployment-runtime-before.json',before);
const status=cli(['status','--json']);savePrivate('predeployment-status-before.json',status);
assert.equal(status.id,project);
const instances=status.environments.edges.find(x=>x.node.id===environment).node.serviceInstances.edges.map(x=>x.node);
const runtime=instances.find(x=>x.serviceId===main);assert.equal(runtime.serviceName,'rora');assert.equal(runtime.startCommand,'node server.js');
const prior=staged();savePrivate('predeployment-staged-before.json',prior);
const changes={
 'source.rootDirectory':'/',
 'build.builder':'DOCKERFILE',
 'build.dockerfilePath':'infra/legal-release/backend.Dockerfile',
 'build.buildCommand':null,
 'build.watchPatterns':['/backend-logic/**','/shared/**','/infra/legal-release/**'],
 'deploy.startCommand':'node server.js',
 'variables.RORA_MEDIA_CLEANUP_SCHEDULER.value':'true',
 'variables.RORA_MEDIA_ALERT_EMAIL.value':'rora-contact@rorasocial.com',
};
const servicePatch={};
for(const [path,value] of Object.entries(changes)){
 const parts=path.split('.');let target=servicePatch;
 for(const part of parts.slice(0,-1))target=target[part]??=( {} );
 target[parts.at(-1)]=value;
}
// CLI environment edit reported no changes for a nonempty diff. Use its
// documented stage-only API, merging only these fields; never commit it.
const receipt=cli(['api','mutation($environmentId:String!,$input:EnvironmentConfig!) { environmentStageChanges(environmentId:$environmentId,input:$input,merge:true) { id status appliedAt } }','--variables',JSON.stringify({environmentId:environment,input:{services:{[main]:servicePatch}}}),'--compact']);
savePrivate('predeployment-stage-result.json',receipt);
const after=staged();savePrivate('predeployment-staged-after.json',after);
const patch=after.data?.environmentStagedChanges||after.environmentStagedChanges||after;
assert.equal(patch.appliedAt,null);assert.ok(patch.patch.services[main]);
const live=cli(['environment','config','--environment',environment,'--json']);savePrivate('runtime-config.json',live);
assert.deepEqual(live,before,'Staging must not modify committed environment configuration');
const finalStatus=cli(['status','--json']);savePrivate('predeployment-status-after.json',finalStatus);
const finalInstances=finalStatus.environments.edges.find(x=>x.node.id===environment).node.serviceInstances.edges.map(x=>x.node);
for(const x of instances)assert.deepEqual(finalInstances.find(y=>y.serviceId===x.serviceId)?.activeDeployments.map(y=>y.id),x.activeDeployments.map(y=>y.id),'No deployment changes');
const vars=before.services[main].variables;
const value=name=>typeof vars[name]==='string'?vars[name]:vars[name]?.value;
const report={at:new Date().toISOString(),project,environment,main,stagedOnly:true,patchId:patch.id,patchStatus:patch.status,appliedAt:patch.appliedAt,changes,committedConfigurationUnchanged:true,activeDeploymentIdsUnchanged:true,
 mainDeployment:runtime.activeDeployments.map(x=>({id:x.id,status:x.status})),
 configuration:{purgeTokenPresent:!!value('CLOUDFLARE_PURGE_TOKEN'),correctZone:value('CLOUDFLARE_ZONE_ID')==='d1343ab529fc97ee0f1281eca178a637',signingConfigured:!!(value('RORA_MEDIA_REFERENCE_SECRET')||value('SESSION_SECRET')),originConfigured:!!(value('RORA_PUBLIC_MEDIA_ORIGIN')||value('PUBLIC_API_URL')||value('BASE_URL')),emailProviderConfigured:!!(value('RESEND_API_KEY')&&value('EMAIL_FROM_ADDRESS'))},
 nodeCrons:instances.filter(x=>x.cronSchedule&&['npm run compute:verseStats','npm run compute:audienceDaily','npm run fetch:licensedAssets'].includes(x.startCommand)).map(x=>({id:x.serviceId,name:x.serviceName,startCommand:x.startCommand,cronSchedule:x.cronSchedule,source:x.latestDeployment?.meta?.serviceManifest?.build,root:x.latestDeployment?.meta?.rootDirectory,changed:false})),
 operatorRoute:{recipient:'rora-contact@rorasocial.com',transport:'existing transactional Resend sender',activated:false,mailSent:false,deliveryAndAbsenceCoverageObserved:false},
 docs:['https://docs.railway.com/cli/environment','https://docs.railway.com/deployments/staged-changes']};
fs.writeFileSync(new URL('predeployment-infrastructure-stage.json',dir),JSON.stringify(report,null,2)+'\n');
process.stdout.write(JSON.stringify({patchId:report.patchId,stagedOnly:true,committedConfigurationUnchanged:true,activeDeploymentIdsUnchanged:true,nodeCrons:report.nodeCrons,configuration:report.configuration})+'\n');
