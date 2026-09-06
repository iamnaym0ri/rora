import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import JsonBlock from "../components/JsonBlock.jsx";
import PageHeading from "../components/PageHeading.jsx";
import Paginator from "../components/Paginator.jsx";
import StatusBadge from "../components/StatusBadge.jsx";
import { api } from "../lib/api.js";
import { formatTierLabel } from "../lib/format.js";
import PortalTime from "../components/PortalTime.jsx";
import { loadAccountDirectory } from "../lib/accountDirectory.js";
import OperatorLabel from "../components/OperatorLabel.jsx";
import { usePortal } from "../portal/PortalContext.jsx";

// R3 / F-16 — THE AUDIT LOG, MADE SEARCHABLE AND HONEST ABOUT ITS SCOPE.
//
// Before: `since` went to the server; action type, target type and actor tier
// were applied in the browser to the hundred events already loaded. Worse, the
// dropdowns themselves were built with `new Set(events.map(...))` over that same
// page — so an action that happened yesterday was not merely unfound, it was
// not OFFERED, and the operator had no way to tell the difference between "this
// never happened" and "this is not on the page you are looking at".
//
// Now every filter is a server predicate, the option lists come from the
// declared vocabulary (every action the platform can emit), the count is the
// matching total rather than the page length, and the header states which slice
// of the log this tier is reading — because "no results" means something
// different at each of the three scopes.

const SCOPE_COPY = {
  all: {
    label: "All operators",
    detail: "You are reading every privileged action recorded on the platform.",
  },
  moderation: {
    label: "Moderation actions",
    detail: "You are reading moderation actions only. Account, policy and emergency actions exist in this log but are outside your scope, so an empty result here is not evidence that nothing happened.",
  },
  own: {
    label: "Your own actions",
    detail: "You are reading only the actions recorded against your own account. Other operators' actions exist in this log but are outside your scope.",
  },
};

// Filters that live in the URL, so a filtered view is shareable and survives a
// reload. Deliberately excludes anything free-text and identifying: a target id
// or correlation id is entered per-investigation and is NOT written to browser
// history, per the pass's rule that sensitive lookups are not persisted as a
// convenience.
const URL_FILTERS = ["actionType", "targetType", "actorTier"];

const DEFAULT_LIMIT = 100;

