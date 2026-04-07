import { useCallback, useEffect, useMemo, useState } from "react";
import { useVerse } from "../../verseContext.js";
import axios from "../../axios.jsx";
import "../../verse.css";

const TONES = [
  { key: "intimate", label: "Intimate" },
  { key: "expressive", label: "Expressive" },
  { key: "archival", label: "Archival" },
  { key: "electric", label: "Electric" },
];

const PRIVACY_OPTIONS = [
  { key: "invite_only", label: "Invite only" },
  { key: "unlisted", label: "Unlisted" },
];

const FEED_FAMILIES = [
  { key: "image_dominant", label: "Image dominant", desc: "Masonry or grid-first visual feed." },
  { key: "text_only", label: "Text only", desc: "Reader-first longform feed." },
  { key: "text_image", label: "Text + image", desc: "Mixed essays and image-led notes." },
  { key: "video_long", label: "Long video", desc: "Watch-page video programming." },
  { key: "video_short", label: "Short video", desc: "Rail-style short clips." },
];

const NAVBAR_PRESETS = {
  standard: {
    label: "Standard",
    slots: {
      left: [{ type: "title" }],
      center: [{ type: "search" }],
      right: [{ type: "action", label: "Rooms", intent: "OPEN_ROOMS" }, { type: "profile" }],
    },
  },
  control: {
    label: "Control",
    slots: {
      left: [{ type: "title" }],
      center: [],
      right: [{ type: "inbox" }, { type: "settings" }, { type: "profile" }],
    },
  },
  quiet: {
    label: "Quiet",
    slots: {
      left: [{ type: "title" }],
      center: [],
      right: [{ type: "action", label: "Rooms", intent: "OPEN_ROOMS" }, { type: "exit" }],
    },
  },
};

function normalizeBuilderConfig(verse, verseName) {
  const builder = verse?.builder_config || {};
  const feedFeatures = Array.isArray(verse?.routes?.feed?.features) ? verse.routes.feed.features : [];
  const feedFeature = feedFeatures.find((feature) => feature?.type === "feed");
  return {
    name: builder?.name || verse?.name || verseName || "",
    tagline: builder?.tagline || verse?.tagline || "",
    description: builder?.description || verse?.description || "",
    tone: builder?.tone || verse?.tone || "expressive",
    privacy: builder?.privacy || verse?.visibility || "invite_only",
    feedFamily: builder?.feedFamily || feedFeature?.props?.behavior?.contentFamily || "image_dominant",
    feedCompositionMode: builder?.feedCompositionMode || feedFeature?.props?.behavior?.compositionMode || null,
    layoutPreset: builder?.layoutPreset || "three_region",
    useDrawer: builder?.useDrawer === true,
    navbar: builder?.navbar || { slots: NAVBAR_PRESETS.standard.slots },
  };
}

function detectNavbarPreset(navbar) {
  const current = JSON.stringify(navbar?.slots || NAVBAR_PRESETS.standard.slots);
  for (const [key, preset] of Object.entries(NAVBAR_PRESETS)) {
    if (JSON.stringify(preset.slots) === current) return key;
  }
  return "standard";
}

