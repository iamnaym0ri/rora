import {mediaRpc,runMediaCleanupSweep} from './mediaInvalidation.js';
import {logger} from '../shared/logger.js';
import {createMediaOperatorAlert} from './mediaOperatorAlert.js';

// Media delivery depends on installed removal protection, not on publication
// of a future policy. No positive result is cached across requests or rollbacks.
export async function assertMediaRuntimeReady(rpc=mediaRpc,env=process.env) {
  if(env.RORA_MEDIA_CLEANUP_SCHEDULER!=='true' || !env.CLOUDFLARE_PURGE_TOKEN || !env.CLOUDFLARE_ZONE_ID
    || !(env.RORA_MEDIA_REFERENCE_SECRET||env.SESSION_SECRET)
    || !(env.RORA_PUBLIC_MEDIA_ORIGIN||env.PUBLIC_API_URL||env.BASE_URL)) throw new Error('Media removal runtime not configured');
  if (await rpc('media_cache_runtime_ready_v1') !== true) throw new Error('Media cutover incomplete');
}
export function createMediaRuntimeBoundary({assertReady=assertMediaRuntimeReady}={}) {
  return async (_req,res,next)=>{
    try {await assertReady();return next();}
    catch {return res.status(503).set('Cache-Control','private, no-store').json({code:'media_cutover_pending',message:'Media is temporarily unavailable.'});}
  };
}
// A normal CDN drain (#2893): only the namespace purge is open, it is still `revoking` (not `retrying`), and no removal
// or object cleanup is waiting. Every media-authority change starts one; it clears by itself after the second pass, so
// it is logged as info and is not an operator alert. A drain still open after 45 minutes (over twice the longest normal
// episode seen, 20 minutes) is treated as stuck: warn and alert. Pending work, `retrying` and sweep failures are unchanged.
export const MEDIA_DRAIN_BACKSTOP_MS=45*60000;
export function classifyMediaSweep(result,openSince=null,at=Date.now()){
  const pending=Boolean(result?.pending);
  if(!pending&&!result?.invalidationPending)return 'idle';
  if(pending||result.invalidationState!=='revoking')return 'attention';
  return openSince!==null&&at-openSince>=MEDIA_DRAIN_BACKSTOP_MS?'stale':'draining';
}
export function startMediaCleanupScheduler({enabled=process.env.RORA_MEDIA_CLEANUP_SCHEDULER==='true',assertReady=assertMediaRuntimeReady,sweep=runMediaCleanupSweep,intervalMs=15000,log=logger,attention=createMediaOperatorAlert(),now=Date.now}={}) {
  if(!enabled)return {enabled:false,stop(){}};
  let running=false,stopped=false,openSince=null;
  const tick=async()=>{
    if(running||stopped)return;running=true;
    try {
      await assertReady();
      const result=await sweep({limit:5});
      const at=now();
      if(result.invalidationPending)openSince??=at;else openSince=null;
      const state=classifyMediaSweep(result,openSince,at);
      const fields={...result,context:'media.cleanup.scheduler'};
      if(state==='attention')log.warn(fields,'Media cleanup retry required');
      else if(state==='stale')log.warn({...fields,drainOpenMinutes:Math.floor((at-openSince)/60000)},'Media cleanup retry required');
      else if(state==='draining')log.info(fields,'Media cleanup draining');
      else log.info(fields,'Media cleanup heartbeat');
      try{await attention({pending:state==='attention',stale:state==='stale'});}
      catch{log.error({code:'media_cleanup_attention_failed',context:'media.cleanup.scheduler'},'Media operator notification failed; review directly');}
    }catch {
      log.error({code:'media_cleanup_sweep_failed',context:'media.cleanup.scheduler'},'Media cleanup needs operator attention');
      try{await attention({failed:true});}
      catch{log.error({code:'media_cleanup_attention_failed',context:'media.cleanup.scheduler'},'Media operator notification failed; review directly');}
    }
    finally{running=false;}
  };
  const timer=setInterval(tick,Math.max(10000,intervalMs));timer.unref?.();void tick();
  return {enabled:true,tick,stop(){stopped=true;clearInterval(timer);}};
}
