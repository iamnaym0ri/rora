import NativeFileInput from "../../platform/NativeFileInput.jsx";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ACCENT_CHOICES } from "../aestheticAccentChoices.js";
import { ArrowLeft, ImagePlus, Save, UserRound, X } from "lucide-react";
import axios from "../../axios.jsx";
import { normalizeVerseAvailabilityKey } from "../../main/utils/verseAvailability.js";
import { useVerse, useVerseRuntime } from "../../verseContext.js";
import {
  buildPatchFromDirtyPaths,
  deepClone,
  getAtPath,
  safeUrl,
  setAtPath,
} from "./aestheticPhoneUtils.js";
import AestheticBottomSheet from "./AestheticBottomSheet.jsx";

// Field paths + defaults mirror the desktop/tablet settingsBlock.jsx schema
// 1:1 so the phone writes the identical `/verses/settings` patch shape and no
// section is missing across UIs.
const DEFAULT_SETTINGS = {
  profile: {
    username: "",
    displayName: "",
    bio: "",
    banner: "",
    pfp: "",
  },
  ui: {
    theme: "dark",
    accent: "pink",
    reduceMotion: false,
    compactMode: false,
  },
  feed: {
    defaultLane: "fits",
    autoplay: false,
    showSensitive: false,
    defaultSort: "trending",
  },
  discovery: {
    showEmergentStyles: true,
    showTasteRow: true,
    saveSearchHistory: true,
    discoverable: true,
    emergentSensitivity: "normal",
  },
  taste: {
    tracking: true,
    resetAt: null,
  },
  tracker: {
    showWidget: true,
    focus: "balanced",
    showLatelyLayer: true,
    autoRefresh: true,
    refreshIntervalSec: 45,
    showPulse: true,
    showExplanations: true,
    showBadges: true,
  },
  privacy: {
    accountPrivate: false,
    allowDMs: "followers",
    allowFollows: true,
    profileVisibility: "everyone",
  },
  notifications: {
    likes: true,
    comments: true,
    follows: true,
    dms: true,
  },
};

function mergeSettings(settings) {
  const incoming = settings || {};
  return {
    ...deepClone(DEFAULT_SETTINGS),
    ...incoming,
    profile: { ...DEFAULT_SETTINGS.profile, ...(incoming.profile || {}) },
    ui: { ...DEFAULT_SETTINGS.ui, ...(incoming.ui || {}) },
    feed: { ...DEFAULT_SETTINGS.feed, ...(incoming.feed || {}) },
    discovery: { ...DEFAULT_SETTINGS.discovery, ...(incoming.discovery || {}) },
    tracker: { ...DEFAULT_SETTINGS.tracker, ...(incoming.tracker || {}) },
    privacy: { ...DEFAULT_SETTINGS.privacy, ...(incoming.privacy || {}) },
    notifications: { ...DEFAULT_SETTINGS.notifications, ...(incoming.notifications || {}) },
  };
}

const LANE_OPTIONS = [
  ["fits", "Fits"],
  ["bands", "Bands"],
  ["albums", "Albums"],
  ["textures", "Textures"],
  ["tattoos", "Tattoos"],
  ["photos", "Photos"],
];
const SORT_OPTIONS = [
  ["trending", "Trending"],
  ["latest", "Latest"],
  ["for_you", "For You"],
];
const THEME_OPTIONS = [
  ["system", "System"],
  ["dark", "Dark"],
  ["light", "Light"],
];
// Sourced from the generated accent list, not hand-maintained. The five values
// this used to hardcode were the old six-aesthetic vocabulary; when the
// declaration grew to eleven family accents this file kept showing the old five,
// which is exactly the desktop/phone drift the settings declaration exists to
// prevent. Deprecated values stay valid but are not offered as new choices.
const ACCENT_OPTIONS = ACCENT_CHOICES.map((c) => [c.value, c.label]);
const FOCUS_OPTIONS = [
  ["core", "Long-term core"],
  ["balanced", "Balanced"],
  ["lately", "Recent mood"],
];
const SENSITIVITY_OPTIONS = [
  ["off", "None"],
  ["low", "A little"],
  ["normal", "Normal"],
  ["high", "A lot"],
];
const REFRESH_OPTIONS = [
  [20, "20 seconds"],
  [30, "30 seconds"],
  [45, "45 seconds"],
  [60, "1 minute"],
  [120, "2 minutes"],
];