export default function VerseOwnerPanelBlock({ verseId: verseIdProp }) {
  const ctx = useVerse();
  const emitIntent = ctx?.emitIntent;
  const verseId = verseIdProp || ctx?.verseId;
  const memberCount = ctx?.memberCount;
  const verseName = ctx?.verseName;
  const isOwner = ctx?.currentUserRole === "owner";
  const refetchVerse = ctx?.refetchVerse;
  const applyVerseUpdate = ctx?.applyVerseUpdate;
  const refreshVerseRooms = ctx?.refreshVerseRooms;
  const rooms = useMemo(() => (Array.isArray(ctx?.verseRooms) ? ctx.verseRooms : []), [ctx?.verseRooms]);

  const verse = ctx?.rawPayload?.verse || {};
  const builderConfig = useMemo(() => normalizeBuilderConfig(verse, verseName), [verse, verseName]);
  const governance = useMemo(() => {
    const mode = String(verse?.governance?.moderation?.roraAssist || "off").trim().toLowerCase();
    return mode === "on" ? "on" : "off";
  }, [verse?.governance?.moderation?.roraAssist]);

  const [domainDraft, setDomainDraft] = useState({ name: "", tagline: "", description: "" });
  const [configDraft, setConfigDraft] = useState({
    tone: "expressive",
    privacy: "invite_only",
    feedFamily: "image_dominant",
    feedCompositionMode: null,
    layoutPreset: "three_region",
    useDrawer: false,
    navbarPreset: "standard",
  });
  const [moderationAssist, setModerationAssist] = useState("off");
  const [saving, setSaving] = useState("");
  const [panelError, setPanelError] = useState("");
  const [invite, setInvite] = useState(null);
  const [inviteLoading, setInviteLoading] = useState(false);
  const [inviteFeedback, setInviteFeedback] = useState("");
  const [inviteError, setInviteError] = useState("");

  useEffect(() => {
    setDomainDraft({
      name: builderConfig.name || "",
      tagline: builderConfig.tagline || "",
      description: builderConfig.description || "",
    });
    setConfigDraft({
      tone: builderConfig.tone || "expressive",
      privacy: builderConfig.privacy || "invite_only",
      feedFamily: builderConfig.feedFamily || "image_dominant",
      feedCompositionMode: builderConfig.feedCompositionMode || null,
      layoutPreset: builderConfig.layoutPreset || "three_region",
      useDrawer: builderConfig.useDrawer === true,
      navbarPreset: detectNavbarPreset(builderConfig.navbar),
    });
  }, [builderConfig]);

  useEffect(() => {
    setModerationAssist(governance);
  }, [governance]);

  const close = useCallback(() => {
    emitIntent?.({ type: "CLOSE_OVERLAY", from: "VerseOwnerPanel" });
  }, [emitIntent]);

  const savePatch = useCallback(async ({ builderPatch = null, governancePatch = null, saveKey }) => {
    if (!verseId || !isOwner) return;
    setSaving(saveKey);
    setPanelError("");
    try {
      const res = await axios.patch(`/verses/${verseId}/admin/config`, {
        ...(builderPatch ? { builder_config: builderPatch } : {}),
        ...(governancePatch ? { governance: governancePatch } : {}),
      });
      if (res.data?.verse) {
        applyVerseUpdate?.(res.data.verse);
      } else {
        await refetchVerse?.();
      }
      await refreshVerseRooms?.();
    } catch (err) {
      setPanelError(err?.response?.data?.error || "Failed to update this verse.");
    } finally {
      setSaving("");
    }
  }, [applyVerseUpdate, isOwner, refetchVerse, refreshVerseRooms, verseId]);

  const generateInvite = useCallback(async () => {
    if (!verseId) return;
    setInviteLoading(true);
    setInviteFeedback("");
    setInviteError("");
    try {
      const res = await axios.post(`/verses/${verseId}/invites`, { expires_in_days: 7 });
      setInvite(res.data || null);
    } catch (err) {
      setInviteError(err?.response?.data?.error || "Failed to generate invite link.");
    } finally {
      setInviteLoading(false);
    }
  }, [verseId]);

  useEffect(() => {
    void generateInvite();
  }, [generateInvite]);

  const inviteUrl = invite?.invite_url || null;

  const copyInvite = useCallback(async () => {
    if (!inviteUrl) return;
    setInviteFeedback("");
    setInviteError("");
    try {
      if (!navigator?.clipboard?.writeText) {
        throw new Error("Clipboard is unavailable");
      }
      await navigator.clipboard.writeText(inviteUrl);
      setInviteFeedback("Invite link copied.");
    } catch {
      setInviteError("Copy failed. Use the canonical link shown here instead.");
    }
  }, [inviteUrl]);

  const shareInvite = useCallback(async () => {
    if (!inviteUrl) return;
    setInviteFeedback("");
    setInviteError("");
    try {
      if (navigator?.share) {
        await navigator.share({ title: builderConfig.name || verseName || "Verse invite", url: inviteUrl });
        setInviteFeedback("Invite shared.");
        return;
      }
      await copyInvite();
    } catch {
      setInviteError("Share failed. Use the canonical invite URL directly.");
    }
  }, [builderConfig.name, copyInvite, inviteUrl, verseName]);

  const revokeInvite = useCallback(async () => {
    if (!verseId || !invite?.token) return;
    setInviteError("");
    setInviteFeedback("");
    try {
      await axios.delete(`/verses/${verseId}/invites/${invite.token}`);
      setInvite(null);
    } catch (err) {
      setInviteError(err?.response?.data?.error || "Failed to revoke invite.");
    }
  }, [invite?.token, verseId]);

  const expiresLabel = useMemo(() => {
    if (!invite?.expires_at) return null;
    const diff = new Date(invite.expires_at) - Date.now();
    if (diff <= 0) return "Expired";
    const days = Math.ceil(diff / 86400000);
    return `Expires in ${days} day${days === 1 ? "" : "s"}`;
  }, [invite?.expires_at]);

  const inviteAbsoluteExpiry = useMemo(() => {
    if (!invite?.expires_at) return "Not set";
    const parsed = new Date(invite.expires_at);
    return Number.isNaN(parsed.getTime()) ? invite.expires_at : parsed.toLocaleString();
  }, [invite?.expires_at]);

  const privacyLabel = useMemo(() => (
    PRIVACY_OPTIONS.find((option) => option.key === configDraft.privacy)?.label || configDraft.privacy
  ), [configDraft.privacy]);

  const toneLabel = useMemo(() => (
    TONES.find((tone) => tone.key === configDraft.tone)?.label || configDraft.tone
  ), [configDraft.tone]);

  const feedFamilyLabel = useMemo(() => (
    FEED_FAMILIES.find((family) => family.key === configDraft.feedFamily)?.label || configDraft.feedFamily
  ), [configDraft.feedFamily]);

  const navbarLabel = useMemo(() => (
    NAVBAR_PRESETS[configDraft.navbarPreset]?.label || configDraft.navbarPreset
  ), [configDraft.navbarPreset]);

  const privateRoomCount = useMemo(() => (
    rooms.filter((room) => room?.is_private).length
  ), [rooms]);

  const publicRoomCount = Math.max(rooms.length - privateRoomCount, 0);

  const inviteState = useMemo(() => {
    if (inviteLoading) {
      return { label: "Generating", tone: "neutral" };
    }
    if (!inviteUrl) {
      return { label: "No active link", tone: "neutral" };
    }
    if (expiresLabel === "Expired") {
      return { label: "Expired", tone: "danger" };
    }
    return { label: "Live", tone: "accent" };
  }, [expiresLabel, inviteLoading, inviteUrl]);

  const saveIdentity = () => savePatch({
    saveKey: "identity",
    builderPatch: {
      name: domainDraft.name.trim(),
      tagline: domainDraft.tagline.trim(),
      description: domainDraft.description.trim(),
    },
  });

  const saveStructure = () => {
    const preset = NAVBAR_PRESETS[configDraft.navbarPreset] || NAVBAR_PRESETS.standard;
    savePatch({
      saveKey: "structure",
      builderPatch: {
        tone: configDraft.tone,
        privacy: configDraft.privacy,
        feedFamily: configDraft.feedFamily,
        feedCompositionMode: configDraft.feedFamily === "text_image" ? configDraft.feedCompositionMode : null,
        layoutPreset: configDraft.layoutPreset,
        useDrawer: configDraft.useDrawer,
        navbar: { slots: preset.slots },
      },
    });
  };

  const saveModeration = () => savePatch({
    saveKey: "moderation",
    governancePatch: {
      moderation: { roraAssist: moderationAssist },
    },
  });

  if (!isOwner) {
    return (
      <div className="vop-root">
        <div className="vop-shell">
          <div className="vop-panelHeader">
            <div>
              <p className="vop-eyebrow">Verse admin portal</p>
              <h2 className="vop-title">This domain belongs to its owner</h2>
              <p className="vop-screenNote">Owner-level controls stay private to the verse owner.</p>
            </div>
            <button className="vop-button vop-button--secondary" type="button" onClick={close}>
              Close panel
            </button>
          </div>
          <div className="vop-inlineError vop-inlineError--neutral">Only the verse owner can manage this control plane.</div>
        </div>
      </div>
    );
  }

  return (
    <div className="vop-root">
      <div className="vop-shell">
        <div className="vop-panelHeader">
          <div>
            <p className="vop-eyebrow">Verse admin portal</p>
            <h2 className="vop-title">{builderConfig.name || "Untitled verse"} control plane</h2>
            <p className="vop-screenNote">
              Identity, invite access, structure, rooms, and moderation in the same operational surface.
            </p>
          </div>
          <div className="vop-topActions">
            <button className="vop-button vop-button--secondary" type="button" onClick={close}>
              Close panel
            </button>
          </div>
        </div>

        {panelError ? <div className="vop-inlineError">{panelError}</div> : null}
        {inviteError ? <div className="vop-inlineError">{inviteError}</div> : null}
        {inviteFeedback ? <div className="vop-inlineSuccess">{inviteFeedback}</div> : null}

        <div className="vop-detailLayout">
          <aside className="vop-detailPanel vop-detailPanel--rail">
            <section className="vop-detailSection vop-detailSection--highlight">
              <div className="vop-panelHeader vop-panelHeader--compact">
                <div>
                  <p className="vop-eyebrow">Overview</p>
                  <h3 className="vop-sectionTitle">{builderConfig.name || "Untitled verse"}</h3>
                </div>
                <span className={`vop-statusBadge vop-statusBadge--${configDraft.privacy === "invite_only" ? "accent" : "neutral"}`}>
                  {privacyLabel}
                </span>
              </div>
              <p className="vop-screenNote">
                {builderConfig.tagline || builderConfig.description || "Shape the public face, structure, and room system of this verse from here."}
              </p>
              <div className="vop-panelSummary">
                <div className="vop-panelSummaryItem">
                  <span>Members</span>
                  <strong>{Number(memberCount || 0).toLocaleString()}</strong>
                </div>
                <div className="vop-panelSummaryItem">
                  <span>Rooms</span>
                  <strong>{rooms.length}</strong>
                </div>
                <div className="vop-panelSummaryItem">
                  <span>Status</span>
                  <strong>Active</strong>
                </div>
              </div>
              <div className="vop-detailMetaGrid">
                <div>
                  <span className="vop-detailMetaLabel">Verse ID</span>
                  <strong className="vop-mono">{verseId || "—"}</strong>
                </div>
                <div>
                  <span className="vop-detailMetaLabel">Slug</span>
                  <strong className="vop-mono">{verse?.slug || "—"}</strong>
                </div>
                <div>
                  <span className="vop-detailMetaLabel">Template</span>
                  <strong>{verse?.template_key || "user"}</strong>
                </div>
                <div>
                  <span className="vop-detailMetaLabel">Tone</span>
                  <strong>{toneLabel}</strong>
                </div>
                <div>
                  <span className="vop-detailMetaLabel">Feed</span>
                  <strong>{feedFamilyLabel}</strong>
                </div>
                <div>
                  <span className="vop-detailMetaLabel">Navbar</span>
                  <strong>{navbarLabel}</strong>
                </div>
                <div>
                  <span className="vop-detailMetaLabel">Drawer</span>
                  <strong>{configDraft.useDrawer ? "Enabled" : "Off"}</strong>
                </div>
                <div>
                  <span className="vop-detailMetaLabel">Moderation</span>
                  <strong>{moderationAssist === "on" ? "Rora assist on" : "Platform floor only"}</strong>
                </div>
              </div>
            </section>

            <section className="vop-detailSection">
              <div className="vop-panelHeader vop-panelHeader--compact">
                <div>
                  <p className="vop-eyebrow">Invite control</p>
                  <h3 className="vop-sectionTitle">Canonical invite URL</h3>
                </div>
                <span className={`vop-statusBadge vop-statusBadge--${inviteState.tone}`}>
                  {inviteState.label}
                </span>
              </div>
              <div className="vop-codeBlock">
                <code>{inviteLoading ? "Generating…" : inviteUrl || "No active invite yet."}</code>
              </div>
              <div className="vop-detailMetaGrid">
                <div>
                  <span className="vop-detailMetaLabel">Expiry</span>
                  <strong>{expiresLabel || "Not generated"}</strong>
                </div>
                <div>
                  <span className="vop-detailMetaLabel">Expires at</span>
                  <strong>{inviteAbsoluteExpiry}</strong>
                </div>
                <div>
                  <span className="vop-detailMetaLabel">Max uses</span>
                  <strong>{invite?.max_uses != null ? invite.max_uses : "Unlimited"}</strong>
                </div>
                <div>
                  <span className="vop-detailMetaLabel">Delivery</span>
                  <strong>{invite?.inbox_emitted ? "Inbox + link" : "Link only"}</strong>
                </div>
              </div>
              <div className="vop-inlineActions">
                <button className="vop-button vop-button--secondary" type="button" onClick={copyInvite} disabled={!inviteUrl}>
                  Copy link
                </button>
                <button className="vop-button vop-button--secondary" type="button" onClick={shareInvite} disabled={!inviteUrl}>
                  Share
                </button>
                <button className="vop-button vop-button--accent" type="button" onClick={generateInvite} disabled={inviteLoading}>
                  {inviteLoading ? "Generating…" : "New link"}
                </button>
                <button className="vop-button vop-button--danger" type="button" onClick={revokeInvite} disabled={!invite?.token}>
                  Revoke
                </button>
              </div>
              <p className="vop-sectionCopy">
                This panel uses the backend-returned canonical `invite_url` directly instead of reconstructing links in the browser.
              </p>
            </section>

            <section className="vop-detailSection">
              <div className="vop-panelHeader vop-panelHeader--compact">
                <div>
                  <p className="vop-eyebrow">Rooms</p>
                  <h3 className="vop-sectionTitle">Live room registry</h3>
                </div>
                <button
                  className="vop-button vop-button--secondary"
                  type="button"
                  onClick={() => emitIntent?.({ type: "OPEN_ROOMS", from: "VerseOwnerPanel" })}
                >
                  Manage rooms
                </button>
              </div>
              <div className="vop-detailMetaGrid">
                <div>
                  <span className="vop-detailMetaLabel">Private</span>
                  <strong>{privateRoomCount}</strong>
                </div>
                <div>
                  <span className="vop-detailMetaLabel">Public</span>
                  <strong>{publicRoomCount}</strong>
                </div>
              </div>
              <div className="vop-roomList">
                {rooms.map((room) => (
                  <div key={room.id || room.name} className="vop-roomRow">
                    <div className="vop-roomRowMain">
                      <strong>{room.name}</strong>
                      <span>{room.topic || (room.is_private ? "Private room" : "Public room")}</span>
                    </div>
                    <em className={`vop-statusBadge vop-statusBadge--${room.is_private ? "warning" : "neutral"}`}>
                      {room.is_private ? "Private" : "Public"}
                    </em>
                  </div>
                ))}
                {rooms.length === 0 ? <div className="vop-emptyState">No rooms are active yet.</div> : null}
              </div>
            </section>
          </aside>

          <div className="vop-detailPanel">
            <section className="vop-detailSection">
              <div className="vop-panelHeader vop-panelHeader--compact">
                <div>
                  <p className="vop-eyebrow">Identity</p>
                  <h3 className="vop-sectionTitle">Domain identity</h3>
                  <p className="vop-sectionCopy">Name, signal, and descriptive copy for the verse shell.</p>
                </div>
                <button className="vop-button vop-button--accent" type="button" onClick={saveIdentity} disabled={saving === "identity"}>
                  {saving === "identity" ? "Saving…" : "Save"}
                </button>
              </div>

              <label className="vop-field">
                <span>Name</span>
                <input value={domainDraft.name} onChange={(event) => setDomainDraft((prev) => ({ ...prev, name: event.target.value.slice(0, 40) }))} />
              </label>
              <label className="vop-field">
                <span>Tagline</span>
                <input value={domainDraft.tagline} onChange={(event) => setDomainDraft((prev) => ({ ...prev, tagline: event.target.value.slice(0, 100) }))} />
              </label>
              <label className="vop-field">
                <span>Description</span>
                <textarea rows={4} value={domainDraft.description} onChange={(event) => setDomainDraft((prev) => ({ ...prev, description: event.target.value.slice(0, 300) }))} />
              </label>
            </section>

            <section className="vop-detailSection">
              <div className="vop-panelHeader vop-panelHeader--compact">
                <div>
                  <p className="vop-eyebrow">Structure</p>
                  <h3 className="vop-sectionTitle">Access and route posture</h3>
                  <p className="vop-sectionCopy">Privacy, tone, feed family, layout, drawer behavior, and navbar posture.</p>
                </div>
                <button className="vop-button vop-button--accent" type="button" onClick={saveStructure} disabled={saving === "structure"}>
                  {saving === "structure" ? "Saving…" : "Save"}
                </button>
              </div>

              <div className="vop-choiceGroup">
                <span>Privacy</span>
                <div className="vop-chipRow">
                  {PRIVACY_OPTIONS.map((option) => (
                    <button
                      key={option.key}
                      type="button"
                      className={`vop-chip ${configDraft.privacy === option.key ? "is-active" : ""}`}
                      onClick={() => setConfigDraft((prev) => ({ ...prev, privacy: option.key }))}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="vop-choiceGroup">
                <span>Tone</span>
                <div className="vop-chipRow">
                  {TONES.map((tone) => (
                    <button
                      key={tone.key}
                      type="button"
                      className={`vop-chip ${configDraft.tone === tone.key ? "is-active" : ""}`}
                      onClick={() => setConfigDraft((prev) => ({ ...prev, tone: tone.key }))}
                    >
                      {tone.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="vop-choiceGroup">
                <span>Layout preset</span>
                <div className="vop-chipRow">
                  <button type="button" className={`vop-chip ${configDraft.layoutPreset === "three_region" ? "is-active" : ""}`} onClick={() => setConfigDraft((prev) => ({ ...prev, layoutPreset: "three_region" }))}>Three region</button>
                  <button type="button" className={`vop-chip ${configDraft.layoutPreset === "one_region" ? "is-active" : ""}`} onClick={() => setConfigDraft((prev) => ({ ...prev, layoutPreset: "one_region" }))}>One region</button>
                </div>
              </div>

              <label className="vop-toggle">
                <span>Use drawer</span>
                <input
                  type="checkbox"
                  checked={configDraft.useDrawer}
                  onChange={(event) => setConfigDraft((prev) => ({ ...prev, useDrawer: event.target.checked }))}
                />
              </label>

              <div className="vop-choiceGroup">
                <span>Feed family</span>
                <div className="vop-feedModes">
                  {FEED_FAMILIES.map((family) => (
                    <button
                      key={family.key}
                      type="button"
                      className={`vop-feedMode ${configDraft.feedFamily === family.key ? "is-active" : ""}`}
                      onClick={() => setConfigDraft((prev) => ({
                        ...prev,
                        feedFamily: family.key,
                        feedCompositionMode: family.key === "text_image" ? (prev.feedCompositionMode || "text_first") : null,
                      }))}
                    >
                      <strong>{family.label}</strong>
                      <span>{family.desc}</span>
                    </button>
                  ))}
                </div>
              </div>

              {configDraft.feedFamily === "text_image" ? (
                <div className="vop-choiceGroup">
                  <span>Composition</span>
                  <div className="vop-chipRow">
                    <button type="button" className={`vop-chip ${configDraft.feedCompositionMode === "text_first" ? "is-active" : ""}`} onClick={() => setConfigDraft((prev) => ({ ...prev, feedCompositionMode: "text_first" }))}>Text first</button>
                    <button type="button" className={`vop-chip ${configDraft.feedCompositionMode === "image_first" ? "is-active" : ""}`} onClick={() => setConfigDraft((prev) => ({ ...prev, feedCompositionMode: "image_first" }))}>Image first</button>
                  </div>
                </div>
              ) : null}

              <div className="vop-choiceGroup">
                <span>Navbar preset</span>
                <div className="vop-chipRow">
                  {Object.entries(NAVBAR_PRESETS).map(([key, preset]) => (
                    <button
                      key={key}
                      type="button"
                      className={`vop-chip ${configDraft.navbarPreset === key ? "is-active" : ""}`}
                      onClick={() => setConfigDraft((prev) => ({ ...prev, navbarPreset: key }))}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>
            </section>

            <section className="vop-detailSection">
              <div className="vop-panelHeader vop-panelHeader--compact">
                <div>
                  <p className="vop-eyebrow">Moderation</p>
                  <h3 className="vop-sectionTitle">Governance floor</h3>
                  <p className="vop-sectionCopy">Set the platform assist floor without weakening owner sovereignty.</p>
                </div>
                <button className="vop-button vop-button--accent" type="button" onClick={saveModeration} disabled={saving === "moderation"}>
                  {saving === "moderation" ? "Saving…" : "Save"}
                </button>
              </div>

              <div className="vop-chipRow">
                <button type="button" className={`vop-chip ${moderationAssist === "off" ? "is-active" : ""}`} onClick={() => setModerationAssist("off")}>Platform floor only</button>
                <button type="button" className={`vop-chip ${moderationAssist === "on" ? "is-active" : ""}`} onClick={() => setModerationAssist("on")}>Rora assist on</button>
              </div>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}
