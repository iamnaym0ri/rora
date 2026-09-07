import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import Paginator from "../components/Paginator.jsx";
import StatusBadge from "../components/StatusBadge.jsx";
import { api } from "../lib/api.js";
import { BUG_SEVERITIES, BUG_TAB_CONFIG } from "../lib/constants.js";
import { formatBugCategory, formatBugSeverity, formatDateTime, formatStatusLabel, shortId } from "../lib/format.js";
import { usePortal } from "../portal/PortalContext.jsx";
import PageHeading from "../components/PageHeading.jsx";

function severityTone(value) {
  if (value === "critical") return "danger";
  if (value === "moderate") return "warning";
  return "neutral";
}

export default function BugReportsScreen() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { account } = usePortal();
  const [reports, setReports] = useState([]);
  const [tab, setTab] = useState(account?.tier === "root" ? "all" : "moderate");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const statusFilter = searchParams.get("status") || "active";
  const [page, setPage] = useState({ offset: 0, limit: 50 });
  const [pageInfo, setPageInfo] = useState(null);
  // R3 / F-17 — the severity summary comes from the SERVER, counted across every
  // severity this tier may read under the current status filter. It was computed
  // from the loaded page inside the current severity tab, so the Critical tab
  // necessarily reported "Moderate 0, Minor 0" — three numbers that read as
  // platform totals and were an artefact of which tab was open.
  const [severityCounts, setSeverityCounts] = useState(null);
  const [severityScope, setSeverityScope] = useState(null);
  // How many nobody has opened yet — the question an operator actually opens
  // this screen to ask, and one `status` cannot answer: a report sits at "open"
  // after three people have read it and decided it needs nothing.
  const [unviewedCount, setUnviewedCount] = useState(null);
  const [unviewedOnly, setUnviewedOnly] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  const visibleTabs = account?.tier === "root" ? BUG_TAB_CONFIG.root : BUG_TAB_CONFIG.admin;

  const refresh = useCallback(() => setReloadKey((k) => k + 1), []);

  useEffect(() => {
    setPage((current) => (current.offset === 0 ? current : { ...current, offset: 0 }));
  }, [statusFilter, tab]);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError("");
      try {
        const payload = await api.get("/bug-reports", {
          query: {
            severity: tab === "all" ? undefined : tab,
            // "all" is a status WINDOW, not a status. It is sent verbatim and
            // the route widens it, so the list and the severity counts describe
            // the same window instead of drifting apart.
            status: statusFilter,
            limit: page.limit,
            offset: page.offset,
          },
        });
        if (!cancelled) {
          setReports(Array.isArray(payload?.reports) ? payload.reports : []);
          setPageInfo(payload?.page || null);
          setSeverityCounts(payload?.severityCounts || null);
          setSeverityScope(payload?.severityCountsScope || null);
          setUnviewedCount(payload?.unviewedCount ?? null);
        }
      } catch (loadError) {
        if (!cancelled) {
          setError(loadError?.message || "Unable to load bug reports.");
          setReports([]);
          setPageInfo(null);
          setSeverityCounts(null);
          setUnviewedCount(null);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [statusFilter, tab, page.offset, page.limit, reloadKey]);

  // Only the severities this tier may read are shown. An admin cannot open a
  // critical report, so showing them a Critical count — even a correct one —
  // offers a number they cannot act on or verify.
  const readableSeverities = useMemo(
    () => BUG_SEVERITIES.filter((severity) => (
      account?.tier === "root" ? true : severity !== "critical"
    )),
    [account?.tier],
  );

  const visibleReports = useMemo(
    () => (unviewedOnly ? reports.filter((report) => !report.first_viewed_at) : reports),
    [reports, unviewedOnly],
  );

  const summaryTotal = useMemo(() => {
    if (!severityCounts) return null;
    const values = readableSeverities.map((severity) => severityCounts[severity]);
    return values.some((value) => typeof value !== "number") ? null
      : values.reduce((sum, value) => sum + value, 0);
  }, [readableSeverities, severityCounts]);

  return (
    <section className="screen-panel">
      <PageHeading>
        <div className="severity-summary">
          <p className="severity-summary__scope">
            {severityScope
              ? <>Open reports by severity — <strong>{formatStatusLabel(severityScope.status)}</strong>, across every severity you can read</>
              : <>Open reports by severity</>}
          </p>
          <div className="severity-summary__bars">
            {readableSeverities.map((severity) => {
              const count = severityCounts ? severityCounts[severity] : undefined;
              const known = typeof count === "number";
              // Shares of the readable total, so the bars compare like with
              // like. A single unavailable count makes the whole comparison
              // unsafe, so no bar is drawn rather than a misleading one.
              const share = known && summaryTotal ? (count / summaryTotal) * 100 : 0;
              const active = tab === severity;

              return (
                <button
                  key={severity}
                  type="button"
                  className={`severity-summary__row${active ? " is-active" : ""}`}
                  onClick={() => setTab(active && account?.tier === "root" ? "all" : severity)}
                  aria-pressed={active}
                  title={active ? `Showing ${formatBugSeverity(severity)} reports` : `Show only ${formatBugSeverity(severity)} reports`}
                >
                  <span className="severity-summary__label">{formatBugSeverity(severity)}</span>
                  <span className="severity-summary__track" aria-hidden="true">
                    <span
                      className={`severity-summary__fill severity-summary__fill--${severity}`}
                      style={{ width: `${Math.max(share, known && count > 0 ? 2 : 0)}%` }}
                    />
                  </span>
                  <span className={`severity-summary__count${known ? "" : " severity-summary__count--unknown"}`}>
                    {known ? count.toLocaleString() : "unavailable"}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </PageHeading>

      <div className="tabs">
        {visibleTabs.map((entry) => (
          <button key={entry} type="button" className={`tab${tab === entry ? " tab--active" : ""}`} onClick={() => setTab(entry)}>
            {entry === "all" ? "All" : formatBugSeverity(entry)}
          </button>
        ))}
      </div>

      <div className="toolbar toolbar--compact">
        <button
          type="button"
          className={`button ${unviewedOnly ? "button--accent" : "button--secondary"} intake-unread-toggle`}
          onClick={() => setUnviewedOnly((current) => !current)}
          aria-pressed={unviewedOnly}
          disabled={!unviewedCount && !unviewedOnly}
        >
          {unviewedCount === null
            ? "New: unavailable"
            : unviewedCount === 0
              ? "Nothing new"
              : `${unviewedCount} new`}
        </button>

        <label className="field">
          <span>Status</span>
          <select
            value={statusFilter}
            onChange={(event) => {
              const nextValue = event.target.value;
              const nextParams = new URLSearchParams(searchParams);
              if (nextValue === "active") nextParams.delete("status");
              else nextParams.set("status", nextValue);
              setSearchParams(nextParams);
            }}
          >
            <option value="active">Active only</option>
            <option value="all">All statuses</option>
            {["open", "in_progress", "needs_info", "resolved", "closed", "escalated"].map((status) => (
              <option key={status} value={status}>
                {formatStatusLabel(status)}
              </option>
            ))}
          </select>
        </label>
      </div>

      {error ? <div className="inline-error" role="alert">{error}</div> : null}

      <div className="table-shell">
        <div className="table-meta">
          <span>
            {loading
              ? "Loading bug reports…"
              : pageInfo?.totalIsKnown
                ? `${pageInfo.total.toLocaleString()} ${pageInfo.total === 1 ? "report" : "reports"} in this view`
                : `${reports.length} reports on this page`}
            {unviewedOnly ? ` · showing ${visibleReports.length} unopened on this page` : ""}
          </span>
          <div className="table-meta__actions">
            <button type="button" className="button button--ghost" onClick={refresh} disabled={loading}>
              {loading ? "Refreshing…" : "Refresh"}
            </button>
          </div>
        </div>

        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>Severity</th>
                <th>Title</th>
                <th>Category</th>
                <th>Status</th>
                <th>Assigned to</th>
                <th>Created</th>
              </tr>
            </thead>
            <tbody>
              {!loading && !visibleReports.length ? (
                <tr>
                  <td colSpan={6}>
                    <div className="empty-state">No bug reports match the current filters.</div>
                  </td>
                </tr>
              ) : null}

              {visibleReports.map((report) => (
                <tr
                  key={report.id}
                  className={`data-table__interactive-row${report.first_viewed_at ? "" : " is-unread"}`}
                  onClick={() => navigate(`/bug-reports/${report.id}`)}
                >
                  <td>
                    <StatusBadge tone={severityTone(report.severity_level)} outlined>
                      {formatBugSeverity(report.severity_level)}
                    </StatusBadge>
                  </td>
                  <td>
                    <div className="stacked-cell">
                      <span className="intake-title">
                        {report.first_viewed_at ? null : <span className="intake-new" aria-label="Not opened yet">NEW</span>}
                        {report.title}
                      </span>
                      <span className="mono">{shortId(report.id, 10)}</span>
                    </div>
                  </td>
                  <td>
                    <StatusBadge tone="neutral">{formatBugCategory(report.category)}</StatusBadge>
                  </td>
                  <td>
                    <StatusBadge tone="neutral">{formatStatusLabel(report.status)}</StatusBadge>
                  </td>
                  <td className="mono">{report.assigned_to || "Unassigned"}</td>
                  <td className="mono">{formatDateTime(report.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Paginator
          offset={page.offset}
          limit={page.limit}
          loadedCount={visibleReports.length}
          page={pageInfo}
          disabled={loading}
          label="bug reports"
          onChange={setPage}
        />
      </div>
    </section>
  );
}
