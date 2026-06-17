// PHASE control-plane/command-panel-final-certification — in-panel Members directory.
//
// The Command Panel's "Members" section is no longer a pass-through of the
// invite + read-only roster commands. This component renders a real, role-aware
// member/subaccount directory INSIDE the panel's section content, reusing the
// already-wired member surfaces instead of inventing a new member system:
//
//   • roster        — seeded from the hydrated `rawPayload.verse.members`, then
//                     refreshed from the canonical GET /verses/:id/members
//                     (works for every self-verse recipe).
//   • search        — verse-scoped, client-side filter over the roster by
//                     display name / handle / role. Separate from the global
//                     command search in the panel header (parking §7). No broad
//                     global user lookup, so no private-account leakage.
//   • preview       — safe fields only (name, handle, role, joined, bio snippet).
//   • actions       — View account → OPEN_CHANNEL_HUB_ACCOUNT (the canonical
//                     profile + self-edit + owner/mod "Member tools" surface);
//                     Moderate → OPEN_MEMBER_MODERATION_SHEET (owner/mod only,
//                     never self); Report → OPEN_REPORT_TARGET_SHEET
//                     (target_type "user"); Invite → OPEN_INVITE_SHEET (owner).
//
// Role safety: moderation only renders for owner/mod and never for the viewer's
// own row; the target sheets independently re-check the viewer role and the
// backend remains the authority. Members get a safe view + report only.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import axios from "../../axios.jsx";
import { useVerse } from "../../verseContext.js";

function lower(value) {
  return String(value || "").trim().toLowerCase();
}

function glyphFor(name) {
  const trimmed = String(name || "").trim();
  return trimmed ? trimmed.slice(0, 1).toUpperCase() : "?";
}

function formatJoined(value) {
  if (!value) return null;
  const ts = new Date(value);
  if (Number.isNaN(ts.getTime())) return null;
  try {
    return ts.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
  } catch {
    return ts.toISOString().slice(0, 10);
  }
}

function normalizeMember(raw, ownerUserId) {
  if (!raw || raw.id == null) return null;
  const role = lower(raw.role);
  const isOwnerRole = role === "owner" || (ownerUserId != null && Number(raw.id) === Number(ownerUserId));
  const resolvedRole = isOwnerRole ? "owner" : (role || "member");
  return {
    ...raw,
    id: Number(raw.id),
    subaccount_id: raw.subaccount_id != null ? Number(raw.subaccount_id) : null,
    name: raw.display_name || raw.username || `User ${raw.id}`,
    handle: raw.username || null,
    role: resolvedRole,
    joined: formatJoined(raw.joined_at),
    bio: typeof raw.bio === "string" ? raw.bio : "",
  };
}

function roleRank(role) {
  if (role === "owner") return 0;
  if (role === "mod" || role === "moderator") return 1;
  return 2;
}

