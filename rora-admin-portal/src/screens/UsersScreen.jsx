import TaskContactLookup from "../components/TaskContactLookup.jsx";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import StatusBadge from "../components/StatusBadge.jsx";
import { api } from "../lib/api.js";
import { describeCount, formatDateTime } from "../lib/format.js";

// How a result matched, in the operator's words. `matchedOn` can carry more
// than one: an ambiguous numeric query can find one account by id and another
// by handle, and the two are different answers.
const MATCH_LABEL = {
  exact_id: "matched account id",
  handle_contains: "handle contains",
  email_contains: "email contains",
};
import PageHeading from "../components/PageHeading.jsx";

export default function UsersScreen() {
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const [users, setUsers] = useState([]);
  // What the server understood the query to be, so the operator can see when
  // it was read differently from how they meant it.
  const [interpretation, setInterpretation] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSearch(event) {
    event?.preventDefault?.();
    const q = query.trim();
    if (q.length < 2) {
      setUsers([]);
      setError("Enter at least two characters.");
      return;
    }

    setLoading(true);
    setError("");

    try {
      const payload = await api.get("/users/search", {
        query: {
          q,
          limit: 20,
        },
      });
      setUsers(Array.isArray(payload?.users) ? payload.users : []);
      setInterpretation({ ...payload?.query, matchMode: payload?.matchMode });
    } catch (loadError) {
      setError(loadError?.message || "Unable to search users.");
      setUsers([]);
      setInterpretation(null);
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="screen-panel">
      <PageHeading />
      <TaskContactLookup />

      <form className="toolbar toolbar--search" onSubmit={handleSearch}>
        <label className="field">
          <span>Handle or account id</span>
          <input
            type="text"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="name, @1234, user:1234"
            autoComplete="off"
          />
        </label>
        <div className="toolbar__action">
          <button type="submit" className="button button--accent" disabled={loading}>
            {loading ? "Searching…" : "Search"}
          </button>
        </div>
      </form>

      {/* R5 — this treated ANY all-digit query as an account id and returned at
          most one row, so a user whose handle was `1234` could not be found
          through the search box at all. The two readings are now separable, and
          which one is in force is stated rather than guessed at. */}
      <p className="search-syntax">
        <code>@name</code> searches handles · <code>user:1234</code> is an account id ·
        <code>1234</code> is ambiguous and searches both. Handle matching uses <strong>contains</strong>.
        Email lookup is separate and requires a verified, assigned administrator task.
      </p>

      {error ? <div className="inline-error" role="alert">{error}</div> : null}

      {interpretation?.interpretations?.length && !error ? (
        <p className="search-interpretation" role="status">
          Read as{" "}
          {interpretation.interpretations.map((entry, index) => (
            <span key={entry.kind}>
              {index > 0 ? " and " : ""}
              <strong>{entry.hint}</strong> <code>{entry.value}</code>
            </span>
          ))}
          {interpretation.intent === "ambiguous"
            ? " — both readings were searched. Use @ or user: to be explicit."
            : ""}
        </p>
      ) : null}

      <div className="entity-grid">
        {!loading && !users.length && !error ? (
          <div className="empty-state">Search for a user to review moderation history and account actions.</div>
        ) : null}

        {users.map((user) => {
          const openReports = describeCount(user.active_reports_against);
          const removed = describeCount(user.removed_content_count);
          return (
          <button
            key={user.user_id}
            type="button"
            className="entity-card"
            onClick={() => navigate(`/users/${user.user_id}`, { state: { user } })}
          >
            <div className="entity-card__header">
              <div className="stacked-cell">
                <strong>@{user.username}</strong>
                <span className="mono">{user.user_id}</span>
                {user.email ? <span className="mono">{user.email}</span> : null}
              </div>
              <div className="tag-list">
                <StatusBadge tone={user.is_banned ? "danger" : "accent"}>{user.is_banned ? "Banned" : "Active"}</StatusBadge>
                <StatusBadge tone={openReports.known ? "neutral" : "warning"}>
                  {openReports.known ? `${openReports.text} open reports` : "open reports unavailable"}
                </StatusBadge>
                {(user.matchedOn || []).map((mode) => (
                  <StatusBadge key={mode} tone="neutral" outlined>{MATCH_LABEL[mode] || mode}</StatusBadge>
                ))}
              </div>
            </div>
            <div className="detail-meta-grid">
              <div>
                <span className="detail-meta-grid__label">Join date</span>
                <span className="mono">{formatDateTime(user.created_at)}</span>
              </div>
              <div>
                <span className="detail-meta-grid__label">Removed content</span>
                <span className={removed.known ? "" : "detail-meta-grid__unknown"}>{removed.text}</span>
              </div>
            </div>
          </button>
          );
        })}
      </div>
    </section>
  );
}
