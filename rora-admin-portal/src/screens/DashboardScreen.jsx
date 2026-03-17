import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../lib/api.js";
import { formatTierLabel } from "../lib/format.js";
import { usePortal } from "../portal/PortalContext.jsx";

export default function DashboardScreen() {
  const navigate = useNavigate();
  const { account } = usePortal();
  const [stats, setStats] = useState({
    pendingReview: 0,
    flagged: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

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
          });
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
  }, []);

  return (
    <section className="screen-panel">
      <div className="panel-header">
        <div>
          <p className="eyebrow">Overview</p>
          <h1>Dashboard</h1>
        </div>
      </div>

      {error ? <div className="inline-error">{error}</div> : null}

      <div className="stat-grid">
        <button type="button" className="stat-card" onClick={() => navigate("/queue?tab=pending")}>
          <span className="stat-card__label">Pending Review</span>
          <strong className="stat-card__value">{loading ? "…" : stats.pendingReview}</strong>
        </button>
        <button type="button" className="stat-card" onClick={() => navigate("/queue?tab=flagged")}>
          <span className="stat-card__label">Flagged</span>
          <strong className="stat-card__value">{loading ? "…" : stats.flagged}</strong>
        </button>
      </div>

      <div className="screen-note">
        Signed in as <strong>{account?.username || "Unknown"}</strong> with <strong>{formatTierLabel(account?.tier)}</strong> tier access.
      </div>
    </section>
  );
}
