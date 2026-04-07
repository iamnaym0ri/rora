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
        <div className="vop-header">
          <div>
            <div className="vop-kicker">Owner control</div>
            <h2 className="vop-title">This domain belongs to its owner</h2>
          </div>
          <button className="vop-closeBtn" onClick={close} aria-label="Close panel">&times;</button>
        </div>
        <div className="vop-shell">
          <div className="vop-note">Only the verse owner can manage this control plane.</div>
        </div>
      </div>
    );
  }

  return (
    <div className="vop-root">
      <div className="vop-header">
        <div>
          <div className="vop-kicker">Owner control</div>
          <h2 className="vop-title">{builderConfig.name || "Verse"} command room</h2>
        </div>
        <button className="vop-closeBtn" onClick={close} aria-label="Close panel">&times;</button>
      </div>

      {(panelError || inviteError) ? <div className="vop-error">{panelError || inviteError}</div> : null}

      <div className="vop-shell">
        <section className="vop-heroCard">
          <div className="vop-heroMeta">
            <div className="vop-heroLabel">Domain summary</div>
            <h3>{builderConfig.name || "Untitled Verse"}</h3>
            <p>{builderConfig.tagline || builderConfig.description || "Shape the public face, structure, and room system of this verse from here."}</p>
          </div>
          <div className="vop-heroStats">
            <div><span>Members</span><strong>{Number(memberCount || 0).toLocaleString()}</strong></div>
            <div><span>Rooms</span><strong>{rooms.length}</strong></div>
            <div><span>Status</span><strong>Active</strong></div>
          </div>
        </section>

        <div className="vop-grid">
          <section className="vop-section vop-card">
            <div className="vop-sectionTop">
              <div>
                <div className="vop-sectionLabel">Domain identity</div>
                <p className="vop-sectionCopy">Name, signal, and the copy that frames the place.</p>
              </div>
              <button className="vop-actionBtn vop-actionBtn--primary" onClick={saveIdentity} disabled={saving === "identity"}>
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

          <section className="vop-section vop-card">
            <div className="vop-sectionTop">
              <div>
                <div className="vop-sectionLabel">Access and invites</div>
                <p className="vop-sectionCopy">Use the canonical backend invite URL and control who can enter.</p>
              </div>
            </div>

            <div className="vop-privacyRow">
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

            <div className="vop-inviteBox">
              <div className="vop-inviteBoxTop">
                <span>Canonical invite URL</span>
                {expiresLabel ? <span>{expiresLabel}</span> : null}
              </div>
              <code>{inviteLoading ? "Generating…" : inviteUrl || "No active invite yet."}</code>
            </div>

            {inviteFeedback ? <div className="vop-note is-success">{inviteFeedback}</div> : null}

            <div className="vop-inlineActions">
              <button className="vop-actionBtn" onClick={copyInvite} disabled={!inviteUrl}>Copy link</button>
              <button className="vop-actionBtn" onClick={shareInvite} disabled={!inviteUrl}>Share</button>
              <button className="vop-actionBtn" onClick={generateInvite} disabled={inviteLoading}>New link</button>
              <button className="vop-actionBtn vop-actionBtn--danger" onClick={revokeInvite} disabled={!invite?.token}>Revoke</button>
            </div>
          </section>

          <section className="vop-section vop-card">
            <div className="vop-sectionTop">
              <div>
                <div className="vop-sectionLabel">Structure and feed</div>
                <p className="vop-sectionCopy">Pick the route shape, the feed family, and the public navigation posture.</p>
              </div>
              <button className="vop-actionBtn vop-actionBtn--primary" onClick={saveStructure} disabled={saving === "structure"}>
                {saving === "structure" ? "Saving…" : "Save"}
              </button>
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

          <section className="vop-section vop-card">
            <div className="vop-sectionTop">
              <div>
                <div className="vop-sectionLabel">Chat rooms</div>
                <p className="vop-sectionCopy">Rooms are live backend rows now. Manage the current shape of the verse.</p>
              </div>
              <button className="vop-actionBtn" onClick={() => emitIntent?.({ type: "OPEN_ROOMS", from: "VerseOwnerPanel" })}>
                Manage rooms
              </button>
            </div>

            <div className="vop-roomList">
              {rooms.map((room) => (
                <div key={room.id || room.name} className="vop-roomRow">
                  <div>
                    <strong>{room.name}</strong>
                    <span>{room.topic || (room.is_private ? "Private room" : "Public room")}</span>
                  </div>
                  <em>{room.is_private ? "private" : "public"}</em>
                </div>
              ))}
              {rooms.length === 0 ? <div className="vop-note">No rooms are active yet.</div> : null}
            </div>
          </section>

          <section className="vop-section vop-card">
            <div className="vop-sectionTop">
              <div>
                <div className="vop-sectionLabel">Moderation and governance</div>
                <p className="vop-sectionCopy">Set the platform assist floor without weakening owner sovereignty.</p>
              </div>
              <button className="vop-actionBtn vop-actionBtn--primary" onClick={saveModeration} disabled={saving === "moderation"}>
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
  );
}
