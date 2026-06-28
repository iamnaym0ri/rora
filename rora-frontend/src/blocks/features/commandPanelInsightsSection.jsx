// In-panel Insights (owner control overview) — the salvaged surface from the
// retired legacy owner panel (verseOwnerPanelBlock). The legacy panel was a
// 3k-line, mostly view-only admin console; the only data it surfaced that the
// new Command Panel did not was the consolidated owner *overview*: live
// instance metrics and the recent audit log. We carry those two read-only
// views forward here, rendered in the Command Panel's own dense console UI
// (the same `v-command-panel-*` token system as the Members/Resources
// sections) instead of inventing new chrome.
//
// Data source: GET /verses/:verseId/admin/overview (buildOwnerControlOverview).
// Owner-gated by the backend; non-owners get the honest forbidden state.
import { useCallback, useEffect, useMemo, useState } from "react";
import axios from "../../axios.jsx";
import { useVerse } from "../../verseContext.js";

function formatCount(value) {
  if (value == null) return "—";
  const n = Number(value);
  if (!Number.isFinite(n)) return "—";
  if (n >= 1000) return `${(n / 1000).toFixed(n >= 10000 ? 0 : 1)}k`;
  return String(n);
}

function formatRelative(value) {
  if (!value) return null;
  const ts = new Date(value);
  if (Number.isNaN(ts.getTime())) return null;
  const diff = Date.now() - ts.getTime();
  const sec = Math.round(diff / 1000);
  if (sec < 60) return "just now";
  const min = Math.round(sec / 60);
  if (min < 60) return `${min}m ago`;
  const hr = Math.round(min / 60);
  if (hr < 24) return `${hr}h ago`;
  const day = Math.round(hr / 24);
  if (day < 30) return `${day}d ago`;
  try {
    return ts.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
  } catch {
    return ts.toISOString().slice(0, 10);
  }
}

// Read a `{ value, available, reason }` metric envelope honestly: surface the
// value when available, otherwise mark it unavailable and carry the reason so
// the section stays truthful (the legacy panel's core virtue) instead of
// printing a misleading zero.
function metric(envelope, { isDate = false } = {}) {
  if (!envelope || typeof envelope !== "object") return { display: "—", available: false, reason: null };
  if (envelope.available === false) {
    return { display: "—", available: false, reason: envelope.reason || "Not available yet." };
  }
  const raw = envelope.value;
  if (isDate) return { display: formatRelative(raw) || "—", available: raw != null, reason: null };
  return { display: formatCount(raw), available: raw != null, reason: null };
}

function actionTone(actionType) {
  const t = String(actionType || "").toLowerCase();
  if (t.includes("moderat") || t.includes("ban") || t.includes("remove") || t.includes("report")) return "danger";
  if (t.includes("config") || t.includes("design") || t.includes("update") || t.includes("patch")) return "config";
  if (t.includes("join") || t.includes("member") || t.includes("invite")) return "member";
  return "default";
}

export default function CommandPanelOverviewSection() {
  const { verseId } = useVerse();
  const [state, setState] = useState({ status: "loading", overview: null, error: "" });

  const load = useCallback(async () => {
    if (!verseId) {
      setState({ status: "error", overview: null, error: "No verse in context." });
      return;
    }
    setState((prev) => ({ ...prev, status: "loading", error: "" }));
    try {
      const res = await axios.get(`/verses/${encodeURIComponent(verseId)}/admin/overview`);
      setState({ status: "ready", overview: res.data || null, error: "" });
    } catch (err) {
      const code = err?.response?.status;
      const message = code === 403
        ? "Only the verse owner can view insights."
        : (err?.response?.data?.error || "Could not load insights right now.");
      setState({ status: code === 403 ? "forbidden" : "error", overview: null, error: message });
    }
  }, [verseId]);

  useEffect(() => { load(); }, [load]);

  const metrics = useMemo(() => {
    const ov = state.overview;
    if (!ov) return [];
    const m = ov.metrics || {};
    const t = ov.instanceTelemetry || {};
    const rows = [
      { key: "members", label: "Members", ...metric(m.members) },
      { key: "posts", label: "Posts", ...metric(m.posts) },
      { key: "rooms", label: "Active rooms", ...metric(m.activeRooms) },
      { key: "likes", label: "Post likes", ...metric(m.totalPostLikes) },
      { key: "messages", label: "Messages", ...metric(t.messageCount) },
      { key: "reports", label: "Open reports", ...metric(t.moderationReadiness && {
        value: t.moderationReadiness.openReports,
        available: t.moderationReadiness.available !== false,
        reason: t.moderationReadiness.reason,
      }) },
      { key: "activity", label: "Last activity", ...metric(m.lastActivityAt, { isDate: true }) },
    ];
    return rows;
  }, [state.overview]);

  const audit = useMemo(() => {
    const entries = state.overview?.audit?.entries;
    return Array.isArray(entries) ? entries : [];
  }, [state.overview]);

  const verseLabel = state.overview?.verse?.slug || null;

  if (state.status === "loading") {
    return (
      <div className="v-command-panel-insights">
        <div className="v-command-panel-insights-state">Loading insights…</div>
      </div>
    );
  }

  if (state.status === "forbidden" || state.status === "error") {
    return (
      <div className="v-command-panel-insights">
        <div className="v-command-panel-insights-state">
          <span>{state.error}</span>
          {state.status === "error" && (
            <button type="button" className="v-command-panel-insights-retry" onClick={load}>
              Retry
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="v-command-panel-insights" data-role="command-panel-insights">
      <div className="v-command-panel-insights-head">
        <span className="v-command-panel-insights-count">
          Owner overview{verseLabel ? ` · ${verseLabel}` : ""}
        </span>
        <button type="button" className="v-command-panel-insights-refresh" onClick={load}>
          Refresh
        </button>
      </div>

      <div className="v-command-panel-insights-metrics" data-role="command-panel-insights-metrics">
        {metrics.map((row) => (
          <div
            key={row.key}
            className={`v-command-panel-insights-metric ${row.available ? "" : "is-unavailable"}`}
            title={row.reason || undefined}
          >
            <span className="v-command-panel-insights-metric-value">{row.display}</span>
            <span className="v-command-panel-insights-metric-label">{row.label}</span>
          </div>
        ))}
      </div>

      <div className="v-command-panel-insights-auditwrap">
        <div className="v-command-panel-insights-subhead">Recent activity</div>
        {audit.length === 0 ? (
          <div className="v-command-panel-insights-note">No audited owner or moderation actions yet.</div>
        ) : (
          <ul className="v-command-panel-insights-audit">
            {audit.map((entry) => (
              <li key={entry.id} className="v-command-panel-insights-audit-row">
                <span className={`v-command-panel-insights-audit-tag tag-${actionTone(entry.actionType)}`}>
                  {String(entry.actionType || "event").split(".").pop()}
                </span>
                <span className="v-command-panel-insights-audit-summary">
                  {entry.summary || entry.actionType || "Activity"}
                </span>
                <span className="v-command-panel-insights-audit-time">
                  {formatRelative(entry.createdAt) || ""}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
