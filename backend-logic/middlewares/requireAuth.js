// middlewares/requireAuth.js
import { supabase } from "../shared/db.js";

export default function requireAuth(req, res, next) {
  if (!req.session || !req.session.user) {
    return res.status(401).json({ message: "Unauthorized" });
  }

  // normalize access
  req.user = req.session.user;

  // Async ban check — runs per request but doesn't block with await on the hot path.
  // Uses a lightweight cache on the session to avoid hitting DB every single request.
  const now = Date.now();
  const lastCheck = req.session._banCheckedAt || 0;
  const CHECK_INTERVAL_MS = 30 * 1000; // re-check every 30 seconds

  if (now - lastCheck > CHECK_INTERVAL_MS) {
    req.session._banCheckedAt = now;
    supabase
      .from("moderation_subject_state")
      .select("visibility_state, metadata")
      .eq("subject_type", "user_profile")
      .eq("subject_id", String(req.user.id))
      .maybeSingle()
      .then(({ data }) => {
        if (!data || data.visibility_state !== "removed") return;
        const meta = data.metadata || {};
        // If suspension has expired, don't kick them — login will auto-lift
        if (meta.ban_type === "suspension" && meta.suspended_until) {
          if (new Date(meta.suspended_until) <= new Date()) return;
        }
        // Destroy this session
        req.session.destroy(() => {});
      })
      .catch(() => { /* swallow — don't break requests on transient DB errors */ });
  }

  next();
}
