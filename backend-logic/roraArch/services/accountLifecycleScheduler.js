import { supabase } from "../../shared/db.js";
import { runDeletionSweep } from './accountDeletionService.js';
import { logger } from '../../shared/logger.js';
import { assertLegalReleaseReady } from '../../../shared/legal/releaseGuard.mjs';
// Explicit release switch prevents starting destructive work merely by checking
// out code. SQL claims coordinate multiple deployed scheduler instances.
export function startAccountLifecycleScheduler({ enabled = process.env.RORA_ACCOUNT_LIFECYCLE_SCHEDULER === 'true', sweep = runDeletionSweep, maintenance = async () => { const { data, error } = await supabase.rpc("prune_legal_expired_records_v1"); if (error || data?.failed) throw error || Object.assign(new Error("Retention failed"), { code: data.errorCode }); const eligibility = await supabase.rpc("prune_signup_eligibility_v1"); if (eligibility.error) throw eligibility.error; const admin = await supabase.rpc("prune_reviewed_admin_records_v1", { p_limit: 100 }); if (admin.error) throw admin.error;
 const rights = await supabase.rpc("prune_closed_rights_records_v1", { p_limit: 100 }); if (rights.error) throw rights.error;
 if (admin.data?.overdueReviews || admin.data?.changedRequireReview || admin.data?.holdsRequireReview || rights.data?.reviewsDue || rights.data?.holdsDue || rights.data?.reopenedDue) logger.warn({ audit: admin.data, rights: rights.data, context: "accountLifecycle.retention" }, "Retention review needs operator attention");
 const audience = await supabase.rpc("prune_audience_snapshots_v1"); if (audience.error) throw audience.error;
 logger.info({ counts: admin.data, expiredAudience: audience.data, context: "accountLifecycle.retention" }, "Reviewed retention maintenance");
 return data; }, intervalMs = 60_000 } = {}) {
  if (!enabled) return { enabled: false, stop() {} };
  try { assertLegalReleaseReady(); }
  catch (error) {
    logger.error({ code: error.code, context: 'accountLifecycle.scheduler' }, 'Legal release prerequisites block lifecycle scheduling');
    return { enabled: false, blocked: true, stop() {} };
  }
  let running = false;
  const tick = async () => {
    if (running) return;
    running = true;
    try {
      assertLegalReleaseReady();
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
