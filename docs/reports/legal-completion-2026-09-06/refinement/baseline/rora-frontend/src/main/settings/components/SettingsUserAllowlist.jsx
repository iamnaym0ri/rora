import { useEffect, useMemo, useState } from "react";
import { Search, X } from "lucide-react";
import axios from "../../../axios.jsx";
import { DEFAULT_PFP_URL } from "../../utils/profileDefaults.js";

function positiveIds(value) {
  return [...new Set((Array.isArray(value) ? value : [])
    .map(Number)
    .filter((id) => Number.isInteger(id) && id > 0))];
}

function normalizeUser(row = {}) {
  const id = Number(row.id ?? row.userId);
  if (!Number.isInteger(id) || id <= 0) return null;
  return {
    id,
    username: String(row.username || "member").replace(/^@/, "").trim(),
    name: String(row.name || row.displayName || row.username || "Member").trim(),
    pfp: String(row.pfp || row.profilePicture || row.profile_picture || "").trim(),
  };
}

export default function SettingsUserAllowlist({
  values = [],
  disabled = false,
  currentUserId = null,
  maxItems = 50,
  onChange,
}) {
  const selectedIds = useMemo(() => positiveIds(values), [values]);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [labels, setLabels] = useState(() => new Map());
  const [searching, setSearching] = useState(false);
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    const unresolved = selectedIds.filter((id) => !labels.has(id));
    if (unresolved.length === 0) return undefined;
    let cancelled = false;

    Promise.all(unresolved.map(async (id) => {
      try {
        const response = await axios.post("/rora/main/pullUser", { identifier: String(id) });
        return normalizeUser(response?.data?.fUser || {});
      } catch {
        return { id, username: `user-${id}`, name: `User ${id}`, pfp: "" };
      }
    })).then((users) => {
      if (cancelled) return;
      setLabels((previous) => {
        const next = new Map(previous);
        for (const user of users.filter(Boolean)) next.set(user.id, user);
        return next;
      });
    });

    return () => { cancelled = true; };
  }, [labels, selectedIds]);

  useEffect(() => {
    const clean = query.trim();
    if (!clean || disabled) {
      setResults([]);
      setSearching(false);
      return undefined;
    }

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setSearching(true);
      try {
        const response = await axios.get("/rora/main/users/search", {
          params: { q: clean, limit: 12 },
        });
        if (cancelled) return;
        const selected = new Set(selectedIds);
        const selfId = Number(currentUserId);
        setResults((Array.isArray(response?.data?.users) ? response.data.users : [])
          .map(normalizeUser)
          .filter((user) => user && user.id !== selfId && !selected.has(user.id)));
      } catch {
        if (!cancelled) setResults([]);
      } finally {
        if (!cancelled) setSearching(false);
      }
    }, 160);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [currentUserId, disabled, query, selectedIds]);

  const addUser = (user) => {
    if (!user || selectedIds.length >= maxItems) return;
    setLabels((previous) => new Map(previous).set(user.id, user));
    onChange?.([...selectedIds, user.id]);
    setQuery("");
    setResults([]);
  };

  const removeUser = (userId) => {
    onChange?.(selectedIds.filter((id) => id !== userId));
  };

  return (
    <div className="main-settings-user-allowlist">
      {selectedIds.length > 0 ? (
        <div className="main-settings-user-allowlist-selected" aria-label="Selected people">
          {selectedIds.map((id) => {
            const user = labels.get(id) || { username: `user-${id}`, name: `User ${id}` };
            return (
              <span key={id} className="main-settings-user-chip">
                <span>@{user.username}</span>
                <button
                  type="button"
                  disabled={disabled}
                  aria-label={`Remove ${user.username}`}
                  onClick={() => removeUser(id)}
                >
                  <X size={12} />
                </button>
              </span>
            );
          })}
        </div>
      ) : null}

      <div className="main-settings-user-search">
        <Search size={14} aria-hidden="true" />
        <input
          type="search"
          value={query}
          disabled={disabled || selectedIds.length >= maxItems}
          placeholder={selectedIds.length >= maxItems ? "Selection limit reached" : "Search usernames"}
          aria-label="Search usernames to allow"
          autoComplete="off"
          onFocus={() => setFocused(true)}
          onBlur={() => window.setTimeout(() => setFocused(false), 120)}
          onChange={(event) => setQuery(event.target.value)}
        />

        {focused && query.trim() ? (
          <div className="main-settings-user-search-results" role="listbox">
            {searching ? <p>Searching…</p> : null}
            {!searching && results.length === 0 ? <p>No matching users.</p> : null}
            {!searching ? results.map((user) => (
              <button
                key={user.id}
                type="button"
                role="option"
                aria-selected="false"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => addUser(user)}
              >
                <img src={user.pfp || DEFAULT_PFP_URL} alt="" />
                <span>
                  <strong>@{user.username}</strong>
                  <small>{user.name}</small>
                </span>
              </button>
            )) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}

