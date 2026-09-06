import { LogOut, Menu, PencilLine, Plus, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import CommandPalette from "./CommandPalette.jsx";
import ErrorBoundary from "./ErrorBoundary.jsx";
import StatusBadge from "./StatusBadge.jsx";
import { formatCountdown, formatDateTime, formatTierLabel } from "../lib/format.js";
import { visibleNavigation, workspaceFor } from "../portal/destinations.js";
import { usePortal } from "../portal/PortalContext.jsx";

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

  // R4 / F-37 + F-38 — WORKSPACES, NOT A 26-LINK RAIL.
  //
  // Measured before: nav `scrollHeight` 1,086 against `clientHeight` 670 at
  // 900px, so nine destinations sat below the fold inside a nested scroller
  // that gave no sign it scrolled — and the nine were the entire root-only
  // group, Emergency Controls among them. Eleven further views had no entry at
  // all, living behind in-page sub-navs.
  //
  // Five workspaces are always visible; one workspace's destinations are shown
  // at a time, and a destination's children appear beneath it when you are
  // inside it. That is what fits: the tallest workspace is well under the fold,
  // and every child is reachable from navigation rather than only from the page
  // that already contains it.
  const workspaces = useMemo(() => visibleNavigation(hasAnyAction), [hasAnyAction]);

  // The workspace follows the route, so a deep link or a Back navigation lands
  // in the right one; an explicit selection overrides until the route moves.
  const routeWorkspace = workspaceFor(location.pathname);
  const [pickedWorkspace, setPickedWorkspace] = useState(null);
  useEffect(() => { setPickedWorkspace(null); }, [routeWorkspace]);

  const activeWorkspaceId = pickedWorkspace
    || routeWorkspace
    || workspaces[0]?.id
    || null;
  const activeWorkspace = workspaces.find((workspace) => workspace.id === activeWorkspaceId) || workspaces[0] || null;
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

      {/* R5 — the palette lives in the shell so Ctrl/Cmd+K works from every
          screen, and its visible trigger sits where a search box is looked for
          rather than only behind a shortcut nobody was told about. */}
      <CommandPalette />

      <aside id="portal-sidebar" className="portal-sidebar">
        {/* F-40 — this was an `<h1>`, and being first in DOM order it was the
            page's heading in the outline: every page had two `<h1>`s and its
            own name was the second one. The brand is a label on the shell, not
            a heading for the content beside it. */}
        <div className="portal-sidebar__head">
          <p className="eyebrow">Privileged portal</p>
          <p className="portal-brand">Rora</p>
        </div>

        <div className="portal-workspaces" role="tablist" aria-label="Workspaces">
          {workspaces.map((workspace) => (
            <button
              key={workspace.id}
              type="button"
              role="tab"
              id={`workspace-tab-${workspace.id}`}
              aria-selected={workspace.id === activeWorkspaceId}
              aria-controls="portal-nav"
              className={`portal-workspace${workspace.id === activeWorkspaceId ? " is-active" : ""}`}
              onClick={() => setPickedWorkspace(workspace.id)}
              title={workspace.blurb}
            >
              {workspace.label}
            </button>
          ))}
        </div>

        <nav
          className="portal-nav"
          id="portal-nav"
          role="tabpanel"
          aria-labelledby={activeWorkspace ? `workspace-tab-${activeWorkspace.id}` : undefined}
          aria-label={activeWorkspace ? `${activeWorkspace.label} destinations` : "Portal sections"}
        >
          {activeWorkspace ? (
            <div className="portal-nav__group">
              {activeWorkspace.destinations.map((destination) => {
                // Children appear only inside the destination you are in.
                // Expanding all of them would be the 40-link flat rail again,
                // one level deeper.
                const inside = location.pathname === destination.path
                  || location.pathname.startsWith(`${destination.path}/`)
                  || (destination.children || []).some((child) => location.pathname === child.path
                    || location.pathname.startsWith(`${child.path}/`));

                return (
                  <div key={destination.id} className="portal-nav__entry">
                    <NavLink
                      to={destination.path}
                      end={!destination.children?.length}
                      className={({ isActive }) => `portal-nav__link${isActive || inside ? " portal-nav__link--active" : ""}`}
                      title={destination.description}
                    >
                      {destination.marker === "danger" ? <span className="portal-nav__marker" aria-hidden="true" /> : null}
                      <span>{destination.label}</span>
                      {destination.children?.length ? (
                        <span className="portal-nav__count" aria-hidden="true">{destination.children.length}</span>
                      ) : null}
                    </NavLink>

                    {inside && destination.children?.length ? (
                      <div className="portal-nav__children">
                        {destination.children.map((child) => (
                          <NavLink
                            key={child.id}
                            to={child.path}
                            end
                            className={({ isActive }) => `portal-nav__child${isActive ? " portal-nav__child--active" : ""}`}
                            title={child.description}
                          >
                            {child.label}
                          </NavLink>
                        ))}
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          ) : null}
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
