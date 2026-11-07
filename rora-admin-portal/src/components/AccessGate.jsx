import { usePortal } from "../portal/PortalContext.jsx";
import { formatTierLabel } from "../lib/format.js";

// The tiers each gated action requires. Mirrors ACTION_TIERS in
// `backend-logic/moderationArch/privilege/privilegePolicyGate.js`, which stays
// the authority — this is presentation only, and the server re-checks every
// call. Kept to the actions that appear on route gates.
const ACTION_TIERS = {
  view_moderation_stats: "mod", review_queue: "mod", handle_reports: "mod",
  review_appeals: "mod", view_user_history: "mod", view_own_audit: "mod",
  view_verse_envelope: "mod", view_platform_incidents: "mod",
  review_bug_reports: "admin", review_feedback: "admin", view_mod_performance: "admin",
  generate_transparency_report: "admin", view_mod_audit: "admin",
  manage_mods: "admin", adjust_policy_thresholds: "admin",
  view_username_reservations: "admin", view_backer_fulfillment: "admin",
  grant_backer_badge_manual: "admin", view_platform_health: "admin",
  view_platform_audience: "admin", view_platform_growth: "admin",
  view_support_services: "admin", view_control_plane: "admin",
  view_intelligence_economics: "admin", view_automation_policies: "admin",
  view_full_audit: "root", manage_admins: "root", create_policy_version: "root",
  activate_policy: "root", platform_kill_switch: "root",
  configure_signup_mode: "root", configure_waitlist_url: "root",
  configure_backer_claim_mode: "root", configure_email_sender_mode: "root",
  execute_username_confirmation_blast: "root", execute_username_reopen_blast: "root",
  generate_backer_code_batch: "root",
  record_cloudflare_csam_notice: "root",
};

const RANK = { mod: 1, admin: 2, root: 3 };

/**
 * R1 / F-14 — the refusal used to read "Your current privileged session cannot
 * access this screen" and stop there, so an operator could not tell "ask for
 * elevation" from "this does not exist".
 *
 * It now names the LOWEST tier that would grant the screen. That is safe to
 * say: the sidebar already reveals which destinations exist for which tier, so
 * naming the tier discloses nothing the navigation does not. What it must not
 * do — and does not — is describe the RESOURCE behind the gate or hint at what
 * is in it, and it must not imply that holding the tier grants authority over
 * any particular object: `getAvailableActions` is a pure function of tier, so
 * eligibility is never proof of authority over a specific target.
 */
export default function AccessGate({ anyOf = [], children }) {
  const { hasAnyAction, account } = usePortal();

  if (anyOf.length && !hasAnyAction(anyOf)) {
    const requiredTiers = anyOf.map((action) => ACTION_TIERS[action]).filter(Boolean);
    const lowest = requiredTiers.sort((a, b) => RANK[a] - RANK[b])[0] || null;

    return (
      <section className="screen-panel">
        <div className="panel-header">
          <div>
            <p className="eyebrow">Restricted</p>
            <h1>Not authorized</h1>
          </div>
        </div>
        <div className="empty-state">
          <p>
            This screen needs {lowest ? <strong>{formatTierLabel(lowest)}</strong> : "a capability"} access
            {lowest ? " or higher" : ""}. You are signed in as <strong>{formatTierLabel(account?.tier)}</strong>.
          </p>
          <p className="screen-note">
            Holding the tier is what makes the screen reachable. It is not, on its own, authority over any
            particular record — the server checks the action and the target on every request.
          </p>
        </div>
      </section>
    );
  }

  return children;
}