export default function AestheticPhoneSettings({ onClose, initialSection = "identity" }) {
  const { patchUserSubAccount, userSubAccount } = useVerse();
  const runtime = useVerseRuntime();
  const verseType = normalizeVerseAvailabilityKey(runtime.verseType || userSubAccount?.versetype) || "aesthetics";
  const verseId = runtime.verseId;
  const [settings, setSettings] = useState(() => mergeSettings({}));
  const [draft, setDraft] = useState(() => mergeSettings({}));
  const [dirtyPaths, setDirtyPaths] = useState(new Set());
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [saveError, setSaveError] = useState("");
  const [section, setSection] = useState(initialSection || "identity");
  const [confirmClose, setConfirmClose] = useState(false);
  const [uploadingKind, setUploadingKind] = useState("");

  const dirty = dirtyPaths.size > 0;

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await axios.get("/verses/settings", {
        params: { verseType, verseId },
      });
      const next = mergeSettings(response.data?.settings || {});
      setSettings(next);
      setDraft(next);
      setDirtyPaths(new Set());
    } catch (loadError) {
      setError(loadError?.response?.data?.error || "Could not load settings.");
    } finally {
      setLoading(false);
    }
  }, [verseId, verseType]);

  useEffect(() => {
    void load();
  }, [load]);

  const setValue = useCallback((path, value) => {
    setDraft((prev) => {
      const next = deepClone(prev);
      setAtPath(next, path, value);
      return next;
    });
    setDirtyPaths((prev) => new Set([...prev, path]));
  }, []);

  const save = useCallback(async () => {
    if (!dirty || saving) return;
    setSaving(true);
    setSaveError("");
    try {
      const patch = buildPatchFromDirtyPaths(draft, dirtyPaths);
      const response = await axios.patch("/verses/settings", {
        verseType,
        verseId,
        patch,
      });
      const next = mergeSettings(response.data?.settings || draft);
      setSettings(next);
      setDraft(next);
      setDirtyPaths(new Set());
      if (response.data?.subAccount && typeof patchUserSubAccount === "function") {
        patchUserSubAccount(response.data.subAccount);
      }
    } catch (saveErrorValue) {
      setSaveError(saveErrorValue?.response?.data?.error || "Could not save settings.");
    } finally {
      setSaving(false);
    }
  }, [dirty, dirtyPaths, draft, patchUserSubAccount, saving, verseId, verseType]);

  const discard = useCallback(() => {
    setDraft(settings);
    setDirtyPaths(new Set());
    setConfirmClose(false);
  }, [settings]);

  const close = useCallback(() => {
    if (dirty) {
      setConfirmClose(true);
      return;
    }
    onClose?.();
  }, [dirty, onClose]);

  const uploadMedia = useCallback(async (kind, file) => {
    if (!file) return;
    setUploadingKind(kind);
    setSaveError("");
    try {
      const form = new FormData();
      form.append("file", file);
      form.append("kind", kind);
      form.append("verseType", verseType);
      if (verseId != null) form.append("verseId", String(verseId));
      const response = await axios.post("/verses/settings/profile-media", form);
      const url = safeUrl(response.data?.url || "");
      if (url) setValue(`profile.${kind}`, url);
    } catch (uploadError) {
      setSaveError(uploadError?.response?.data?.error || "Could not upload profile media.");
    } finally {
      setUploadingKind("");
    }
  }, [setValue, verseId, verseType]);

  const sections = useMemo(() => [
    { id: "identity", label: "Profile" },
    { id: "general", label: "General" },
    { id: "feed", label: "Feed" },
    { id: "discovery", label: "Discovery" },
    { id: "tracker", label: "Tracker" },
    { id: "notifications", label: "Notifications" },
    { id: "privacy", label: "Privacy" },
  ], []);

  return (
    <section className="av-phone-fullroute av-phone-settings" data-role="phone-settings">
      <header className="av-phone-fullroute__bar">
        <button type="button" className="av-phone-fullroute__icon" onClick={close} aria-label="Back to profile">
          <ArrowLeft size={20} />
        </button>
        <span>Settings</span>
        <button type="button" className="av-phone-fullroute__icon" onClick={save} disabled={!dirty || saving} aria-label="Save settings">
          <Save size={19} />
        </button>
      </header>

      {loading ? (
        <div className="av-phone-settings__skeleton">{Array.from({ length: 8 }).map((_, index) => <span key={index} />)}</div>
      ) : null}

      {!loading && error ? (
        <div className="av-phone-state" data-state="error">
          <h3>Settings could not load.</h3>
          <p>{error}</p>
          <button type="button" onClick={load}>Retry</button>
        </div>
      ) : null}

      {!loading && !error ? (
        <div className="av-phone-settings__body">
          <nav className="av-phone-settings__tabs" aria-label="Settings groups">
            {sections.map(({ id, label }) => (
              <button key={id} type="button" data-active={section === id ? "true" : "false"} onClick={() => setSection(id)}>
                {label}
              </button>
            ))}
          </nav>

          {section === "identity" ? (
            <SettingsGroup title="Profile" dataRole="settings-identity">
              <ProfileMediaPreview draft={draft} uploadingKind={uploadingKind} uploadMedia={uploadMedia} />
              <TextField label="Username" value={getAtPath(draft, "profile.username") || ""} onChange={(value) => setValue("profile.username", value)} />
              <TextField label="Display name" value={getAtPath(draft, "profile.displayName") || ""} onChange={(value) => setValue("profile.displayName", value)} />
              <TextArea label="Bio" value={getAtPath(draft, "profile.bio") || ""} onChange={(value) => setValue("profile.bio", value)} />
            </SettingsGroup>
          ) : null}

          {section === "general" ? (
            <SettingsGroup title="General" dataRole="settings-general">
              <SelectRow
                label="Theme"
                hint="Light, dark, or system."
                value={getAtPath(draft, "ui.theme") || "dark"}
                options={THEME_OPTIONS}
                onChange={(value) => setValue("ui.theme", value)}
              />
              <SelectRow
                label="Accent color"
                hint="UI highlight color."
                value={getAtPath(draft, "ui.accent") || "pink"}
                options={ACCENT_OPTIONS}
                onChange={(value) => setValue("ui.accent", value)}
              />
              <ToggleRow label="Reduce motion" hint="Cuts down animations and transitions." checked={Boolean(getAtPath(draft, "ui.reduceMotion"))} onChange={(value) => setValue("ui.reduceMotion", value)} />
              <ToggleRow label="Compact mode" hint="Denser spacing across the verse UI." checked={Boolean(getAtPath(draft, "ui.compactMode"))} onChange={(value) => setValue("ui.compactMode", value)} />
              <ToggleRow label="Private account" hint="Only mutual follows can view your posts, boards, followers, and following." checked={Boolean(getAtPath(draft, "privacy.accountPrivate"))} onChange={(value) => setValue("privacy.accountPrivate", value)} />
            </SettingsGroup>
          ) : null}

          {section === "feed" ? (
            <SettingsGroup title="Feed" dataRole="settings-feed">
              <SelectRow
                label="Default lane"
                hint="Which lane opens first."
                value={getAtPath(draft, "feed.defaultLane") || "fits"}
                options={LANE_OPTIONS}
                onChange={(value) => setValue("feed.defaultLane", value)}
              />
              <ToggleRow label="Autoplay media" hint="Auto-play videos/GIFs while scrolling." checked={Boolean(getAtPath(draft, "feed.autoplay"))} onChange={(value) => setValue("feed.autoplay", value)} />
              <ToggleRow label="Show sensitive content" hint="If off, sensitive posts are blurred." checked={Boolean(getAtPath(draft, "feed.showSensitive"))} onChange={(value) => setValue("feed.showSensitive", value)} />
              <SelectRow
                label="Default sort"
                hint="How the feed is sorted when you open it."
                value={getAtPath(draft, "feed.defaultSort") || "trending"}
                options={SORT_OPTIONS}
                onChange={(value) => setValue("feed.defaultSort", value)}
              />
            </SettingsGroup>
          ) : null}

          {section === "discovery" ? (
            <SettingsGroup title="Discovery" dataRole="settings-discovery">
              <ToggleRow label="Learn from what I do here" hint="Builds your aesthetic profile from what you view, save and like. Learning stays paused after reset during this MVP." disabled={Boolean(getAtPath(draft, "taste.resetAt") || getAtPath(settings, "taste.resetAt"))} checked={getAtPath(draft, "taste.tracking") !== false} onChange={(value) => setValue("taste.tracking", value)} />
              <ActionRow
                label="Start my taste over"
                hint="Clears covered learning history and inferred profiles. Learning stays paused after reset during this MVP. Your posts and saves are untouched."
                actionLabel="Reset"
                doneAt={getAtPath(draft, "taste.resetAt")}
                onActivate={() => setValue("taste.resetAt", new Date().toISOString())}
              />
              <ToggleRow label="Let others find me through shared taste" hint="Allows your public boards and profile to appear to members with similar taste." checked={getAtPath(draft, "discovery.discoverable") !== false} onChange={(value) => setValue("discovery.discoverable", value)} />
              <SelectRow
                label="Emerging aesthetics"
                hint="How much unproven, still-forming style to mix into discovery."
                value={getAtPath(draft, "discovery.emergentSensitivity") || "normal"}
                options={SENSITIVITY_OPTIONS}
                onChange={(value) => setValue("discovery.emergentSensitivity", value)}
              />
              <ToggleRow label="Show emerging styles" hint="Display AI-discovered aesthetic trends in Explore." checked={getAtPath(draft, "discovery.showEmergentStyles") !== false} onChange={(value) => setValue("discovery.showEmergentStyles", value)} />
              <ToggleRow label="Show my taste profile" hint="Display your top aesthetics at the top of Explore." checked={getAtPath(draft, "discovery.showTasteRow") !== false} onChange={(value) => setValue("discovery.showTasteRow", value)} />
              <ToggleRow label="Save search history" hint="Remember your aesthetic searches for quick access." checked={getAtPath(draft, "discovery.saveSearchHistory") !== false} onChange={(value) => setValue("discovery.saveSearchHistory", value)} />
            </SettingsGroup>
          ) : null}

          {section === "tracker" ? (
            <SettingsGroup title="Aesthetic Tracker" dataRole="settings-tracker">
              <ToggleRow label="Show tracker widget" hint="Display tracker card in chat lobby and discovery surfaces." checked={getAtPath(draft, "tracker.showWidget") !== false} onChange={(value) => setValue("tracker.showWidget", value)} />
              <SelectRow
                label="Tracker focus"
                hint="Whether the widget leads with your long-term core or your recent mood."
                value={getAtPath(draft, "tracker.focus") || "balanced"}
                options={FOCUS_OPTIONS}
                onChange={(value) => setValue("tracker.focus", value)}
              />
              <ToggleRow label="Show recent mood" hint="Include your short-term taste alongside your core identity." checked={getAtPath(draft, "tracker.showLatelyLayer") !== false} onChange={(value) => setValue("tracker.showLatelyLayer", value)} />
              <ToggleRow label="Auto-refresh tracker" hint="Keep your tracker state fresh in the background." checked={getAtPath(draft, "tracker.autoRefresh") !== false} onChange={(value) => setValue("tracker.autoRefresh", value)} />
              <SelectRow
                label="Refresh interval"
                hint="How often tracker data refreshes automatically."
                value={Number(getAtPath(draft, "tracker.refreshIntervalSec") || 45)}
                options={REFRESH_OPTIONS}
                onChange={(value) => setValue("tracker.refreshIntervalSec", Number(value))}
              />
              <ToggleRow label="Show lately pulse" hint="Display pulse trend bars in the tracker card." checked={getAtPath(draft, "tracker.showPulse") !== false} onChange={(value) => setValue("tracker.showPulse", value)} />
              <ToggleRow label="Show explanations" hint="Display 'Why it matters' and trend context text." checked={getAtPath(draft, "tracker.showExplanations") !== false} onChange={(value) => setValue("tracker.showExplanations", value)} />
              <ToggleRow label="Show status badges" hint="Display core/lately status badges in the tracker card." checked={getAtPath(draft, "tracker.showBadges") !== false} onChange={(value) => setValue("tracker.showBadges", value)} />
            </SettingsGroup>
          ) : null}

          {section === "privacy" ? (
            <SettingsGroup title="Privacy" dataRole="settings-privacy">
              <SelectRow
                label="Who can DM you"
                value={getAtPath(draft, "privacy.allowDMs") || "followers"}
                options={[
                  ["everyone", "Everyone"],
                  ["followers", "Followers only"],
                  ["no_one", "No one"],
                ]}
                onChange={(value) => setValue("privacy.allowDMs", value)}
              />
              <ToggleRow label="Allow follows" checked={getAtPath(draft, "privacy.allowFollows") !== false} onChange={(value) => setValue("privacy.allowFollows", value)} />
              <SelectRow
                label="Profile visibility"
                hint="Who can see your aesthetic canvas."
                value={getAtPath(draft, "privacy.profileVisibility") || "everyone"}
                options={[
                  ["everyone", "Everyone"],
                  ["followers", "Followers only"],
                  ["no_one", "No one"],
                ]}
                onChange={(value) => setValue("privacy.profileVisibility", value)}
              />
            </SettingsGroup>
          ) : null}

          {section === "notifications" ? (
            <SettingsGroup title="Notifications" dataRole="settings-notifications">
              <ToggleRow label="Likes" checked={getAtPath(draft, "notifications.likes") !== false} onChange={(value) => setValue("notifications.likes", value)} />
              <ToggleRow label="Comments" checked={getAtPath(draft, "notifications.comments") !== false} onChange={(value) => setValue("notifications.comments", value)} />
              <ToggleRow label="Follows" checked={getAtPath(draft, "notifications.follows") !== false} onChange={(value) => setValue("notifications.follows", value)} />
              <ToggleRow label="Direct messages" checked={getAtPath(draft, "notifications.dms") !== false} onChange={(value) => setValue("notifications.dms", value)} />
            </SettingsGroup>
          ) : null}
        </div>
      ) : null}

      {dirty ? (
        <div className="av-phone-settings__dirty" data-role="settings-dirty-bar">
          <span>Unsaved changes</span>
          {saveError ? <em>{saveError}</em> : null}
          <button type="button" onClick={discard}>Discard</button>
          <button type="button" onClick={save} disabled={saving}>{saving ? "Saving" : "Save"}</button>
        </div>
      ) : saveError ? (
        <div className="av-phone-settings__dirty" data-role="settings-save-error">
          <em>{saveError}</em>
          <button type="button" onClick={() => setSaveError("")}>Dismiss</button>
        </div>
      ) : null}

      {confirmClose ? (
        <AestheticBottomSheet open onClose={() => setConfirmClose(false)} ariaLabel="Discard changes" dataRole="settings-dirty-confirm" bodyClassName="av-phone-sheet__card">
          <h3>Discard changes?</h3>
          <p>Your settings edits have not been saved.</p>
          <button type="button" className="is-danger" onClick={() => { discard(); onClose?.(); }}><X size={17} />Discard and close</button>
          <button type="button" className="av-phone-sheet__primary" onClick={save} disabled={saving}><Save size={17} />Save</button>
        </AestheticBottomSheet>
      ) : null}
    </section>
  );
}

