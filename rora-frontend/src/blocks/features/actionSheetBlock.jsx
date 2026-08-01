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
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import axios from "../../axios.jsx";
import { useVerse } from "../../verseContext.js";
import CommandPanelBlock from "./commandPanelBlock.jsx";
// Channel Hub Profile Overlay V1 — the `channelHubAccount` sheet variant is
// RETIRED. Channel Hub member profiles now render through the canonical
// recipe-owned overlay (`channel-hub/profile/`), which owns its own dialog
// semantics and responsive form. This primitive is untouched for its other
// sheets; only the account-card body left.
import {
  buildRecipeStatsRows,
  buildRecipeSupportRows,
  fetchRecipeLiveContext,
  isSoftPresenceRecipe,
  resolveRecipeKeyFromRuntime,
  rowValue,
} from "../../commands/recipeLiveContext.js";
import { resourceSnapshotDisplayRows } from "../../api/channelResourceShelf.js";
import {
  structuredConfigRoutesEnabled,
  submitOwnerConfigMutation,
  generateIdempotencyKey,
} from "../../verses/configCore/ownerConfigMutationAdapter.js";
import "../../verse.css";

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
  const [name, setName] = useState("");
  const [topic, setTopic] = useState("");
  const [isPrivate, setIsPrivate] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  if (!ctx.isOwner) {
    return (
      <div className="v-sheet-body">
        <div className="v-sheet-row" data-role="sheet-locked">Only owners can create rooms.</div>
        <div className="v-sheet-foot">
          <button type="button" className="v-sheet-btn primary" onClick={close}>Got it</button>
        </div>
      </div>
    );
  }

  const onSubmit = async () => {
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
        <label className="v-sheet-label">Name</label>
        <input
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
        <label className="v-sheet-label">Topic</label>
        <input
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
        <button type="button" className="v-sheet-btn secondary" onClick={close} disabled={busy}>Cancel</button>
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
    if (!window.confirm("Archive this room? Members will lose access.")) return;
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
        <label className="v-sheet-label">Name</label>
        <input
          className="v-sheet-input"
          maxLength={40}
          value={name}
          onChange={(e) => setName(e.target.value)}
          disabled={busy}
          data-role="room-name"
        />
      </div>
      <div className="v-sheet-row">
        <label className="v-sheet-label">Topic</label>
        <input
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
        <button type="button" className="v-sheet-btn secondary" onClick={close} disabled={busy}>Cancel</button>
        <button
          type="button"
          className="v-sheet-btn primary"
          onClick={onSave}
          disabled={busy || !name.trim()}
          data-role="sheet-submit"
        >
          {busy ? "Saving…" : "Save"}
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
        <label className="v-sheet-label">Name</label>
        <input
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
        <label className="v-sheet-label">Slug</label>
        <input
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
        <label className="v-sheet-label">Topic</label>
        <input
          className="v-sheet-input"
          maxLength={200}
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
          disabled={busy}
        />
      </div>
      <div className="v-sheet-row v-sheet-row--inline">
        <label className="v-sheet-label">Kind</label>
        <select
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
        <label className="v-sheet-label">Who can post</label>
        <select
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
        <label className="v-sheet-label">Who can read</label>
        <select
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
        <label className="v-sheet-label">Posting mode</label>
        <select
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
        <button type="button" className="v-sheet-btn secondary" onClick={close} disabled={busy}>Cancel</button>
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

  return (
    <div className="v-sheet-body">
      <div className="v-sheet-row v-sheet-hint">Editing <strong>#{channel.slug}</strong></div>
      <div className="v-sheet-row">
        <label className="v-sheet-label">Name</label>
        <input
          className="v-sheet-input"
          maxLength={40}
          value={name}
          onChange={(e) => setName(e.target.value)}
          disabled={busy}
          data-role="channel-name"
        />
      </div>
      <div className="v-sheet-row">
        <label className="v-sheet-label">Topic</label>
        <input
          className="v-sheet-input"
          maxLength={200}
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
          disabled={busy}
        />
      </div>
      <div className="v-sheet-row v-sheet-row--inline">
        <label className="v-sheet-label">Who can post</label>
        <select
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
        <label className="v-sheet-label">Who can read</label>
        <select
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
        <label className="v-sheet-label">Posting mode</label>
        <select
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
        <button type="button" className="v-sheet-btn secondary" onClick={close} disabled={busy}>Cancel</button>
        <button
          type="button"
          className="v-sheet-btn primary"
          onClick={onSave}
          disabled={busy}
          data-role="sheet-submit"
        >
          {busy ? "Saving…" : "Save"}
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
  const channelLabel = payload?.channelName || payload?.channelSlug || "this channel";

  if (!channelId) {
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
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await axios.post(`/verses/${ctx.verseId}/channels/${channelId}/accessRequests`, {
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
          Request sent. The owner has been notified — they'll need to
          either invite you or change the channel's visibility before
          you can post here. We don't auto-grant access.
        </div>
        <div className="v-sheet-foot">
          <button type="button" className="v-sheet-btn primary" onClick={close}>Done</button>
        </div>
      </div>
    );
  }

  return (
    <div className="v-sheet-body">
      <div className="v-sheet-row">
        <label className="v-sheet-label">Note for the owner (optional)</label>
        <textarea
          className="v-sheet-input"
          maxLength={240}
          rows={3}
          value={note}
          placeholder={`Why you want access to ${channelLabel}…`}
          onChange={(e) => setNote(e.target.value)}
          disabled={busy}
        />
      </div>
      {error && <div className="v-sheet-row" data-role="sheet-error">{error}</div>}
      <div className="v-sheet-foot">
        <button type="button" className="v-sheet-btn secondary" onClick={close} disabled={busy}>Cancel</button>
        <button
          type="button"
          className="v-sheet-btn primary"
          onClick={onSubmit}
          disabled={busy}
          data-role="sheet-submit"
        >
          {busy ? "Sending…" : "Send request"}
        </button>
      </div>
    </div>
  );
}

// PHASE 11UX Phase 4 — Owner-side access request queue. Channel Hub
// access requests are owner notifications (Option A from the audit):
// approval/deny does NOT change channel read/write policy; the owner
// still has to issue an invite or change the channel's visibility to
// actually grant access. This sheet just exposes the queue so the
// notification primitive is honest rather than buried in API logs.
function AccessRequestsSheet({ ctx, close }) {
  const { recipeState, emitIntent } = useVerse();
  const requests = useMemo(() => {
    const all = Array.isArray(recipeState?.access_requests) ? recipeState.access_requests : [];
    return all.slice().sort((a, b) => {
      const rank = (s) => (s === "pending" ? 0 : s === "approved" ? 1 : 2);
      return rank(a?.status) - rank(b?.status);
    });
  }, [recipeState?.access_requests]);

  // parking3 §15.5 — applicant rows now open the Channel Hub account
  // overlay with a synthetic "pending" seed (no fetch, since the
  // applicant hasn't joined yet and no subaccount row exists). The
  // overlay renders the seeded card and hides edit affordances because
  // `isSelf === false` and `subaccount_id == null`.
  const openApplicantOverlay = useCallback(
    (req) => {
      emitIntent({
        type: "OPEN_CHANNEL_HUB_ACCOUNT",
        from: "AccessRequestsSheet",
        payload: {
          member: {
            id: req.user_id || null,
            subaccount_id: null,
            display_name: req.username || req.display_name || `user #${req.user_id}`,
            role: "pending",
            badges: [],
          },
        },
      });
    },
    [emitIntent],
  );

  if (!ctx.isOwner) {
    return (
      <div className="v-sheet-body">
        <div className="v-sheet-row" data-role="sheet-locked">
          Only the verse owner can review access requests.
        </div>
        <div className="v-sheet-foot">
          <button type="button" className="v-sheet-btn primary" onClick={close}>Close</button>
        </div>
      </div>
    );
  }

  const dispatch = (intent, request) => {
    emitIntent({
      type: intent,
      from: "AccessRequestsSheet",
      payload: { requestId: request.id, channelId: request.channel_id },
    });
  };

  return (
    <div className="v-sheet-body">
      <div className="v-sheet-row v-sheet-hint" data-role="access-requests-hint">
        Approving marks the request resolved but doesn't auto-grant access.
        Use Invite or change the channel's visibility to actually let them in.
      </div>
      {requests.length === 0 && (
        <div className="v-sheet-row" data-role="access-requests-empty">
          No access requests yet.
        </div>
      )}
      {requests.length > 0 && (
        <div className="v-sheet-row" data-role="access-requests-list">
          {requests.map((req) => (
            <button
              type="button"
              key={req.id}
              className="v-sheet-pin-item v-sheet-pin-item-button"
              data-role="access-request-item"
              data-status={req.status || "pending"}
              data-request-id={req.id}
              onClick={() => openApplicantOverlay(req)}
              title="Open applicant card"
              style={{
                textAlign: "left",
                width: "100%",
                background: "transparent",
                border: "1px solid rgba(255,255,255,0.08)",
                color: "inherit",
                cursor: "pointer",
              }}
            >
              <div className="v-sheet-pin-kind">
                {String(req.status || "pending").toUpperCase()} · channel #{req.channel_id}
              </div>
              {req.note && <div className="v-sheet-pin-body">{req.note}</div>}
              <div className="v-sheet-pin-body" style={{ opacity: 0.7 }}>
                Requested by {req.username || `user #${req.user_id}`}
              </div>
              {String(req.status || "pending") === "pending" && (
                <div className="v-sheet-foot" style={{ marginTop: 8 }}>
                  <span
                    role="button"
                    tabIndex={0}
                    className="v-sheet-btn secondary"
                    data-role="access-request-deny"
                    onClick={(e) => {
                      e.stopPropagation();
                      dispatch("DENY_ACCESS_REQUEST", req);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.stopPropagation();
                        dispatch("DENY_ACCESS_REQUEST", req);
                      }
                    }}
                  >
                    Deny
                  </span>
                  <span
                    role="button"
                    tabIndex={0}
                    className="v-sheet-btn primary"
                    data-role="access-request-approve"
                    onClick={(e) => {
                      e.stopPropagation();
                      dispatch("APPROVE_ACCESS_REQUEST", req);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.stopPropagation();
                        dispatch("APPROVE_ACCESS_REQUEST", req);
                      }
                    }}
                  >
                    Approve
                  </span>
                </div>
              )}
            </button>
          ))}
        </div>
      )}
      <div className="v-sheet-foot">
        <button type="button" className="v-sheet-btn primary" onClick={close}>Close</button>
      </div>
    </div>
  );
}

