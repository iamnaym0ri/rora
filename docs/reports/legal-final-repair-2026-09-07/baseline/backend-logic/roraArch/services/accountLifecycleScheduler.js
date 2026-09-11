import { supabase } from "../../shared/db.js";
import { runDeletionSweep } from './accountDeletionService.js';
import { logger } from '../../shared/logger.js';
// Explicit release switch prevents starting destructive work merely by checking
// out code. SQL claims coordinate multiple deployed scheduler instances.
export function startAccountLifecycleScheduler({ enabled = process.env.RORA_ACCOUNT_LIFECYCLE_SCHEDULER === 'true', sweep = runDeletionSweep, maintenance = async () => { const { data, error } = await supabase.rpc("prune_legal_expired_records_v1"); if (error || data?.failed) throw error || Object.assign(new Error("Retention failed"), { code: data.errorCode }); const eligibility = await supabase.rpc("prune_signup_eligibility_v1"); if (eligibility.error) throw eligibility.error; return data; }, intervalMs = 60_000 } = {}) {
  if (!enabled) return { enabled: false, stop() {} };
  let running = false;
  const tick = async () => {
    if (running) return;
    running = true;
    try {
      await maintenance();
      const result = await sweep();
      const fields = { due: result.due, purged: result.purged, failed: result.failed, skipped: result.skipped, context: 'accountLifecycle.scheduler' };
      if (result.failed) logger.error(fields, 'Account cleanup needs operator attention');
      else logger.info(fields, 'Account lifecycle heartbeat');
    } catch (error) { logger.error({ err: error, context: 'accountLifecycle.scheduler' }, 'Account lifecycle sweep failed'); }
    finally { running = false; }
  };
  const timer = setInterval(tick, Math.max(1000, intervalMs));
  timer.unref?.();
  void tick();
  return { enabled: true, stop() { clearInterval(timer); }, tick };
}
