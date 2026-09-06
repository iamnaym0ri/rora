import { LogOut, Menu, PencilLine, Plus, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import ErrorBoundary from "./ErrorBoundary.jsx";
import StatusBadge from "./StatusBadge.jsx";
import { formatCountdown, formatDateTime, formatTierLabel } from "../lib/format.js";
import { usePortal } from "../portal/PortalContext.jsx";

const NAV_GROUPS = [
  [
    { label: "Dashboard", to: "/dashboard", actions: ["view_moderation_stats"] },
    { label: "Review Queue", to: "/queue", actions: ["review_queue"] },
    { label: "Reports", to: "/reports", actions: ["handle_reports"] },
    { label: "Appeals", to: "/appeals", actions: ["review_appeals"] },
    { label: "Users", to: "/users", actions: ["view_user_history"] },
  ],
  [
    { label: "Bug Reports", to: "/bug-reports", actions: ["review_bug_reports"] },
    { label: "Feedback", to: "/feedback", actions: ["review_feedback"] },
    { label: "Performance", to: "/performance", actions: ["view_mod_performance"] },
    { label: "Transparency", to: "/transparency", actions: ["generate_transparency_report"] },
    { label: "Audit Log", to: "/audit", actions: ["view_own_audit", "view_mod_audit", "view_full_audit"] },
  ],
  [
    { label: "Reservations", to: "/reservations", actions: ["view_username_reservations", "execute_username_confirmation_blast", "execute_username_reopen_blast"] },
    { label: "Backer Codes", to: "/backer-codes", actions: ["view_backer_fulfillment", "generate_backer_code_batch", "grant_backer_badge_manual"] },
    { label: "Platform Readiness", to: "/readiness", actions: ["view_platform_health"] },
    { label: "Support Services", to: "/support-services", actions: ["view_support_services"] },
    { label: "Control Plane", to: "/control-plane", actions: ["view_control_plane"] },
    { label: "Operations", to: "/operations", actions: ["view_control_plane"] },
    { label: "Verses", to: "/verses", actions: ["view_verse_envelope"] },
    { label: "Platform Observability", to: "/control-plane/health", actions: ["view_control_plane"] },
      { label: "Intelligence", to: "/control-plane/intelligence/economics", actions: ["view_intelligence_economics"] },
    { label: "Incidents", to: "/incidents", actions: ["view_platform_incidents"] },
    { label: "Automation", to: "/automation", actions: ["view_automation_policies"] },
  ],
  [
    { label: "Accounts", to: "/accounts", actions: ["manage_mods", "manage_admins"] },
    { label: "Platform Policy", to: "/policy", actions: ["adjust_policy_thresholds", "create_policy_version", "activate_policy"] },
    { label: "Emergency Controls", to: "/emergency", actions: ["platform_kill_switch"], marker: "danger" },
    { label: "System Controls", to: "/system", actions: ["configure_signup_mode", "configure_waitlist_url", "configure_backer_claim_mode", "configure_email_sender_mode"] },
    { label: "Settings", to: "/settings", actions: [] },
  ],
];

export default function PortalShell() {
  const {
    account,
    appearance,
    clearMaintenance,
    hasAnyAction,
    logout,
    maintenanceMessage,
    sessionExpiresAt,
    setProfilePhotoFromFile,
  } = usePortal();
  const [now, setNow] = useState(Date.now());
  const [uploadError, setUploadError] = useState("");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const pfpInputRef = useRef(null);
  const location = useLocation();

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(Date.now());
    }, 1000);

    return () => window.clearInterval(timer);
  }, []);

  const closeDrawer = useCallback(() => setDrawerOpen(false), []);

  useEffect(() => {
    setDrawerOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!drawerOpen) return undefined;
    const onKey = (e) => { if (e.key === "Escape") setDrawerOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [drawerOpen]);

  const visibleGroups = useMemo(
    () => NAV_GROUPS.map((group) => group.filter((item) => !item.actions?.length || hasAnyAction(item.actions))).filter((group) => group.length),
    [hasAnyAction],
  );
  const countdown = sessionExpiresAt ? Math.max(0, sessionExpiresAt - now) : 0;
  const countdownWarning = countdown > 0 && countdown <= 30 * 60 * 1000;

  async function handleProfileImageChange(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    try {
      setUploadError("");
      await setProfilePhotoFromFile(file);
    } catch (error) {
      setUploadError(error?.message || "Unable to update the profile image.");
    }
  }

  return (
    <div className={`portal-shell${drawerOpen ? " is-drawer-open" : ""}`}>
      {appearance.backgroundImage ? (
        <>
          <div className="portal-shell__backdrop" style={{ backgroundImage: `url(${appearance.backgroundImage})` }} />
          <div className="portal-shell__scrim" style={{ opacity: appearance.backgroundOpacity }} />
        </>
      ) : null}

      <button
        type="button"
        className="portal-drawer-toggle"
        onClick={() => setDrawerOpen((prev) => !prev)}
        aria-label={drawerOpen ? "Close navigation drawer" : "Open navigation drawer"}
        aria-expanded={drawerOpen}
        aria-controls="portal-sidebar"
      >
        {drawerOpen ? <X size={18} /> : <Menu size={18} />}
      </button>

      <div
        className="portal-drawer-scrim"
        onClick={closeDrawer}
        aria-hidden="true"
      />

      <aside id="portal-sidebar" className="portal-sidebar">
        <div className="portal-sidebar__head">
          <p className="eyebrow">Privileged portal</p>
          <h1>Rora</h1>
        </div>

        <nav className="portal-nav" aria-label="Portal sections">
          {visibleGroups.map((group, groupIndex) => (
            <div key={`group-${groupIndex}`} className="portal-nav__group">
              {group.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) => `portal-nav__link${isActive ? " portal-nav__link--active" : ""}`}
                >
                  {item.marker === "danger" ? <span className="portal-nav__marker" aria-hidden="true" /> : null}
                  <span>{item.label}</span>
                </NavLink>
              ))}
            </div>
          ))}
        </nav>

        <div className="portal-sidebar__footer">
          {uploadError ? <div className="inline-error inline-error--compact" role="alert">{uploadError}</div> : null}

          <div className="portal-account-block">
            {account?.tier === "root" ? (
              <button
                type="button"
                className={`portal-pfp${appearance.profilePhoto ? " has-image" : ""}`}
                onClick={() => pfpInputRef.current?.click()}
                aria-label={appearance.profilePhoto ? "Replace profile picture" : "Upload profile picture"}
              >
                {appearance.profilePhoto ? <img src={appearance.profilePhoto} alt={`${account?.username || "Root"} profile`} /> : <Plus size={14} />}
                <span className="portal-pfp__overlay"><PencilLine size={12} /></span>
              </button>
            ) : null}

            <input
              ref={pfpInputRef}
              type="file"
              accept="image/*"
              className="sr-only"
              onChange={handleProfileImageChange}
            />

            <div className="stacked-cell">
              <div className="portal-account-block__topline">
                <span className="mono">{account?.username || "Operator"}</span>
                <StatusBadge tone={account?.tier === "root" ? "danger" : account?.tier === "admin" ? "warning" : "neutral"}>
                  {formatTierLabel(account?.tier)}
                </StatusBadge>
              </div>
              <span className="portal-account-block__meta">Last login {formatDateTime(account?.last_login_at)}</span>
              <span className={`portal-account-block__meta${countdownWarning ? " is-warning" : ""}`}>
                Session expiry {sessionExpiresAt ? formatCountdown(countdown) : "server-managed"}
              </span>
            </div>
          </div>

          <button type="button" className="portal-logout" onClick={logout}>
            <LogOut size={14} />
            <span>Logout</span>
          </button>
        </div>
      </aside>

      <main className="portal-main">
        {maintenanceMessage ? (
          <div className="maintenance-banner">
            <div>
              <strong>Platform maintenance state active.</strong>
              <span>{maintenanceMessage}</span>
            </div>
            <button type="button" className="button button--ghost" onClick={clearMaintenance}>
              Dismiss
            </button>
          </div>
        ) : null}

        {/* The single content scroller. The shell around it is fixed to the
            viewport, so this is the only thing that moves. */}
        <div className="portal-main__scroll">
          {/* A screen that fails to render must not take the shell with it
              (F-01). Keyed on the path so navigating away and back retries. */}
          <ErrorBoundary resetKey={location.pathname}>
            <Outlet />
          </ErrorBoundary>
        </div>
      </main>
    </div>
  );
}