function SettingsGroup({ title, dataRole, children }) {
  return (
    <section className="av-phone-settings__group" data-role={dataRole}>
      <h2>{title}</h2>
      {children}
    </section>
  );
}

function TextField({ label, value, onChange }) {
  return (
    <label className="av-phone-settings-row">
      <span>{label}</span>
      <input value={value} onChange={(event) => onChange(event.target.value)} />
    </label>
  );
}

function TextArea({ label, value, onChange }) {
  return (
    <label className="av-phone-settings-row">
      <span>{label}</span>
      <textarea value={value} rows={4} onChange={(event) => onChange(event.target.value)} />
    </label>
  );
}

/**
 * A button row. Unlike a toggle it has no "off" — activating it records that it
 * happened, and the recorded timestamp is shown back so the member can see the
 * reset took effect rather than wondering whether it did.
 *
 * Reuses the existing `av-phone-settings-row` classes rather than introducing a
 * parallel set, so it inherits the row layout, spacing and copy styling already
 * defined for this surface.
 */
function ActionRow({ label, hint = "", actionLabel = "Run", doneAt = null, onActivate }) {
  const done = doneAt ? new Date(doneAt) : null;
  const valid = done && !Number.isNaN(done.getTime());
  return (
    <div className="av-phone-settings-row av-phone-settings-row--action">
      <span className="av-phone-settings-row__copy">
        <b>{label}</b>
        {hint ? <small>{hint}</small> : null}
        {valid ? <small data-state="done">Last reset {done.toLocaleDateString()}</small> : null}
      </span>
      <button type="button" onClick={onActivate}>{actionLabel}</button>
    </div>
  );
}

