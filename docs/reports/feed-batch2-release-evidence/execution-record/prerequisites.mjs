import fs from 'node:fs';
import crypto from 'node:crypto';
import {runtime,services,deployment,safeDeployment,apiGuard,health,fingerprint,save,must,db,S,OLD,PRIOR,API} from './runtime.mjs';
const out={phase:'S3_API_ONLY_PREREQUISITES',startedAt:new Date().toISOString(),source:S,readOnly:true,sqlRpcChanges:false,combinedR:'661e7e18fcdbefe510989743f874a9d2d2e8748c',clientReview:'6e30f60269090f61f57121a1219c7496056905de',backendReview:'82cd6e07a3cfe49e119de239a13a9dd19546cc76'};
try {
 const vars=await runtime();must(vars.SESSION_SECRET&&vars.DATABASE_URL&&vars.SUPABASE_SERVICE_ROLE_KEY,'Missing required runtime bindings');
 const old=JSON.parse(fs.readFileSync('/home/iamnaym0ri/projects/rora-feed-batch2/docs/reports/feed-batch1-release-evidence/production-prerequisites.json'));
 const oldHash=crypto.createHmac('sha256',fs.readFileSync('/tmp/rora-feed-batch1-rollout/fingerprint-key')).update(JSON.stringify(Object.fromEntries(Object.entries(vars).sort(([a],[b])=>a.localeCompare(b))))).digest('hex');
 out.configuration={fingerprint:fingerprint(vars),keyCount:Object.keys(vars).length,unchangedSinceVerifiedPriorDeployment:oldHash===old.configuration.fingerprint};must(out.configuration.unchangedSinceVerifiedPriorDeployment,'Configuration differs from verified prior API; rollback environment equivalence unproven');
 const prior=await deployment(PRIOR);out.prior=safeDeployment(prior);out.priorImageDigestPresent=typeof prior.meta?.imageDigest==='string';out.priorManifestFingerprint=fingerprint(prior.meta?.serviceManifest);
 must(prior.status==='SUCCESS'&&prior.meta?.commitHash===OLD&&prior.canRollback&&out.priorImageDigestPresent,'Prior exact API unavailable as rollback');
 must(prior.meta?.serviceManifest?.build?.dockerfilePath==='infra/legal-release/backend.Dockerfile','Unexpected API Dockerfile');
 out.services=await services();must(out.services.find(s=>s.id===API)?.active.some(d=>d.id===PRIOR&&d.status==='SUCCESS'&&d.sha===OLD),'Prior exact API not active');
 out.health=await health();must(out.health.httpStatus===200&&out.health.status==='ok'&&out.health.deployedSha===OLD,'Prior runtime source or health mismatch');out.guard=await apiGuard();
 const c=await db(vars);try{await c.query('BEGIN READ ONLY');out.fixture=(await c.query("SELECT r.id,r.role,r.is_minor,(SELECT count(*)::int FROM push_installations i WHERE i.user_id=r.id AND i.disabled_at IS NULL AND i.detached_at IS NULL) attached_installations FROM rora r WHERE r.id=50")).rows[0];must(out.fixture?.role==='user'&&out.fixture.is_minor===false&&out.fixture.attached_installations===0,'Existing read fixture50 no longer phone-less ordinary account');out.fixtureMemberships=(await c.query("SELECT verse_id,status FROM verse_memberships WHERE user_id=50 AND status='active' ORDER BY verse_id LIMIT 10")).rows;must(out.fixtureMemberships.some(x=>Number(x.verse_id)===218),'Known fixture Reader membership unavailable');await c.query('ROLLBACK');}finally{await c.end()}
 out.status='PASS';
} catch(e){out.status='FAIL';out.error={message:e.message,code:e.code??null};process.exitCode=1;}
out.finishedAt=new Date().toISOString();save('production-prerequisites.json',out);console.log(JSON.stringify({status:out.status,prior:out.prior,configuration:out.configuration,guard:out.guard,fixtureMemberships:out.fixtureMemberships,error:out.error}));
