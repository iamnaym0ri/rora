import { useState } from "react";
import { useNavigate } from "react-router-dom";
import StatusBadge from "../components/StatusBadge.jsx";
import { api } from "../lib/api.js";
import { formatCount, formatDateTime } from "../lib/format.js";

export default function UsersScreen() {
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const [users, setUsers] = useState([]);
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
    } catch (loadError) {
      setError(loadError?.message || "Unable to search users.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="screen-panel">
      <div className="panel-header">
        <div>
          <p className="eyebrow">User history</p>
          <h1>Users</h1>
        </div>
      </div>

      <form className="toolbar toolbar--search" onSubmit={handleSearch}>
        <label className="field">
          <span>Username, user ID, or email</span>
          <input
            type="text"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Username, numeric id, or any string containing @"
          />
        </label>
        <div className="toolbar__action">
          <button type="submit" className="button button--accent" disabled={loading}>
            {loading ? "Searching…" : "Search"}
          </button>
        </div>
      </form>

      {error ? <div className="inline-error" role="alert">{error}</div> : null}

      <div className="entity-grid">
        {!loading && !users.length && !error ? (
          <div className="empty-state">Search for a user to review moderation history and account actions.</div>
        ) : null}

        {users.map((user) => (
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
                <StatusBadge tone="neutral">{formatCount(user.active_reports_against)} open reports</StatusBadge>
              </div>
            </div>
            <div className="detail-meta-grid">
              <div>
                <span className="detail-meta-grid__label">Join date</span>
                <span className="mono">{formatDateTime(user.created_at)}</span>
              </div>
              <div>
                <span className="detail-meta-grid__label">Removed content</span>
                <span>{formatCount(user.removed_content_count)}</span>
              </div>
            </div>
          </button>
        ))}
      </div>
    </section>
  );
}
