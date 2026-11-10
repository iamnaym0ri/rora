// Release 2.2.13: release-2-2-9-application/tools/pin-deployments-read.mjs (61f410be…) unchanged; earlier: release-2-2-8-application/tools/pin-deployments-read.mjs (b6a873c8…) (relative evidence path). Its header: Release 2.2.8 retarget of release-2-2-7-application/tools/pin-deployments-read.mjs 93cd6622… (unchanged code; evidence path is relative). Its header: Release 2.2.7 retarget of release-2-2-6-application/tools/pin-deployments-read.mjs 31d8bff5… (comment only; output -> ../deploy/pin-trigger-observations.jsonl). Read-only API deployment history for the approved prod-pin push. No variables or mutations.
import fs from 'node:fs';
const BASE=new URL('.',import.meta.url).pathname;
const u=JSON.parse(fs.readFileSync('/home/iamnaym0ri/.railway/config.json','utf8')).user;
const query='query($s:String!,$e:String!){deployments(first:12,input:{serviceId:$s,environmentId:$e}){edges{node{id status createdAt meta}}}}';
const r=await fetch('https://backboard.railway.com/graphql/v2',{method:'POST',headers:{authorization:'Bearer '+(u.accessToken||u.token),'content-type':'application/json'},body:JSON.stringify({query,variables:{s:'6c69ae7e-7a42-40a1-9cf7-45936d7e298c',e:'85b92c97-449a-42ec-9919-0be2d81e43b8'}}),signal:AbortSignal.timeout(30000)});
const b=await r.json();if(!r.ok||b.errors)throw Error('Railway read failed: '+(b.errors?.[0]?.message||r.status));
const out={at:new Date().toISOString(),deployments:b.data.deployments.edges.map(({node:d})=>({id:d.id,status:d.status,createdAt:d.createdAt,sha:d.meta?.commitHash??null,branch:d.meta?.branch??null}))};
fs.appendFileSync(BASE+'../deploy/pin-trigger-observations.jsonl',JSON.stringify(out)+'\n');console.log(JSON.stringify(out));
