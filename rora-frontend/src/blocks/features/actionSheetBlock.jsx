import { roomCreationAllowed } from "../../verses/roomCreationCapability.js";
// PHASE 11UX Phase 2 — Channel Hub action-sheet primitive.
//
// Reusable overlay host bound to the existing `overlayOverride` mechanism.
// Verse.jsx renders this block when `routeState.overlayOverride.type === "actionSheet"`.
// The props carry `{ sheet, payload }`. `sheet` selects a registered sheet
// implementation; `payload` is opaque seed data the sheet uses.
//
// Sheet contract:
//   { title, render({ ctx, payload, close, setBusy, setError, refresh }) }
//
// All sheets share chrome (head + body + foot), the close intent, and a
// permission-aware mount. Each implementation owns its form + mutation.
// The host emits CLOSE_OVERLAY on success or backdrop-tap. Future recipes
// (Aesthetic, Anime, etc.) can register their own sheets the same way.
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { X, Save, RotateCcw, Pipette } from "lucide-react";
import axios from "../../axios.jsx";
import { useVerse } from "../../verseContext.js";
import { VERSE_ROLE, resolveVerseActor } from "../../commands/verseAuthority.js";
import CommandPanelBlock from "./commandPanelBlock.jsx";
import ChannelAccessPage from "../../commands/pages/ChannelAccessPage.jsx";
import CommandChoice from "../../commands/pages/CommandChoice.jsx";
// Channel Hub Profile Overlay V1 — the `channelHubAccount` sheet variant is
// RETIRED. Channel Hub member profiles now render through the canonical
// recipe-owned overlay (`channel-hub/profile/`), which owns its own dialog
// semantics and responsive form. This primitive is untouched for its other
// sheets; only the account-card body left.
import {
  structuredConfigRoutesEnabled,
  submitOwnerConfigMutation,
  generateIdempotencyKey,
} from "../../verses/configCore/ownerConfigMutationAdapter.js";
import "../../verse.css";
import { DESTRUCTIVE_ACTION, confirmDestructive } from "../../commands/commandConfirmation.js";
import { REPORT_REASONS as MAIN_REPORT_REASONS } from "../../main/moderation/reportCatalog.js";

// ─── Sheet registry ────────────────────────────────────────────────────────
// Implementations live below. Each is a small functional component that
// receives `{ payload, ctx, close, refresh }` and returns sheet content.
// Adding a new sheet = register here + add the component.

// Channel Hub profile helpers moved to
// `./channelHubAccount/helpers.js`. The sheet imports them where needed.

function InviteSheet({ ctx, close }) {
  const [days, setDays] = useState(7);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [invite, setInvite] = useState(null);
  const [copied, setCopied] = useState(false);

  const onCreate = async () => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const res = await axios.post(`/verses/${ctx.verseId}/invites`, {
        expires_in_days: Math.max(1, Math.min(30, Number(days) || 7)),
      });
      setInvite(res.data || null);
      // PHASE 11UX Phase 4 — Creating an invite link satisfies the
      // copy-invite setup task. Server is authority; if no such task
      // exists the backend just returns 404 and we move on.
      ctx.completeSetupTask?.("copy-invite");
    } catch (e) {
      setError(e?.response?.data?.error || "Failed to create invite");
    } finally {
      setBusy(false);
    }
  };

  const onCopy = async () => {
    if (!invite?.invite_url) return;
    try {
      await navigator.clipboard.writeText(invite.invite_url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
      ctx.completeSetupTask?.("copy-invite");
    } catch {
      setError("Couldn't copy. Select the link and copy manually.");
    }
  };

  if (!ctx.isOwner) {
    return (
      <div className="v-sheet-body">
        <div className="v-sheet-row" data-role="sheet-locked">
          Only the verse owner can create invites.
        </div>
        <div className="v-sheet-foot">
          <button type="button" className="v-sheet-btn primary" onClick={close}>Got it</button>
        </div>
      </div>
    );
  }

  return (
    <div className="v-sheet-body">
      <div className="v-sheet-row">
        <label className="v-sheet-label">Expires in (days)</label>
        <input
          type="number"
          min="1"
          max="30"
          className="v-sheet-input"
          value={days}
          onChange={(e) => setDays(e.target.value)}
          disabled={busy}
        />
      </div>
      <div className="v-sheet-row v-sheet-hint">
        Verse-scoped invite. Anyone with this link can join.
      </div>
      {!invite && (
        <div className="v-sheet-foot">
          <button type="button" className="v-sheet-btn secondary" onClick={close} disabled={busy}>Cancel</button>
          <button
            type="button"
            className="v-sheet-btn primary"
            onClick={onCreate}
            disabled={busy}
            data-role="sheet-submit"
          >
            {busy ? "Creating…" : "Create invite"}
          </button>
        </div>
      )}
      {invite?.invite_url && (
        <>
          <div className="v-sheet-row">
            <label className="v-sheet-label">Share link</label>
            <input
              readOnly
              className="v-sheet-input"
              value={invite.invite_url}
              data-role="invite-url"
              onFocus={(e) => e.target.select()}
            />
          </div>
          <div className="v-sheet-foot">
            <button type="button" className="v-sheet-btn secondary" onClick={close}>Close</button>
            <button
              type="button"
              className="v-sheet-btn primary"
              onClick={onCopy}
              data-role="invite-copy"
            >
              {copied ? "Copied ✓" : "Copy link"}
            </button>
          </div>
        </>
      )}
      {error && <div className="v-sheet-error" data-role="sheet-error">{error}</div>}
    </div>
  );
}