export default function CommandPanelMembersSection() {
  const {
    rawPayload,
    currentUserRole,
    userSubAccount,
    ownerUserId,
    verseId,
    emitIntent,
  } = useVerse();

  const role = lower(currentUserRole);
  const isOwner = role === "owner";
  const isModerator = isOwner || role === "mod" || role === "moderator";

  const currentUserId = useMemo(() => {
    if (userSubAccount?.user_id != null) return Number(userSubAccount.user_id);
    if (userSubAccount?.userId != null) return Number(userSubAccount.userId);
    return null;
  }, [userSubAccount]);

  const seed = useMemo(() => {
    const list = rawPayload?.verse?.members;
    return Array.isArray(list) ? list : [];
  }, [rawPayload?.verse?.members]);

  const [rawRoster, setRawRoster] = useState(seed);
  const [status, setStatus] = useState(seed.length ? "ready" : "loading");
  const [softError, setSoftError] = useState(false);
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState(null);
  const searchRef = useRef(null);

  // Refresh from the canonical membership endpoint. Seed keeps the directory
  // useful instantly; the fetch gives honest loading/error/empty states and a
  // fresh roster across every recipe.
  useEffect(() => {
    if (verseId == null) {
      setStatus(seed.length ? "ready" : "empty");
      return undefined;
    }
    let cancelled = false;
    if (!seed.length) setStatus("loading");
    axios
      .get(`/verses/${encodeURIComponent(verseId)}/members`)
      .then((res) => {
        if (cancelled) return;
        const next = res?.data?.members;
        if (Array.isArray(next)) setRawRoster(next);
        setSoftError(false);
        setStatus("ready");
      })
      .catch(() => {
        if (cancelled) return;
        if (seed.length) {
          setSoftError(true);
          setStatus("ready");
        } else {
          setStatus("error");
        }
      });
    return () => { cancelled = true; };
  }, [verseId, seed]);

  const roster = useMemo(() => {
    const out = [];
    const seen = new Set();
    for (const raw of rawRoster) {
      const m = normalizeMember(raw, ownerUserId);
      if (!m || seen.has(m.id)) continue;
      seen.add(m.id);
      out.push(m);
    }
    // Ensure the current user appears (owners often have no membership row).
    if (currentUserId != null && !seen.has(currentUserId)) {
      out.push(normalizeMember({
        id: currentUserId,
        subaccount_id: userSubAccount?.id ?? null,
        role: currentUserRole || "member",
        display_name:
          userSubAccount?.profiledata?.displayName
          || userSubAccount?.profiledata?.name
          || userSubAccount?.username
          || (isOwner ? "You" : "Member"),
        username: userSubAccount?.profiledata?.username || userSubAccount?.username || null,
        avatar_url: userSubAccount?.profiledata?.pfp || null,
        banner_url: userSubAccount?.profiledata?.banner || null,
        bio: userSubAccount?.profiledata?.bio || "",
      }, ownerUserId));
    }
    return out.sort((a, b) => {
      const r = roleRank(a.role) - roleRank(b.role);
      if (r !== 0) return r;
      return a.name.localeCompare(b.name);
    });
  }, [rawRoster, ownerUserId, currentUserId, currentUserRole, isOwner, userSubAccount]);

  const filtered = useMemo(() => {
    const q = lower(query);
    if (!q) return roster;
    return roster.filter((m) => {
      const hay = `${m.name} ${m.handle || ""} ${m.role}`.toLowerCase();
      return hay.includes(q);
    });
  }, [roster, query]);

  const selected = useMemo(
    () => (selectedId == null ? null : roster.find((m) => m.id === selectedId) || null),
    [roster, selectedId],
  );

  const selectedIsSelf = !!(selected && currentUserId != null && selected.id === currentUserId);

  const openAccount = useCallback((member) => {
    if (!member) return;
    emitIntent({
      type: "OPEN_CHANNEL_HUB_ACCOUNT",
      from: "CommandPanelMembersSection",
      payload: { member },
    });
  }, [emitIntent]);

  const moderate = useCallback((member) => {
    if (!member) return;
    emitIntent({
      type: "OPEN_MEMBER_MODERATION_SHEET",
      from: "CommandPanelMembersSection",
      payload: {
        verseId,
        subaccount_id: member.subaccount_id,
        user_id:       member.id,
        display_name:  member.name,
        role:          member.role,
      },
    });
  }, [emitIntent, verseId]);

  const report = useCallback((member) => {
    if (!member) return;
    emitIntent({
      type: "OPEN_REPORT_TARGET_SHEET",
      from: "CommandPanelMembersSection",
      payload: {
        target_type: "user",
        reported_user_id: member.id,
        contextLabel: member.name,
      },
    });
  }, [emitIntent]);

  const invite = useCallback(() => {
    emitIntent({ type: "OPEN_INVITE_SHEET", from: "CommandPanelMembersSection" });
  }, [emitIntent]);

  return (
    <div className="v-command-panel-members" data-role="command-panel-members" data-viewer-role={role || "member"}>
      <div className="v-command-panel-members-head">
        <input
          ref={searchRef}
          type="text"
          className="v-command-panel-members-search"
          data-role="command-panel-member-search"
          placeholder="Search members…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          autoComplete="off"
          spellCheck={false}
          aria-label="Search members in this Verse"
        />
        {isOwner && (
          <button
            type="button"
            className="v-command-panel-members-invite"
            data-role="command-panel-member-invite"
            onClick={invite}
            title="Invite people to this Verse"
          >
            + Invite
          </button>
        )}
      </div>

      {softError && (
        <div className="v-command-panel-members-note" data-role="command-panel-member-soft-error">
          Showing the last known roster — couldn't refresh just now.
        </div>
      )}

      {status === "loading" && (
        <div className="v-command-panel-members-state" data-role="command-panel-member-loading">
          Loading the member directory…
        </div>
      )}

      {status === "error" && (
        <div className="v-command-panel-members-state" data-role="command-panel-member-error">
          Couldn't load the member directory. Try reopening the panel.
        </div>
      )}

      {status !== "loading" && status !== "error" && (
        <>
          {selected && (
            <div className="v-command-panel-member-preview" data-role="command-panel-member-preview" data-member-id={selected.id}>
              <div className="v-command-panel-member-preview-top">
                {selected.avatar_url ? (
                  <img className="v-command-panel-member-avatar" src={selected.avatar_url} alt="" />
                ) : (
                  <span className="v-command-panel-member-avatar is-glyph" aria-hidden="true">{glyphFor(selected.name)}</span>
                )}
                <div className="v-command-panel-member-preview-id">
                  <div className="v-command-panel-member-preview-name">
                    {selected.name}
                    {selectedIsSelf && <span className="v-command-panel-member-self"> · you</span>}
                  </div>
                  <div className="v-command-panel-member-preview-meta">
                    {selected.handle ? `@${selected.handle}` : `#${selected.id}`}
                    <span className={`v-command-panel-member-rolechip tag-${selected.role}`}>{selected.role}</span>
                  </div>
                  {selected.joined && (
                    <div className="v-command-panel-member-preview-joined">Joined {selected.joined}</div>
                  )}
                </div>
                <button
                  type="button"
                  className="v-command-panel-member-preview-close"
                  onClick={() => setSelectedId(null)}
                  aria-label="Close member preview"
                >×</button>
              </div>
              {selected.bio ? (
                <div className="v-command-panel-member-preview-bio">{selected.bio}</div>
              ) : null}
              <div className="v-command-panel-member-actions">
                <button
                  type="button"
                  className="v-command-panel-member-btn primary"
                  data-role="command-panel-member-action"
                  data-action="account"
                  onClick={() => openAccount(selected)}
                >
                  View account
                </button>
                {isModerator && !selectedIsSelf && (
                  <button
                    type="button"
                    className="v-command-panel-member-btn"
                    data-role="command-panel-member-action"
                    data-action="moderate"
                    onClick={() => moderate(selected)}
                  >
                    Member tools
                  </button>
                )}
                {!selectedIsSelf && (
                  <button
                    type="button"
                    className="v-command-panel-member-btn ghost"
                    data-role="command-panel-member-action"
                    data-action="report"
                    onClick={() => report(selected)}
                  >
                    Report
                  </button>
                )}
              </div>
            </div>
          )}

          <div className="v-command-panel-members-count" data-role="command-panel-member-count">
            {filtered.length} member{filtered.length === 1 ? "" : "s"}{query ? ` matching “${query}”` : ""}
          </div>

          {filtered.length === 0 && (
            <div className="v-command-panel-members-state" data-role="command-panel-member-empty">
              {query
                ? `No members match “${query}”.`
                : "Just you so far. Invite someone to fill the room."}
              {isOwner && !query && (
                <button
                  type="button"
                  className="v-command-panel-members-inline-invite"
                  onClick={invite}
                >
                  Invite someone
                </button>
              )}
            </div>
          )}

          <div className="v-command-panel-members-list" role="list">
            {filtered.map((m) => {
              const isSelfRow = currentUserId != null && m.id === currentUserId;
              const active = selectedId === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  role="listitem"
                  className={`v-command-panel-member-row ${active ? "is-active" : ""}`}
                  data-role="command-panel-member-row"
                  data-member-id={m.id}
                  data-member-role={m.role}
                  onClick={() => setSelectedId((prev) => (prev === m.id ? null : m.id))}
                  title={`Preview ${m.name}`}
                >
                  {m.avatar_url ? (
                    <img className="v-command-panel-member-avatar sm" src={m.avatar_url} alt="" />
                  ) : (
                    <span className="v-command-panel-member-avatar sm is-glyph" aria-hidden="true">{glyphFor(m.name)}</span>
                  )}
                  <span className="v-command-panel-member-row-name">
                    {m.name}{isSelfRow && <span className="v-command-panel-member-self"> · you</span>}
                  </span>
                  {m.handle && <span className="v-command-panel-member-row-handle">@{m.handle}</span>}
                  {m.role !== "member" && (
                    <span className={`v-command-panel-member-rolechip tag-${m.role}`}>{m.role}</span>
                  )}
                </button>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
