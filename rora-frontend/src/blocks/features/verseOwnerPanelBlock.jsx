import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
  const [activeSection, setActiveSection] = useState("identity");
  const sectionRefs = useRef({});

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

  const identityDirty = useMemo(() => {
    const nextName = domainDraft.name.trim();
    const nextTagline = domainDraft.tagline.trim();
    const nextDescription = domainDraft.description.trim();
    return (
      nextName !== String(builderConfig.name || "").trim()
      || nextTagline !== String(builderConfig.tagline || "").trim()
      || nextDescription !== String(builderConfig.description || "").trim()
    );
  }, [builderConfig.description, builderConfig.name, builderConfig.tagline, domainDraft.description, domainDraft.name, domainDraft.tagline]);

  const structureDirty = useMemo(() => (
    configDraft.tone !== (builderConfig.tone || "expressive")
    || configDraft.privacy !== (builderConfig.privacy || "invite_only")
    || configDraft.feedFamily !== (builderConfig.feedFamily || "image_dominant")
    || (configDraft.feedFamily === "text_image" ? configDraft.feedCompositionMode : null) !== (builderConfig.feedCompositionMode || null)
    || configDraft.layoutPreset !== (builderConfig.layoutPreset || "three_region")
    || configDraft.useDrawer !== (builderConfig.useDrawer === true)
    || configDraft.navbarPreset !== detectNavbarPreset(builderConfig.navbar)
  ), [
    builderConfig.feedCompositionMode,
    builderConfig.feedFamily,
    builderConfig.layoutPreset,
    builderConfig.navbar,
    builderConfig.privacy,
    builderConfig.tone,
    builderConfig.useDrawer,
    configDraft.feedCompositionMode,
    configDraft.feedFamily,
    configDraft.layoutPreset,
    configDraft.navbarPreset,
    configDraft.privacy,
    configDraft.tone,
    configDraft.useDrawer,
  ]);

  const moderationDirty = useMemo(() => moderationAssist !== governance, [governance, moderationAssist]);

  const pendingSectionCount = [identityDirty, structureDirty, moderationDirty].filter(Boolean).length;
  const syncSummary = pendingSectionCount
    ? `${pendingSectionCount} section${pendingSectionCount === 1 ? "" : "s"} need review`
    : "All editable sections are synced";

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

  const openRoomsManager = useCallback(() => {
    emitIntent?.({ type: "OPEN_ROOMS", from: "VerseOwnerPanel" });
  }, [emitIntent]);

  const setSectionNode = useCallback((key, node) => {
    if (!key) return;
    if (node) {
      sectionRefs.current[key] = node;
      return;
    }
    delete sectionRefs.current[key];
  }, []);

  const jumpToSection = useCallback((key) => {
    if (!key) return;
    setActiveSection(key);
    const node = sectionRefs.current[key];
    if (node) {
      node.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, []);

  const sidebarSections = useMemo(() => ([
    {
      key: "identity",
      label: "Identity",
      copy: "Name, tagline, and descriptive copy for the verse shell.",
      status: identityDirty ? "Unsaved" : "Synced",
      tone: identityDirty ? "accent" : "neutral",
    },
    {
      key: "invite",
      label: "Invite access",
      copy: "Canonical invite link, expiry, delivery, and rotation controls.",
      status: inviteState.label,
      tone: inviteState.tone,
    },
    {
      key: "experience",
      label: "Experience",
      copy: "Privacy, tone, layout, drawer posture, feed family, and navbar.",
      status: structureDirty ? "Unsaved" : "Synced",
      tone: structureDirty ? "accent" : "neutral",
    },
    {
      key: "rooms",
      label: "Rooms",
      copy: "Live registry for public and private room inventory.",
      status: `${rooms.length} live`,
      tone: rooms.length > 0 ? "neutral" : "warning",
    },
    {
      key: "moderation",
      label: "Moderation",
      copy: "Platform floor versus Rora assist within owner governance.",
      status: moderationDirty ? "Unsaved" : moderationAssist === "on" ? "Assist on" : "Platform floor",
      tone: moderationDirty ? "accent" : moderationAssist === "on" ? "accent" : "neutral",
    },
  ]), [identityDirty, inviteState.label, inviteState.tone, moderationAssist, moderationDirty, rooms.length, structureDirty]);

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
        <div className="vop-panelHeader vop-panelHeader--hero">
          <div className="vop-heroCopy">
            <p className="vop-eyebrow">Verse admin portal</p>
            <h2 className="vop-title">{builderConfig.name || "Untitled verse"} control plane</h2>
            <p className="vop-screenNote">
              Cleaner owner workspace for identity, invite access, experience, rooms, and moderation.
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

        <div className="vop-workspace">
          <aside className="vop-sidebar">
            <section className="vop-sidebarCard vop-sidebarCard--overview">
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
                {builderConfig.tagline || builderConfig.description || "Shape the verse shell, member access, and moderation stance from a single owner surface."}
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
                  <span>Feed</span>
                  <strong>{feedFamilyLabel}</strong>
                </div>
                <div className="vop-panelSummaryItem">
                  <span>Sync</span>
                  <strong>{pendingSectionCount ? `${pendingSectionCount} pending` : "Clean"}</strong>
                </div>
              </div>
              <div className="vop-sidebarMetaGrid">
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
                  <span className="vop-detailMetaLabel">Navbar</span>
                  <strong>{navbarLabel}</strong>
                </div>
              </div>
              <p className="vop-note">{syncSummary}</p>
            </section>

            <nav className="vop-sidebarCard vop-sidebarNav" aria-label="Verse control sections">
              <p className="vop-eyebrow">Sections</p>
              <div className="vop-sidebarNavList">
                {sidebarSections.map((section) => (
                  <button
                    key={section.key}
                    type="button"
                    className={`vop-sidebarNavItem ${activeSection === section.key ? "is-active" : ""}`}
                    onClick={() => jumpToSection(section.key)}
                  >
                    <span className="vop-sidebarNavTop">
                      <strong>{section.label}</strong>
                      <em className={`vop-statusBadge vop-statusBadge--${section.tone}`}>{section.status}</em>
                    </span>
                    <span className="vop-sidebarNavCopy">{section.copy}</span>
                  </button>
                ))}
              </div>
            </nav>

            <section className="vop-sidebarCard">
              <p className="vop-eyebrow">Quick actions</p>
              <div className="vop-sidebarActions">
                <button className="vop-button vop-button--secondary" type="button" onClick={() => jumpToSection("invite")}>
                  Jump to invite
                </button>
                <button className="vop-button vop-button--secondary" type="button" onClick={openRoomsManager}>
                  Manage rooms
                </button>
                <button className="vop-button vop-button--accent" type="button" onClick={generateInvite} disabled={inviteLoading}>
                  {inviteLoading ? "Generating…" : "Refresh invite"}
                </button>
              </div>
              <p className="vop-note">
                Invite actions always use the backend-returned canonical <code>invite_url</code> instead of rebuilding links in the browser.
              </p>
            </section>
          </aside>

          <div className="vop-mainPanel">
            <section ref={(node) => setSectionNode("identity", node)} className="vop-detailSection vop-detailSection--main">
              <div className="vop-sectionHeaderSplit">
                <div>
                  <p className="vop-eyebrow">Identity</p>
                  <h3 className="vop-sectionTitle">Domain identity</h3>
                  <p className="vop-sectionCopy">Define the public-facing name, signal, and descriptive copy for the verse shell.</p>
                </div>
                <button className="vop-button vop-button--accent" type="button" onClick={saveIdentity} disabled={saving === "identity"}>
                  {saving === "identity" ? "Saving…" : identityDirty ? "Save changes" : "Save"}
                </button>
              </div>

              <div className="vop-formGrid vop-formGrid--two">
                <label className="vop-field">
                  <span>Name</span>
                  <input value={domainDraft.name} onChange={(event) => setDomainDraft((prev) => ({ ...prev, name: event.target.value.slice(0, 40) }))} />
                </label>
                <label className="vop-field">
                  <span>Tagline</span>
                  <input value={domainDraft.tagline} onChange={(event) => setDomainDraft((prev) => ({ ...prev, tagline: event.target.value.slice(0, 100) }))} />
                </label>
              </div>
              <label className="vop-field">
                <span>Description</span>
                <textarea rows={4} value={domainDraft.description} onChange={(event) => setDomainDraft((prev) => ({ ...prev, description: event.target.value.slice(0, 300) }))} />
              </label>
            </section>

            <section ref={(node) => setSectionNode("invite", node)} className="vop-detailSection vop-detailSection--main">
              <div className="vop-sectionHeaderSplit">
                <div>
                  <p className="vop-eyebrow">Invite access</p>
                  <h3 className="vop-sectionTitle">Canonical invite URL</h3>
                  <p className="vop-sectionCopy">Rotate, copy, share, or revoke the live invite without reconstructing client-side links.</p>
                </div>
                <span className={`vop-statusBadge vop-statusBadge--${inviteState.tone}`}>
                  {inviteState.label}
                </span>
              </div>

              <div className="vop-sectionGrid">
                <div className="vop-sectionCard">
                  <div className="vop-codeBlock">
                    <code>{inviteLoading ? "Generating…" : inviteUrl || "No active invite yet."}</code>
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
                </div>

                <div className="vop-sectionCard">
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
                  <p className="vop-note">
                    Current verse privacy is <strong>{privacyLabel}</strong>. The invite gives you a fast handoff surface while the broader experience posture stays in the section below.
                  </p>
                </div>
              </div>
            </section>

            <section ref={(node) => setSectionNode("experience", node)} className="vop-detailSection vop-detailSection--main">
              <div className="vop-sectionHeaderSplit">
                <div>
                  <p className="vop-eyebrow">Experience</p>
                  <h3 className="vop-sectionTitle">Access and route posture</h3>
                  <p className="vop-sectionCopy">Set privacy, tone, layout, drawer behavior, feed family, and navbar posture without leaving the control plane.</p>
                </div>
                <button className="vop-button vop-button--accent" type="button" onClick={saveStructure} disabled={saving === "structure"}>
                  {saving === "structure" ? "Saving…" : structureDirty ? "Save changes" : "Save"}
                </button>
              </div>

              <div className="vop-sectionGrid">
                <div className="vop-sectionCard">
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
                </div>

                <div className="vop-sectionCard">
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
                </div>
              </div>

              <div className="vop-sectionCard">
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
              </div>
            </section>

            <section ref={(node) => setSectionNode("rooms", node)} className="vop-detailSection vop-detailSection--main">
              <div className="vop-sectionHeaderSplit">
                <div>
                  <p className="vop-eyebrow">Rooms</p>
                  <h3 className="vop-sectionTitle">Live room registry</h3>
                  <p className="vop-sectionCopy">Monitor the room mix here, then jump into the room manager when you need to edit structure or access.</p>
                </div>
                <button className="vop-button vop-button--secondary" type="button" onClick={openRoomsManager}>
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
                <div>
                  <span className="vop-detailMetaLabel">Total live</span>
                  <strong>{rooms.length}</strong>
                </div>
                <div>
                  <span className="vop-detailMetaLabel">Member count</span>
                  <strong>{Number(memberCount || 0).toLocaleString()}</strong>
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

            <section ref={(node) => setSectionNode("moderation", node)} className="vop-detailSection vop-detailSection--main">
              <div className="vop-sectionHeaderSplit">
                <div>
                  <p className="vop-eyebrow">Moderation</p>
                  <h3 className="vop-sectionTitle">Governance floor</h3>
                  <p className="vop-sectionCopy">Set the platform assist floor without weakening owner sovereignty.</p>
                </div>
                <button className="vop-button vop-button--accent" type="button" onClick={saveModeration} disabled={saving === "moderation"}>
                  {saving === "moderation" ? "Saving…" : moderationDirty ? "Save changes" : "Save"}
                </button>
              </div>

              <div className="vop-sectionCard">
                <div className="vop-chipRow">
                  <button type="button" className={`vop-chip ${moderationAssist === "off" ? "is-active" : ""}`} onClick={() => setModerationAssist("off")}>Platform floor only</button>
                  <button type="button" className={`vop-chip ${moderationAssist === "on" ? "is-active" : ""}`} onClick={() => setModerationAssist("on")}>Rora assist on</button>
                </div>
                <p className="vop-note">
                  Current state: <strong>{moderationAssist === "on" ? "Rora assist on" : "Platform floor only"}</strong>.
                </p>
              </div>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}