function CreateChatroomSheet({ ctx, close, refresh }) {
  const fieldsId = useId();
  const [name, setName] = useState("");
  const [topic, setTopic] = useState("");
  const [isPrivate, setIsPrivate] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  if (!ctx.isOwner || !ctx.canCreateRooms) {
    return (
      <div className="v-sheet-body">
        <div className="v-sheet-row" data-role="sheet-locked">Room creation is not available.</div>
        <div className="v-sheet-foot">
          <button type="button" className="v-sheet-btn primary" onClick={close}>Got it</button>
        </div>
      </div>
    );
  }

  const onSubmit = async () => {
    if (!ctx.isOwner || !ctx.canCreateRooms) return;
    const trimmed = name.trim();
    if (!trimmed) { setError("Room name is required"); return; }
    setBusy(true);
    setError("");
    try {
      await axios.post(`/verses/${ctx.verseId}/rooms`, {
        name: trimmed.slice(0, 40),
        topic: topic.slice(0, 200),
        is_private: !!isPrivate,
      });
      await refresh();
      ctx.completeSetupTask?.("create-first-room");
      close();
    } catch (e) {
      setError(e?.response?.data?.error || "Failed to create room");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="v-sheet-body">
      <div className="v-sheet-row">
        <label className="v-sheet-label" htmlFor={`${fieldsId}-name`}>Name</label>
        <input id={`${fieldsId}-name`}
          autoFocus
          className="v-sheet-input"
          maxLength={40}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="general"
          disabled={busy}
          data-role="room-name"
        />
      </div>
      <div className="v-sheet-row">
        <label className="v-sheet-label" htmlFor={`${fieldsId}-topic`}>Topic</label>
        <input id={`${fieldsId}-topic`}
          className="v-sheet-input"
          maxLength={200}
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
          placeholder="What's this room for?"
          disabled={busy}
        />
      </div>
      <div className="v-sheet-row v-sheet-row--inline">
        <label className="v-sheet-checkbox">
          <input
            type="checkbox"
            checked={isPrivate}
            onChange={(e) => setIsPrivate(e.target.checked)}
            disabled={busy}
          />
          <span>Private (invite-only)</span>
        </label>
      </div>
      <div className="v-sheet-foot">
        <button type="button" className="v-sheet-btn secondary" onClick={close} disabled={busy} aria-label="Cancel"><X size={20} aria-hidden="true" /></button>
        <button
          type="button"
          className="v-sheet-btn primary"
          onClick={onSubmit}
          disabled={busy || !name.trim()}
          data-role="sheet-submit"
        >
          {busy ? "Creating…" : "Create room"}
        </button>
      </div>
      {error && <div className="v-sheet-error" data-role="sheet-error">{error}</div>}
    </div>
  );
}

function EditChatroomSheet({ payload, ctx, close, refresh }) {
  const fieldsId = useId();
  const room = payload?.room || null;
  const [name, setName] = useState(room?.name || "");
  const [topic, setTopic] = useState(room?.topic || "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  if (!ctx.isOwner) {
    return (
      <div className="v-sheet-body">
        <div className="v-sheet-row" data-role="sheet-locked">Only owners can edit rooms.</div>
        <div className="v-sheet-foot">
          <button type="button" className="v-sheet-btn primary" onClick={close}>Got it</button>
        </div>
      </div>
    );
  }

  if (!room?.id) {
    return (
      <div className="v-sheet-body">
        <div className="v-sheet-row" data-role="sheet-error">No room selected.</div>
        <div className="v-sheet-foot">
          <button type="button" className="v-sheet-btn primary" onClick={close}>Close</button>
        </div>
      </div>
    );
  }

  const onSave = async () => {
    setBusy(true);
    setError("");
    try {
      await axios.patch(`/verses/${ctx.verseId}/rooms/${room.id}`, {
        name: name.trim().slice(0, 40),
        topic: topic.slice(0, 200),
      });
      await refresh();
      close();
    } catch (e) {
      setError(e?.response?.data?.error || "Failed to update room");
    } finally {
      setBusy(false);
    }
  };

  const onArchive = async () => {
    // Phase 0 — one of the four `window.confirm` calls that existed before this
    // phase, now routed through the shared boundary with the rest of them. The
    // copy also stops understating the outcome: archiving is not reversible
    // from the panel.
    if (!await confirmDestructive(DESTRUCTIVE_ACTION.ROOM_ARCHIVE, { name: room?.name })) return;
    setBusy(true);
    setError("");
    try {
      await axios.delete(`/verses/${ctx.verseId}/rooms/${room.id}`);
      await refresh();
      close();
    } catch (e) {
      setError(e?.response?.data?.error || "Failed to archive room");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="v-sheet-body">
      <div className="v-sheet-row">
        <label className="v-sheet-label" htmlFor={`${fieldsId}-name`}>Name</label>
        <input id={`${fieldsId}-name`}
          className="v-sheet-input"
          maxLength={40}
          value={name}
          onChange={(e) => setName(e.target.value)}
          disabled={busy}
          data-role="room-name"
        />
      </div>
      <div className="v-sheet-row">
        <label className="v-sheet-label" htmlFor={`${fieldsId}-topic`}>Topic</label>
        <input id={`${fieldsId}-topic`}
          className="v-sheet-input"
          maxLength={200}
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
          disabled={busy}
        />
      </div>
      <div className="v-sheet-foot">
        <button
          type="button"
          className="v-sheet-btn danger"
          onClick={onArchive}
          disabled={busy}
          data-role="room-archive"
        >
          Archive
        </button>
        <span className="v-sheet-foot-spacer" />
        <button type="button" className="v-sheet-btn secondary" onClick={close} disabled={busy} aria-label="Cancel"><X size={20} aria-hidden="true" /></button>
        <button
          type="button"
          className="v-sheet-btn primary"
          aria-label={busy ? "Saving" : "Save"}
          onClick={onSave}
          disabled={busy || !name.trim()}
          data-role="sheet-submit"
        >
          <Save size={20} aria-hidden="true" />
        </button>
      </div>
      {error && <div className="v-sheet-error" data-role="sheet-error">{error}</div>}
    </div>
  );
}

const SLUG_RE = /^[a-z0-9][a-z0-9_-]*$/;
function slugify(input) {
  return String(input || "")
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
}

function CreateChannelSheet({ payload, ctx, close, refresh }) {
  const fieldsId = useId();
  const targetRoom = useMemo(() => {
    const roomSlug = String(payload?.chatroomSlug || "").toLowerCase();
    if (!roomSlug) return ctx.activeRoom;
    const match = (ctx.verseRooms || []).find(
      (r) => String(r?.name || "").toLowerCase() === roomSlug,
    );
    return match || ctx.activeRoom || null;
  }, [payload?.chatroomSlug, ctx.activeRoom, ctx.verseRooms]);

  const [name, setName] = useState(payload?.seed?.name || "");
  const [slug, setSlug] = useState(payload?.seed?.slug || "");
  const [slugTouched, setSlugTouched] = useState(false);
  const [topic, setTopic] = useState(payload?.seed?.topic || "");
  const [kind, setKind] = useState(payload?.seed?.kind || "text");
  const [writePolicy, setWritePolicy] = useState("members");
  const [readPolicy, setReadPolicy] = useState("members");
  const [postingMode, setPostingMode] = useState("free");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  if (!ctx.isOwner) {
    return (
      <div className="v-sheet-body">
        <div className="v-sheet-row" data-role="sheet-locked">Only owners can create channels.</div>
        <div className="v-sheet-foot">
          <button type="button" className="v-sheet-btn primary" onClick={close}>Got it</button>
        </div>
      </div>
    );
  }

  if (!targetRoom?.id) {
    return (
      <div className="v-sheet-body">
        <div className="v-sheet-row" data-role="sheet-error">
          Pick a room first — channels live inside rooms.
        </div>
        <div className="v-sheet-foot">
          <button type="button" className="v-sheet-btn primary" onClick={close}>Close</button>
        </div>
      </div>
    );
  }

  const effectiveSlug = slugTouched ? slug : slugify(name || slug);

  const onSubmit = async () => {
    const submitSlug = slugify(effectiveSlug);
    if (!submitSlug || !SLUG_RE.test(submitSlug)) {
      setError("Slug must be lowercase, start with a letter or digit, and use only a–z 0–9 _ -");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await axios.post(
        `/verses/${ctx.verseId}/rooms/${targetRoom.id}/channels`,
        {
          slug: submitSlug,
          name: name.trim() || submitSlug,
          kind,
          topic: topic.slice(0, 200) || null,
          write_policy: writePolicy,
          read_policy: readPolicy,
          posting_mode: postingMode,
        },
      );
      await refresh();
      ctx.completeSetupTask?.("create-first-channel");
      close();
    } catch (e) {
      const code = e?.response?.data?.code;
      if (code === "CHANNEL_SLUG_TAKEN") setError("A channel with that slug already exists.");
      else setError(e?.response?.data?.error || "Failed to create channel");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="v-sheet-body">
      <div className="v-sheet-row v-sheet-hint">
        In room: <strong>#{targetRoom.name}</strong>
      </div>
      <div className="v-sheet-row">
        <label className="v-sheet-label" htmlFor={`${fieldsId}-name`}>Name</label>
        <input id={`${fieldsId}-name`}
          autoFocus
          className="v-sheet-input"
          maxLength={40}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="general"
          disabled={busy}
          data-role="channel-name"
        />
      </div>
      <div className="v-sheet-row">
        <label className="v-sheet-label" htmlFor={`${fieldsId}-slug`}>Slug</label>
        <input id={`${fieldsId}-slug`}
          className="v-sheet-input"
          maxLength={40}
          value={effectiveSlug}
          onChange={(e) => { setSlugTouched(true); setSlug(e.target.value); }}
          placeholder="general"
          disabled={busy}
          data-role="channel-slug"
        />
      </div>
      <div className="v-sheet-row">
        <label className="v-sheet-label" htmlFor={`${fieldsId}-topic`}>Topic</label>
        <input id={`${fieldsId}-topic`}
          className="v-sheet-input"
          maxLength={200}
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
          disabled={busy}
        />
      </div>
      <div className="v-sheet-row v-sheet-row--inline">
        <label className="v-sheet-label" htmlFor={`${fieldsId}-kind`}>Kind</label>
        <select id={`${fieldsId}-kind`}
          className="v-sheet-input"
          value={kind}
          onChange={(e) => setKind(e.target.value)}
          disabled={busy}
        >
          <option value="text">text</option>
          <option value="announcements">announcements</option>
          <option value="rules">rules</option>
          <option value="media">media</option>
        </select>
      </div>
      <div className="v-sheet-row v-sheet-row--inline">
        <label className="v-sheet-label" htmlFor={`${fieldsId}-who-can-post`}>Who can post</label>
        <select id={`${fieldsId}-who-can-post`}
          className="v-sheet-input"
          value={writePolicy}
          onChange={(e) => setWritePolicy(e.target.value)}
          disabled={busy}
        >
          <option value="members">members</option>
          <option value="mod">mods only</option>
          <option value="owner">owner only</option>
        </select>
      </div>
      <div className="v-sheet-row v-sheet-row--inline">
        <label className="v-sheet-label" htmlFor={`${fieldsId}-who-can-read`}>Who can read</label>
        <select id={`${fieldsId}-who-can-read`}
          className="v-sheet-input"
          value={readPolicy}
          onChange={(e) => setReadPolicy(e.target.value)}
          disabled={busy}
        >
          <option value="members">members</option>
          <option value="mod">mods only</option>
          <option value="owner">owner only</option>
        </select>
      </div>
      <div className="v-sheet-row v-sheet-row--inline">
        <label className="v-sheet-label" htmlFor={`${fieldsId}-posting-mode`}>Posting mode</label>
        <select id={`${fieldsId}-posting-mode`}
          className="v-sheet-input"
          value={postingMode}
          onChange={(e) => setPostingMode(e.target.value)}
          disabled={busy}
        >
          <option value="free">free</option>
          <option value="slow">slow</option>
          <option value="announcements">announcements</option>
        </select>
      </div>
      <div className="v-sheet-foot">
        <button type="button" className="v-sheet-btn secondary" onClick={close} disabled={busy} aria-label="Cancel"><X size={20} aria-hidden="true" /></button>
        <button
          type="button"
          className="v-sheet-btn primary"
          onClick={onSubmit}
          disabled={busy || !(name.trim() || effectiveSlug)}
          data-role="sheet-submit"
        >
          {busy ? "Creating…" : "Create channel"}
        </button>
      </div>
      {error && <div className="v-sheet-error" data-role="sheet-error">{error}</div>}
    </div>
  );
}

function EditChannelSheet({ payload, ctx, close, refresh }) {
  const fieldsId = useId();
  const channel = payload?.channel || null;
  const [name, setName] = useState(channel?.name || "");
  const [topic, setTopic] = useState(channel?.topic || "");
  const [writePolicy, setWritePolicy] = useState(
    channel?.write_policy || channel?.writePolicy || "members",
  );
  const [readPolicy, setReadPolicy] = useState(
    channel?.read_policy || channel?.readPolicy || "members",
  );
  const [postingMode, setPostingMode] = useState(
    channel?.posting_mode || channel?.postingMode || "free",
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  if (!ctx.isOwner) {
    return (
      <div className="v-sheet-body">
        <div className="v-sheet-row" data-role="sheet-locked">Only owners can edit channels.</div>
        <div className="v-sheet-foot">
          <button type="button" className="v-sheet-btn primary" onClick={close}>Got it</button>
        </div>
      </div>
    );
  }

  if (!channel?.id) {
    return (
      <div className="v-sheet-body">
        <div className="v-sheet-row" data-role="sheet-error">No channel selected.</div>
        <div className="v-sheet-foot">
          <button type="button" className="v-sheet-btn primary" onClick={close}>Close</button>
        </div>
      </div>
    );
  }

  const onSave = async () => {
    setBusy(true);
    setError("");
    try {
      await axios.patch(`/verses/${ctx.verseId}/channels/${channel.id}`, {
        name: name.trim() || channel.name,
        topic: topic.slice(0, 200) || null,
        write_policy: writePolicy,
        read_policy: readPolicy,
        posting_mode: postingMode,
      });
      await refresh();
      close();
    } catch (e) {
      setError(e?.response?.data?.error || "Failed to update channel");
    } finally {
      setBusy(false);
    }
  };

  const onArchive = async () => {
    if (!await confirmDestructive(DESTRUCTIVE_ACTION.CHANNEL_ARCHIVE, { name: channel?.name || channel?.slug })) return;
    setBusy(true);
    setError("");
    try {
      await axios.delete(`/verses/${ctx.verseId}/channels/${channel.id}`);
      await refresh();
      close();
    } catch (e) {
      setError(e?.response?.data?.error || "Failed to archive channel");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="v-sheet-body">
      <div className="v-sheet-row v-sheet-hint">Editing <strong>#{channel.slug}</strong></div>
      <div className="v-sheet-row">
        <label className="v-sheet-label" htmlFor={`${fieldsId}-name`}>Name</label>
        <input id={`${fieldsId}-name`}
          className="v-sheet-input"
          maxLength={40}
          value={name}
          onChange={(e) => setName(e.target.value)}
          disabled={busy}
          data-role="channel-name"
        />
      </div>
      <div className="v-sheet-row">
        <label className="v-sheet-label" htmlFor={`${fieldsId}-topic`}>Topic</label>
        <input id={`${fieldsId}-topic`}
          className="v-sheet-input"
          maxLength={200}
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
          disabled={busy}
        />
      </div>
      <div className="v-sheet-row v-sheet-row--inline">
        <label className="v-sheet-label" htmlFor={`${fieldsId}-who-can-post`}>Who can post</label>
        <select id={`${fieldsId}-who-can-post`}
          className="v-sheet-input"
          value={writePolicy}
          onChange={(e) => setWritePolicy(e.target.value)}
          disabled={busy}
        >
          <option value="members">members</option>
          <option value="mod">mods only</option>
          <option value="owner">owner only</option>
        </select>
      </div>
      <div className="v-sheet-row v-sheet-row--inline">
        <label className="v-sheet-label" htmlFor={`${fieldsId}-who-can-read`}>Who can read</label>
        <select id={`${fieldsId}-who-can-read`}
          className="v-sheet-input"
          value={readPolicy}
          onChange={(e) => setReadPolicy(e.target.value)}
          disabled={busy}
        >
          <option value="members">members</option>
          <option value="mod">mods only</option>
          <option value="owner">owner only</option>
        </select>
      </div>
      <div className="v-sheet-row v-sheet-row--inline">
        <label className="v-sheet-label" htmlFor={`${fieldsId}-posting-mode`}>Posting mode</label>
        <select id={`${fieldsId}-posting-mode`}
          className="v-sheet-input"
          value={postingMode}
          onChange={(e) => setPostingMode(e.target.value)}
          disabled={busy}
        >
          <option value="free">free</option>
          <option value="slow">slow</option>
          <option value="announcements">announcements</option>
        </select>
      </div>
      <div className="v-sheet-foot">
        <button
          type="button"
          className="v-sheet-btn danger"
          onClick={onArchive}
          disabled={busy}
          data-role="channel-archive"
        >
          Archive channel
        </button>
        <button type="button" className="v-sheet-btn secondary" onClick={close} disabled={busy} aria-label="Cancel"><X size={20} aria-hidden="true" /></button>
        <button
          type="button"
          className="v-sheet-btn primary"
          aria-label={busy ? "Saving" : "Save"}
          onClick={onSave}
          disabled={busy}
          data-role="sheet-submit"
        >
          <Save size={20} aria-hidden="true" />
        </button>
      </div>
      {error && <div className="v-sheet-error" data-role="sheet-error">{error}</div>}
    </div>
  );
}

function AcceptSuggestedSheet({ payload, ctx, close, refresh }) {
  const suggested = payload?.suggested || {};
  const targetRoom = useMemo(() => {
    const roomSlug = String(payload?.chatroomSlug || "").toLowerCase();
    if (!roomSlug) return ctx.activeRoom;
    const match = (ctx.verseRooms || []).find(
      (r) => String(r?.name || "").toLowerCase() === roomSlug,
    );
    return match || ctx.activeRoom || null;
  }, [payload?.chatroomSlug, ctx.activeRoom, ctx.verseRooms]);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  if (!ctx.isOwner) {
    return (
      <div className="v-sheet-body">
        <div className="v-sheet-row" data-role="sheet-locked">Only owners can create channels.</div>
        <div className="v-sheet-foot">
          <button type="button" className="v-sheet-btn primary" onClick={close}>Got it</button>
        </div>
      </div>
    );
  }

  if (!targetRoom?.id || !suggested?.slug) {
    return (
      <div className="v-sheet-body">
        <div className="v-sheet-row" data-role="sheet-error">No suggestion to accept.</div>
        <div className="v-sheet-foot">
          <button type="button" className="v-sheet-btn primary" onClick={close}>Close</button>
        </div>
      </div>
    );
  }

  const onAccept = async () => {
    setBusy(true);
    setError("");
    try {
      await axios.post(
        `/verses/${ctx.verseId}/rooms/${targetRoom.id}/channels/accept-suggested`,
        {
          slug: String(suggested.slug || "").trim().toLowerCase(),
          name: suggested.name || suggested.slug,
          kind: suggested.kind || "text",
          reason: suggested.reason || null,
        },
      );
      await refresh();
      close();
    } catch (e) {
      const code = e?.response?.data?.code;
      if (code === "CHANNEL_SLUG_TAKEN") setError("Channel already exists in this room.");
      else setError(e?.response?.data?.error || "Failed to accept suggestion");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="v-sheet-body">
      <div className="v-sheet-row">
        Create <strong>#{suggested.name || suggested.slug}</strong> in <strong>#{targetRoom.name}</strong>?
      </div>
      {suggested.reason && (
        <div className="v-sheet-row v-sheet-hint">{suggested.reason}</div>
      )}
      <div className="v-sheet-foot">
        <button type="button" className="v-sheet-btn secondary" onClick={close} disabled={busy}>Cancel</button>
        <button
          type="button"
          className="v-sheet-btn primary"
          onClick={onAccept}
          disabled={busy}
          data-role="sheet-submit"
        >
          {busy ? "Creating…" : "Create channel"}
        </button>
      </div>
      {error && <div className="v-sheet-error" data-role="sheet-error">{error}</div>}
    </div>
  );
}

// PHASE 11UX Phase 3 — Real access-request sheet. Posts to
// /verses/:id/channels/:channelId/accessRequests so the owner sees a row
// in their pending queue. Falls back to a copy-paste hint when the
// channel id isn't available in the payload (rare — the restricted
// composer / empty state both forward it).
function RequestAccessSheet({ payload, ctx, close }) {
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const channelId = Number(payload?.channelId || payload?.channel_id || 0) || null;
  // Owner, 28 Oct: the member chooses which channel the request is for.
  const channels = (Array.isArray(ctx?.verseRooms) ? ctx.verseRooms : []).flatMap((room) => (Array.isArray(room?.channels) ? room.channels : [])
    .filter((channel) => Number(channel?.id) > 0)
    .map((channel) => ({
      value: Number(channel.id),
      label: `#${channel.name || channel.slug || channel.id}${room?.name ? ` · ${room.name}` : ""}`,
      name: channel.name || channel.slug || null,
    })));
  const [picked, setPicked] = useState(channelId);
  const targetId = Number(picked || channelId || 0) || null;
  const pickedChannel = channels.find((channel) => channel.value === targetId) || null;
  const channelLabel = pickedChannel?.name ? `#${pickedChannel.name}` : payload?.channelName || payload?.channelSlug || "this channel";

  if (!channelId && channels.length === 0) {
    return (
      <div className="v-sheet-body">
        <div className="v-sheet-row">
          We need a channel to send the request to. Try clicking the
          restricted composer's primary action again from the channel.
        </div>
        <div className="v-sheet-foot">
          <button type="button" className="v-sheet-btn primary" onClick={close}>Got it</button>
        </div>
      </div>
    );
  }

  const onSubmit = async () => {
    if (busy || !targetId) return;
    setBusy(true);
    setError("");
    try {
      await axios.post(`/verses/${ctx.verseId}/channels/${targetId}/accessRequests`, {
        note: note.slice(0, 240),
      });
      setDone(true);
    } catch (e) {
      const code = e?.response?.data?.code;
      if (code === "REQUEST_PENDING") setDone(true);
      else setError(e?.response?.data?.error || "Failed to send request");
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    return (
      <div className="v-sheet-body">
        <div className="v-sheet-row" data-role="request-sent-copy">
          Request sent. The owner can approve or decline it.
          You can post here after access is approved.
        </div>
        <div className="v-sheet-foot">
          <button type="button" className="v-sheet-btn primary" onClick={close}>Done</button>
        </div>
      </div>
    );
  }

  return (
    <div className="v-sheet-body" data-role="request-access-sheet">
      <p className="v-sheet-row v-sheet-intro">Ask the owner for access to a channel. They can approve or decline it.</p>
      {channels.length > 1 && (
        <div className="v-sheet-row">
          <span className="v-sheet-label">Channel</span>
          <CommandChoice label="Channel" value={targetId ?? ""} disabled={busy} data-role="request-channel"
            options={channels.map(({ value, label }) => ({ value, label }))} onChange={(value) => setPicked(Number(value) || null)} />
        </div>
      )}
      <label className="v-sheet-row">
        <span className="v-sheet-label">Note for the owner (optional)</span>
        <textarea
          className="v-sheet-input"
          maxLength={240}
          rows={3}
          value={note}
          placeholder={`Why you want access to ${channelLabel}…`}
          onChange={(e) => setNote(e.target.value)}
          disabled={busy}
        />
      </label>
      {error && <div className="v-sheet-row" data-role="sheet-error" role="alert">{error}</div>}
      <div className="v-sheet-foot">
        <button type="button" className="v-sheet-btn secondary" onClick={close} disabled={busy}>Cancel</button>
        <button
          type="button"
          className="v-sheet-btn primary"
          onClick={onSubmit}
          disabled={busy || !targetId}
          data-role="sheet-submit"
        >
          {busy ? "Sending…" : "Send request"}
        </button>
      </div>
    </div>
  );
}

// PHASE 11UX Phase 4 — Owner-side access request queue. Channel Hub
// Q6: owner decisions now admit a member through the server's channel grant.
function AccessRequestsSheet({ ctx }) {
  return <ChannelAccessPage key={ctx.verseId} ctx={ctx} />;
}

function PinnedPanelSheet({ payload, ctx, close }) {
  const { recipeState, emitIntent, routeState } = useVerse();
  const channelId = Number(payload?.channelId || routeState?.activeChannelId || 0) || null;
  const pins = useMemo(() => {
    const all = Array.isArray(recipeState?.pins) ? recipeState.pins : [];
    if (!channelId) return [];
    return all.filter((p) => Number(p.channel_id) === Number(channelId));
  }, [recipeState?.pins, channelId]);

  const onUnpin = (pin) => {
    emitIntent({ type: "UNPIN_MESSAGE", from: "PinnedPanelSheet", payload: { pinId: pin.id } });
  };

  return (
    <div className="v-sheet-body">
      {pins.length === 0 && (
        <div className="v-sheet-row">Nothing pinned in this channel yet.</div>
      )}
      {pins.length > 0 && (
        <div className="v-sheet-row v-sheet-pins-list" data-role="pinned-panel-list">
          {pins.map((pin) => (
            <div key={pin.id} className="v-sheet-pin-item" data-role="pinned-panel-item" data-pin-kind={pin.kind}>
              <div className="v-sheet-pin-kind">{(pin.kind || "message").toUpperCase()}</div>
              {pin.title && <div className="v-sheet-pin-title">{pin.title}</div>}
              {pin.body && <div className="v-sheet-pin-body">{pin.body}</div>}
              {!pin.title && !pin.body && pin.message_id && (
                <div className="v-sheet-pin-body">Message #{pin.message_id}</div>
              )}
              {ctx.isOwner && (
                <button
                  type="button"
                  className="v-sheet-btn secondary v-sheet-pin-unpin"
                  data-role="pinned-panel-unpin"
                  onClick={() => onUnpin(pin)}
                >
                  Unpin
                </button>
              )}
            </div>
          ))}
        </div>
      )}
      <div className="v-sheet-foot">
        <button type="button" className="v-sheet-btn primary" onClick={close}>Close</button>
      </div>
    </div>
  );
}

// PHASE 11UX Phase 3 — Design customization sheet. Reads the recipe's
// allowedDesignControls + current designProfile from the manifest and
// lets the owner pick palette/surface/density/typography/rail/channel
// row/member rail/navigation skin presets. The submit path patches the
// verse's builder_config.designProfile through the existing verse-update
// endpoint when present; otherwise the sheet surfaces a "preview-only"
// message so the contract is honest.
function DesignCustomizeSheet({ ctx, close, payload }) {
  const { verseManifest, refetchVerse } = useVerse();
  const recipe = verseManifest?.recipe || null;
  // A recipe may narrow this generic editor to the coordinates it paints.
  // This affects presentation only; the server still validates every write.
  const declared = (recipe && recipe.allowedDesignControls) || null;
  const controls = payload?.designControls;
  const allow = declared && Array.isArray(controls)
    ? Object.fromEntries(Object.entries(declared).filter(([key]) => controls.includes(key))) : declared;
  const accentOnly = Boolean(allow?.accent) && Object.keys(allow).length === 1;
  const current = useMemo(() => (recipe && recipe.designProfile) || {}, [recipe]);
  // PHASE 11UX Phase 4 — Presets come from the manifest runtime slot
  // (compiler.cjs emits `runtime.designPresets`). Fallback list keeps
  // the sheet usable against older manifests.
  const presets = useMemo(() => {
    const fromManifest = verseManifest?.runtime?.designPresets;
    if (Array.isArray(fromManifest) && fromManifest.length) return fromManifest;
    return [
      "rora_default", "midnight_lounge", "neon_terminal", "soft_private_club",
      "creator_stage", "study_focus", "cozy_friend_group", "minimal_mono",
    ];
  }, [verseManifest?.runtime?.designPresets]);

  const initialProfile = useMemo(() => ({ ...current }), [current]);
  const [profile, setProfile] = useState(initialProfile);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const [preset, setPreset] = useState("");
  const [customAccent, setCustomAccent] = useState(false);
  useEffect(() => { setDone(false); }, [profile, preset]);
  // Variant Layer Gate J (§15) — one stable client idempotency UUID per SAVE
  // action, reused on retry (cleared on success so the next distinct edit mints a
  // fresh one). D-011: a retry of the same action never mints a second revision.
  const idempotencyRef = useRef(null);
  const accentSwatches = [
    { key: "amber", label: "Amber", value: "#f1b842" },
    { key: "blue", label: "Blue", value: "#5aa9ff" },
    { key: "rose", label: "Rose", value: "#d96a8a" },
    { key: "white", label: "White", value: "#ffffff" },
  ];

  if (!ctx.isOwner) {
    return (
      <div className="v-sheet-body">
        <div className="v-sheet-row" data-role="sheet-locked">
          Only the verse owner can customize the design.
        </div>
        <div className="v-sheet-foot">
          <button type="button" className="v-sheet-btn primary" onClick={close}>Got it</button>
        </div>
      </div>
    );
  }
  if (!allow) {
    return (
      <div className="v-sheet-body">
        <div className="v-sheet-row">This recipe has no design controls.</div>
        <div className="v-sheet-foot">
          <button type="button" className="v-sheet-btn primary" onClick={close}>Close</button>
        </div>
      </div>
    );
  }

  const renderSelect = (key, options, label) => (
    <div className="v-sheet-row" key={key}>
      <label className="v-sheet-label" htmlFor={`legacy-design-${key}`}>{label}</label>
      <select
        id={`legacy-design-${key}`}
        className="v-sheet-input"
        value={profile[key] || ""}
        onChange={(e) => setProfile((p) => ({ ...p, [key]: e.target.value || undefined }))}
        disabled={busy}
        data-role={`design-${key}`}
      >
        <option value="">(default)</option>
        {options.map((opt) => (
          <option key={opt} value={opt}>{opt}</option>
        ))}
      </select>
    </div>
  );

  const onSubmit = async () => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const submitProfile = preset ? { preset, ...profile } : { ...profile };
      if (structuredConfigRoutesEnabled()) {
        // Variant Layer Gate J (§15) — send the design change as a structured
        // owner operation to the SAFE Config Core route (server derives all
        // authority). Reuse a ref-stable idempotency UUID so a retry after a
        // transient failure never mints a second revision.
        if (!idempotencyRef.current) idempotencyRef.current = generateIdempotencyKey();
        await submitOwnerConfigMutation({
          verseId: ctx.verseId,
          operations: [{ key: "designProfile", value: submitProfile }],
          idempotencyKey: idempotencyRef.current,
        });
      } else {
        // Legacy /admin/config edge (still authoritative until Gate O flips
        // VITE_VARIANT_CONFIG_CORE_ROUTES). If it 404s/501s, we surface a
        // preview-only message (tokens still preview live after refetch).
        await axios.patch(`/verses/${ctx.verseId}/admin/config`, {
          builder_config: { designProfile: submitProfile },
        });
      }
      idempotencyRef.current = null; // success -> next distinct edit gets a fresh UUID
      if (typeof refetchVerse === "function") {
        await refetchVerse().catch(() => {});
      }
      ctx.completeSetupTask?.("customize-design");
      setDone(true);
    } catch (e) {
      // Keep idempotencyRef so a manual retry of THIS save reuses the same UUID.
      const code = e?.status || e?.response?.status;
      if (code === 501 || code === 404) {
        setError("Design changes could not be saved. Your choices are still here.");
      } else {
        setError(e?.message || e?.response?.data?.error || "Couldn't save design.");
      }
    } finally {
      setBusy(false);
    }
  };

  const onReset = () => {
    if (accentOnly) {
      setProfile((previous) => ({ ...previous, accent: undefined }));
      setPreset("");
      return;
    }
    setProfile({});
    setPreset("");
    ctx.emitIntent?.({ type: "RESET_DESIGN_TO_DEFAULT", from: "DesignCustomizeSheet" });
    close();
  };

  return (
    <div className="v-sheet-body">
      <section className="v-design-section" data-section="theme">
        <div className="v-design-section-title">Theme</div>
        {!accentOnly && <div className="v-sheet-row">
          <label className="v-sheet-label">Apply preset</label>
          <select
            className="v-sheet-input"
            value={preset}
            onChange={(e) => setPreset(e.target.value)}
            disabled={busy}
            data-role="design-preset"
          >
            <option value="">(custom - no preset)</option>
            {presets.map((key) => (
              <option key={key} value={key}>{key}</option>
            ))}
          </select>
        </div>}
        {Array.isArray(allow.palette)     && renderSelect("palette",     allow.palette,     "Palette")}
        {Array.isArray(allow.surface)     && renderSelect("surface",     allow.surface,     "Surface")}
        {allow.accent && allow.accent.type === "hex" && (
          <div className="v-sheet-row">
            <label className="v-sheet-label" htmlFor="legacy-design-accent">Accent override</label>
            <div className="v-design-swatches" role="group" aria-label="Accent override">
              {accentSwatches.map((swatch) => (
                <button
                  key={swatch.key}
                  type="button"
                  className="v-design-swatch"
                  data-swatch={swatch.key}
                  data-selected={profile.accent === swatch.value && !customAccent ? "true" : "false"}
                  onClick={() => {
                    setCustomAccent(false);
                    setProfile((p) => ({ ...p, accent: swatch.value }));
                  }}
                  disabled={busy}
                  title={swatch.label}
                  aria-label={swatch.label}
                />
              ))}
              <button
                type="button"
                className="v-sheet-btn secondary v-design-custom-accent"
                aria-label={payload?.iconUtilities ? "Custom accent" : undefined}
                onClick={() => setCustomAccent((value) => !value)}
                disabled={busy}
              >
                {payload?.iconUtilities ? <Pipette size={18} aria-hidden="true" /> : "Custom"}
              </button>
            </div>
            {customAccent ? (
              <input
                id="legacy-design-accent"
                type="text"
                className="v-sheet-input"
                value={profile.accent || ""}
                maxLength={7}
                onChange={(e) => setProfile((p) => ({ ...p, accent: e.target.value || undefined }))}
                placeholder="#RRGGBB"
                disabled={busy}
                data-role="design-accent"
              />
            ) : null}
          </div>
        )}
      </section>

      {!accentOnly && <section className="v-design-section" data-section="layout">
        <div className="v-design-section-title">Layout</div>
        {Array.isArray(allow.density)     && renderSelect("density",     allow.density,     "Density")}
        {Array.isArray(allow.railStyle)   && renderSelect("railStyle",   allow.railStyle,   "Rail style")}
        {Array.isArray(allow.channelRowStyle) && renderSelect("channelRowStyle", allow.channelRowStyle, "Channel row")}
        {Array.isArray(allow.memberRailStyle) && renderSelect("memberRailStyle", allow.memberRailStyle, "Member rail")}
        {Array.isArray(allow.navigationSkin)  && renderSelect("navigationSkin",  allow.navigationSkin,  "Navigation")}
      </section>}

      {!accentOnly && <section className="v-design-section" data-section="identity">
        <div className="v-design-section-title">Identity</div>
        {Array.isArray(allow.typography)  && renderSelect("typography",  allow.typography,  "Typography")}
      {/*
        Channel Hub account style swap. Only renders when the recipe
        allows the control AND the active variant exposes more than one
        style — `Creator/Fan Hub` for example locks to `creator_card`.
      */}
      {Array.isArray(allow.accountStyle)
        && Array.isArray(verseManifest?.runtime?.channelHubAccount?.allowedAccountStyles)
        && verseManifest.runtime.channelHubAccount.allowedAccountStyles.length > 1
        && renderSelect(
            "accountStyle",
            verseManifest.runtime.channelHubAccount.allowedAccountStyles,
            "Member card style",
          )}
      </section>}
      {error && <div className="v-sheet-row" data-role="sheet-error">{error}</div>}
      {done && <div className="v-sheet-row" data-role="sheet-success">Design updated.</div>}
      <div className="v-sheet-foot">
        <button
          type="button"
          className="v-sheet-btn secondary"
          onClick={onReset}
          disabled={busy}
          data-role="design-reset"
          aria-label={accentOnly ? "Reset accent" : undefined}
          title="Reset to the variant's design defaults"
        >
          {accentOnly ? <RotateCcw size={18} aria-hidden="true" /> : "Reset"}
        </button>
        <button type="button" className="v-sheet-btn secondary" aria-label={accentOnly ? "Cancel" : undefined} onClick={close} disabled={busy}>{accentOnly ? <X size={18} aria-hidden="true" /> : "Cancel"}</button>
        <button
          type="button"
          className="v-sheet-btn primary"
          onClick={onSubmit}
          disabled={busy}
          data-role="sheet-submit"
        >
          {busy ? "Saving…" : "Apply"}
        </button>
      </div>
    </div>
  );
}

// parking2 §3.1 — Generic deferred-feature status sheet. Honest: never
// pretends a feature works; never silently closes. The feature key is
// looked up in DEFERRED_FEATURES so each surface gets a real label +
// description; unknown keys still render with the raw key so a new
// recipe can ship a deferred command without editing this map.
const DEFERRED_FEATURES = Object.freeze({
  channel_stats: {
    label:       "Channel activity",
    status:      "deferred",
    description: "Channel-level activity metrics are not wired in this build.",
  },
  verse_stats: {
    label:       "Verse activity overview",
    status:      "deferred",
    description: "Verse-wide activity counts are not wired in this build.",
  },
  moderation_queue: {
    label:       "Moderation queue",
    status:      "deferred",
    description: "Moderation reporting and queue review are not wired in this build.",
  },
  restricted_channels: {
    label:       "Restricted channels review",
    status:      "deferred",
    description: "Channel restriction audit is not wired in this build.",
  },
  support_status: {
    label:       "Support status",
    status:      "deferred",
    description: "Support status surface is not wired in this build.",
  },
  recipe_diagnostics: {
    label:       "Recipe diagnostics",
    status:      "deferred",
    description: "Recipe diagnostics surface is not wired in this build.",
  },
});

function DeferredFeatureSheet({ payload, ctx, close }) {
  const { verseManifest } = useVerse();
  const featureKey   = String(payload?.feature || "").trim() || "unknown";
  const meta         = DEFERRED_FEATURES[featureKey] || null;
  const label        = meta?.label || featureKey.replace(/_/g, " ");
  const status       = String(payload?.status || meta?.status || "deferred").toLowerCase();
  const description  = payload?.description || meta?.description
    || "This surface is acknowledged but not yet wired up.";
  const sourceCommand = payload?.sourceCommandId || payload?.commandId || null;
  const recipeKey    = verseManifest?.recipe?.key || null;
  const archetype    = verseManifest?.archetype || null;
  const role         = ctx?.currentUserRole || null;
  const extraPayload = useMemo(() => {
    if (!payload || typeof payload !== "object") return null;
    const omit = new Set(["feature", "status", "description", "sourceCommandId", "commandId"]);
    const keys = Object.keys(payload).filter((k) => !omit.has(k) && payload[k] != null);
    if (!keys.length) return null;
    return keys.map((k) => ({ key: k, value: String(payload[k]) }));
  }, [payload]);

  return (
    <div className="v-sheet-body" data-feature-key={featureKey} data-feature-status={status}>
      <div className="v-sheet-row" data-role="deferred-feature-summary">
        <div className="v-sheet-pin-kind" data-role="deferred-feature-label">{label}</div>
        <div className="v-sheet-pin-body" data-role="deferred-feature-status">
          Status: {status}
        </div>
        <div className="v-sheet-pin-body" data-role="deferred-feature-description">
          {description}
        </div>
      </div>
      <div className="v-sheet-row v-sheet-hint" data-role="deferred-feature-meta">
        {sourceCommand && (
          <div data-role="deferred-feature-source">Source command: {sourceCommand}</div>
        )}
        {recipeKey && (
          <div data-role="deferred-feature-recipe">Recipe: {recipeKey}</div>
        )}
        {archetype && (
          <div data-role="deferred-feature-archetype">Archetype: {archetype}</div>
        )}
        {role && (
          <div data-role="deferred-feature-role">Your role: {role}</div>
        )}
      </div>
      {extraPayload && extraPayload.length > 0 && (
        <div className="v-sheet-row v-sheet-hint" data-role="deferred-feature-payload">
          {extraPayload.map((entry) => (
            <div key={entry.key}>
              {entry.key}: <code>{entry.value}</code>
            </div>
          ))}
        </div>
      )}
      <div className="v-sheet-foot">
        <button
          type="button"
          className="v-sheet-btn primary"
          data-role="deferred-feature-close"
          onClick={close}
        >
          Close
        </button>
      </div>
    </div>
  );
}

// parking2 §8.1 — Report target sheet. Members and owners both use this
// to file a report about a message / channel / user / verse. Payload
// shape: { target_type, channel_id?, room_id?, message_id?,
// reported_user_id?, contextLabel? }. POSTs to
// /verses/:id/moderation/reports.
//
// SHEET ELIMINATION — RETAINED, and the reason is measured rather than
// assumed: nine files outside the Command Panel emit OPEN_REPORT_TARGET_SHEET,
// including chatBlock's per-message Report, the resource shelves and the
// aesthetic post focus. The panel's own report rows are declared controls now
// and no longer come here; this remains the Verse runtime's own affordance.
const REPORT_REASONS = [
  { value: "spam",            label: "Spam" },
  { value: "harassment",      label: "Harassment" },
  { value: "hate",            label: "Hate" },
  { value: "sexual_content",  label: "Sexual content" },
  // report-reasons-2026-10-31.2: these two route to Rora's restricted flow,
  // never the Verse queue. The server resolves the existing local target IDs.
  ...MAIN_REPORT_REASONS.filter(({ code }) => code === "csam" || code === "child_grooming")
    .map(({ code, label }) => ({ value: code, label, childSafety: true })),
  { value: "violence",        label: "Violence" },
  { value: "scam",            label: "Scam / fraud" },
  { value: "off_topic",       label: "Off-topic" },
  { value: "other",           label: "Other" },
];

function ReportTargetSheet({ payload, close, ctx }) {
  const targetType = String(payload?.target_type || "message");
  const reasons = REPORT_REASONS.filter((item) => !item.childSafety || ["message", "post", "user"].includes(targetType));
  const contextLabel = payload?.contextLabel || null;
  const [reason, setReason]   = useState("spam");
  const [details, setDetails] = useState("");
  const [busy, setBusy]       = useState(false);
  const [error, setError]     = useState("");
  const [submitted, setSubmitted] = useState(false);
  const childSafety = reasons.some((item) => item.value === reason && item.childSafety);
  // Owner, 28 Oct: a channel report names the channel it is about.
  const channels = targetType !== "channel" ? [] : (Array.isArray(ctx?.verseRooms) ? ctx.verseRooms : []).flatMap((room) => (Array.isArray(room?.channels) ? room.channels : [])
    .filter((channel) => Number(channel?.id) > 0)
    .map((channel) => ({
      value: Number(channel.id),
      label: `#${channel.name || channel.slug || channel.id}${room?.name ? ` · ${room.name}` : ""}`,
      name: channel.name || channel.slug || null,
    })));
  const [channelPick, setChannelPick] = useState(Number(payload?.channel_id || 0) || null);
  const pickedChannel = channels.find((channel) => channel.value === channelPick) || null;
  const subject = targetType === "channel" && pickedChannel?.name ? `channel #${pickedChannel.name}` : targetType === "verse" ? "this Verse" : contextLabel || targetType;

  const onSubmit = async () => {
    if (busy || submitted || !ctx?.verseId || !reasons.some((item) => item.value === reason)) return;
    setBusy(true);
    setError("");
    try {
      const body = {
        target_type: targetType,
        reason,
        details: details.trim() || null,
      };
      if (payload?.channel_id || channelPick) body.channel_id = channelPick || payload.channel_id;
      if (payload?.room_id) body.room_id = payload.room_id;
      if (payload?.message_id != null) body.message_id = payload.message_id;
      if (payload?.post_id != null) body.post_id = payload.post_id;
      if (payload?.reported_user_id) body.reported_user_id = payload.reported_user_id;
      // R4 — resource reports carry placement context (link/scope/channel +
      // surface). The backend merges it into the snapshot's reported_from; the
      // moderation target stays the resource.
      if (payload?.context && typeof payload.context === "object") body.context = payload.context;
      const res = await axios.post(`/verses/${ctx.verseId}/moderation/reports`, body);
      if (childSafety) {
        // A legacy Verse-queue response or an ambiguous 2xx is not a receipt
        // from the restricted route. Keep the details without confirming it.
        const receipt = res.data;
        const hasId = typeof receipt?.reportId === "string" ? Boolean(receipt.reportId.trim())
          : Number.isSafeInteger(receipt?.reportId) && receipt.reportId > 0;
        if (res.status === 201 && receipt?.childSafety === true && receipt.available !== false && hasId
          && ["open", "under_review", "resolved_action", "resolved_no_action", "escalated"].includes(receipt.status)) {
          setSubmitted("child-safety");
        } else {
          setError("Report not confirmed. Your details are kept.");
        }
      } else if (res.data?.available === false) {
        setError("Reporting backend is not available in this environment yet.");
      } else {
        setSubmitted("verse");
      }
    } catch (e) {
      if (childSafety && e?.response?.status === 409 && e.response.data?.code === "report_duplicate") {
        setSubmitted("child-safety");
      } else if (childSafety) {
        // No provider/debug text or Verse-moderator attribution on this path.
        setError(e?.response?.status === 429 ? "Too many reports. Please try again shortly."
          : "Report not confirmed. Your details are kept.");
      } else {
        setError(e?.response?.data?.error || "Failed to submit report");
      }
    } finally {
      setBusy(false);
    }
  };

  if (submitted) {
    return (
      <div className="v-sheet-body" data-role="report-target-sheet" data-state="submitted">
        <div className="v-sheet-row" data-role="report-success">
          {submitted === "child-safety" ? "Thanks. Your report has been sent to Rora for child-safety review."
            : "Thanks. Your report has been sent to the verse moderators."}
        </div>
        <div className="v-sheet-foot">
          <button type="button" className="v-sheet-btn primary" onClick={close}>Close</button>
        </div>
      </div>
    );
  }

  return (
    <div className="v-sheet-body" data-role="report-target-sheet" data-target-type={targetType}>
      <p className="v-sheet-row v-sheet-intro">
        You’re reporting <strong>{subject}</strong>. {childSafety
          ? "Child-safety reports go straight to Rora for child-safety review."
          : "A moderator of this Verse will review it."}
      </p>
      {channels.length > 0 && (
        <div className="v-sheet-row">
          <span className="v-sheet-label">Channel</span>
          <CommandChoice label="Channel" value={channelPick ?? ""} disabled={busy} data-role="report-channel"
            options={channels.map(({ value, label }) => ({ value, label }))} onChange={(value) => setChannelPick(Number(value) || null)} />
        </div>
      )}
      <div className="v-sheet-row">
        <span className="v-sheet-label" id="report-reason-label">Reason</span>
        <div className="v-sheet-choices" role="radiogroup" aria-labelledby="report-reason-label" data-role="report-reason">
          {reasons.map((r) => (
            <button key={r.value} type="button" role="radio" aria-checked={reason === r.value} disabled={busy}
              className={`v-sheet-choice${reason === r.value ? " is-selected" : ""}`} onClick={() => { setReason(r.value); setError(""); }}>
              {r.label}
            </button>
          ))}
        </div>
      </div>
      <label className="v-sheet-row">
        <span className="v-sheet-label">Details (optional)</span>
        <textarea
          className="v-sheet-input"
          value={details}
          onChange={(e) => setDetails(e.target.value.slice(0, 2000))}
          rows={4}
          disabled={busy}
          data-role="report-details"
          placeholder={childSafety ? "Add context (optional)" : "Add context for the moderator"}
        />
      </label>
      {error && (
        <div className="v-sheet-row v-sheet-hint" data-role="report-error" role="alert">{error}</div>
      )}
      <div className="v-sheet-foot">
        <button type="button" className="v-sheet-btn secondary" onClick={close} disabled={busy}>
          Cancel
        </button>
        <button
          type="button"
          className="v-sheet-btn primary"
          onClick={onSubmit}
          disabled={busy || (targetType === "channel" && channels.length > 0 && !channelPick)}
          data-role="report-submit"
        >
          {busy ? "Sending…" : "Send report"}
        </button>
      </div>
    </div>
  );
}

const SHEET_REGISTRY = {
  invite:           { title: "Invite to verse",      Component: InviteSheet },
  createChatroom:   { title: "New chatroom",         Component: CreateChatroomSheet },
  editChatroom:     { title: "Edit chatroom",        Component: EditChatroomSheet },
  createChannel:    { title: "New channel",          Component: CreateChannelSheet },
  editChannel:      { title: "Edit channel",         Component: EditChannelSheet },
  acceptSuggested:  { title: "Add suggested channel", Component: AcceptSuggestedSheet },
  requestAccess:    { title: "Request access",       Component: RequestAccessSheet },
  accessRequests:   { title: "Access requests",      Component: AccessRequestsSheet },
  pinnedPanel:      { title: "Pinned",               Component: PinnedPanelSheet },
  designCustomize:  { title: "Customize design",     Component: DesignCustomizeSheet },
  // PHASE 11UX Phase 4 — Adaptive Verse Command Panel. The panel reuses
  // the action-sheet host so it inherits backdrop/escape-to-close/focus
  // behavior and integrates with the existing overlayOverride pipeline.
  commandPanel:     { title: "Verse commands",       Component: CommandPanelBlock },
  // parking2 — production-grade command-panel destinations.
  deferredFeature:    { title: "Feature status",         Component: DeferredFeatureSheet },
  reportTarget:       { title: "Report",                 Component: ReportTargetSheet },
};

export function getActionSheetRegistry() {
  return SHEET_REGISTRY;
}

export default function ActionSheetBlock({ sheet, payload, title, phonePage = false, commandBackRef, onPanelReturn = null }) {
  const {
    emitIntent,
    verseId,
    currentUserRole,
    userSubAccount,
    patchUserSubAccount,
    verseRooms,
    routeState,
    refreshVerseRooms,
    verseRuntime,
    verseActor,
    ownerUserId,
    rawPayload,
    recipeState,
  } = useVerse();

  const closeRef = useRef(false);
  // The host is reused from sheet to sheet (the panel, then a report it
  // opened): each sheet gets its own single close.
  useEffect(() => { closeRef.current = false; }, [sheet, payload]);
  const close = useCallback(() => {
    if (closeRef.current) return;
    closeRef.current = true;
    // Opened from a phone Command Panel page: close back onto that page.
    if (onPanelReturn) onPanelReturn();
    else emitIntent({ type: "CLOSE_OVERLAY", from: "ActionSheetBlock" });
  }, [emitIntent, onPanelReturn]);

  const refresh = useCallback(async () => {
    if (typeof refreshVerseRooms === "function") {
      try {
        await refreshVerseRooms();
      } catch { /* swallow — best-effort refresh */ }
    }
  }, [refreshVerseRooms]);

  const activeRoom = useMemo(() => {
    if (!Array.isArray(verseRooms)) return null;
    const id = Number(routeState?.activeRoomId);
    if (!Number.isFinite(id)) return null;
    return verseRooms.find((r) => Number(r?.id) === id) || null;
  }, [verseRooms, routeState?.activeRoomId]);

  // PHASE 1 — every sheet's nine `if (!ctx.isOwner)` locks read this one value,
  // and it was the membership row's role text. A canonical owner whose row
  // drifted was locked out of controls their own backend accepts.
  const actor = useMemo(() => verseActor || resolveVerseActor({
    viewerUserId: verseRuntime?.userId ?? userSubAccount?.user_id ?? userSubAccount?.userId ?? null,
    ownerUserId,
    membership: userSubAccount?.membership ?? null,
    role: currentUserRole ?? null,
    // PHASE 6 — see the members section: the fallback must resolve a custom
    // role, or a holder drops to `guest` grade whenever it is taken.
    customRoles: rawPayload?.verse?.governance?.roles ?? null,
  }), [verseActor, verseRuntime?.userId, userSubAccount, ownerUserId, currentUserRole, rawPayload?.verse?.governance?.roles]);

  const ctx = useMemo(() => ({
    verseId,
    verseType: verseRuntime?.verseType || userSubAccount?.versetype || null,
    isOwner: actor.role === VERSE_ROLE.OWNER,
    canCreateRooms: roomCreationAllowed(rawPayload?.verse?.capabilities, recipeState?.capabilities),
    actor,
    currentUserRole,
    userSubAccount,
    patchUserSubAccount,
    verseRooms,
    activeRoom,
    routeState,
    // PHASE 11UX Phase 4 — Sheets can emit follow-up intents (e.g. fire
    // COMPLETE_SETUP_TASK once an invite link is created or a channel is
    // saved) without having to mount useVerse themselves.
    emitIntent,
    completeSetupTask: (taskKey) => {
      if (!taskKey) return;
      emitIntent({
        type: "COMPLETE_SETUP_TASK",
        from: "ActionSheetBlock",
        payload: { taskKey: String(taskKey) },
      });
    },
  }), [rawPayload?.verse?.capabilities, recipeState?.capabilities, verseId, verseRuntime?.verseType, userSubAccount, patchUserSubAccount, currentUserRole, actor, verseRooms, activeRoom, routeState, emitIntent]);

  const entry = SHEET_REGISTRY[sheet] || null;
  const Component = entry?.Component || null;
  // A panel sheet says what it does (owner, 28 Oct).
  const reportTitles = { verse: "Report this Verse", channel: "Report a channel", user: "Report member", message: "Report message", resource: "Report resource" };
  const panelTitle = !onPanelReturn ? null
    : sheet === "reportTarget" ? reportTitles[String(payload?.target_type || "")] || null
    : sheet === "requestAccess" ? "Request channel access"
    : sheet === "pinnedPanel" ? "Rules and pinned" : null;
  const resolvedTitle = panelTitle || title || entry?.title || "Action";
  const componentOwnsChrome = sheet === "commandPanel";

  return (
    <div className="v-sheet" data-role="action-sheet" data-sheet={sheet || "unknown"}>
      {!componentOwnsChrome && (
        <div className="v-sheet-head">
          <div className="v-sheet-title" data-role="sheet-title">{resolvedTitle}</div>
          <button
            type="button"
            className="v-sheet-close"
            onClick={close}
            aria-label={onPanelReturn ? "Back to Command Panel" : "Close"}
            data-role="sheet-close"
          >
            {onPanelReturn ? <X size={20} aria-hidden="true" /> : "×"}
          </button>
        </div>
      )}
      {Component ? (
        <Component payload={payload || {}} ctx={ctx} close={close} refresh={refresh}
          {...(componentOwnsChrome ? { phonePage, commandBackRef } : {})} />
      ) : (
        <div className="v-sheet-body">
          <div className="v-sheet-row" data-role="sheet-error">
            Unknown action sheet: {sheet || "(missing)"}
          </div>
          <div className="v-sheet-foot">
            <button type="button" className="v-sheet-btn primary" onClick={close}>Close</button>
          </div>
        </div>
      )}
    </div>
  );
}
