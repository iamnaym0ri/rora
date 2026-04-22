// middlewares/requireAuth.js
import { supabase } from "../shared/db.js";
import { clearSessionUser, validateSessionUser } from "../roraArch/contracts/sessionGuard.js";
import { logger } from "../shared/logger.js";

async function getAccountBlock(userId) {
  const { data, error } = await supabase
    .from("moderation_subject_state")
    .select("visibility_state, metadata")
    .eq("subject_type", "user_profile")
    .eq("subject_id", String(userId))
    .maybeSingle();

  if (error) throw error;
  if (!data || data.visibility_state !== "removed") return null;

  const meta = data.metadata || {};
  if (meta.ban_type === "suspension" && meta.suspended_until) {
    const expiresAt = new Date(meta.suspended_until);
    if (expiresAt <= new Date()) {
      await supabase
        .from("moderation_subject_state")
        .update({
          visibility_state: "visible",
          decision_state: "clean",
          metadata: { ...meta, ban_type: "expired", lifted_at: new Date().toISOString() },
          updated_at: new Date().toISOString(),
        })
        .eq("subject_type", "user_profile")
        .eq("subject_id", String(userId));
      return null;
    }

    return {
      message: "Your account has been suspended.",
      code: "account_suspended",
      suspended_until: meta.suspended_until,
      appeal_eligible: true,
    };
  }

  return {
    message: "Your account has been permanently banned.",
    code: "account_banned",
    appeal_eligible: false,
  };
}

export default async function requireAuth(req, res, next) {
  const auth = await validateSessionUser(req, res, { useCache: true });
  if (!auth.ok) {
    const code = auth.reason === "missing_account" ? "session_user_missing" : "unauthorized";
    const message = auth.reason === "missing_account"
      ? "Your account no longer exists. Please sign in again."
      : "Unauthorized";
    return res.status(401).json({ message, code });
  }

  try {
    const accountBlock = await getAccountBlock(req.user.id);
    if (accountBlock) {
      await clearSessionUser(req, res);
      return res.status(403).json(accountBlock);
    }
  } catch (err) {
    logger.error(
      { err, userId: req.user?.id, context: "requireAuth.accountBlockCheck" },
      "Failed to verify account moderation state"
    );
    return res.status(503).json({
      message: "Unable to verify account status. Try again shortly.",
      code: "account_status_unavailable",
    });
  }

  next();
}
