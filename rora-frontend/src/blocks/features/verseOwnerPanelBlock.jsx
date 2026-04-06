import { useCallback, useEffect, useMemo, useState } from "react";
import { useVerse } from "../../verseContext.js";
import axios from "../../axios.jsx";
import "../../verse.css";

const TONES = [
  { key: "intimate",   label: "Intimate" },
  { key: "expressive", label: "Expressive" },
  { key: "archival",   label: "Archival" },
  { key: "electric",   label: "Electric" },
];

const PRIVACY_OPTIONS = [
  { key: "invite_only", label: "Invite Only" },
  { key: "unlisted",    label: "Unlisted" },
];

export default function VerseOwnerPanelBlock({ verseId: verseIdProp }) {
  const ctx = useVerse();
  const emitIntent = ctx?.emitIntent;
  const verseId = verseIdProp || ctx?.verseId;
  const memberCount = ctx?.memberCount;
  const verseName = ctx?.verseName;
  const isOwner = ctx?.currentUserRole === "owner";
  const refetchVerse = ctx?.refetchVerse;
  const applyVerseUpdate = ctx?.applyVerseUpdate;

  // ── Invite state ──
  const [invite, setInvite] = useState(null);
  const [inviteLoading, setInviteLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [recentMembers, setRecentMembers] = useState([]);

  // ── Domain state ──
  const [editingName, setEditingName] = useState(false);
  const [editingTagline, setEditingTagline] = useState(false);
  const [nameVal, setNameVal] = useState("");
  const [taglineVal, setTaglineVal] = useState("");
  const [saving, setSaving] = useState(false);

  // ── Atmosphere state ──
  const [editingAtmo, setEditingAtmo] = useState(false);
  const [atmoTone, setAtmoTone] = useState("");
  const [atmoPrivacy, setAtmoPrivacy] = useState("");
  const [atmoSaving, setAtmoSaving] = useState(false);
  const [moderationAssist, setModerationAssist] = useState("off");
  const [moderationSaving, setModerationSaving] = useState(false);
  const [panelError, setPanelError] = useState("");

  // Read builder_config from ctx
  const builderConfig = useMemo(() => {
    // The verse object in context may carry builder_config or the compiled tone/privacy
    const v = ctx?.rawPayload?.verse || {};
    return v.builder_config || {
      name: v.name || verseName || "",
      tone: v.tone || "expressive",
      privacy: v.visibility || "invite_only",
      tagline: v.tagline || "",
    };
  }, [ctx?.rawPayload?.verse, verseName]);

  const governance = useMemo(() => {
    const mode = String(ctx?.rawPayload?.verse?.governance?.moderation?.roraAssist || "off").trim().toLowerCase();
    return {
      moderation: {
        roraAssist: mode === "on" ? "on" : "off",
      },
    };
  }, [ctx?.rawPayload?.verse?.governance]);

  // Init local vals from builder config
  useEffect(() => {
    setNameVal(builderConfig.name || "");
    setTaglineVal(builderConfig.tagline || "");
    setAtmoTone(builderConfig.tone || "expressive");
    setAtmoPrivacy(builderConfig.privacy || "invite_only");
  }, [builderConfig]);

  useEffect(() => {
    setModerationAssist(governance.moderation.roraAssist);
  }, [governance]);

  // ── Generate invite on mount ──
  const generateInvite = useCallback(async () => {
    if (!verseId) return;
    setInviteLoading(true);
    setPanelError("");
    try {
      const res = await axios.post(`/verses/${verseId}/invites`, { expires_in_days: 7 });
      setInvite(res.data);
    } catch (err) {
      setPanelError(err?.response?.data?.error || "Failed to generate invite link.");
    }
    setInviteLoading(false);
  }, [verseId]);

  useEffect(() => {
    generateInvite();
  }, [generateInvite]);

  const inviteUrl = useMemo(() => {
    if (!invite?.token) return null;
    return `${window.location.origin}/join/${invite.token}`;
  }, [invite?.token]);

  const copyInvite = useCallback(() => {
    if (!inviteUrl) return;
    navigator.clipboard.writeText(inviteUrl).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }, [inviteUrl]);

  const revokeInvite = useCallback(async () => {
    if (!verseId || !invite?.token) return;
    setPanelError("");
    try {
      await axios.delete(`/verses/${verseId}/invites/${invite.token}`);
      setInvite(null);
    } catch (err) {
      setPanelError(err?.response?.data?.error || "Failed to revoke invite.");
    }
  }, [verseId, invite?.token]);

  const expiresLabel = useMemo(() => {
    if (!invite?.expires_at) return null;
    const diff = new Date(invite.expires_at) - Date.now();
    if (diff <= 0) return "Expired";
    const days = Math.ceil(diff / 86400000);
    return `Expires in ${days} day${days === 1 ? "" : "s"}`;
  }, [invite?.expires_at]);

  const close = useCallback(() => {
    emitIntent?.({ type: "CLOSE_OVERLAY", from: "VerseOwnerPanel" });
  }, [emitIntent]);

  // ── Save domain edits ──
  const saveDomain = useCallback(async () => {
    if (!verseId || !isOwner) return;
    setSaving(true);
    setPanelError("");
    try {
      const res = await axios.patch(`/verses/${verseId}/admin/config`, {
        builder_config: { name: nameVal.trim(), tagline: taglineVal.trim() },
      });
      if (res.data?.verse) {
        applyVerseUpdate?.(res.data.verse);
      } else {
        await refetchVerse?.();
      }
      setEditingName(false);
      setEditingTagline(false);
    } catch (err) {
      setPanelError(err?.response?.data?.error || "Failed to update verse details.");
    }
    setSaving(false);
  }, [verseId, isOwner, nameVal, taglineVal, applyVerseUpdate, refetchVerse]);

  // ── Save atmosphere edits ──
  const saveAtmosphere = useCallback(async () => {
    if (!verseId || !isOwner) return;
    setAtmoSaving(true);
    setPanelError("");
    try {
      const res = await axios.patch(`/verses/${verseId}/admin/config`, {
        builder_config: { tone: atmoTone, privacy: atmoPrivacy },
      });
      if (res.data?.verse) {
        applyVerseUpdate?.(res.data.verse);
      } else {
        await refetchVerse?.();
      }
      setEditingAtmo(false);
      close();
    } catch (err) {
      setPanelError(err?.response?.data?.error || "Failed to update verse atmosphere.");
    }
    setAtmoSaving(false);
  }, [verseId, isOwner, atmoTone, atmoPrivacy, applyVerseUpdate, refetchVerse, close]);

  const saveModeration = useCallback(async () => {
    if (!verseId || !isOwner) return;
    setModerationSaving(true);
    setPanelError("");
    try {
      const res = await axios.patch(`/verses/${verseId}/admin/config`, {
        governance: {
          moderation: {
            roraAssist: moderationAssist,
          },
        },
      });
      if (res.data?.verse) {
        applyVerseUpdate?.(res.data.verse);
      } else {
        await refetchVerse?.();
      }
    } catch (err) {
      setPanelError(err?.response?.data?.error || "Failed to update moderation assist.");
    }
    setModerationSaving(false);
  }, [verseId, isOwner, moderationAssist, applyVerseUpdate, refetchVerse]);

  if (!isOwner) {
    return (
      <div className="vop-root">
        <div className="vop-header">
          <h2 className="vop-title">Your Verse</h2>
          <button className="vop-closeBtn" onClick={close} aria-label="Close panel">&times;</button>
        </div>
        <div className="vop-section">
          <p className="vop-muted">Only the verse owner can manage this panel.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="vop-root">
      <div className="vop-header">
        <h2 className="vop-title">Your Verse</h2>
        <button className="vop-closeBtn" onClick={close} aria-label="Close panel">&times;</button>
      </div>

      {panelError ? <div className="vop-error">{panelError}</div> : null}

      {/* ── SECTION 1: Your Domain ── */}
      <div className="vop-section">
        <h3 className="vop-sectionLabel">Your Domain</h3>

        <div className="vop-row">
          <span className="vop-rowLabel">Name</span>
          {editingName ? (
            <input
              className="vop-inlineInput"
              value={nameVal}
              onChange={e => setNameVal(e.target.value.slice(0, 40))}
              onBlur={() => { if (nameVal.trim()) saveDomain(); else setEditingName(false); }}
              onKeyDown={e => { if (e.key === "Enter") saveDomain(); if (e.key === "Escape") setEditingName(false); }}
              autoFocus
            />
          ) : (
            <button className="vop-rowValue vop-editable" onClick={() => setEditingName(true)}>
              {nameVal || "Untitled"}
            </button>
          )}
        </div>

        <div className="vop-row">
          <span className="vop-rowLabel">Tagline</span>
          {editingTagline ? (
            <input
              className="vop-inlineInput"
              value={taglineVal}
              onChange={e => setTaglineVal(e.target.value.slice(0, 100))}
              onBlur={() => saveDomain()}
              onKeyDown={e => { if (e.key === "Enter") saveDomain(); if (e.key === "Escape") setEditingTagline(false); }}
              autoFocus
            />
          ) : (
            <button className="vop-rowValue vop-editable" onClick={() => setEditingTagline(true)}>
              {taglineVal || "No tagline"}
            </button>
          )}
        </div>

        <div className="vop-row">
          <span className="vop-rowLabel">Members</span>
          <span className="vop-rowValue">{memberCount ?? "—"}</span>
        </div>

        <div className="vop-row">
          <span className="vop-rowLabel">Status</span>
          <span className="vop-rowValue vop-statusPill">Active</span>
        </div>
      </div>

      {/* ── SECTION 2: Invite ── */}
      <div className="vop-section">
        <h3 className="vop-sectionLabel">Invite People In</h3>

        {inviteLoading ? (
          <p className="vop-muted">Generating link…</p>
        ) : inviteUrl ? (
          <>
            <div className="vop-inviteRow">
              <span className="vop-inviteUrl">{inviteUrl}</span>
              <button className="vop-copyBtn" onClick={copyInvite}>
                {copied ? "Copied" : "Copy link"}
              </button>
            </div>
            {expiresLabel ? <p className="vop-muted">{expiresLabel}</p> : null}
            <div className="vop-inviteActions">
              <button className="vop-actionBtn" onClick={generateInvite}>New link</button>
              <button className="vop-actionBtn vop-actionBtn--danger" onClick={revokeInvite}>Revoke</button>
            </div>
          </>
        ) : (
          <div className="vop-inviteActions">
            <button className="vop-actionBtn" onClick={generateInvite}>Generate invite link</button>
          </div>
        )}
      </div>

      {/* ── SECTION 3: Atmosphere ── */}
      <div className="vop-section">
        <h3 className="vop-sectionLabel">Atmosphere</h3>

        {editingAtmo ? (
          <>
            <div className="vop-atmoField">
              <span className="vop-rowLabel">Tone</span>
              <div className="vop-atmoOptions">
                {TONES.map(t => (
                  <button
                    key={t.key}
                    className={`vop-atmoChip ${atmoTone === t.key ? "is-active" : ""}`}
                    onClick={() => setAtmoTone(t.key)}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="vop-atmoField">
              <span className="vop-rowLabel">Access</span>
              <div className="vop-atmoOptions">
                {PRIVACY_OPTIONS.map(p => (
                  <button
                    key={p.key}
                    className={`vop-atmoChip ${atmoPrivacy === p.key ? "is-active" : ""}`}
                    onClick={() => setAtmoPrivacy(p.key)}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="vop-atmoActions">
              <button className="vop-actionBtn" onClick={() => setEditingAtmo(false)}>Cancel</button>
              <button className="vop-actionBtn vop-actionBtn--primary" onClick={saveAtmosphere} disabled={atmoSaving}>
                {atmoSaving ? "Saving…" : "Save"}
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="vop-row">
              <span className="vop-rowLabel">Tone</span>
              <span className="vop-rowValue">{builderConfig.tone || "—"}</span>
            </div>
            <div className="vop-row">
              <span className="vop-rowLabel">Access</span>
              <span className="vop-rowValue">{(builderConfig.privacy || "—").replace("_", " ")}</span>
            </div>
            <button className="vop-actionBtn" onClick={() => setEditingAtmo(true)}>Edit atmosphere</button>
          </>
        )}
      </div>

      <div className="vop-section">
        <h3 className="vop-sectionLabel">Moderation Assist</h3>
        <div className="vop-row">
          <span className="vop-rowLabel">Rora assist</span>
          <span className="vop-rowValue">{governance.moderation.roraAssist === "on" ? "On" : "Off"}</span>
        </div>
        <p className="vop-muted">
          Off keeps normal posts, chat, and comments creator-governed. Public verse identity still follows the platform floor.
        </p>
        <div className="vop-atmoField">
          <div className="vop-atmoOptions">
            <button
              className={`vop-atmoChip ${moderationAssist === "off" ? "is-active" : ""}`}
              onClick={() => setModerationAssist("off")}
            >
              Off
            </button>
            <button
              className={`vop-atmoChip ${moderationAssist === "on" ? "is-active" : ""}`}
              onClick={() => setModerationAssist("on")}
            >
              On
            </button>
          </div>
        </div>
        <div className="vop-atmoActions">
          <button className="vop-actionBtn vop-actionBtn--primary" onClick={saveModeration} disabled={moderationSaving}>
            {moderationSaving ? "Saving…" : "Save moderation setting"}
          </button>
        </div>
      </div>
    </div>
  );
}