// blueprint §7.4 — Channel Hub Member Moderation Sheet. Reached from
// `OPEN_MEMBER_MODERATION_SHEET` dispatched by the account overlay's
// "Member tools" footer. Hits the dedicated moderation endpoint
// `POST /verses/:id/members/:subAccId/moderate`. Mods see only the
// subset of actions they are allowed to perform; owner-only actions
// (ban/unban/set_role) are hidden for mod viewers and the backend
// rejects them defensively if a forged client still tries.
function MemberModerationSheet({ payload, ctx, close }) {
  const { emitIntent } = useVerse();
  const target = useMemo(() => ({
    subaccount_id: Number(payload?.subaccount_id || 0) || null,
    user_id:       Number(payload?.user_id || 0) || null,
    display_name:  payload?.display_name || null,
    role:          payload?.role || "member",
  }), [payload]);

  const viewerRole = String(ctx?.currentUserRole || "").toLowerCase();
  const viewerIsOwner = viewerRole === "owner" || ctx?.isOwner === true;
  const viewerIsModerator = viewerIsOwner || viewerRole === "mod" || viewerRole === "moderator";

  const [action, setAction] = useState("mute");
  const [note, setNote] = useState("");
  const [durationMinutes, setDurationMinutes] = useState(60);
  const [targetRole, setTargetRole] = useState(target.role === "mod" ? "member" : "mod");
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState(null);
  const [doneMessage, setDoneMessage] = useState(null);

  const availableActions = useMemo(() => {
    const list = [
      { key: "mute",     label: "Mute" },
      { key: "unmute",   label: "Unmute" },
      { key: "kick",     label: "Kick" },
    ];
    if (viewerIsOwner) {
      list.push(
        { key: "ban",      label: "Ban" },
        { key: "unban",    label: "Unban" },
        { key: "set_role", label: target.role === "mod" ? "Demote to member" : "Promote to mod" },
      );
    }
    return list;
  }, [viewerIsOwner, target.role]);

  const submit = useCallback(async () => {
    if (!ctx?.verseId || !target.subaccount_id) return;
    setSubmitting(true);
    setErrorMessage(null);
    setDoneMessage(null);
    const body = { action };
    if (note.trim()) body.note = note.trim().slice(0, 280);
    if (action === "mute") body.durationMinutes = Number(durationMinutes) || 60;
    if (action === "set_role") body.targetRole = targetRole;

    try {
      const res = await axios.post(
        `/verses/${ctx.verseId}/members/${target.subaccount_id}/moderate`,
        body,
      );
      if (!res?.data?.ok) {
        throw new Error(res?.data?.error || "Moderation failed");
      }
      setDoneMessage(`${actionVerbPast(action)} ${target.display_name || `#${target.subaccount_id}`}.`);
      emitIntent({
        type: "REFRESH_VERSE_MEMBERS",
        from: "MemberModerationSheet",
        payload: { verseId: ctx.verseId, subaccount_id: target.subaccount_id },
      });
    } catch (err) {
      const data = err?.response?.data;
      const message = data?.error || data?.message || err?.message || "Moderation failed";
      setErrorMessage(message);
    } finally {
      setSubmitting(false);
    }
  }, [action, note, durationMinutes, targetRole, ctx?.verseId, target, emitIntent]);

  if (!viewerIsModerator) {
    return (
      <div className="v-sheet-body">
        <div className="v-sheet-row" data-role="sheet-locked">
          Only owners or moderators can use Member tools.
        </div>
        <div className="v-sheet-foot">
          <button type="button" className="v-sheet-btn primary" onClick={close}>Close</button>
        </div>
      </div>
    );
  }

  if (!target.subaccount_id) {
    return (
      <div className="v-sheet-body">
        <div className="v-sheet-row" data-role="sheet-error">
          Missing target member id.
        </div>
        <div className="v-sheet-foot">
          <button type="button" className="v-sheet-btn primary" onClick={close}>Close</button>
        </div>
      </div>
    );
  }

  return (
    <div className="v-sheet-body" data-role="member-moderation">
      <div className="v-sheet-row v-sheet-hint" data-role="member-moderation-target">
        <div><strong>Target:</strong> {target.display_name || `#${target.subaccount_id}`} ({target.role})</div>
        <div style={{ opacity: 0.7 }}>Your role: {viewerRole || "—"}</div>
      </div>

      <div className="v-sheet-row" data-role="member-moderation-action">
        <label htmlFor="memmod-action" style={{ display: "block", marginBottom: 4 }}>Action</label>
        <select
          id="memmod-action"
          value={action}
          onChange={(e) => setAction(e.target.value)}
          disabled={submitting}
          style={{ width: "100%" }}
        >
          {availableActions.map((entry) => (
            <option key={entry.key} value={entry.key}>{entry.label}</option>
          ))}
        </select>
      </div>

      {action === "mute" ? (
        <div className="v-sheet-row" data-role="member-moderation-duration">
          <label htmlFor="memmod-duration" style={{ display: "block", marginBottom: 4 }}>Duration (minutes)</label>
          <input
            id="memmod-duration"
            type="number"
            min={1}
            max={60 * 24 * 30}
            value={durationMinutes}
            onChange={(e) => setDurationMinutes(e.target.value)}
            disabled={submitting}
            style={{ width: "100%" }}
          />
        </div>
      ) : null}

      {action === "set_role" ? (
        <div className="v-sheet-row" data-role="member-moderation-role">
          <label htmlFor="memmod-role" style={{ display: "block", marginBottom: 4 }}>New role</label>
          <select
            id="memmod-role"
            value={targetRole}
            onChange={(e) => setTargetRole(e.target.value)}
            disabled={submitting}
            style={{ width: "100%" }}
          >
            <option value="member">Member</option>
            <option value="mod">Mod</option>
          </select>
        </div>
      ) : null}

      <div className="v-sheet-row" data-role="member-moderation-note">
        <label htmlFor="memmod-note" style={{ display: "block", marginBottom: 4 }}>Note (optional)</label>
        <textarea
          id="memmod-note"
          rows={2}
          maxLength={280}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          disabled={submitting}
          style={{ width: "100%" }}
        />
      </div>

      {errorMessage ? (
        <div className="v-sheet-row v-sheet-hint" data-role="member-moderation-error" style={{ color: "#c0392b" }}>
          {errorMessage}
        </div>
      ) : null}

      {doneMessage ? (
        <div className="v-sheet-row v-sheet-hint" data-role="member-moderation-done">
          {doneMessage}
        </div>
      ) : null}

      <div className="v-sheet-foot">
        <button type="button" className="v-sheet-btn secondary" onClick={close} disabled={submitting}>Close</button>
        <button
          type="button"
          className="v-sheet-btn primary"
          onClick={submit}
          disabled={submitting}
          data-role="member-moderation-submit"
        >
          {submitting ? "Applying…" : "Apply"}
        </button>
      </div>
    </div>
  );
}

function actionVerbPast(action) {
  switch (action) {
    case "mute":     return "Muted";
    case "unmute":   return "Unmuted";
    case "kick":     return "Kicked";
    case "ban":      return "Banned";
    case "unban":    return "Unbanned";
    case "set_role": return "Role changed for";
    default:         return "Applied to";
  }
}

// PHASE 11UX Phase 3 — Pinned panel. Read-only listing for members;
// owners get an Unpin button per row. Reads pins from useVerse().recipeState
// so it stays in sync without an extra fetch.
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
function DesignCustomizeSheet({ ctx, close }) {
  const { verseManifest, refetchVerse } = useVerse();
  const recipe = verseManifest?.recipe || null;
  const allow = (recipe && recipe.allowedDesignControls) || null;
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
      <label className="v-sheet-label">{label}</label>
      <select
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
        setError("Design preview saved locally. Server persistence for design changes lands in the next build.");
      } else {
        setError(e?.message || e?.response?.data?.error || "Couldn't save design.");
      }
    } finally {
      setBusy(false);
    }
  };

  const onReset = () => {
    setProfile({});
    setPreset("");
    ctx.emitIntent?.({ type: "RESET_DESIGN_TO_DEFAULT", from: "DesignCustomizeSheet" });
    close();
  };

  return (
    <div className="v-sheet-body">
      <section className="v-design-section" data-section="theme">
        <div className="v-design-section-title">Theme</div>
        <div className="v-sheet-row">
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
        </div>
        {Array.isArray(allow.palette)     && renderSelect("palette",     allow.palette,     "Palette")}
        {Array.isArray(allow.surface)     && renderSelect("surface",     allow.surface,     "Surface")}
        {allow.accent && allow.accent.type === "hex" && (
          <div className="v-sheet-row">
            <label className="v-sheet-label">Accent override</label>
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
                onClick={() => setCustomAccent((value) => !value)}
                disabled={busy}
              >
                Custom
              </button>
            </div>
            {customAccent ? (
              <input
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

      <section className="v-design-section" data-section="layout">
        <div className="v-design-section-title">Layout</div>
        {Array.isArray(allow.density)     && renderSelect("density",     allow.density,     "Density")}
        {Array.isArray(allow.railStyle)   && renderSelect("railStyle",   allow.railStyle,   "Rail style")}
        {Array.isArray(allow.channelRowStyle) && renderSelect("channelRowStyle", allow.channelRowStyle, "Channel row")}
        {Array.isArray(allow.memberRailStyle) && renderSelect("memberRailStyle", allow.memberRailStyle, "Member rail")}
        {Array.isArray(allow.navigationSkin)  && renderSelect("navigationSkin",  allow.navigationSkin,  "Navigation")}
      </section>

      <section className="v-design-section" data-section="identity">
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
      </section>
      {error && <div className="v-sheet-row" data-role="sheet-error">{error}</div>}
      {done && <div className="v-sheet-row" data-role="sheet-success">Design updated.</div>}
      <div className="v-sheet-foot">
        <button
          type="button"
          className="v-sheet-btn secondary"
          onClick={onReset}
          disabled={busy}
          data-role="design-reset"
          title="Reset to the variant's design defaults"
        >
          Reset
        </button>
        <button type="button" className="v-sheet-btn secondary" onClick={close} disabled={busy}>Cancel</button>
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

// parking2 §3.2 — Read-only member roster sheet. Reads the live members
// from useVerse().rawPayload.verse.members; no privileged controls are
// surfaced to non-owners. Owners see role chips and the same "invite"
// shortcut already exposed on the member rail.
function MemberListSheet({ ctx, close }) {
  const { rawPayload, ownerUserId, emitIntent } = useVerse();
  const members = useMemo(() => {
    const list = rawPayload?.verse?.members;
    return Array.isArray(list) ? list : [];
  }, [rawPayload?.verse?.members]);

  const grouped = useMemo(() => {
    const owners = [];
    const mods   = [];
    const rest   = [];
    for (const m of members) {
      if (!m || m.id == null) continue;
      const role = String(m.role || "").toLowerCase();
      const isOwnerRole = role === "owner" || Number(m.id) === Number(ownerUserId);
      const row = {
        id:    Number(m.id),
        name:  m.display_name || m.username || `User ${m.id}`,
        role:  isOwnerRole ? "owner" : role,
      };
      if (isOwnerRole) owners.push(row);
      else if (role === "mod" || role === "moderator") mods.push(row);
      else rest.push(row);
    }
    return { owners, mods, rest };
  }, [members, ownerUserId]);

  const total = grouped.owners.length + grouped.mods.length + grouped.rest.length;

  const onInvite = () => {
    emitIntent({ type: "OPEN_INVITE_SHEET", from: "MemberListSheet" });
  };

  return (
    <div className="v-sheet-body" data-role="member-list-sheet">
      <div className="v-sheet-row v-sheet-hint" data-role="member-list-count">
        {total} member{total === 1 ? "" : "s"}
      </div>
      {total === 0 && (
        <div className="v-sheet-row" data-role="member-list-empty">
          No member roster available yet.
        </div>
      )}
      {grouped.owners.length > 0 && (
        <div className="v-sheet-row" data-role="member-list-group" data-group="owners">
          <div className="v-sheet-pin-kind">OWNERS · {grouped.owners.length}</div>
          {grouped.owners.map((m) => (
            <div key={`o-${m.id}`} className="v-sheet-pin-body" data-role="member-list-row" data-role-chip="owner">
              {m.name} <span className="v-member-role-chip">OWN</span>
            </div>
          ))}
        </div>
      )}
      {grouped.mods.length > 0 && (
        <div className="v-sheet-row" data-role="member-list-group" data-group="mods">
          <div className="v-sheet-pin-kind">MODS · {grouped.mods.length}</div>
          {grouped.mods.map((m) => (
            <div key={`m-${m.id}`} className="v-sheet-pin-body" data-role="member-list-row" data-role-chip="mod">
              {m.name} <span className="v-member-role-chip">MOD</span>
            </div>
          ))}
        </div>
      )}
      {grouped.rest.length > 0 && (
        <div className="v-sheet-row" data-role="member-list-group" data-group="members">
          <div className="v-sheet-pin-kind">MEMBERS · {grouped.rest.length}</div>
          {grouped.rest.map((m) => (
            <div key={`r-${m.id}`} className="v-sheet-pin-body" data-role="member-list-row">
              {m.name}
            </div>
          ))}
        </div>
      )}
      <div className="v-sheet-foot">
        {ctx?.isOwner && (
          <button
            type="button"
            className="v-sheet-btn secondary"
            data-role="member-list-invite"
            onClick={onInvite}
          >
            + Invite
          </button>
        )}
        <button type="button" className="v-sheet-btn primary" onClick={close}>Close</button>
      </div>
    </div>
  );
}

// Channel Hub subaccount overlay moved to
// `./channelHubAccount/ChannelHubAccountSheet.jsx`. The dedicated module
// owns the policy resolver, the 5-style card, the self-edit form, the
// pfp/banner media picker, and the links editor. Imported at the top of
// this file and wired into the sheet registry below.

// parking2 §3.5 — Real Channel Hub support status sheet. Reads the
// supportState block the compiler stamps onto the manifest (chat,
// presence) plus the recipe key/archetype. When a value is missing the
// sheet says "unknown" rather than faking a healthy signal.
function SupportStatusSheet({ payload, close, ctx }) {
  const { verseManifest, rawPayload } = useVerse();
  const supportState = rawPayload?.verse?.supportState
    || verseManifest?.runtime?.supportState
    || null;
  const recipeKey = resolveRecipeKeyFromRuntime({ manifest: verseManifest, rawPayload, payload }) || "(unknown)";
  const archetype = verseManifest?.archetype || "(unknown)";
  const [recipeContext, setRecipeContext] = useState(null);
  const [loadingRecipeContext, setLoadingRecipeContext] = useState(false);

  useEffect(() => {
    let cancelled = false;
    if (!ctx?.verseId || !isSoftPresenceRecipe(recipeKey)) {
      setRecipeContext(null);
      setLoadingRecipeContext(false);
      return () => { cancelled = true; };
    }
    setLoadingRecipeContext(true);
    fetchRecipeLiveContext({
      axiosClient: axios,
      verseId: ctx.verseId,
      recipeKey,
      role: ctx?.currentUserRole || null,
    }).then((next) => {
      if (!cancelled) setRecipeContext(next);
    }).catch(() => {
      if (!cancelled) setRecipeContext(null);
    }).finally(() => {
      if (!cancelled) setLoadingRecipeContext(false);
    });
    return () => { cancelled = true; };
  }, [ctx?.verseId, ctx?.currentUserRole, recipeKey]);

  const rows = useMemo(() => {
    if (isSoftPresenceRecipe(recipeKey)) {
      return recipeContext ? buildRecipeSupportRows(recipeContext) : [];
    }
    if (!supportState || typeof supportState !== "object") {
      return [{ key: "support_state", value: "unavailable" }];
    }
    return Object.entries(supportState).map(([k, v]) => ({
      key:   k,
      value: v == null ? "unknown" : String(v),
    }));
  }, [supportState, recipeKey, recipeContext]);

  const recipeAware = isSoftPresenceRecipe(recipeKey);
  const degraded = rows.some((r) => (
    recipeAware
      ? ["degraded", "unavailable"].includes(String(r.status || "").toLowerCase())
      : /(degraded|down|broken)/i.test(r.value)
  ));
  const hasUnknown = rows.some((r) => String(r.status || r.value || "").toLowerCase() === "unknown");
  const hasDeferred = rows.some((r) => String(r.status || r.value || "").toLowerCase() === "deferred");

  return (
    <div
      className="v-sheet-body"
      data-role="support-status-sheet"
      data-degraded={degraded ? "true" : "false"}
      data-support-recipe={recipeAware ? recipeKey : "generic"}
    >
      <div className="v-sheet-row v-sheet-hint" data-role="support-status-summary">
        {loadingRecipeContext
          ? "Loading live recipe support context."
          : degraded
            ? "One or more support systems are degraded or unavailable."
            : hasDeferred
              ? "One or more support systems are intentionally deferred."
              : hasUnknown
                ? "Some support systems are unknown from this client view."
                : "Known support systems are active."}
      </div>
      <div className="v-sheet-row" data-role="support-status-list">
        {rows.length === 0 && (
          <div className="v-sheet-pin-body" data-role="support-status-row" data-key="recipe_context" data-value={loadingRecipeContext ? "loading" : "unavailable"}>
            <strong>recipe_context</strong>: {loadingRecipeContext ? "loading" : "unavailable"}
          </div>
        )}
        {rows.map((row) => (
          <div
            key={row.key}
            className="v-sheet-pin-body"
            data-role="support-status-row"
            data-key={row.key}
            data-value={recipeAware ? row.status : row.value}
            data-status={recipeAware ? row.status : ""}
          >
            <strong>{recipeAware ? row.label : row.key}</strong>: {recipeAware ? row.status : row.value}
            {recipeAware && row.detail ? <div>{row.detail}</div> : null}
          </div>
        ))}
      </div>
      <div className="v-sheet-row v-sheet-hint" data-role="support-status-meta">
        <div>Recipe: {recipeKey}</div>
        <div>Archetype: {archetype}</div>
        <div>Source: client view of last hydrated manifest.</div>
      </div>
      <div className="v-sheet-foot">
        <button type="button" className="v-sheet-btn primary" onClick={close}>Close</button>
      </div>
    </div>
  );
}

// parking2 §3.5 — Recipe diagnostics sheet. Owner/admin-oriented and
// read-only. Surfaces ids, recipe/archetype keys, active route + counts
// the runtime already has on hand. Never includes secrets/tokens.
function RecipeDiagnosticsSheet({ ctx, close }) {
  const {
    verseId,
    verseManifest,
    routeState,
    recipeState,
    verseRooms,
  } = useVerse();

  const activeRoom = useMemo(() => {
    if (!Array.isArray(verseRooms)) return null;
    const id = Number(routeState?.activeRoomId);
    if (!Number.isFinite(id)) return null;
    return verseRooms.find((r) => Number(r?.id) === id) || null;
  }, [verseRooms, routeState?.activeRoomId]);

  const activeChannel = useMemo(() => {
    if (!activeRoom || !Array.isArray(activeRoom.channels)) return null;
    const id = Number(routeState?.activeChannelId);
    if (!Number.isFinite(id)) return null;
    return activeRoom.channels.find((c) => Number(c?.id) === id) || null;
  }, [activeRoom, routeState?.activeChannelId]);

  const capabilities = verseManifest?.runtime?.commandPanel?.capabilities || null;
  const groups       = verseManifest?.runtime?.commandPanel?.groups || null;
  const manifestCommands = verseManifest?.runtime?.commandPanel?.commands || null;

  const rows = [
    { key: "verse.id",        value: verseId == null ? "(none)" : String(verseId) },
    { key: "recipe.key",      value: verseManifest?.recipe?.key || "(none)" },
    { key: "archetype",       value: verseManifest?.archetype || "(none)" },
    { key: "kind",            value: verseManifest?.kind || "(none)" },
    { key: "room.id",         value: activeRoom?.id == null ? "(none)" : String(activeRoom.id) },
    { key: "room.name",       value: activeRoom?.name || "(none)" },
    { key: "channel.id",      value: activeChannel?.id == null ? "(none)" : String(activeChannel.id) },
    { key: "channel.slug",    value: activeChannel?.slug || "(none)" },
    { key: "rooms.count",     value: String(Array.isArray(verseRooms) ? verseRooms.length : 0) },
    { key: "setup.tasks",     value: String(Array.isArray(recipeState?.setup_tasks) ? recipeState.setup_tasks.length : 0) },
    { key: "access.requests", value: String(Array.isArray(recipeState?.access_requests) ? recipeState.access_requests.length : 0) },
    { key: "pins.count",      value: String(Array.isArray(recipeState?.pins) ? recipeState.pins.length : 0) },
    { key: "commandPanel.enabled", value: String(verseManifest?.runtime?.commandPanel?.enabled !== false) },
    { key: "commandPanel.style",   value: verseManifest?.runtime?.commandPanel?.style || "(default)" },
    { key: "manifest.commands.count", value: String(Array.isArray(manifestCommands) ? manifestCommands.length : 0) },
    { key: "groups.count",    value: String(Array.isArray(groups) ? groups.length : 0) },
  ];

  const capabilityRows = capabilities && typeof capabilities === "object"
    ? Object.entries(capabilities)
    : [];

  if (!ctx?.isOwner) {
    return (
      <div className="v-sheet-body">
        <div className="v-sheet-row" data-role="sheet-locked">
          Only the verse owner can review recipe diagnostics.
        </div>
        <div className="v-sheet-foot">
          <button type="button" className="v-sheet-btn primary" onClick={close}>Close</button>
        </div>
      </div>
    );
  }

  return (
    <div className="v-sheet-body" data-role="recipe-diagnostics-sheet">
      <div className="v-sheet-row v-sheet-hint" data-role="recipe-diagnostics-hint">
        Read-only snapshot of the client-side recipe runtime. No secrets.
      </div>
      <div className="v-sheet-row" data-role="recipe-diagnostics-list">
        {rows.map((r) => (
          <div key={r.key} className="v-sheet-pin-body" data-role="recipe-diagnostics-row" data-key={r.key}>
            <strong>{r.key}</strong>: {r.value}
          </div>
        ))}
      </div>
      {capabilityRows.length > 0 && (
        <div className="v-sheet-row" data-role="recipe-diagnostics-capabilities">
          <div className="v-sheet-pin-kind">capabilities</div>
          {capabilityRows.map(([k, v]) => (
            <div key={k} className="v-sheet-pin-body" data-role="recipe-diagnostics-capability" data-key={k}>
              <strong>{k}</strong>: {String(v)}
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

// parking2 §6.6 / §8.4 — Verse stats sheet. Now fetches the live
// /verses/:id/analytics/summary endpoint with a window selector. Local
// counts (rooms / channels / members / pins / pending access / setup
// completion) still render alongside so a missing analytics backend
// still produces useful data. Per parking2 §10 a metric whose backend
// is unavailable renders `data-availability="unavailable"` rather than
// faking a zero.
function VerseStatsSheet({ payload, close, ctx }) {
  const {
    verseRooms,
    recipeState,
    rawPayload,
    verseManifest,
    routeState,
  } = useVerse();

  const featureKey = payload?.feature === "channel_stats" ? "channel_stats" : "verse_stats";
  const recipeKey = resolveRecipeKeyFromRuntime({ manifest: verseManifest, rawPayload, payload });
  const recipeAware = featureKey !== "channel_stats" && isSoftPresenceRecipe(recipeKey);
  const activeChannelId = Number(routeState?.activeChannelId || 0) || null;

  const [window, setWindow] = useState("7d");
  const [busy, setBusy]     = useState(false);
  const [error, setError]   = useState("");
  const [summary, setSummary] = useState(null);
  const [recipeContext, setRecipeContext] = useState(null);

  const allowedFetch = ctx?.isOwner
    || String(ctx?.currentUserRole || "").toLowerCase() === "mod"
    || String(ctx?.currentUserRole || "").toLowerCase() === "moderator";

  const reload = useCallback(async () => {
    if (!allowedFetch || !ctx?.verseId) return;
    setBusy(true);
    setError("");
    try {
      if (recipeAware) {
        const next = await fetchRecipeLiveContext({
          axiosClient: axios,
          verseId: ctx.verseId,
          recipeKey,
          role: ctx?.currentUserRole || null,
        });
        setRecipeContext(next);
        setSummary(null);
        return;
      }
      const url = featureKey === "channel_stats" && activeChannelId
        ? `/verses/${ctx.verseId}/channels/${activeChannelId}/analytics?window=${encodeURIComponent(window)}`
        : `/verses/${ctx.verseId}/analytics/summary?window=${encodeURIComponent(window)}`;
      const res = await axios.get(url);
      setSummary(res.data?.summary || null);
    } catch (e) {
      setError(e?.response?.data?.error || "Failed to load analytics");
      setSummary(null);
    } finally {
      setBusy(false);
    }
  }, [allowedFetch, ctx?.verseId, ctx?.currentUserRole, featureKey, activeChannelId, window, recipeAware, recipeKey]);

  useEffect(() => { reload(); }, [reload]);

  const channelCount = useMemo(() => {
    if (!Array.isArray(verseRooms)) return 0;
    return verseRooms.reduce((sum, r) => {
      if (!r || !Array.isArray(r.channels)) return sum;
      return sum + r.channels.length;
    }, 0);
  }, [verseRooms]);

  const pendingAccess = useMemo(() => {
    const list = Array.isArray(recipeState?.access_requests) ? recipeState.access_requests : [];
    return list.filter((r) => String(r?.status || "pending").toLowerCase() === "pending").length;
  }, [recipeState?.access_requests]);

  const completedSetup = useMemo(() => {
    const list = Array.isArray(recipeState?.setup_tasks) ? recipeState.setup_tasks : [];
    return list.filter((t) => !!t?.completed_at || !!t?.completed || !!t?.done).length;
  }, [recipeState?.setup_tasks]);

  const pinCount = useMemo(() => {
    return Array.isArray(recipeState?.pins) ? recipeState.pins.length : 0;
  }, [recipeState?.pins]);

  const memberCount = useMemo(() => {
    const list = rawPayload?.verse?.members;
    return Array.isArray(list) ? list.length : 0;
  }, [rawPayload?.verse?.members]);

  function metric(name) {
    const m = summary?.metrics?.[name];
    if (!m) return { available: false, value: 0 };
    return { available: m.available !== false, value: Number(m.value || 0) };
  }

  const recipeRows = useMemo(
    () => (recipeAware && recipeContext ? buildRecipeStatsRows(recipeContext) : []),
    [recipeAware, recipeContext],
  );

  const rows = recipeAware
    ? recipeRows
    : featureKey === "channel_stats"
    ? [
        { key: "channel.id",              value: activeChannelId == null ? "(none)" : String(activeChannelId), available: true },
        { key: "channel.pins.local",      value: String(
          Array.isArray(recipeState?.pins)
            ? recipeState.pins.filter((p) => Number(p?.channel_id) === Number(activeChannelId)).length
            : 0,
        ), available: true },
        { key: "channel.messages",        ...renderMetric(metric("messages")) },
        { key: "channel.active_senders",  ...renderMetric(metric("active_senders")) },
        { key: "channel.pins.server",     ...renderMetric(metric("pins")) },
      ]
    : [
        { key: "rooms.count",            value: String(Array.isArray(verseRooms) ? verseRooms.length : 0), available: true },
        { key: "channels.count.local",   value: String(channelCount), available: true },
        { key: "members.count",          value: String(memberCount), available: true },
        { key: "pins.count.local",       value: String(pinCount), available: true },
        { key: "access.pending",         value: String(pendingAccess), available: true },
        { key: "setup.completed",        value: String(completedSetup), available: true },
        { key: "messages",               ...renderMetric(metric("messages")) },
        { key: "active_senders",         ...renderMetric(metric("active_senders")) },
        { key: "channels",               ...renderMetric(metric("channels")) },
        { key: "pins.server",            ...renderMetric(metric("pins")) },
        { key: "open_reports",           ...renderMetric(metric("open_reports")) },
        { key: "resolved_reports",       ...renderMetric(metric("resolved_reports")) },
        { key: "access_requests.server", ...renderMetric(metric("access_requests")) },
      ];

  return (
    <div
      className="v-sheet-body"
      data-role="verse-stats-sheet"
      data-stats-feature={featureKey}
      data-stats-recipe={recipeAware ? recipeKey : "generic"}
    >
      <div className="v-sheet-row" data-role="verse-stats-controls">
        {recipeAware ? (
          <div className="v-sheet-hint" data-role="verse-stats-recipe-context">
            Live recipe read model.
          </div>
        ) : (
          <>
            <label className="v-sheet-label">Window</label>
            <select
              className="v-sheet-input"
              value={window}
              data-role="verse-stats-window"
              onChange={(e) => { setWindow(e.target.value); setTimeout(reload, 0); }}
              disabled={busy}
            >
              <option value="24h">Last 24h</option>
              <option value="7d">Last 7 days</option>
              <option value="30d">Last 30 days</option>
              <option value="all">All time</option>
            </select>
          </>
        )}
        <button
          type="button"
          className="v-sheet-btn secondary"
          onClick={reload}
          disabled={busy || !allowedFetch}
          data-role="verse-stats-reload"
        >
          {busy ? "Loading…" : "Reload"}
        </button>
      </div>
      {!allowedFetch && (
        <div className="v-sheet-row v-sheet-hint">
          Live analytics are visible to owners and moderators only.
        </div>
      )}
      {error && (
        <div className="v-sheet-row v-sheet-hint" data-role="verse-stats-error">
          {error}
        </div>
      )}
      <div className="v-sheet-row" data-role="verse-stats-list">
        {recipeAware && rows.length === 0 && !busy && (
          <div
            className="v-sheet-pin-body"
            data-role="verse-stats-row"
            data-key="recipe_context"
            data-availability="unavailable"
          >
            <strong>recipe_context</strong>: unavailable
          </div>
        )}
        {rows.map((r) => (
          <div
            key={r.key}
            className="v-sheet-pin-body"
            data-role="verse-stats-row"
            data-key={r.key}
            data-availability={r.available === false ? "unavailable" : "live"}
          >
            <strong>{recipeAware ? r.label : r.key}</strong>: {recipeAware ? rowValue(r) : r.value}
          </div>
        ))}
      </div>
      <div className="v-sheet-foot">
        <button type="button" className="v-sheet-btn primary" onClick={close}>Close</button>
      </div>
    </div>
  );
}

function renderMetric(m) {
  if (!m || m.available === false) return { value: "unavailable", available: false };
  return { value: String(m.value), available: true };
}

// parking2 §6.2 / §8.2 — Live moderation queue. Fetches
// /verses/:id/moderation/reports. Owners and mods can mark reviewing,
// resolve, dismiss, or escalate; only owners can resolve/dismiss an
// escalated report (also enforced server-side). When the backend
// returns `available: false` (table not migrated yet) the sheet shows
// the honest unavailable state instead of fake data.
function ModerationQueueSheet({ ctx, close }) {
  const { emitIntent } = useVerse();
  const allowed = ctx?.isOwner
    || String(ctx?.currentUserRole || "").toLowerCase() === "mod"
    || String(ctx?.currentUserRole || "").toLowerCase() === "moderator";

  // parking3 §15.6 — moderation queue entry point into the account
  // overlay. Reports carry `reported_user_id` and (when scoped to a
  // user) enough display info to seed the card without a fetch. The
  // overlay renders the seed-only state when `subaccount_id` is null
  // (same path as access-request applicants).
  const openReportedAccount = useCallback((report) => {
    if (!report?.reported_user_id) return;
    emitIntent({
      type: "OPEN_CHANNEL_HUB_ACCOUNT",
      from: "ModerationQueueSheet",
      payload: {
        member: {
          id: report.reported_user_id,
          subaccount_id: report.reported_subaccount_id || null,
          display_name: report.reported_display_name || `user #${report.reported_user_id}`,
          role: "reported",
          badges: [],
        },
      },
    });
  }, [emitIntent]);

  // Post reports store the post id in `message_id` (the table has no post
  // column). Let moderators open the reported post to review it.
  const openReportedPost = useCallback((report) => {
    const postId = report?.message_id;
    if (!postId) return;
    close?.();
    emitIntent({
      type: "OPEN_POST_FOCUS",
      from: "ModerationQueueSheet",
      payload: { postId, verseType: ctx?.verseType || null },
      meta: { source: "moderation_queue_review" },
    });
  }, [emitIntent, close, ctx?.verseType]);

  const [statusFilter, setStatusFilter] = useState("open");
  const [busy, setBusy]       = useState(false);
  const [error, setError]     = useState("");
  const [available, setAvailable] = useState(true);
  const [reports, setReports]   = useState([]);
  const [actingId, setActingId] = useState(null);
  const resourceSnapshotRows = useCallback((report) => (
    resourceSnapshotDisplayRows(report?.resource_snapshot || report?.resourceSnapshot || report?.metadata?.resource_snapshot)
  ), []);

  const reload = useCallback(async () => {
    if (!allowed || !ctx?.verseId) return;
    setBusy(true);
    setError("");
    try {
      const q = statusFilter && statusFilter !== "all"
        ? `?status=${encodeURIComponent(statusFilter)}`
        : "";
      const res = await axios.get(`/verses/${ctx.verseId}/moderation/reports${q}`);
      setAvailable(res.data?.available !== false);
      setReports(Array.isArray(res.data?.reports) ? res.data.reports : []);
    } catch (e) {
      setError(e?.response?.data?.error || "Failed to load reports");
      setReports([]);
    } finally {
      setBusy(false);
    }
  }, [allowed, ctx?.verseId, statusFilter]);

  useEffect(() => { reload(); }, [reload]);

  // R4 — `resolutionAction` ("remove_target" | "restore_target") rides along
  // when an owner/mod resolves a resource report; the backend applies the
  // verse_resources.moderation_status change (ignored for non-resource targets).
  const act = useCallback(async (report, nextStatus, resolutionAction = null) => {
    if (!ctx?.verseId || !report?.id || actingId) return;
    setActingId(report.id);
    setError("");
    try {
      const patch = {};
      if (nextStatus) patch.status = nextStatus;
      if (resolutionAction) patch.resolution_action = resolutionAction;
      await axios.patch(`/verses/${ctx.verseId}/moderation/reports/${report.id}`, patch);
      await reload();
    } catch (e) {
      setError(e?.response?.data?.error || "Action failed");
    } finally {
      setActingId(null);
    }
  }, [ctx?.verseId, actingId, reload]);

  if (!allowed) {
    return (
      <div className="v-sheet-body">
        <div className="v-sheet-row" data-role="sheet-locked">
          Only owners and moderators can review the moderation queue.
        </div>
        <div className="v-sheet-foot">
          <button type="button" className="v-sheet-btn primary" onClick={close}>Close</button>
        </div>
      </div>
    );
  }

  return (
    <div
      className="v-sheet-body"
      data-role="moderation-queue-sheet"
      data-availability={available ? "live" : "unavailable"}
    >
      <div className="v-sheet-row" data-role="moderation-queue-controls">
        <label className="v-sheet-label">Status</label>
        <select
          className="v-sheet-input"
          value={statusFilter}
          data-role="moderation-queue-filter"
          onChange={(e) => setStatusFilter(e.target.value)}
          disabled={busy}
        >
          <option value="open">Open</option>
          <option value="reviewing">Reviewing</option>
          <option value="escalated">Escalated</option>
          <option value="resolved">Resolved</option>
          <option value="dismissed">Dismissed</option>
          <option value="all">All</option>
        </select>
        <button
          type="button"
          className="v-sheet-btn secondary"
          onClick={reload}
          disabled={busy}
          data-role="moderation-queue-reload"
        >
          {busy ? "Loading…" : "Reload"}
        </button>
      </div>
      {!available && (
        <div className="v-sheet-row v-sheet-hint" data-role="moderation-queue-unavailable">
          Moderation backend tables are not migrated in this environment.
          Once the 062_channel_hub_moderation_audit migration is applied,
          reports will appear here.
        </div>
      )}
      {error && (
        <div className="v-sheet-row v-sheet-hint" data-role="moderation-queue-error">
          {error}
        </div>
      )}
      {available && reports.length === 0 && !busy && (
        <div className="v-sheet-row" data-role="moderation-queue-empty">
          No reports for this filter.
        </div>
      )}
      {available && reports.length > 0 && (
        <div className="v-sheet-row" data-role="moderation-queue-list">
          {reports.map((r) => {
            const snapshotRows = resourceSnapshotRows(r);
            return (
              <div
                key={`report-${r.id}`}
                className="v-sheet-pin-body"
                data-role="moderation-queue-row"
                data-report-id={r.id}
                data-status={r.status}
                data-target-type={r.target_type}
              >
                <strong>
                  #{r.id} · {r.target_type} · {r.reason}
                </strong>
                <div data-role="moderation-queue-meta">
                  status: {r.status} · severity: {r.severity}
                  {r.target_type === "post" && r.message_id ? ` · post: ${r.message_id}` : ""}
                  {r.target_type === "resource" && r.message_id ? ` · resource: ${r.message_id}` : ""}
                  {r.channel_id ? ` · channel: ${r.channel_id}` : ""}
                  {r.reported_user_id ? ` · user: ${r.reported_user_id}` : ""}
                  {r.reporter_user_id ? ` · by: ${r.reporter_user_id}` : ""}
                </div>
                {snapshotRows.length > 0 ? (
                  <div className="v-sheet-resourceSnapshot" data-role="moderation-resource-snapshot">
                    {snapshotRows.map((row) => (
                      <span key={row.key}>
                        <strong>{row.label}</strong> {row.value}
                      </span>
                    ))}
                  </div>
                ) : null}
                {r.details && (
                  <div data-role="moderation-queue-details">{r.details}</div>
                )}
              <div data-role="moderation-queue-actions" className="v-sheet-foot">
                {r.target_type === "post" && r.message_id ? (
                  <button
                    type="button"
                    className="v-sheet-btn secondary"
                    data-action="view-post"
                    onClick={() => openReportedPost(r)}
                    title="Open the reported post to review it"
                  >
                    View post
                  </button>
                ) : null}
                {r.reported_user_id ? (
                  <button
                    type="button"
                    className="v-sheet-btn secondary"
                    data-action="view-account"
                    onClick={() => openReportedAccount(r)}
                    title="Open reported member's account card"
                  >
                    View account
                  </button>
                ) : null}
                {r.status === "open" && (
                  <button
                    type="button"
                    className="v-sheet-btn secondary"
                    onClick={() => act(r, "reviewing")}
                    disabled={actingId === r.id}
                    data-action="mark-reviewing"
                  >
                    Mark reviewing
                  </button>
                )}
                {(r.status === "open" || r.status === "reviewing") && (
                  <>
                    <button
                      type="button"
                      className="v-sheet-btn secondary"
                      onClick={() => act(r, "dismissed")}
                      disabled={actingId === r.id}
                      data-action="dismiss"
                    >
                      Dismiss
                    </button>
                    <button
                      type="button"
                      className="v-sheet-btn secondary"
                      onClick={() => act(r, "escalated")}
                      disabled={actingId === r.id}
                      data-action="escalate"
                    >
                      Escalate
                    </button>
                    <button
                      type="button"
                      className="v-sheet-btn primary"
                      onClick={() => act(r, "resolved")}
                      disabled={actingId === r.id}
                      data-action="resolve"
                    >
                      Resolve
                    </button>
                    {r.target_type === "resource" && (
                      <button
                        type="button"
                        className="v-sheet-btn danger"
                        onClick={() => act(r, "resolved", "remove_target")}
                        disabled={actingId === r.id}
                        data-action="resolve-remove-resource"
                        title="Resolve and remove this resource from the Verse"
                      >
                        Resolve &amp; remove resource
                      </button>
                    )}
                  </>
                )}
                {r.target_type === "resource"
                  && (r.status === "resolved" || r.status === "dismissed") && (
                  <button
                    type="button"
                    className="v-sheet-btn secondary"
                    onClick={() => act(r, null, "restore_target")}
                    disabled={actingId === r.id}
                    data-action="restore-resource"
                    title="Restore this resource (clear the moderation removal)"
                  >
                    Restore resource
                  </button>
                )}
                {r.status === "escalated" && ctx?.isOwner && (
                  <>
                    <button
                      type="button"
                      className="v-sheet-btn secondary"
                      onClick={() => act(r, "dismissed")}
                      disabled={actingId === r.id}
                      data-action="dismiss"
                    >
                      Dismiss
                    </button>
                    <button
                      type="button"
                      className="v-sheet-btn primary"
                      onClick={() => act(r, "resolved")}
                      disabled={actingId === r.id}
                      data-action="resolve"
                    >
                      Resolve
                    </button>
                  </>
                )}
                </div>
              </div>
            );
          })}
        </div>
      )}
      <div className="v-sheet-foot">
        <button type="button" className="v-sheet-btn primary" onClick={close}>Close</button>
      </div>
    </div>
  );
}

// parking2 §8.1 — Report target sheet. Members and owners both use this
// to file a report about a message / channel / user / verse. Payload
// shape: { target_type, channel_id?, room_id?, message_id?,
// reported_user_id?, contextLabel? }. POSTs to
// /verses/:id/moderation/reports.
const REPORT_REASONS = [
  { value: "spam",            label: "Spam" },
  { value: "harassment",      label: "Harassment" },
  { value: "hate",            label: "Hate" },
  { value: "sexual_content",  label: "Sexual content" },
  { value: "violence",        label: "Violence" },
  { value: "scam",            label: "Scam / fraud" },
  { value: "off_topic",       label: "Off-topic" },
  { value: "other",           label: "Other" },
];

function ReportTargetSheet({ payload, close, ctx }) {
  const targetType = String(payload?.target_type || "message");
  const contextLabel = payload?.contextLabel || null;
  const [reason, setReason]   = useState("spam");
  const [details, setDetails] = useState("");
  const [busy, setBusy]       = useState(false);
  const [error, setError]     = useState("");
  const [submitted, setSubmitted] = useState(false);

  const onSubmit = async () => {
    if (busy || !ctx?.verseId) return;
    setBusy(true);
    setError("");
    try {
      const body = {
        target_type: targetType,
        reason,
        details: details.trim() || null,
      };
      if (payload?.channel_id) body.channel_id = payload.channel_id;
      if (payload?.room_id) body.room_id = payload.room_id;
      if (payload?.message_id != null) body.message_id = payload.message_id;
      if (payload?.post_id != null) body.post_id = payload.post_id;
      if (payload?.reported_user_id) body.reported_user_id = payload.reported_user_id;
      // R4 — resource reports carry placement context (link/scope/channel +
      // surface). The backend merges it into the snapshot's reported_from; the
      // moderation target stays the resource.
      if (payload?.context && typeof payload.context === "object") body.context = payload.context;
      const res = await axios.post(`/verses/${ctx.verseId}/moderation/reports`, body);
      if (res.data?.available === false) {
        setError("Reporting backend is not available in this environment yet.");
      } else {
        setSubmitted(true);
      }
    } catch (e) {
      setError(e?.response?.data?.error || "Failed to submit report");
    } finally {
      setBusy(false);
    }
  };

  if (submitted) {
    return (
      <div className="v-sheet-body" data-role="report-target-sheet" data-state="submitted">
        <div className="v-sheet-row" data-role="report-success">
          Thanks. Your report has been sent to the verse moderators.
        </div>
        <div className="v-sheet-foot">
          <button type="button" className="v-sheet-btn primary" onClick={close}>Close</button>
        </div>
      </div>
    );
  }

  return (
    <div className="v-sheet-body" data-role="report-target-sheet" data-target-type={targetType}>
      <div className="v-sheet-row v-sheet-hint">
        Reporting: <strong>{contextLabel || targetType}</strong>. A verse
        moderator will review this.
      </div>
      <div className="v-sheet-row">
        <label className="v-sheet-label">Reason</label>
        <select
          className="v-sheet-input"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          disabled={busy}
          data-role="report-reason"
        >
          {REPORT_REASONS.map((r) => (
            <option key={r.value} value={r.value}>{r.label}</option>
          ))}
        </select>
      </div>
      <div className="v-sheet-row">
        <label className="v-sheet-label">Details (optional)</label>
        <textarea
          className="v-sheet-input"
          value={details}
          onChange={(e) => setDetails(e.target.value.slice(0, 2000))}
          rows={4}
          disabled={busy}
          data-role="report-details"
          placeholder="Add context for the moderator (optional)"
        />
      </div>
      {error && (
        <div className="v-sheet-row v-sheet-hint" data-role="report-error">{error}</div>
      )}
      <div className="v-sheet-foot">
        <button type="button" className="v-sheet-btn secondary" onClick={close} disabled={busy}>
          Cancel
        </button>
        <button
          type="button"
          className="v-sheet-btn primary"
          onClick={onSubmit}
          disabled={busy}
          data-role="report-submit"
        >
          {busy ? "Sending…" : "Send report"}
        </button>
      </div>
    </div>
  );
}

// parking2 §8.3 — Audit history sheet. Owner-only verse audit events.
function AuditHistorySheet({ close, ctx }) {
  const [busy, setBusy]   = useState(false);
  const [error, setError] = useState("");
  const [available, setAvailable] = useState(true);
  const [events, setEvents] = useState([]);

  const reload = useCallback(async () => {
    if (!ctx?.verseId) return;
    if (!ctx?.isOwner) return;
    setBusy(true);
    setError("");
    try {
      const res = await axios.get(`/verses/${ctx.verseId}/audit/events?limit=50`);
      setAvailable(res.data?.available !== false);
      setEvents(Array.isArray(res.data?.events) ? res.data.events : []);
    } catch (e) {
      setError(e?.response?.data?.error || "Failed to load audit history");
      setEvents([]);
    } finally {
      setBusy(false);
    }
  }, [ctx?.verseId, ctx?.isOwner]);

  useEffect(() => { reload(); }, [reload]);

  if (!ctx?.isOwner) {
    return (
      <div className="v-sheet-body">
        <div className="v-sheet-row" data-role="sheet-locked">
          Only the verse owner can review audit history.
        </div>
        <div className="v-sheet-foot">
          <button type="button" className="v-sheet-btn primary" onClick={close}>Close</button>
        </div>
      </div>
    );
  }

  return (
    <div
      className="v-sheet-body"
      data-role="audit-history-sheet"
      data-availability={available ? "live" : "unavailable"}
    >
      <div className="v-sheet-row v-sheet-hint">
        Audit history: most recent verse-scoped events first. Records start
        from when the audit table was migrated; older actions are not
        backfilled.
      </div>
      {!available && (
        <div className="v-sheet-row v-sheet-hint" data-role="audit-history-unavailable">
          Audit table is not available in this environment yet. Apply
          migration 062_channel_hub_moderation_audit and reload.
        </div>
      )}
      {error && (
        <div className="v-sheet-row v-sheet-hint" data-role="audit-history-error">
          {error}
        </div>
      )}
      <div className="v-sheet-row">
        <button
          type="button"
          className="v-sheet-btn secondary"
          onClick={reload}
          disabled={busy}
          data-role="audit-history-reload"
        >
          {busy ? "Loading…" : "Reload"}
        </button>
      </div>
      {available && events.length === 0 && !busy && (
        <div className="v-sheet-row" data-role="audit-history-empty">
          No audit events yet.
        </div>
      )}
      {events.length > 0 && (
        <div className="v-sheet-row" data-role="audit-history-list">
          {events.map((ev) => (
            <div
              key={`audit-${ev.id}`}
              className="v-sheet-pin-body"
              data-role="audit-history-row"
              data-event-type={ev.event_type}
              data-event-id={ev.id}
            >
              <strong>{ev.event_type}</strong> — {ev.summary}
              <div data-role="audit-history-meta">
                {new Date(ev.created_at).toLocaleString()}
                {ev.actor_user_id ? ` · actor: ${ev.actor_user_id}` : ""}
                {ev.entity_type ? ` · ${ev.entity_type}` : ""}
                {ev.entity_id ? `: ${ev.entity_id}` : ""}
              </div>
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

// parking2 §3.5 — Restricted channels review. Lists channels whose
// read/write policy is anything other than public. Honest empty state
// when no such channels exist; never fakes data.
function RestrictedChannelsSheet({ ctx, close }) {
  const { verseRooms } = useVerse();

  const restricted = useMemo(() => {
    const list = [];
    if (!Array.isArray(verseRooms)) return list;
    for (const room of verseRooms) {
      const channels = Array.isArray(room?.channels) ? room.channels : [];
      for (const ch of channels) {
        if (!ch) continue;
        const read  = String(ch.read_policy  || ch.readPolicy  || "public").toLowerCase();
        const write = String(ch.write_policy || ch.writePolicy || "public").toLowerCase();
        if (read !== "public" || write !== "public") {
          list.push({
            id:    ch.id,
            label: `#${ch.name || ch.slug || ch.id}`,
            room:  room?.name || room?.slug || "",
            read,
            write,
          });
        }
      }
    }
    return list;
  }, [verseRooms]);

  if (!ctx?.isOwner) {
    return (
      <div className="v-sheet-body">
        <div className="v-sheet-row" data-role="sheet-locked">
          Only the verse owner can review restricted channels.
        </div>
        <div className="v-sheet-foot">
          <button type="button" className="v-sheet-btn primary" onClick={close}>Close</button>
        </div>
      </div>
    );
  }

  return (
    <div className="v-sheet-body" data-role="restricted-channels-sheet">
      <div className="v-sheet-row v-sheet-hint">
        Channels with non-public read or write policies. Listed from the
        currently hydrated room/channel data; no server audit endpoint
        exists yet.
      </div>
      {restricted.length === 0 && (
        <div className="v-sheet-row" data-role="restricted-channels-empty">
          No restricted channels found.
        </div>
      )}
      {restricted.length > 0 && (
        <div className="v-sheet-row" data-role="restricted-channels-list">
          {restricted.map((ch) => (
            <div
              key={`rch-${ch.id}`}
              className="v-sheet-pin-body"
              data-role="restricted-channels-row"
              data-channel-id={ch.id}
              data-read={ch.read}
              data-write={ch.write}
            >
              <strong>{ch.label}</strong> · room {ch.room || "(none)"} · read:{ch.read} · write:{ch.write}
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
  memberList:         { title: "Members",                Component: MemberListSheet },
  memberModeration:   { title: "Member tools",           Component: MemberModerationSheet },
  supportStatus:      { title: "Support status",         Component: SupportStatusSheet },
  recipeDiagnostics:  { title: "Recipe diagnostics",     Component: RecipeDiagnosticsSheet },
  verseStats:         { title: "Verse activity",         Component: VerseStatsSheet },
  moderationQueue:    { title: "Moderation queue",       Component: ModerationQueueSheet },
  restrictedChannels: { title: "Restricted channels",    Component: RestrictedChannelsSheet },
  reportTarget:       { title: "Report",                 Component: ReportTargetSheet },
  auditHistory:       { title: "Audit history",          Component: AuditHistorySheet },
};

export function getActionSheetRegistry() {
  return SHEET_REGISTRY;
}

export default function ActionSheetBlock({ sheet, payload, title }) {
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
  } = useVerse();

  const closeRef = useRef(false);
  const close = useCallback(() => {
    if (closeRef.current) return;
    closeRef.current = true;
    emitIntent({ type: "CLOSE_OVERLAY", from: "ActionSheetBlock" });
  }, [emitIntent]);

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

  const ctx = useMemo(() => ({
    verseId,
    verseType: verseRuntime?.verseType || userSubAccount?.versetype || null,
    isOwner: String(currentUserRole || "").toLowerCase() === "owner",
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
  }), [verseId, verseRuntime?.verseType, userSubAccount, patchUserSubAccount, currentUserRole, verseRooms, activeRoom, routeState, emitIntent]);

  const entry = SHEET_REGISTRY[sheet] || null;
  const Component = entry?.Component || null;
  const resolvedTitle = title || entry?.title || "Action";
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
            aria-label="Close"
            data-role="sheet-close"
          >
            ×
          </button>
        </div>
      )}
      {Component ? (
        <Component payload={payload || {}} ctx={ctx} close={close} refresh={refresh} />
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
