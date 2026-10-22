import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { RotateCcw } from "lucide-react";

import axios from "../../axios.jsx";
import {
  DESTRUCTIVE_ACTION,
  confirmDestructive,
} from "../../commands/commandConfirmation.js";
import {
  CUSTOM_ROLE_LIMIT,
  VERSE_CAPABILITY,
  VERSE_ROLE,
  can,
  resolveVerseActor,
} from "../../commands/verseAuthority.js";
import { useVerse } from "../../verseContext.js";

const MEMBER_CONFIRMATION = Object.freeze({
  mute: DESTRUCTIVE_ACTION.MEMBER_MUTE,
  kick: DESTRUCTIVE_ACTION.MEMBER_KICK,
  ban: DESTRUCTIVE_ACTION.MEMBER_BAN,
  unban: DESTRUCTIVE_ACTION.MEMBER_UNBAN,
  set_role: DESTRUCTIVE_ACTION.MEMBER_SET_ROLE,
});

// PHASE 6 — every typed rejection `normalizeCustomRoles` can return, in words an
// owner can act on. The reason code is the contract; this is its copy. An
// unmapped code still renders (the raw reason), because a silent rejection is
// the thing this surface exists to prevent.
const ROLE_REJECTION_COPY = Object.freeze({
  invalid_id: "The id must start with a letter and use only lower-case letters, numbers and underscores (no spaces or hyphens), up to 32 characters.",
  reserved_id: "That id is reserved — it is a built-in role name or an old spelling of one.",
  unknown_capability: "One of the selected capabilities is not something this platform can grant.",
  owner_exclusive_capability: "One of the selected capabilities is enforced against the Verse's owner, so no role can hold it.",
  empty_bundle: "A role must grant at least one capability.",
  duplicate_id: "Two roles cannot share an id.",
  over_limit: "This Verse is already at its role limit.",
  unknown_role: "This Verse has no role with that id.",
});

const ACTION_LABELS = Object.freeze({
  mute: "Timeout",
  unmute: "End timeout",
  kick: "Kick",
  ban: "Ban",
  unban: "Unban",
  set_role: "Change role",
  note: "Owner note",
});

function lower(value) {
  return String(value || "").trim().toLowerCase();
}

function glyphFor(name) {
  const trimmed = String(name || "").trim();
  return trimmed ? trimmed.slice(0, 1).toUpperCase() : "?";
}

function formatDate(value, withTime = false) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return withTime
    ? date.toLocaleString()
    : date.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

function normalizeLinks(value) {
  return (Array.isArray(value) ? value : []).flatMap((raw) => {
    const url = typeof raw === "string" ? raw : raw?.url;
    if (typeof url !== "string" || !url.trim()) return [];
    try {
      const parsed = new URL(url);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return [];
      return [{ url: parsed.toString(), label: raw?.label || parsed.hostname }];
    } catch {
      return [];
    }
  });
}

function normalizeMember(raw, ownerUserId) {
  if (!raw || raw.id == null) return null;
  const role = lower(raw.role);
  const owner = role === "owner" || (ownerUserId != null && Number(raw.id) === Number(ownerUserId));
  return {
    ...raw,
    id: Number(raw.id),
    membership_id: raw.membership_id != null ? Number(raw.membership_id) : null,
    subaccount_id: raw.subaccount_id != null ? Number(raw.subaccount_id) : null,
    name: raw.display_name || raw.username || `User ${raw.id}`,
    handle: raw.username || null,
    role: owner ? "owner" : (role || "member"),
    // PHASE 6 — the GRANT, separate from the GRADE. A custom role holder's
    // `role` column stays `member` so the database's chat authority still
    // recognises them; the role they were actually put in is this.
    customRole: owner ? null : (lower(raw.custom_role) || null),
    status: lower(raw.status) || "active",
    joined: formatDate(raw.joined_at),
    bio: typeof raw.bio === "string" ? raw.bio : "",
    links: normalizeLinks(raw.links),
  };
}

function roleRank(role) {
  if (role === "owner") return 0;
  if (role === "mod" || role === "moderator") return 1;
  return 2;
}

function statusRank(status) {
  if (status === "active") return 0;
  if (status === "banned") return 1;
  return 2;
}

function eventTargetsMember(event, member) {
  if (!event || !member) return false;
  const metadata = event.metadata || {};
  return Number(metadata.target_user_id) === Number(member.id)
    || Number(metadata.target_subaccount_id) === Number(member.subaccount_id)
    || (member.membership_id != null && String(event.entity_id) === String(member.membership_id));
}

