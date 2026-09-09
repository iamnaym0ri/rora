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
export function startMediaCleanupScheduler({enabled=process.env.RORA_MEDIA_CLEANUP_SCHEDULER==='true',assertReady=assertMediaRuntimeReady,sweep=runMediaCleanupSweep,intervalMs=15000,log=logger,attention=createMediaOperatorAlert()}={}) {
  if(!enabled)return {enabled:false,stop(){}};
  let running=false,stopped=false;
  const tick=async()=>{
    if(running||stopped)return;running=true;
    try {
      await assertReady();
      const result=await sweep({limit:5});
      const fields={...result,context:'media.cleanup.scheduler'};
      if(result.pending||result.invalidationPending)log.warn(fields,'Media cleanup retry required');
      else log.info(fields,'Media cleanup heartbeat');
      try{await attention({pending:!!(result.pending||result.invalidationPending)});}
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
