import fs from 'node:fs';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
export const require = createRequire('/home/iamnaym0ri/projects/rora-feed-batch1/backend-logic/package.json');
const local = require('dotenv').parse(fs.readFileSync('/home/iamnaym0ri/projects/rora/backend-logic/.env'));
export const P='694d97d3-76cc-4fac-a1e0-1c376221b722', E='85b92c97-449a-42ec-9919-0be2d81e43b8', API='6c69ae7e-7a42-40a1-9cf7-45936d7e298c';
export const S='ad5159af8b7157ff8a38319a364ca6b833403191', OLD='b4642c052118e47f296f9373b494e0deb673d1ae';
export const dir='/home/iamnaym0ri/projects/rora-feed-batch1-r8/docs/reports/feed-batch1-release-evidence';
fs.mkdirSync(dir,{recursive:true});
export const must=(ok,label)=>{if(!ok)throw new Error(label)};
export async function gql(query,variables={}){
 const response=await fetch('https://backboard.railway.com/graphql/v2',{method:'POST',headers:{authorization:`Bearer ${local.BUILD_RAILWAY_TOKEN}`,'content-type':'application/json','user-agent':'Rora-Feed1-authorized-rollout/1'},body:JSON.stringify({query,variables}),signal:AbortSignal.timeout(30000)});
 const body=await response.json();must(response.ok&&!body.errors,'Railway request failed: '+(body.errors?.[0]?.message||response.status));return body.data;
}
export async function runtime(){return (await gql('query($p:String!,$e:String!,$s:String!){variables(projectId:$p,environmentId:$e,serviceId:$s)}',{p:P,e:E,s:API})).variables}
export async function services(){return (await gql('query($p:String!){project(id:$p){environments{edges{node{id serviceInstances{edges{node{serviceId serviceName latestDeployment{id status meta} activeDeployments{id status meta}}}}}}}}}',{p:P})).project.environments.edges.find(x=>x.node.id===E).node.serviceInstances.edges.map(x=>({id:x.node.serviceId,name:x.node.serviceName,latest:x.node.latestDeployment,active:x.node.activeDeployments})).map(s=>({...s,latest:s.latest?{id:s.latest.id,status:s.latest.status,sha:s.latest.meta?.commitHash??null}:null,active:s.active.map(d=>({id:d.id,status:d.status,sha:d.meta?.commitHash??null}))}))}
export async function apiGuard(){const d=await gql('query($p:String!,$e:String!,$s:String!){deploymentTriggers(projectId:$p,environmentId:$e,serviceId:$s){edges{node{id}}}}',{p:P,e:E,s:API});must(d.deploymentTriggers.edges.length===0,'API automatic deployment trigger exists');return {automaticTriggers:0}}
export function fingerprint(vars){const p='/tmp/rora-feed-batch1-rollout/fingerprint-key';if(!fs.existsSync(p))fs.writeFileSync(p,crypto.randomBytes(32),{mode:0o600});return crypto.createHmac('sha256',fs.readFileSync(p)).update(JSON.stringify(Object.fromEntries(Object.entries(vars).sort(([a],[b])=>a.localeCompare(b))))).digest('hex')}
export function routing(vars){const live=new URL(vars.DATABASE_URL),operator=new URL(local.DATABASE_URL);const privateRoute=live.hostname.endsWith('.railway.internal');if(privateRoute)must(live.username===operator.username&&live.password===operator.password&&live.pathname===operator.pathname,'Operator database route does not match API credentials/database');const restPrivate=new URL(vars.SUPABASE_URL).hostname.endsWith('.railway.internal');if(restPrivate)must(vars.SUPABASE_SERVICE_ROLE_KEY===local.SUPABASE_SERVICE_ROLE_KEY,'Operator REST route credential differs from API');return {operatorDatabaseRoute:privateRoute,operatorRestRoute:restPrivate,actualRuntimeCredentialsRetained:true}}
export function operatorEnvironment(vars){const r=routing(vars);return {...vars,DATABASE_URL:r.operatorDatabaseRoute?local.DATABASE_URL:vars.DATABASE_URL,SUPABASE_URL:r.operatorRestRoute?local.SUPABASE_URL:vars.SUPABASE_URL}}
export async function db(vars){const route=routing(vars);const c=new (require('pg').Client)({connectionString:route.operatorDatabaseRoute?local.DATABASE_URL:vars.DATABASE_URL,application_name:'rora_feed1_authorized_catalog',connectionTimeoutMillis:15000,query_timeout:30000});await c.connect();return c}
export async function rest(vars,path,options={}){const route=routing(vars);const base=route.operatorRestRoute?local.SUPABASE_URL:vars.SUPABASE_URL;const r=await fetch(base.replace(/\/$/,'')+'/rest/v1/'+path,{...options,headers:{apikey:vars.SUPABASE_SERVICE_ROLE_KEY,authorization:`Bearer ${vars.SUPABASE_SERVICE_ROLE_KEY}`,...options.headers},signal:AbortSignal.timeout(20000)});let body=await r.json().catch(()=>null);return {status:r.status,body}}
export async function health(){const r=await fetch('https://api.rorasocial.com/health',{signal:AbortSignal.timeout(30000)});return {httpStatus:r.status,...await r.json()}}
export const sha256=b=>crypto.createHash('sha256').update(b).digest('hex');
export const save=(name,value)=>fs.writeFileSync(dir+'/'+name,JSON.stringify(value,null,2)+'\n');
export const tableCatalogSQL="SELECT c.relname,c.relrowsecurity,c.relforcerowsecurity,c.relacl::text FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relname IN ('rora_comments','rora_posts','client_operation_receipts','client_operation_tombstones','verse_memberships','verse_sub_accounts','verse_recipe_instances') ORDER BY c.relname";
export const signatures=['public.create_reader_comment_v1(bigint,bigint,bigint,text,bigint)','public.create_showcase_comment_v1(bigint,bigint,bigint,text,bigint)','public.record_client_operation_v1()'];
export const wrapper='public.create_recipe_comment_reliable_v1(text,bigint,bigint,bigint,text,bigint,uuid,text)';
export async function functions(c){return (await c.query('SELECT p.oid::regprocedure::text signature,p.prosrc,p.prosecdef,p.proconfig,p.proacl::text,pg_get_functiondef(p.oid) definition FROM pg_proc p WHERE p.oid=ANY(ARRAY[to_regprocedure($1),to_regprocedure($2),to_regprocedure($3),to_regprocedure($4)]) ORDER BY signature',[...signatures,wrapper])).rows}
export const functionReceipt=rows=>rows.map(({prosrc,definition,...row})=>({...row,bodySha256:sha256(prosrc),definitionSha256:sha256(definition)}));