function eventAction(event) {
  return lower(event?.metadata?.action || String(event?.event_type || "").split(".").pop()) || "event";
}

function MemberHistory({ state, member, onRetry }) {
  const rows = useMemo(
    () => (Array.isArray(state.events) ? state.events : []).filter((event) => eventTargetsMember(event, member)),
    [state.events, member],
  );
  return (
    <section className="v-command-panel-member-history" data-role="command-panel-member-history">
      <div className="v-command-panel-insights-subhead">Member history</div>
      <div className="v-command-panel-members-note">
        Moderation actions and owner notes for this person. Not a full record of everything they’ve done.
      </div>
      {state.status === "loading" ? (
        <div className="v-command-panel-members-note">Loading history…</div>
      ) : state.status === "error" || state.available === false ? (
        <div className="v-command-panel-members-note is-unavailable" data-value-state="unavailable">
          {state.error || "Their history could not be loaded just now."}
          <button type="button" onClick={onRetry}>Retry</button>
        </div>
      ) : rows.length === 0 ? (
        <div className="v-command-panel-members-note">Nothing has happened with this person yet.</div>
      ) : (
        <ul className="v-command-panel-member-history-list">
          {rows.map((event) => {
            const action = eventAction(event);
            const note = typeof event?.metadata?.note === "string" ? event.metadata.note : null;
            return (
              <li key={event.id} data-member-event={action}>
                <span className="v-command-panel-member-history-action">{ACTION_LABELS[action] || action}</span>
                <span>{note || event.summary || "Member control action"}</span>
                {event?.metadata?.duration_minutes && <small>{event.metadata.duration_minutes} minutes</small>}
                <time dateTime={event.created_at || undefined}>{formatDate(event.created_at, true)}</time>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

export default function CommandPanelMembersSection({
  initialMemberId = null,
  initialMemberQuery = "",
  onOpenInvite = null,
  inviteAvailable = true,
} = {}) {
  const {
    rawPayload,
    currentUserRole,
    userSubAccount,
    ownerUserId,
    verseId,
    emitIntent,
    verseActor,
    verseRuntime,
  } = useVerse();

  const actor = verseActor || resolveVerseActor({
    viewerUserId: verseRuntime?.userId ?? userSubAccount?.user_id ?? userSubAccount?.userId ?? null,
    ownerUserId,
    membership: userSubAccount?.membership ?? null,
    role: currentUserRole ?? null,
    // PHASE 6 — the fallback path must resolve a custom role too, or a holder
    // would silently drop to `guest` grade in exactly the situations the
    // fallback exists for.
    customRoles: rawPayload?.verse?.governance?.roles ?? null,
  });
  const role = actor.role;
  const isOwner = role === VERSE_ROLE.OWNER;
  const canModerate = can(actor, VERSE_CAPABILITY.MEMBERS_MODERATE);
  const currentUserId = Number(verseRuntime?.userId ?? userSubAccount?.user_id ?? userSubAccount?.userId);

  const seed = useMemo(() => {
    const list = rawPayload?.verse?.members;
    return Array.isArray(list) ? list : [];
  }, [rawPayload?.verse?.members]);
  const [rawRoster, setRawRoster] = useState(seed);
  const rawRosterRef = useRef(seed);
  const [status, setStatus] = useState(seed.length ? "ready" : "loading");
  const [softError, setSoftError] = useState(false);
  const [query, setQuery] = useState(String(initialMemberQuery || ""));
  const [selectedId, setSelectedId] = useState(() => {
    const value = Number(initialMemberId);
    return Number.isFinite(value) ? value : null;
  });
  const [feedback, setFeedback] = useState({ tone: "", message: "" });
  const [moderation, setModeration] = useState({ action: "mute", durationMinutes: 60, targetRole: "mod", note: "" });
  const [moderating, setModerating] = useState(false);
  const [ownerNote, setOwnerNote] = useState("");
  const [noteSaving, setNoteSaving] = useState(false);
  const [audit, setAudit] = useState({ status: isOwner ? "loading" : "idle", available: null, events: [], error: "" });
  // PHASE 6 — the Verse's own custom-role definitions, read from the authoring
  // route rather than guessed from the manifest, so the assignment select can
  // only ever offer a role `set_role` will actually accept.
  const [roles, setRoles] = useState({ status: "idle", list: [], grantable: [], limit: CUSTOM_ROLE_LIMIT, error: "" });
  const [rolesOpen, setRolesOpen] = useState(false);
  const [draft, setDraft] = useState(null);
  const [rolesSaving, setRolesSaving] = useState(false);
  const [rolesRejected, setRolesRejected] = useState([]);
  const searchRef = useRef(null);

  const loadRoster = useCallback(async () => {
    if (verseId == null) {
      setStatus(seed.length ? "ready" : "empty");
      return seed;
    }
    if (!rawRosterRef.current.length) setStatus("loading");
    try {
      const response = await axios.get(`/verses/${encodeURIComponent(String(verseId))}/members`, {
        params: isOwner ? { include_historical: "true" } : undefined,
      });
      const next = Array.isArray(response?.data?.members) ? response.data.members : [];
      setRawRoster(next);
      setSoftError(false);
      setStatus("ready");
      return next;
    } catch {
      if (rawRosterRef.current.length || seed.length) {
        setSoftError(true);
        setStatus("ready");
      } else {
        setStatus("error");
      }
      return null;
    }
  }, [verseId, seed, isOwner]);

  const loadRoles = useCallback(async () => {
    if (verseId == null) return null;
    setRoles((current) => ({ ...current, status: "loading", error: "" }));
    try {
      const response = await axios.get(`/verses/${encodeURIComponent(String(verseId))}/roles`);
      setRoles({
        status: "ready",
        list: Array.isArray(response?.data?.roles) ? response.data.roles : [],
        grantable: Array.isArray(response?.data?.grantableCapabilities) ? response.data.grantableCapabilities : [],
        limit: Number(response?.data?.limit) || CUSTOM_ROLE_LIMIT,
        error: "",
      });
      return response?.data || null;
    } catch (error) {
      // Three-state, not an empty list: "no roles defined" and "we could not
      // read the roles" must not render the same, or an owner mid-outage is
      // told their roles are gone.
      setRoles({
        status: "error",
        list: [],
        grantable: [],
        limit: CUSTOM_ROLE_LIMIT,
        error: error?.response?.data?.error || "This Verse’s roles could not be loaded just now.",
      });
      return null;
    }
  }, [verseId]);

  const loadAudit = useCallback(async () => {
    if (!isOwner || !verseId) return null;
    setAudit((current) => ({ ...current, status: "loading", error: "" }));
    try {
      const response = await axios.get(`/verses/${encodeURIComponent(String(verseId))}/audit/events`, {
        params: { limit: 100 },
      });
      const available = response?.data?.available !== false && !response?.data?.error;
      setAudit({
        status: available ? "ready" : "error",
        available,
        events: Array.isArray(response?.data?.events) ? response.data.events : [],
        error: response?.data?.error ? "Their history could not be loaded just now." : "",
      });
      return response?.data || null;
    } catch (error) {
      setAudit({
        status: "error",
        available: false,
        events: [],
        error: error?.response?.data?.error || "Their history could not be loaded just now.",
      });
      return null;
    }
  }, [isOwner, verseId]);

  useEffect(() => { rawRosterRef.current = rawRoster; }, [rawRoster]);
  useEffect(() => { void loadRoster(); }, [loadRoster]);
  useEffect(() => { void loadAudit(); }, [loadAudit]);
  // The assignment select needs the definitions whether or not the authoring
  // surface is open, and every insider may READ them (`verse.members.view`) —
  // a member seeing the role another member holds is the same fact the roster
  // already publishes for `owner` and `mod`.
  useEffect(() => { void loadRoles(); }, [loadRoles]);

  // Phase 8 `@member` resolution lands on the existing directory command and
  // supplies only a selected roster coordinate. The directory still performs
  // its canonical read and owns every profile/moderation action.
  useEffect(() => {
    const value = Number(initialMemberId);
    setSelectedId(Number.isFinite(value) ? value : null);
    setQuery(String(initialMemberQuery || ""));
  }, [initialMemberId, initialMemberQuery]);

  const roster = useMemo(() => {
    const out = [];
    const seen = new Set();
    for (const raw of rawRoster) {
      const member = normalizeMember(raw, ownerUserId);
      if (!member || seen.has(member.id)) continue;
      seen.add(member.id);
      out.push(member);
    }
    if (Number.isFinite(currentUserId) && !seen.has(currentUserId)) {
      out.push(normalizeMember({
        id: currentUserId,
        subaccount_id: userSubAccount?.id ?? null,
        role: currentUserRole || "member",
        display_name: userSubAccount?.profiledata?.displayName
          || userSubAccount?.profiledata?.name
          || userSubAccount?.username
          || (isOwner ? "You" : "Member"),
        username: userSubAccount?.profiledata?.username || userSubAccount?.username || null,
        avatar_url: userSubAccount?.profiledata?.pfp || null,
        banner_url: userSubAccount?.profiledata?.banner || null,
        bio: userSubAccount?.profiledata?.bio || "",
        links: userSubAccount?.profiledata?.links || [],
      }, ownerUserId));
    }
    return out.sort((left, right) => statusRank(left.status) - statusRank(right.status)
      || roleRank(left.role) - roleRank(right.role)
      || left.name.localeCompare(right.name));
  }, [rawRoster, ownerUserId, currentUserId, userSubAccount, currentUserRole, isOwner]);

  const filtered = useMemo(() => {
    const value = lower(query);
    if (!value) return roster;
    return roster.filter((member) => `${member.name} ${member.handle || ""} ${member.role} ${member.status}`.toLowerCase().includes(value));
  }, [roster, query]);
  const selected = useMemo(
    () => selectedId == null ? null : roster.find((member) => member.id === selectedId) || null,
    [roster, selectedId],
  );
  const selectedIsSelf = !!selected && Number.isFinite(currentUserId) && selected.id === currentUserId;
  const selectedIsOwner = selected?.role === "owner";

  useEffect(() => {
    const action = selected?.status === "banned" ? "unban" : (selected?.status !== "active" ? "ban" : "mute");
    // The default target is "the other thing": a mod or a custom-role holder
    // defaults back to plain member, a plain member defaults to mod. Assigning
    // a member the role they already hold is refused by the service, so a
    // default that is a no-op would be an affordance that always fails.
    const defaultTarget = (selected?.role === "mod" || selected?.customRole) ? "member" : "mod";
    setModeration({ action, durationMinutes: 60, targetRole: defaultTarget, note: "" });
    setOwnerNote("");
  }, [selected?.id, selected?.role, selected?.customRole, selected?.status]);

  const report = useCallback((member) => {
    if (!member) return;
    emitIntent({
      type: "OPEN_REPORT_TARGET_SHEET",
      from: "CommandPanelMembersSection",
      payload: { target_type: "user", reported_user_id: member.id, contextLabel: member.name },
    });
  }, [emitIntent]);

  const invite = useCallback(() => {
    if (typeof onOpenInvite === "function") {
      onOpenInvite();
      return;
    }
    if (typeof document === "undefined") return;
    const target = Array.from(document.querySelectorAll('[data-command-id="comms:invite"]'))
      .find((element) => element.getAttribute("data-role") === "control-surface");
    target?.scrollIntoView?.({ behavior: "smooth", block: "center" });
    target?.querySelector?.("input:not([disabled]), button:not([disabled])")?.focus?.({ preventScroll: true });
  }, [onOpenInvite]);

  // Everything an owner may put a member INTO. Built-ins first, then this
  // Verse's own roles. A role that failed validation never reaches here,
  // because the route refuses the whole PUT rather than storing a subset.
  const assignableRoles = useMemo(() => ([
    { id: "member", label: "Member", kind: "built_in" },
    { id: "mod", label: "Mod", kind: "built_in" },
    ...roles.list.map((role) => ({ id: role.id, label: role.label || role.id, kind: "custom" })),
  ]), [roles.list]);

  const saveRoles = useCallback(async (nextList) => {
    if (!isOwner || rolesSaving) return false;
    setRolesSaving(true);
    setRolesRejected([]);
    setFeedback({ tone: "", message: "" });
    try {
      const response = await axios.put(
        `/verses/${encodeURIComponent(String(verseId))}/roles`,
        { roles: nextList },
      );
      const removed = Array.isArray(response?.data?.removedRoleIds) ? response.data.removedRoleIds : [];
      setRoles((current) => ({
        ...current,
        status: "ready",
        list: Array.isArray(response?.data?.roles) ? response.data.roles : current.list,
        error: "",
      }));
      // A deleted role is destructive TO PEOPLE, and the notice says what
      // actually happened to them: their grade collapses, their membership does
      // not. Silence here would be the panel reporting success for a change the
      // owner may not have understood.
      setFeedback({
        tone: "success",
        message: removed.length
          ? `Roles saved. ${removed.join(", ")} removed — anyone who held one keeps their membership but loses everything that role granted.`
          : "Roles saved.",
      });
      await loadRoster();
      return true;
    } catch (error) {
      const rejected = error?.response?.data?.rejectedRoles;
      if (Array.isArray(rejected) && rejected.length) setRolesRejected(rejected);
      setFeedback({
        tone: "error",
        message: error?.response?.data?.error || "Roles could not be saved.",
      });
      return false;
    } finally {
      setRolesSaving(false);
    }
  }, [isOwner, rolesSaving, verseId, loadRoster]);

  const applyModeration = useCallback(async () => {
    if (!selected?.subaccount_id || moderating) return;
    const action = moderation.action;
    const confirmation = MEMBER_CONFIRMATION[action];
    if (confirmation && !await confirmDestructive(confirmation, {
      displayName: selected.name,
      durationMinutes: action === "mute" ? Number(moderation.durationMinutes) || 60 : null,
      targetRole: action === "set_role" ? moderation.targetRole : null,
    })) return;
    const body = { action };
    if (moderation.note.trim()) body.note = moderation.note.trim().slice(0, 280);
    if (action === "mute") body.durationMinutes = Number(moderation.durationMinutes) || 60;
    if (action === "set_role") body.targetRole = moderation.targetRole;
    setModerating(true);
    setFeedback({ tone: "", message: "" });
    try {
      const response = await axios.post(
        `/verses/${encodeURIComponent(String(verseId))}/members/${encodeURIComponent(String(selected.subaccount_id))}/moderate`,
        body,
      );
      if (!response?.data?.ok) throw new Error(response?.data?.error || "Member action failed");
      await Promise.resolve(emitIntent({
        type: "REFRESH_VERSE_MEMBERS",
        from: "CommandPanelMembersSection",
        payload: { verseId, subaccount_id: selected.subaccount_id },
      }));
      await Promise.all([loadRoster(), loadAudit()]);
      setFeedback({ tone: "success", message: `${ACTION_LABELS[action] || action} applied to ${selected.name}. Roster refreshed.` });
    } catch (error) {
      setFeedback({ tone: "error", message: error?.response?.data?.error || error?.message || "Member action failed." });
    } finally {
      setModerating(false);
    }
  }, [selected, moderation, moderating, verseId, emitIntent, loadRoster, loadAudit]);

  const saveOwnerNote = useCallback(async () => {
    const note = ownerNote.trim();
    if (!isOwner || !selected?.subaccount_id || !note || noteSaving) return;
    setNoteSaving(true);
    setFeedback({ tone: "", message: "" });
    try {
      await axios.post(
        `/verses/${encodeURIComponent(String(verseId))}/members/${encodeURIComponent(String(selected.subaccount_id))}/notes`,
        { note },
      );
      setOwnerNote("");
      await loadAudit();
      setFeedback({ tone: "success", message: `Owner note saved for ${selected.name}.` });
    } catch (error) {
      setFeedback({ tone: "error", message: error?.response?.data?.error || "Owner note could not be saved." });
    } finally {
      setNoteSaving(false);
    }
  }, [ownerNote, isOwner, selected, noteSaving, verseId, loadAudit]);

  const availableActions = selected?.status === "banned"
    ? (isOwner ? ["unban"] : [])
    : selected?.status !== "active"
      ? (isOwner ? ["ban"] : [])
      : isOwner
        ? ["mute", "unmute", "kick", "ban", "set_role"]
        : ["mute", "unmute", "kick"];

  return (
    <div className="v-command-panel-members" data-role="command-panel-members" data-viewer-role={role || "member"}>
      <div className="v-command-panel-members-head">
        <input
          ref={searchRef}
          type="text"
          className="v-command-panel-members-search"
          data-role="command-panel-member-search"
          placeholder="Search people…"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          autoComplete="off"
          spellCheck={false}
          aria-label="Search people in this Verse"
        />
        <button type="button" className="v-command-panel-members-refresh v-command-panel-utility" onClick={() => { void loadRoster(); }} aria-label="Refresh members">
          <RotateCcw className="v-command-panel-phone-icon" size={18} aria-hidden="true" /><span className="v-command-panel-utility-label">Refresh</span>
        </button>
        {isOwner && (
          <button
            type="button"
            className="v-command-panel-members-refresh"
            data-role="command-panel-roles-toggle"
            aria-expanded={rolesOpen ? "true" : "false"}
            onClick={() => {
              setRolesRejected([]);
              setDraft(rolesOpen ? null : roles.list.map((role) => ({ ...role, capabilities: [...(role.capabilities || [])] })));
              setRolesOpen((open) => !open);
            }}
          >
            Roles
          </button>
        )}
        {isOwner && inviteAvailable && <button type="button" className="v-command-panel-members-invite" onClick={invite}>+ Invite</button>}
      </div>

      {isOwner && rolesOpen && (
        <section className="v-command-panel-member-inline-tools" data-role="command-panel-roles-editor">
          <div className="v-command-panel-insights-subhead">
            Custom roles ({(draft || []).length}/{roles.limit})
          </div>
          <div className="v-command-panel-members-note">
            A role is a named bundle of capabilities. A member you put into one gets
            exactly what the bundle names and nothing else — including losing anything
            a plain member has that the bundle leaves out. Owner-only powers are not
            offered here: they are enforced against the Verse&apos;s owner id, so a role
            could hold one and it would still be refused.
          </div>

          {roles.status === "loading" && (
            <div className="v-command-panel-members-state">Loading this Verse&apos;s roles…</div>
          )}
          {roles.status === "error" && (
            <div className="v-command-panel-members-state" data-value-state="unavailable">
              {roles.error}
              <button type="button" onClick={() => { void loadRoles(); }}>Retry</button>
            </div>
          )}

          {rolesRejected.length > 0 && (
            <div className="v-command-panel-members-feedback is-error" role="alert">
              <div>Nothing was saved. Fix these and try again:</div>
              <ul>
                {rolesRejected.map((rejection, index) => (
                  <li key={`${rejection.id || "role"}-${index}`}>
                    <strong>{rejection.id || "(no id)"}</strong> — {ROLE_REJECTION_COPY[rejection.reason] || rejection.reason}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {(draft || []).map((role, index) => (
            <article className="v-command-panel-role-draft" key={`role-${index}`} data-role="command-panel-role-draft">
              <div className="v-command-panel-role-draft-id">
                <input
                  type="text"
                  value={role.id || ""}
                  placeholder="role_id"
                  aria-label={`Role ${index + 1} id`}
                  disabled={rolesSaving}
                  onChange={(event) => setDraft((current) => current.map((entry, i) => (
                    i === index ? { ...entry, id: event.target.value } : entry
                  )))}
                />
                <input
                  type="text"
                  value={role.label || ""}
                  placeholder="Display name"
                  maxLength={40}
                  aria-label={`Role ${index + 1} label`}
                  disabled={rolesSaving}
                  onChange={(event) => setDraft((current) => current.map((entry, i) => (
                    i === index ? { ...entry, label: event.target.value } : entry
                  )))}
                />
                <button
                  type="button"
                  data-tone="danger"
                  disabled={rolesSaving}
                  // The one destructive call site in the panel that was NOT
                  // already inside an async function. `confirmDestructive` is
                  // asynchronous now, so this handler has to be too — a React
                  // onClick may return a promise, and nothing awaits it.
                  onClick={async () => {
                    const holders = Number(roles.list.find((entry) => entry.id === role.id)?.holderCount);
                    const named = role.label || role.id || "this role";
                    if (!await confirmDestructive(DESTRUCTIVE_ACTION.ROLE_DELETE, {
                      name: named,
                      holderCount: Number.isFinite(holders) ? holders : null,
                    })) return;
                    setDraft((current) => current.filter((_, i) => i !== index));
                  }}
                >
                  Remove
                </button>
              </div>
              <div className="v-command-panel-role-draft-caps">
                {roles.grantable.map((capability) => {
                  const held = (role.capabilities || []).includes(capability.key);
                  return (
                    <label key={capability.key} className="v-command-panel-role-cap">
                      <input
                        type="checkbox"
                        checked={held}
                        disabled={rolesSaving}
                        onChange={() => setDraft((current) => current.map((entry, i) => {
                          if (i !== index) return entry;
                          const caps = new Set(entry.capabilities || []);
                          if (caps.has(capability.key)) caps.delete(capability.key);
                          else caps.add(capability.key);
                          return { ...entry, capabilities: [...caps] };
                        }))}
                      />
                      <span>{capability.label}</span>
                      {capability.grantedByStanding && (
                        <span
                          className="v-command-panel-members-note"
                          title="Every active member of this Verse already has this. Leaving it out of the bundle does not take it away."
                        >
                          {" "}· every member has this
                        </span>
                      )}
                    </label>
                  );
                })}
              </div>
              {(role.capabilities || []).length === 0 && (
                <div className="v-command-panel-members-note" data-value-state="unavailable">
                  A role with no capabilities cannot be saved.
                </div>
              )}
            </article>
          ))}

          <div className="v-command-panel-role-draft-actions">
            <button
              type="button"
              disabled={rolesSaving || (draft || []).length >= roles.limit}
              onClick={() => setDraft((current) => [...(current || []), { id: "", label: "", capabilities: [] }])}
            >
              + Add role
            </button>
            <button
              type="button"
              data-tone="write"
              disabled={rolesSaving || draft == null}
              onClick={() => {
                void saveRoles((draft || []).map((role) => ({
                  id: String(role.id || "").trim().toLowerCase(),
                  label: String(role.label || "").trim(),
                  capabilities: [...(role.capabilities || [])],
                }))).then((saved) => { if (saved) setRolesOpen(false); });
              }}
            >
              {rolesSaving ? "Saving…" : "Save roles"}
            </button>
            <button
              type="button"
              disabled={rolesSaving}
              onClick={() => { setRolesOpen(false); setDraft(null); setRolesRejected([]); }}
            >
              Cancel
            </button>
          </div>

          {roles.status === "ready" && roles.list.length > 0 && (
            <div className="v-command-panel-members-note">
              {roles.list.map((role) => (
                <div key={`holders-${role.id}`}>
                  <strong>{role.label || role.id}</strong>:{" "}
                  {role.holderCount == null
                    ? "holder count unavailable"
                    : `${role.holderCount} member${role.holderCount === 1 ? "" : "s"}`}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {feedback.message && (
        <div className={`v-command-panel-members-feedback is-${feedback.tone}`} role="status">{feedback.message}</div>
      )}
      {softError && <div className="v-command-panel-members-note">Showing the last available directory; refresh failed just now.</div>}
      {status === "loading" && <div className="v-command-panel-members-state">Loading people…</div>}
      {status === "error" && (
        <div className="v-command-panel-members-state" data-value-state="unavailable">
          The member directory is unavailable.
          <button type="button" onClick={() => { void loadRoster(); }}>Retry</button>
        </div>
      )}

      {status !== "loading" && status !== "error" && (
        <>
          {/* NAMING PASS. Phase 4's guarantee — this account view is recipe-neutral
              and never falls back to a recipe overlay — used to be asserted by
              grepping this file for the user-facing caption "Recipe-neutral member
              account". That made a product guarantee depend on a sentence shown to
              people, so the caption could not be written for a person without
              appearing to drop the guarantee. The marker is now
              `data-account-neutrality`: machine-visible, not user-visible, and it
              cannot be reworded away by a later copy change. */}
          {selected && (
            <article
              className="v-command-panel-member-preview"
              data-role="command-panel-member-preview"
              data-account-neutrality="recipe-neutral"
              data-member-id={selected.id}
            >
              {selected.banner_url && <img className="v-command-panel-member-banner" src={selected.banner_url} alt="" />}
              <div className="v-command-panel-member-preview-top">
                {selected.avatar_url ? (
                  <img className="v-command-panel-member-avatar" src={selected.avatar_url} alt="" />
                ) : (
                  <span className="v-command-panel-member-avatar is-glyph" aria-hidden="true">{glyphFor(selected.name)}</span>
                )}
                <div className="v-command-panel-member-preview-id">
                  <div className="v-command-panel-member-preview-name">
                    {selected.name}{selectedIsSelf && <span className="v-command-panel-member-self"> · you</span>}
                  </div>
                  <div className="v-command-panel-member-preview-meta">
                    {selected.handle ? `@${selected.handle}` : `#${selected.id}`}
                    <span className={`v-command-panel-member-rolechip tag-${selected.role}`}>{selected.role}</span>
                    {selected.customRole && (
                      <span
                        className="v-command-panel-member-rolechip tag-custom"
                        title="A custom role defined by the owner of this Verse"
                      >
                        {roles.list.find((role) => role.id === selected.customRole)?.label || selected.customRole}
                      </span>
                    )}
                    {selected.status !== "active" && (
                      <span className={`v-command-panel-member-rolechip tag-${selected.status}`}>{selected.status}</span>
                    )}
                  </div>
                  {selected.joined && <div className="v-command-panel-member-preview-joined">Joined {selected.joined}</div>}
                </div>
                <button type="button" className="v-command-panel-member-preview-close" onClick={() => setSelectedId(null)} aria-label="Close member account">×</button>
              </div>
              {selected.bio && <div className="v-command-panel-member-preview-bio">{selected.bio}</div>}
              {selected.links.length > 0 && (
                <div className="v-command-panel-member-links">
                  {selected.links.map((link) => (
                    <a key={link.url} href={link.url} target="_blank" rel="noreferrer">{link.label}</a>
                  ))}
                </div>
              )}
              <div className="v-command-panel-members-note">
                What this person set up for themselves in this Verse.
                Messaging is deferred and is not exposed here.
              </div>

              {canModerate && availableActions.length > 0 && !selectedIsSelf && !selectedIsOwner && (
                <section className="v-command-panel-member-inline-tools" data-role="command-panel-member-inline-actions">
                  <div className="v-command-panel-insights-subhead">Member controls</div>
                  <select
                    value={moderation.action}
                    onChange={(event) => setModeration((current) => ({ ...current, action: event.target.value }))}
                    disabled={moderating}
                    aria-label="Member action"
                  >
                    {availableActions.map((action) => <option key={action} value={action}>{ACTION_LABELS[action]}</option>)}
                  </select>
                  {moderation.action === "mute" && (
                    <input
                      type="number"
                      min="1"
                      max={60 * 24 * 30}
                      value={moderation.durationMinutes}
                      onChange={(event) => setModeration((current) => ({ ...current, durationMinutes: event.target.value }))}
                      aria-label="Timeout duration in minutes"
                    />
                  )}
                  {moderation.action === "set_role" && (
                    <select
                      value={moderation.targetRole}
                      onChange={(event) => setModeration((current) => ({ ...current, targetRole: event.target.value }))}
                      aria-label="New member role"
                      data-role="command-panel-member-role-select"
                    >
                      {assignableRoles.map((role) => (
                        <option key={role.id} value={role.id}>
                          {role.kind === "custom" ? `${role.label} (custom)` : role.label}
                        </option>
                      ))}
                    </select>
                  )}
                  {moderation.action === "set_role" && roles.status === "error" && (
                    <div className="v-command-panel-members-note" data-value-state="unavailable">
                      This Verse&apos;s custom roles could not be read, so only the built-in roles are offered.
                    </div>
                  )}
                  <textarea
                    rows="2"
                    maxLength="280"
                    value={moderation.note}
                    onChange={(event) => setModeration((current) => ({ ...current, note: event.target.value }))}
                    placeholder="Action note (optional)"
                    aria-label="Member action note"
                  />
                  <button
                    type="button"
                    data-tone={["mute", "kick", "ban"].includes(moderation.action) ? "danger" : "write"}
                    disabled={moderating}
                    onClick={() => { void applyModeration(); }}
                  >
                    {moderating ? "Applying…" : "Apply action"}
                  </button>
                </section>
              )}

              {isOwner && selected.subaccount_id && (
                <section className="v-command-panel-member-owner-note" data-role="command-panel-member-owner-note">
                  <div className="v-command-panel-insights-subhead">Add owner note</div>
                  <textarea
                    rows="2"
                    maxLength="280"
                    value={ownerNote}
                    onChange={(event) => setOwnerNote(event.target.value)}
                    placeholder="A private note for you and your moderators"
                  />
                  <button
                    type="button"
                    data-tone="write"
                    disabled={noteSaving || !ownerNote.trim()}
                    onClick={() => { void saveOwnerNote(); }}
                  >
                    {noteSaving ? "Saving…" : "Save note"}
                  </button>
                </section>
              )}

              {isOwner && <MemberHistory state={audit} member={selected} onRetry={loadAudit} />}
              {!selectedIsSelf && (
                <button type="button" className="v-command-panel-member-btn ghost" onClick={() => report(selected)}>Report</button>
              )}
            </article>
          )}

          <div className="v-command-panel-members-count">
            {filtered.length} {filtered.length === 1 ? "person" : "people"}{query ? ` matching “${query}”` : ""}
          </div>
          {filtered.length === 0 && (
            <div className="v-command-panel-members-state">
              {query ? `No directory records match “${query}”.` : "No one to show yet."}
              {isOwner && inviteAvailable && !query && <button type="button" onClick={invite}>Invite someone</button>}
            </div>
          )}
          <div className="v-command-panel-members-list" role="list">
            {filtered.map((member) => (
              <button
                key={member.id}
                type="button"
                role="listitem"
                className={`v-command-panel-member-row ${selectedId === member.id ? "is-active" : ""}`}
                data-role="command-panel-member-row"
                data-member-id={member.id}
                data-member-role={member.role}
                onClick={() => setSelectedId((current) => current === member.id ? null : member.id)}
              >
                {member.avatar_url ? (
                  <img className="v-command-panel-member-avatar sm" src={member.avatar_url} alt="" />
                ) : (
                  <span className="v-command-panel-member-avatar sm is-glyph" aria-hidden="true">{glyphFor(member.name)}</span>
                )}
                <span className="v-command-panel-member-row-name">
                  {member.name}{Number.isFinite(currentUserId) && member.id === currentUserId && <span className="v-command-panel-member-self"> · you</span>}
                </span>
                {member.handle && <span className="v-command-panel-member-row-handle">@{member.handle}</span>}
                {member.status !== "active" && <span className={`v-command-panel-member-rolechip tag-${member.status}`}>{member.status}</span>}
                {member.role !== "member" && <span className={`v-command-panel-member-rolechip tag-${member.role}`}>{member.role}</span>}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
