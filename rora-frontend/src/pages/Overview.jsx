import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import axios from "../axios.jsx";
import { useAuth } from "../useAuth.js";
import { useMain } from "../main/useMain.js";
import LoadingState from "../components/LoadingState.jsx";
import "../main/main.css";

function formatLabel(value) {
  const text = String(value || "").trim();
  if (!text) return "";
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function toMetricCards(metrics = {}) {
  return [
    { key: "joinedVerses", label: "Joined Verses", value: metrics.joinedVerses ?? 0 },
    { key: "recommendedVerses", label: "Recommendations", value: metrics.recommendedVerses ?? 0 },
    { key: "friends", label: "Friends", value: metrics.friends ?? 0 },
    { key: "unreadMessageThreads", label: "Unread Threads", value: metrics.unreadMessageThreads ?? 0 },
    { key: "notifications", label: "Notifications", value: metrics.notifications ?? 0 },
  ];
}

function RecommendationList({ title, rows = [] }) {
  return (
    <div className="main-dashboard-card">
      <p className="main-dashboard-card-title">{title}</p>
      {rows.length === 0 ? (
        <p className="main-dashboard-card-detail">No recommendations in this lane yet.</p>
      ) : (
        <div className="main-overview-stack">
          {rows.slice(0, 5).map((verse) => (
            <div key={`${title}-${verse.verseType}`} className="main-overview-line">
              <span>{verse.title || formatLabel(verse.verseType)}</span>
              <span>{verse.reasonSummary || "Suggested"}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function Overview() {
  const navigate = useNavigate();
  const { setActiveSection } = useMain();
  const { user } = useAuth();
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadOverview = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError("");
    try {
      const res = await axios.get("/rora/main/overview");
      setOverview(res.data);
    } catch (err) {
      console.error("Overview fetch failed:", err);
      setError(err?.response?.data?.message || "Failed to load overview");
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (!user) return;
    loadOverview();
  }, [user, loadOverview]);

  const metrics = useMemo(
    () => toMetricCards(overview?.metrics || {}),
    [overview?.metrics]
  );

  const routeQuickAction = (action) => {
    const target = String(action?.target || "");
    if (!target) return;

    if (action?.type === "open_section") {
      setActiveSection(target);
      return;
    }

    if (action?.type === "open_route") {
      navigate(target);
      return;
    }

    if (action?.type === "open_verse") {
      navigate(`/verse/${target}`);
    }
  };

  return (
    <div className="main-dashboard">
      <div className="main-dashboard-header">
        <h1 className="main-dashboard-title">Overview</h1>
        <p className="main-dashboard-subtitle">
          Platform headquarters across subaccounts, recommendations, social activity, and messaging.
        </p>
      </div>

      {loading ? (
        <div className="main-dashboard-card">
          <LoadingState />
        </div>
      ) : error ? (
        <div className="main-dashboard-card">
          <p className="main-dashboard-card-detail">{error}</p>
        </div>
      ) : (
        <>
          <div className="main-dashboard-grid">
            <div className="main-dashboard-card">
              <p className="main-dashboard-card-title">Account</p>
              <p className="main-dashboard-card-value">@{overview?.account?.username || user?.username || "-"}</p>
              <p className="main-dashboard-card-detail">{overview?.account?.email || user?.email || "-"}</p>
            </div>
            {metrics.map((metric) => (
              <div key={metric.key} className="main-dashboard-card">
                <p className="main-dashboard-card-title">{metric.label}</p>
                <p className="main-dashboard-card-value">{metric.value}</p>
              </div>
            ))}
          </div>

          <div className="main-dashboard-grid">
            <div className="main-dashboard-card">
              <p className="main-dashboard-card-title">Subaccount Command View</p>
              {(overview?.subaccounts?.items || []).length === 0 ? (
                <p className="main-dashboard-card-detail">No subaccounts joined yet.</p>
              ) : (
                <div className="main-overview-stack">
                  {overview.subaccounts.items.slice(0, 6).map((sub) => (
                    <div key={`sub-${sub.verseType}`} className="main-overview-line">
                      <span>
                        {sub.title || formatLabel(sub.verseType)}
                        {sub.isDefault ? " • default" : ""}
                      </span>
                      <span>
                        {sub.lastUsedAt ? new Date(sub.lastUsedAt).toLocaleDateString() : "never"}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="main-dashboard-card">
              <p className="main-dashboard-card-title">What Matters Next</p>
              {(overview?.whatMattersNext || []).length === 0 ? (
                <p className="main-dashboard-card-detail">You are caught up.</p>
              ) : (
                <div className="main-overview-stack">
                  {overview.whatMattersNext.map((item, idx) => (
                    <div key={`next-${idx}`} className="main-overview-line">
                      <span>{item.label}</span>
                      <button
                        className="main-inline-action-btn"
                        onClick={() => routeQuickAction(item.action)}
                      >
                        {item.action?.label || "Open"}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <RecommendationList
              title="Likely Next Verses"
              rows={overview?.recommendationBuckets?.likelyNext || overview?.recommendations || []}
            />

            <RecommendationList
              title="Friend-Relevant Verses"
              rows={overview?.recommendationBuckets?.friendRelevant || []}
            />
          </div>

          <div className="main-dashboard-grid">
            <div className="main-dashboard-card">
              <p className="main-dashboard-card-title">Friends Across Verses</p>
              {(overview?.social?.friendsByVerse || []).length === 0 ? (
                <p className="main-dashboard-card-detail">No friend verse activity yet.</p>
              ) : (
                <div className="main-overview-stack">
                  {overview.social.friendsByVerse.map((row) => (
                    <div key={`friends-${row.verseType}`} className="main-overview-line">
                      <span>{formatLabel(row.verseType)}</span>
                      <span>{row.friendCount} active</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="main-dashboard-card">
              <p className="main-dashboard-card-title">Recent Notifications</p>
              {(overview?.social?.recentNotifications || []).length === 0 ? (
                <p className="main-dashboard-card-detail">No new notifications.</p>
              ) : (
                <div className="main-overview-stack">
                  {overview.social.recentNotifications.slice(0, 6).map((n) => (
                    <div key={`notif-${n.id}`} className="main-overview-line">
                      <span>{n.message}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="main-dashboard-card">
            <p className="main-dashboard-card-title">Quick Actions</p>
            <div className="main-quick-actions">
              {(overview?.quickActions || []).map((action) => (
                <button
                  key={`${action.type}-${action.target}-${action.label}`}
                  className="main-quick-btn"
                  onClick={() => routeQuickAction(action)}
                >
                  {action.label}
                </button>
              ))}
              <button className="main-quick-btn" onClick={loadOverview}>
                Refresh Overview
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
