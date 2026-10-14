import fs from 'node:fs';
import crypto from 'node:crypto';
import {createRequire} from 'node:module';
export const require=createRequire('/home/iamnaym0ri/projects/rora-feed-batch2/backend-logic/package.json');
const local=require('dotenv').parse(fs.readFileSync('/home/iamnaym0ri/projects/rora/backend-logic/.env'));
export const P='694d97d3-76cc-4fac-a1e0-1c376221b722',E='85b92c97-449a-42ec-9919-0be2d81e43b8',API='6c69ae7e-7a42-40a1-9cf7-45936d7e298c';
export const S='d075861bf4a0d3281db2665fad7e68f73e6e1e84',OLD='ad5159af8b7157ff8a38319a364ca6b833403191',PRIOR='fe533e38-79d6-45c8-8d87-c2d6662582e5';
export const dir='/home/iamnaym0ri/projects/rora-feed-batch2-r10/docs/reports/feed-batch2-release-evidence';
fs.mkdirSync(dir,{recursive:true});
export const must=(v,label)=>{if(!v)throw Error(label)};
export const save=(name,v)=>fs.writeFileSync(dir+'/'+name,JSON.stringify(v,null,2)+'\n');
export async function gql(query,variables={}){
 const r=await fetch('https://backboard.railway.com/graphql/v2',{method:'POST',headers:{authorization:`Bearer ${local.BUILD_RAILWAY_TOKEN}`,'content-type':'application/json','user-agent':'Rora-Feed2-authorized-api-rollout/1'},body:JSON.stringify({query,variables}),signal:AbortSignal.timeout(30000)});
 const b=await r.json();must(r.ok&&!b.errors,'Railway request failed: '+(b.errors?.[0]?.message||r.status));return b.data;
}
export async function runtime(){return (await gql('query($p:String!,$e:String!,$s:String!){variables(projectId:$p,environmentId:$e,serviceId:$s)}',{p:P,e:E,s:API})).variables}
export const deployment=async id=>(await gql('query($id:String!){deployment(id:$id){id status canRollback canRedeploy meta}}',{id})).deployment;
export function safeDeployment(d){return {id:d.id,status:d.status,sha:d.meta?.commitHash??null,canRollback:d.canRollback,canRedeploy:d.canRedeploy}}
export async function services(){return (await gql('query($p:String!){project(id:$p){environments{edges{node{id serviceInstances{edges{node{serviceId serviceName latestDeployment{id status meta} activeDeployments{id status meta}}}}}}}}}',{p:P})).project.environments.edges.find(x=>x.node.id===E).node.serviceInstances.edges.map(x=>({id:x.node.serviceId,name:x.node.serviceName,latest:x.node.latestDeployment?safeDeployment(x.node.latestDeployment):null,active:x.node.activeDeployments.map(safeDeployment)}));}
export async function apiGuard(){const d=await gql('query($p:String!,$e:String!,$s:String!){deploymentTriggers(projectId:$p,environmentId:$e,serviceId:$s){edges{node{id}}}}',{p:P,e:E,s:API});must(d.deploymentTriggers.edges.length===0,'Automatic API deployment trigger present');return {automaticTriggers:0}}
export function fingerprint(v){const p='/tmp/rora-feed-batch2-final/private-fingerprint-key';if(!fs.existsSync(p))fs.writeFileSync(p,crypto.randomBytes(32),{mode:0o600});return crypto.createHmac('sha256',fs.readFileSync(p)).update(JSON.stringify(v,(key,val)=>val&&typeof val==='object'&&!Array.isArray(val)?Object.fromEntries(Object.entries(val).sort(([a],[b])=>a.localeCompare(b))):val)).digest('hex')}
export async function health(){const r=await fetch('https://api.rorasocial.com/health',{signal:AbortSignal.timeout(30000)});const b=await r.json();return {httpStatus:r.status,status:b.status,deployedSha:b.deployedSha,source:b.source}}
export function operatorEnvironment(v){const live=new URL(v.DATABASE_URL),op=new URL(local.DATABASE_URL);const privateDb=live.hostname.endsWith('.railway.internal'),privateRest=new URL(v.SUPABASE_URL).hostname.endsWith('.railway.internal');if(privateDb)must(live.username===op.username&&live.password===op.password&&live.pathname===op.pathname,'Database operator route credentials mismatch');if(privateRest)must(v.SUPABASE_SERVICE_ROLE_KEY===local.SUPABASE_SERVICE_ROLE_KEY,'REST operator route credentials mismatch');return {...v,DATABASE_URL:privateDb?local.DATABASE_URL:v.DATABASE_URL,SUPABASE_URL:privateRest?local.SUPABASE_URL:v.SUPABASE_URL}}
export async function db(v){const e=operatorEnvironment(v),c=new(require('pg').Client)({connectionString:e.DATABASE_URL,application_name:'rora_feed2_bounded_read_verification',connectionTimeoutMillis:15000,query_timeout:15000});await c.connect();return c}