export default function AuditScreen() {
  const { account, can } = usePortal();
  const [searchParams, setSearchParams] = useSearchParams();
  const [events, setEvents] = useState([]);
  const [pageInfo, setPageInfo] = useState(null);
  const [facets, setFacets] = useState(null);
  const [scope, setScope] = useState(null);
  const [accountMap, setAccountMap] = useState(new Map());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [expandedId, setExpandedId] = useState(null);

  // Session-only, never in the URL.
  const [targetIdFilter, setTargetIdFilter] = useState("");
  const [correlationIdFilter, setCorrelationIdFilter] = useState("");
  const [appliedLookup, setAppliedLookup] = useState({ targetId: "", correlationId: "" });

  const [since, setSince] = useState("");
  const [until, setUntil] = useState("");
  const [timeWindow, setTimeWindow] = useState({ since: "", until: "" });
  const [page, setPage] = useState({ offset: 0, limit: DEFAULT_LIMIT });
  const [reloadKey, setReloadKey] = useState(0);

  const actionTypeFilter = searchParams.get("actionType") || "";
  const targetTypeFilter = searchParams.get("targetType") || "";
  const actorTierFilter = searchParams.get("actorTier") || "";

  const refresh = useCallback(() => setReloadKey((key) => key + 1), []);

  // R5 — SCOPE PREFILL, THEN STRIPPED FROM HISTORY.
  //
  // A run row, a user page or an operation links here with the scope already
  // set, so "what else happened in this act" is one click rather than a
  // retyped id. But a correlation or target id is exactly the sensitive
  // free-text lookup this pass refuses to retain: it is lifted into session
  // state on arrival and REPLACED out of the URL, so the filter is in force
  // and the identifier is not left sitting in browser history or in a link the
  // operator might paste somewhere.
  useEffect(() => {
    const incomingTarget = searchParams.get("targetId");
    const incomingCorrelation = searchParams.get("correlationId");
    if (!incomingTarget && !incomingCorrelation) return;

    if (incomingTarget) setTargetIdFilter(incomingTarget);
    if (incomingCorrelation) setCorrelationIdFilter(incomingCorrelation);
    setAppliedLookup({
      targetId: incomingTarget || "",
      correlationId: incomingCorrelation || "",
    });
    setPage((current) => ({ ...current, offset: 0 }));

    const params = new URLSearchParams(searchParams);
    params.delete("targetId");
    params.delete("correlationId");
    setSearchParams(params, { replace: true });
    // Runs once per arrival: the effect deletes what it reads, so it cannot
    // fight the operator's own subsequent edits.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function updateFilter(key, value) {
    const params = new URLSearchParams(searchParams);
    if (value) params.set(key, value); else params.delete(key);
    setPage((current) => ({ ...current, offset: 0 }));
    setSearchParams(params);
  }

  function applyLookup(event) {
    event.preventDefault();
    setPage((current) => ({ ...current, offset: 0 }));
    setAppliedLookup({ targetId: targetIdFilter.trim(), correlationId: correlationIdFilter.trim() });
    setTimeWindow({ since, until });
  }

  function clearAll() {
    setTargetIdFilter("");
    setCorrelationIdFilter("");
    setAppliedLookup({ targetId: "", correlationId: "" });
    setSince("");
    setUntil("");
    setTimeWindow({ since: "", until: "" });
    setPage({ offset: 0, limit: page.limit });
    setSearchParams(new URLSearchParams());
  }

  useEffect(() => {
    let cancelled = false;

    // One directory shape for the whole portal (F-01/F-26). Only the tiers this
    // viewer may list are requested; anything it cannot resolve renders as a
    // short id with the full id kept for inspection, not as "Unknown".
    async function loadAccountMap() {
      const tiers = can("manage_admins") ? ["mod", "admin", "root"] : can("manage_mods") ? ["mod"] : [];
      if (!tiers.length) {
        if (!cancelled) setAccountMap(new Map());
        return;
      }

      try {
        const directory = await loadAccountDirectory(tiers);
        if (!cancelled) setAccountMap(directory.byId);
      } catch {
        // Best-effort label enrichment only; ids still render.
        if (!cancelled) setAccountMap(new Map());
      }
    }

    async function loadAudit() {
      setLoading(true);
      setError("");

      try {
        const payload = await api.get("/audit", {
          query: {
            limit: page.limit,
            offset: page.offset,
            actionType: actionTypeFilter || undefined,
            targetType: targetTypeFilter || undefined,
            actorTier: actorTierFilter || undefined,
            targetId: appliedLookup.targetId || undefined,
            correlationId: appliedLookup.correlationId || undefined,
            since: timeWindow.since || undefined,
            until: timeWindow.until || undefined,
          },
        });

        if (!cancelled) {
          setEvents(Array.isArray(payload?.events) ? payload.events : []);
          setPageInfo(payload?.page || null);
          if (payload?.facets) setFacets(payload.facets);
          setScope(payload?.scope || null);
        }
      } catch (loadError) {
        if (!cancelled) {
          setError(loadError?.message || "Unable to load the audit log.");
          setEvents([]);
          setPageInfo(null);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadAudit();
    loadAccountMap();

    return () => { cancelled = true; };
  }, [
    can, actionTypeFilter, targetTypeFilter, actorTierFilter,
    appliedLookup.targetId, appliedLookup.correlationId,
    timeWindow.since, timeWindow.until, page.offset, page.limit, reloadKey,
  ]);

  // Options come from the CONTRACT. When the server did not supply facets — an
  // older build, a failed request — the previous options are kept rather than
  // being rebuilt from the rows, so the list can never silently narrow.
  const actionOptions = facets?.actionTypes || [];
  const targetOptions = facets?.targetTypes || [];
  const tierOptions = facets?.actorTiers || ["mod", "admin", "root"];

  const activeFilters = useMemo(() => {
    const active = [];
    if (actionTypeFilter) active.push({ key: "actionType", label: `Action: ${actionTypeFilter}` });
    if (targetTypeFilter) active.push({ key: "targetType", label: `Target: ${targetTypeFilter}` });
    if (actorTierFilter) active.push({ key: "actorTier", label: `Tier: ${formatTierLabel(actorTierFilter)}` });
    if (appliedLookup.targetId) active.push({ key: "targetId", label: `Target id: ${appliedLookup.targetId}` });
    if (appliedLookup.correlationId) active.push({ key: "correlationId", label: `Correlation: ${appliedLookup.correlationId}` });
    if (timeWindow.since) active.push({ key: "since", label: `From ${timeWindow.since.replace("T", " ")}` });
    if (timeWindow.until) active.push({ key: "until", label: `Until ${timeWindow.until.replace("T", " ")}` });
    return active;
  }, [actionTypeFilter, actorTierFilter, appliedLookup, targetTypeFilter, timeWindow]);

  function removeFilter(key) {
    if (URL_FILTERS.includes(key)) { updateFilter(key, ""); return; }
    setPage((current) => ({ ...current, offset: 0 }));
    if (key === "targetId") { setTargetIdFilter(""); setAppliedLookup((c) => ({ ...c, targetId: "" })); }
    if (key === "correlationId") { setCorrelationIdFilter(""); setAppliedLookup((c) => ({ ...c, correlationId: "" })); }
    if (key === "since") { setSince(""); setTimeWindow((c) => ({ ...c, since: "" })); }
    if (key === "until") { setUntil(""); setTimeWindow((c) => ({ ...c, until: "" })); }
  }

  const lookupDirty = targetIdFilter.trim() !== appliedLookup.targetId
    || correlationIdFilter.trim() !== appliedLookup.correlationId
    || since !== timeWindow.since
    || until !== timeWindow.until;

  const scopeCopy = scope ? SCOPE_COPY[scope] : null;
  const columnCount = 4 + (account?.tier !== "mod" ? 1 : 0) + (can("view_full_audit") ? 1 : 0);

  return (
    <section className="screen-panel">
      {/* The scope sentence REPLACES the index's generic description: which
          slice of the log you are reading is the most important thing about
          this page and changes what an empty result means. */}
      <PageHeading description={scopeCopy?.detail}>
        {scopeCopy ? <StatusBadge tone="neutral">{scopeCopy.label}</StatusBadge> : null}
        <button type="button" className="button button--ghost" onClick={refresh} disabled={loading}>
          {loading ? "Refreshing…" : "Refresh"}
        </button>
      </PageHeading>

      <form className="toolbar" onSubmit={applyLookup}>
        <label className="field">
          <span>Action type</span>
          <select value={actionTypeFilter} onChange={(event) => updateFilter("actionType", event.target.value)}>
            <option value="">All actions</option>
            {actionOptions.map((actionType) => (
              <option key={actionType} value={actionType}>{actionType}</option>
            ))}
          </select>
        </label>

        <label className="field">
          <span>Target type</span>
          <select value={targetTypeFilter} onChange={(event) => updateFilter("targetType", event.target.value)}>
            <option value="">All targets</option>
            {targetOptions.map((targetType) => (
              <option key={targetType} value={targetType}>{targetType}</option>
            ))}
          </select>
        </label>

        {can("view_full_audit") ? (
          <label className="field">
            <span>Actor tier</span>
            <select value={actorTierFilter} onChange={(event) => updateFilter("actorTier", event.target.value)}>
              <option value="">All tiers</option>
              {tierOptions.map((tier) => (
                <option key={tier} value={tier}>{formatTierLabel(tier)}</option>
              ))}
            </select>
          </label>
        ) : null}

        {/* Free-text lookups. Enter submits; they are never written to the URL,
            so a target id an operator investigated does not end up in browser
            history or in a shared link. */}
        <label className="field">
          <span>Target id</span>
          <input
            type="text"
            value={targetIdFilter}
            placeholder="Exact id"
            onChange={(event) => setTargetIdFilter(event.target.value)}
            autoComplete="off"
          />
        </label>

        <label className="field">
          <span>Correlation id</span>
          <input
            type="text"
            value={correlationIdFilter}
            placeholder="Run or intent id"
            onChange={(event) => setCorrelationIdFilter(event.target.value)}
            autoComplete="off"
          />
        </label>

        <label className="field">
          <span>From</span>
          <input type="datetime-local" value={since} onChange={(event) => setSince(event.target.value)} />
        </label>

        <label className="field">
          <span>Until</span>
          <input type="datetime-local" value={until} onChange={(event) => setUntil(event.target.value)} />
        </label>

        <button
          type="submit"
          className={`button ${lookupDirty ? "button--accent" : "button--secondary"} audit-toolbar__apply`}
          disabled={loading}
        >
          {lookupDirty ? "Apply search" : "Search"}
        </button>
      </form>

      {activeFilters.length ? (
        <div className="filter-chips" aria-label="Active filters">
          {activeFilters.map((filter) => (
            <button
              key={filter.key}
              type="button"
              className="filter-chip"
              onClick={() => removeFilter(filter.key)}
              aria-label={`Remove filter ${filter.label}`}
            >
              <span>{filter.label}</span>
              <span aria-hidden="true" className="filter-chip__x">×</span>
            </button>
          ))}
          <button type="button" className="button button--ghost button--small" onClick={clearAll}>
            Clear all
          </button>
        </div>
      ) : null}

      {error ? <div className="inline-error" role="alert">{error}</div> : null}

      <div className="table-shell">
        <div className="table-meta">
          <span>
            {loading
              ? "Loading audit log…"
              : pageInfo?.totalIsKnown
                ? `${pageInfo.total.toLocaleString()} ${pageInfo.total === 1 ? "event" : "events"} match these filters`
                : `${events.length} events on this page`}
          </span>
          <div className="table-meta__actions">
            <span className="muted">Viewer: {account?.username || "Unknown"}</span>
          </div>
        </div>

        <div className="table-scroll" data-rows style={{ "--table-rows": 14, "--table-row-height": "2.9rem" }}>
          <table className="data-table data-table--compact">
            <thead>
              <tr>
                <th>Timestamp</th>
                <th>Actor</th>
                <th>Action</th>
                <th>Target</th>
                {account?.tier !== "mod" ? <th>IP address</th> : null}
                {can("view_full_audit") ? <th>Step-up</th> : null}
              </tr>
            </thead>
            <tbody>
              {!loading && !events.length ? (
                <tr>
                  <td colSpan={columnCount}>
                    <div className="empty-state">
                      <p>No audit events match these filters.</p>
                      {scopeCopy && scope !== "all" ? (
                        <p className="muted">{scopeCopy.detail}</p>
                      ) : null}
                    </div>
                  </td>
                </tr>
              ) : null}

              {events.map((event) => {
                const expanded = expandedId === event.id;

                return (
                  <Fragment key={event.id}>
                    <tr
                      className={`data-table__interactive-row${expanded ? " is-selected" : ""}`}
                      onClick={() => setExpandedId(expanded ? null : event.id)}
                      tabIndex={0}
                      onKeyDown={(keyEvent) => {
                        if (keyEvent.key === "Enter" || keyEvent.key === " ") {
                          keyEvent.preventDefault();
                          setExpandedId(expanded ? null : event.id);
                        }
                      }}
                      aria-expanded={expanded}
                    >
                      <td><PortalTime value={event.created_at} seconds /></td>
                      <td>
                        <div className="stacked-cell">
                          <span><OperatorLabel accountId={event.actor_account_id} directory={accountMap} absentLabel="System" /></span>
                          <StatusBadge tone={event.actor_tier === "root" ? "danger" : event.actor_tier === "admin" ? "warning" : "neutral"}>
                            {formatTierLabel(event.actor_tier)}
                          </StatusBadge>
                        </div>
                      </td>
                      <td>
                        <StatusBadge tone="neutral">{event.action_type}</StatusBadge>
                      </td>
                      <td className="mono audit-row__target">
                        {event.target_type ? (
                          <>
                            <span className="audit-row__target-type">{event.target_type}</span>
                            <span className="audit-row__target-id" title={event.target_id || ""}>
                              {event.target_id || "—"}
                            </span>
                          </>
                        ) : "—"}
                      </td>
                      {account?.tier !== "mod" ? <td className="mono">{event.ip_address || "—"}</td> : null}
                      {can("view_full_audit") ? (
                        <td>
                          {event.step_up_verified
                            ? <StatusBadge tone="success">Verified</StatusBadge>
                            : <span className="muted">No</span>}
                        </td>
                      ) : null}
                    </tr>
                    {expanded ? (
                      <tr className="data-table__detail-row">
                        <td colSpan={columnCount}>
                          <div className="audit-detail">
                            <dl className="audit-detail__facts">
                              <div><dt>Event</dt><dd className="mono">{event.id}</dd></div>
                              {event.correlation_id ? (
                                <div>
                                  <dt>Correlation</dt>
                                  <dd className="mono">
                                    <button
                                      type="button"
                                      className="link-button"
                                      onClick={(clickEvent) => {
                                        clickEvent.stopPropagation();
                                        setCorrelationIdFilter(event.correlation_id);
                                        setAppliedLookup((current) => ({ ...current, correlationId: event.correlation_id }));
                                        setPage((current) => ({ ...current, offset: 0 }));
                                      }}
                                      title="Show every event sharing this correlation id"
                                    >
                                      {event.correlation_id}
                                    </button>
                                  </dd>
                                </div>
                              ) : null}
                              {event.session_id ? (
                                <div><dt>Session</dt><dd className="mono">{event.session_id}</dd></div>
                              ) : null}
                            </dl>
                            <JsonBlock value={event.payload} emptyLabel="No payload details." />
                          </div>
                        </td>
                      </tr>
                    ) : null}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
        <Paginator
          offset={page.offset}
          limit={page.limit}
          loadedCount={events.length}
          page={pageInfo}
          disabled={loading}
          label="events"
          onChange={setPage}
        />
      </div>
    </section>
  );
}
