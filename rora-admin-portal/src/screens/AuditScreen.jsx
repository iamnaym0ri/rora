import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import JsonBlock from "../components/JsonBlock.jsx";
import Paginator from "../components/Paginator.jsx";
import StatusBadge from "../components/StatusBadge.jsx";
import { api } from "../lib/api.js";
import { formatDateTime, formatTierLabel, getAccountLabel } from "../lib/format.js";
import { usePortal } from "../portal/PortalContext.jsx";

const ROOT_VISIBLE_TIERS = ["mod", "admin", "root"];

export default function AuditScreen() {
  const { account, can } = usePortal();
  const [events, setEvents] = useState([]);
  const [accountMap, setAccountMap] = useState(new Map());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [expandedId, setExpandedId] = useState(0);
  const [actionTypeFilter, setActionTypeFilter] = useState("");
  const [targetTypeFilter, setTargetTypeFilter] = useState("");
  const [actorTierFilter, setActorTierFilter] = useState("all");
  const [since, setSince] = useState("");
  const [page, setPage] = useState({ offset: 0, limit: 100 });
  const [reloadKey, setReloadKey] = useState(0);

  const refresh = useCallback(() => setReloadKey((k) => k + 1), []);

  useEffect(() => {
    setPage((current) => (current.offset === 0 ? current : { ...current, offset: 0 }));
  }, [since]);

  useEffect(() => {
    let cancelled = false;

    async function loadAccountMap() {
      const nextMap = new Map();

      try {
        if (can("manage_admins")) {
          const responses = await Promise.all([
            api.get("/accounts", { query: { tier: "mod" } }),
            api.get("/accounts", { query: { tier: "admin" } }),
            api.get("/accounts", { query: { tier: "root" } }),
          ]);

          responses.forEach((payload) => {
            (payload?.accounts || []).forEach((entry) => {
              nextMap.set(entry.id, entry.username);
            });
          });
        } else if (can("manage_mods")) {
          const payload = await api.get("/accounts", { query: { tier: "mod" } });
          (payload?.accounts || []).forEach((entry) => {
            nextMap.set(entry.id, entry.username);
          });
        }
      } catch {
        // Best-effort label enrichment only.
      }

      if (!cancelled) {
        setAccountMap(nextMap);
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
            since: since || undefined,
          },
        });

        if (!cancelled) {
          setEvents(Array.isArray(payload?.events) ? payload.events : []);
        }
      } catch (loadError) {
        if (!cancelled) {
          setError(loadError?.message || "Unable to load the audit log.");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    loadAudit();
    loadAccountMap();

    return () => {
      cancelled = true;
    };
  }, [can, since, page.offset, page.limit, reloadKey]);

  const visibleEvents = useMemo(
    () =>
      events.filter((event) => {
        if (actionTypeFilter && event.action_type !== actionTypeFilter) return false;
        if (targetTypeFilter && event.target_type !== targetTypeFilter) return false;
        if (can("view_full_audit") && actorTierFilter !== "all" && event.actor_tier !== actorTierFilter) return false;
        return true;
      }),
    [actionTypeFilter, actorTierFilter, can, events, targetTypeFilter],
  );

  const actionOptions = useMemo(
    () => Array.from(new Set(events.map((event) => event.action_type).filter(Boolean))).sort(),
    [events],
  );
  const targetOptions = useMemo(
    () => Array.from(new Set(events.map((event) => event.target_type).filter(Boolean))).sort(),
    [events],
  );

  return (
    <section className="screen-panel">
      <div className="panel-header">
        <div>
          <p className="eyebrow">Operator history</p>
          <h1>Audit Log</h1>
        </div>
      </div>

      <div className="toolbar">
        <label className="field">
          <span>Action type</span>
          <select value={actionTypeFilter} onChange={(event) => setActionTypeFilter(event.target.value)}>
            <option value="">All actions</option>
            {actionOptions.map((actionType) => (
              <option key={actionType} value={actionType}>
                {actionType}
              </option>
            ))}
          </select>
        </label>

        <label className="field">
          <span>Target type</span>
          <select value={targetTypeFilter} onChange={(event) => setTargetTypeFilter(event.target.value)}>
            <option value="">All targets</option>
            {targetOptions.map((targetType) => (
              <option key={targetType} value={targetType}>
                {targetType}
              </option>
            ))}
          </select>
        </label>

        {can("view_full_audit") ? (
          <label className="field">
            <span>Actor tier</span>
            <select value={actorTierFilter} onChange={(event) => setActorTierFilter(event.target.value)}>
              <option value="all">All tiers</option>
              {ROOT_VISIBLE_TIERS.map((tier) => (
                <option key={tier} value={tier}>
                  {formatTierLabel(tier)}
                </option>
              ))}
            </select>
          </label>
        ) : null}

        <label className="field">
          <span>Since</span>
          <input type="datetime-local" value={since} onChange={(event) => setSince(event.target.value)} />
        </label>
      </div>

      {error ? <div className="inline-error">{error}</div> : null}

      <div className="table-shell">
        <div className="table-meta">
          <span>{loading ? "Loading audit log…" : `${visibleEvents.length} events`}</span>
          <div className="table-meta__actions">
            <span className="muted">Viewer: {account?.username || "Unknown"}</span>
            <button type="button" className="button button--ghost" onClick={refresh} disabled={loading}>
              {loading ? "Refreshing…" : "Refresh"}
            </button>
          </div>
        </div>

        <div className="table-scroll">
          <table className="data-table">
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
              {!loading && !visibleEvents.length ? (
                <tr>
                  <td colSpan={account?.tier === "mod" ? 4 : can("view_full_audit") ? 6 : 5}>
                    <div className="empty-state">No audit events match the current filters.</div>
                  </td>
                </tr>
              ) : null}

              {visibleEvents.map((event) => {
                const expanded = expandedId === event.id;

                return (
                  <Fragment key={event.id}>
                    <tr
                      className="data-table__interactive-row"
                      onClick={() => setExpandedId(expanded ? 0 : event.id)}
                    >
                      <td className="mono">{formatDateTime(event.created_at)}</td>
                      <td>
                        <div className="stacked-cell">
                          <span>{getAccountLabel(event.actor_account_id, accountMap)}</span>
                          <StatusBadge tone={event.actor_tier === "root" ? "danger" : event.actor_tier === "admin" ? "warning" : "neutral"}>
                            {formatTierLabel(event.actor_tier)}
                          </StatusBadge>
                        </div>
                      </td>
                      <td>
                        <StatusBadge tone="neutral">{event.action_type}</StatusBadge>
                      </td>
                      <td className="mono">{event.target_type ? `${event.target_type}:${event.target_id || "—"}` : "—"}</td>
                      {account?.tier !== "mod" ? <td className="mono">{event.ip_address || "—"}</td> : null}
                      {can("view_full_audit") ? <td>{event.step_up_verified ? "Yes" : "No"}</td> : null}
                    </tr>
                    {expanded ? (
                      <tr>
                        <td colSpan={account?.tier === "mod" ? 4 : can("view_full_audit") ? 6 : 5}>
                          <JsonBlock value={event.payload} emptyLabel="No payload details." />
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
          disabled={loading}
          label="events"
          onChange={setPage}
        />
      </div>
    </section>
  );
}
