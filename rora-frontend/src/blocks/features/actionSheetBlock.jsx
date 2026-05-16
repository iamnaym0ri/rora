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
import { useCallback, useMemo, useRef, useState } from "react";
import axios from "../../axios.jsx";
import { useVerse } from "../../verseContext.js";
import CommandPanelBlock from "./commandPanelBlock.jsx";
import "../../verse.css";

// ─── Sheet registry ────────────────────────────────────────────────────────
// Implementations live below. Each is a small functional component that
// receives `{ payload, ctx, close, refresh }` and returns sheet content.
// Adding a new sheet = register here + add the component.

function InviteSheet({ payload, ctx, close }) {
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

function CreateChatroomSheet({ payload, ctx, close, refresh }) {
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
function AccessRequestsSheet({ payload, ctx, close }) {
  const { recipeState, emitIntent } = useVerse();
  const requests = useMemo(() => {
    const all = Array.isArray(recipeState?.access_requests) ? recipeState.access_requests : [];
    return all.slice().sort((a, b) => {
      const rank = (s) => (s === "pending" ? 0 : s === "approved" ? 1 : 2);
      return rank(a?.status) - rank(b?.status);
    });
  }, [recipeState?.access_requests]);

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
            <div
              key={req.id}
              className="v-sheet-pin-item"
              data-role="access-request-item"
              data-status={req.status || "pending"}
              data-request-id={req.id}
            >
              <div className="v-sheet-pin-kind">
                {String(req.status || "pending").toUpperCase()} · channel #{req.channel_id}
              </div>
              {req.note && <div className="v-sheet-pin-body">{req.note}</div>}
              <div className="v-sheet-pin-body" style={{ opacity: 0.7 }}>
                Requested by user #{req.user_id}
              </div>
              {String(req.status || "pending") === "pending" && (
                <div className="v-sheet-foot" style={{ marginTop: 8 }}>
                  <button
                    type="button"
                    className="v-sheet-btn secondary"
                    data-role="access-request-deny"
                    onClick={() => dispatch("DENY_ACCESS_REQUEST", req)}
                  >
                    Deny
                  </button>
                  <button
                    type="button"
                    className="v-sheet-btn primary"
                    data-role="access-request-approve"
                    onClick={() => dispatch("APPROVE_ACCESS_REQUEST", req)}
                  >
                    Approve
                  </button>
                </div>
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
function DesignCustomizeSheet({ payload, ctx, close }) {
  const { verseManifest, refetchVerse } = useVerse();
  const recipe = verseManifest?.recipe || null;
  const allow = (recipe && recipe.allowedDesignControls) || null;
  const current = (recipe && recipe.designProfile) || {};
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
      // Attempt to PATCH the verse with the new designProfile. This
      // requires the verse-update endpoint to accept builder_config
      // partials; if it 404s/501s, we surface a preview-only message
      // (the tokens still preview live via verseManifest after refetch).
      const submitProfile = preset ? { preset, ...profile } : { ...profile };
      await axios.patch(`/verses/${ctx.verseId}/admin/config`, {
        builder_config: { designProfile: submitProfile },
      });
      if (typeof refetchVerse === "function") {
        await refetchVerse().catch(() => {});
      }
      ctx.completeSetupTask?.("customize-design");
      setDone(true);
    } catch (e) {
      const code = e?.response?.status;
      if (code === 501 || code === 404) {
        setError("Design preview saved locally. Server persistence for design changes lands in the next build.");
      } else {
        setError(e?.response?.data?.error || "Couldn't save design.");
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
      <div className="v-sheet-row">
        <label className="v-sheet-label">Apply preset</label>
        <select
          className="v-sheet-input"
          value={preset}
          onChange={(e) => setPreset(e.target.value)}
          disabled={busy}
          data-role="design-preset"
        >
          <option value="">(custom — no preset)</option>
          {presets.map((key) => (
            <option key={key} value={key}>{key}</option>
          ))}
        </select>
      </div>
      {Array.isArray(allow.palette)     && renderSelect("palette",     allow.palette,     "Palette")}
      {Array.isArray(allow.surface)     && renderSelect("surface",     allow.surface,     "Surface")}
      {Array.isArray(allow.density)     && renderSelect("density",     allow.density,     "Density")}
      {Array.isArray(allow.typography)  && renderSelect("typography",  allow.typography,  "Typography")}
      {Array.isArray(allow.railStyle)   && renderSelect("railStyle",   allow.railStyle,   "Rail style")}
      {Array.isArray(allow.channelRowStyle) && renderSelect("channelRowStyle", allow.channelRowStyle, "Channel row")}
      {Array.isArray(allow.memberRailStyle) && renderSelect("memberRailStyle", allow.memberRailStyle, "Member rail")}
      {Array.isArray(allow.navigationSkin)  && renderSelect("navigationSkin",  allow.navigationSkin,  "Navigation")}
      {allow.accent && allow.accent.type === "hex" && (
        <div className="v-sheet-row">
          <label className="v-sheet-label">Accent override (#RRGGBB)</label>
          <input
            type="text"
            className="v-sheet-input"
            value={profile.accent || ""}
            maxLength={7}
            onChange={(e) => setProfile((p) => ({ ...p, accent: e.target.value || undefined }))}
            placeholder="leave blank to use palette accent"
            disabled={busy}
            data-role="design-accent"
          />
        </div>
      )}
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
        <button type="button" className="v-sheet-btn secondary" onClick={close} disabled={busy}>Close</button>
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
};

export function getActionSheetRegistry() {
  return SHEET_REGISTRY;
}

export default function ActionSheetBlock({ sheet, payload, title }) {
  const {
    emitIntent,
    verseId,
    currentUserRole,
    verseRooms,
    routeState,
    refreshVerseRooms,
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
      } catch (_e) { /* swallow — best-effort refresh */ }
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
    isOwner: String(currentUserRole || "").toLowerCase() === "owner",
    currentUserRole,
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
  }), [verseId, currentUserRole, verseRooms, activeRoom, routeState, emitIntent]);

  const entry = SHEET_REGISTRY[sheet] || null;
  const Component = entry?.Component || null;
  const resolvedTitle = title || entry?.title || "Action";

  return (
    <div className="v-sheet" data-role="action-sheet" data-sheet={sheet || "unknown"}>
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
