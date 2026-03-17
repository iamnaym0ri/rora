import {
  AlertTriangle,
  ClipboardList,
  FileLock2,
  Gauge,
  LogOut,
  NotebookText,
  Shield,
  ShieldAlert,
} from "lucide-react";
import { NavLink, Outlet } from "react-router-dom";
import StatusBadge from "./StatusBadge.jsx";
import { formatTierLabel } from "../lib/format.js";
import { usePortal } from "../portal/PortalContext.jsx";

const NAV_ITEMS = [
  { label: "Dashboard", to: "/dashboard", icon: Gauge, actions: ["view_moderation_stats"] },
  { label: "Review Queue", to: "/queue", icon: ClipboardList, actions: ["review_queue"] },
  { label: "Reports", to: "/reports", icon: FileLock2, actions: ["handle_reports"] },
  { label: "Audit Log", to: "/audit", icon: NotebookText, actions: ["view_own_audit", "view_mod_audit", "view_full_audit"] },
  { label: "Account Management", to: "/accounts", icon: Shield, actions: ["manage_mods", "manage_admins"] },
  { label: "Platform Policy", to: "/policy", icon: AlertTriangle, actions: ["adjust_policy_thresholds", "create_policy_version", "activate_policy"] },
  { label: "Emergency Controls", to: "/emergency", icon: ShieldAlert, actions: ["platform_kill_switch"], warning: true },
];

export default function PortalShell() {
  const { account, hasAnyAction, logout, maintenanceMessage, clearMaintenance } = usePortal();

  return (
    <div className="portal-shell">
      <aside className="portal-sidebar">
        <div className="portal-sidebar__identity">
          <p className="eyebrow">Privileged session</p>
          <h1>{account?.username || "Operator"}</h1>
          <StatusBadge tone={account?.tier === "root" ? "danger" : account?.tier === "admin" ? "warning" : "neutral"}>
            {formatTierLabel(account?.tier)}
          </StatusBadge>
        </div>

        <nav className="portal-nav">
          {NAV_ITEMS.filter((item) => hasAnyAction(item.actions)).map((item) => {
            const Icon = item.icon;

            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `portal-nav__link${isActive ? " portal-nav__link--active" : ""}${item.warning ? " portal-nav__link--warning" : ""}`
                }
              >
                <Icon size={18} />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <button type="button" className="button button--ghost portal-sidebar__logout" onClick={logout}>
          <LogOut size={16} />
          <span>Logout</span>
        </button>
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
        <Outlet />
      </main>
    </div>
  );
}