function ToggleRow({ label, checked, onChange, hint = "", disabled = false }) {
  return (
    <label className="av-phone-settings-row av-phone-settings-row--toggle">
      <span className="av-phone-settings-row__copy">
        <b>{label}</b>
        {hint ? <small>{hint}</small> : null}
      </span>
      <input type="checkbox" disabled={disabled} checked={checked} onChange={(event) => onChange(event.target.checked)} />
    </label>
  );
}

function SelectRow({ label, value, options, onChange, hint = "" }) {
  return (
    <label className="av-phone-settings-row">
      <span className="av-phone-settings-row__copy">
        <b>{label}</b>
        {hint ? <small>{hint}</small> : null}
      </span>
      <select value={value} onChange={(event) => onChange(event.target.value)}>
        {options.map(([optionValue, optionLabel]) => (
          <option key={optionValue} value={optionValue}>{optionLabel}</option>
        ))}
      </select>
    </label>
  );
}

function ProfileMediaPreview({ draft, uploadingKind, uploadMedia }) {
  const banner = safeUrl(getAtPath(draft, "profile.banner") || "");
  const pfp = safeUrl(getAtPath(draft, "profile.pfp") || "");
  return (
    <div className="av-phone-settings-media" data-role="settings-profile-media">
      <div className="av-phone-settings-media__banner">
        {banner ? <img src={banner} alt="" draggable={false} /> : null}
        <label>
          <ImagePlus size={16} />
          {uploadingKind === "banner" ? "Uploading" : "Banner"}
          <NativeFileInput type="file" accept="image/*" onChange={(event) => uploadMedia("banner", event.target.files?.[0] || null)} />
        </label>
      </div>
      <div className="av-phone-settings-media__avatar">
        {pfp ? <img src={pfp} alt="" draggable={false} /> : <UserRound size={26} />}
        <label>
          <ImagePlus size={15} />
          {uploadingKind === "pfp" ? "Uploading" : "Avatar"}
          <NativeFileInput type="file" accept="image/*" onChange={(event) => uploadMedia("pfp", event.target.files?.[0] || null)} />
        </label>
      </div>
    </div>
  );
}
