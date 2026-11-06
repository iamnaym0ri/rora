// Owner-approved www-only redirect removal, after the exact-head web is READY.
// API reference: https://vercel.com/docs/rest-api/projects/update-a-project-domain
import fs from 'node:fs';import {BASE,save} from './migration-common.mjs';
const project='prj_po9DOI1n9vzgEDSFRXvxtwuGH2W0',team='team_oBTjV6MZEopkqZ9Bl3BlwVtJ',host='www.rorasocial.com';
const deployment=JSON.parse(fs.readFileSync(BASE+'/web/logs/W1-deployment.json'));
if(deployment.state!=='READY'||deployment.source!=='9f9cb21075d0e6c768a476b542d782cb301e5328')throw Error('exact web not READY');
const {token}=JSON.parse(fs.readFileSync('/home/iamnaym0ri/.local/share/com.vercel.cli/auth.json'));const headers={authorization:'Bearer '+token,'content-type':'application/json'};
const url=`https://api.vercel.com/v9/projects/${project}/domains/${host}?teamId=${team}`;
const pick=d=>({name:d.name,projectId:d.projectId,redirect:d.redirect??null,redirectStatusCode:d.redirectStatusCode??null,gitBranch:d.gitBranch??null,verified:d.verified});
async function get(){const r=await fetch(url,{headers,signal:AbortSignal.timeout(30000)});if(!r.ok)throw Error('domain read '+r.status);return pick(await r.json());}
const before=await get();if(before.name!==host||before.projectId!==project||!before.verified||before.gitBranch!==null||![null,'rorasocial.com'].includes(before.redirect))throw Error('www precondition mismatch');
save('web/www-before.json',{at:new Date().toISOString(),...before});
if(before.redirect!==null){
 if(fs.existsSync(BASE+'/web/www-change-request.json'))throw Error('www update already attempted; inspect state');
 save('web/www-change-request.json',{at:new Date().toISOString(),method:'PATCH',host,body:{redirect:null}});
 const r=await fetch(url,{method:'PATCH',headers,body:JSON.stringify({redirect:null}),signal:AbortSignal.timeout(30000)});if(!r.ok)throw Error('www update HTTP '+r.status);const after=pick(await r.json());save('web/www-change-response.json',{at:new Date().toISOString(),http:r.status,...after});
}
const after=await get();const pass=after.name===host&&after.projectId===project&&after.redirect===null&&after.gitBranch===null&&after.verified===true;save('web/www-after.json',{at:new Date().toISOString(),...after,pass});console.log(JSON.stringify({host,redirectBefore:before.redirect,redirectAfter:after.redirect,pass}));if(!pass)process.exitCode=1;
