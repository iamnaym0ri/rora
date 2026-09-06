import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../lib/api.js";
import PortalTime from "../components/PortalTime.jsx";
import { formatTierLabel } from "../lib/format.js";
import { usePortal } from "../portal/PortalContext.jsx";

export default function DashboardScreen() {
  const navigate = useNavigate();
  const { account } = usePortal();
  const [stats, setStats] = useState({
    pendingReview: 0,
    flagged: 0,
    openReports: 0,
    openAppeals: 0,
    openBugReports: null,
    openFeedback: null,
    assignedToMe: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshedAt, setRefreshedAt] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);

  const refresh = useCallback(() => setReloadKey((k) => k + 1), []);

  useEffect(() => {
    let cancelled = false;

    async function loadStats() {
      setLoading(true);
      setError("");

      try {
        const payload = await api.get("/stats");
        if (!cancelled) {
          setStats({
            pendingReview: Number(payload?.pendingReview || 0),
            flagged: Number(payload?.flagged || 0),
            openReports: Number(payload?.openReports || 0),
            openAppeals: Number(payload?.openAppeals || 0),
            openBugReports: payload?.openBugReports == null ? null : Number(payload.openBugReports || 0),
            openFeedback: payload?.openFeedback == null ? null : Number(payload.openFeedback || 0),
            assignedToMe: Number(payload?.assignedToMe || 0),
          });
          setRefreshedAt(new Date());
        }
      } catch (loadError) {
        if (!cancelled) {
          setError(loadError?.message || "Unable to load moderation statistics.");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    loadStats();

    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  const cards = [
    { key: "pendingReview", label: "Pending Review", value: stats.pendingReview, to: "/queue?tab=pending" },
    { key: "flagged", label: "Flagged", value: stats.flagged, to: "/queue?tab=flagged" },
    { key: "openReports", label: "Open Reports", value: stats.openReports, to: "/reports" },
    { key: "openAppeals", label: "Open Appeals", value: stats.openAppeals, to: "/appeals" },
    { key: "assignedToMe", label: "Assigned To Me", value: stats.assignedToMe, to: `/queue?tab=pending&assignedTo=${account?.id || ""}` },
    { key: "openBugReports", label: "Open Bug Reports", value: stats.openBugReports, to: "/bug-reports?status=active" },
    { key: "openFeedback", label: "Open Feedback", value: stats.openFeedback, to: "/feedback?status=active" },
  ].filter((card) => card.value !== null);

  return (
    <section className="screen-panel">
      <div className="panel-header">
        <div>
          <p className="eyebrow">Overview</p>
          <h1>Dashboard</h1>
        </div>
        <div className="inline-actions">
          <button type="button" className="button button--ghost" onClick={refresh} disabled={loading}>
            {loading ? "Refreshing…" : "Refresh"}
          </button>
        </div>
      </div>

      {refreshedAt ? (
        <div className="screen-note" style={{ marginTop: "-0.25rem" }}>
          Last refreshed <PortalTime value={refreshedAt} seconds />
        </div>
      ) : null}

      {error ? <div className="inline-error" role="alert">{error}</div> : null}

      <div className="stat-grid">
        {cards.map((card) => (
          <button key={card.key} type="button" className="stat-card" onClick={() => navigate(card.to)}>
            <span className="stat-card__label">{card.label}</span>
            <strong className="stat-card__value">{loading ? "…" : card.value}</strong>
          </button>
        ))}
      </div>

      <div className="screen-note">
        Signed in as <strong>{account?.username || "Unknown"}</strong> with <strong>{formatTierLabel(account?.tier)}</strong> tier access.
      </div>
    </section>
  );
}
