import { useMemo, useRef, useState } from "react";
import { ArrowLeft, Save, X } from "lucide-react";
import { normalizeVerseAvailabilityKey } from "../../main/utils/verseAvailability.js";
import { useVerse, useVerseRuntime } from "../../verseContext.js";
import useVerseFieldReveal from "../../platform/useVerseFieldReveal.js";
import {
  deepClone,
  getAtPath,
} from "./aestheticPhoneUtils.js";
import useVerseSettingsReview from "../useVerseSettingsReview.js";
import VerseSettingsReview from "../VerseSettingsReview.jsx";
import AestheticBottomSheet from "./AestheticBottomSheet.jsx";
import AestheticPhoneProfileEditor from "./AestheticPhoneProfileEditor.jsx";
import { announceAestheticProfileSaved, profileSaveMessage } from "./aestheticProfileActions.js";
import { confirmRora, failRora } from "../../platform/confirmRora.js";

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
// The phone feed has two orders: the ranked one ("trending"; the desktop's "For You" is the same order) and Latest.
const PHONE_SORT_OPTIONS = [
  ["trending", "For you"],
  ["latest", "Latest"],
];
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

export default function AestheticPhoneSettings({ onClose, initialSection = "identity" }) {
  const { patchUserSubAccount, userSubAccount, fetchVerseSettings } = useVerse();
  const runtime = useVerseRuntime();
  const verseType = normalizeVerseAvailabilityKey(runtime.verseType || userSubAccount?.versetype) || "aesthetics";
  const verseId = runtime.verseId;
  // 2.2.17 item 11: field-scoped saving (a held field locks only itself) and a
  // confirmation for every confirmed outcome; the Profile group is its own editor.
  const model = useVerseSettingsReview({ accountId: runtime.userId, verseId, verseType, normalize: mergeSettings, fieldScoped: true,
    onApplied: data => {
      if (data.subAccount) patchUserSubAccount?.(data.subAccount);
      // Release 2.2.18 (owner item 12): the Verse re-reads its settings, so a saved sort or Reduce motion applies now.
      void Promise.resolve(fetchVerseSettings?.()).catch(() => {});
    } });
  const settingsRootRef = useRef(null);
  useVerseFieldReveal(settingsRootRef, true);
  const { settings, draft, loading, busy: saving, error, load, setValue } = model;
  const [section, setSection] = useState(initialSection || "identity");
  const [confirmClose, setConfirmClose] = useState(false);

  const dirty = model.dirtyCount > 0;
  const discard = async () => { if (!model.locked && await model.discard()) { setConfirmClose(false); return true; } return false; };
  const close = () => {
    if (model.pending) { onClose?.(); return; } // Durable saved submission is not cancelled by closing.
    if (dirty) { setConfirmClose(true); return; }
    onClose?.();
  };

  const save = async () => {
    const outcome = await model.save();
    const kind = outcome?.outcome;
    if (kind === "saved" || kind === "held") {
      confirmRora(profileSaveMessage(outcome));
      announceAestheticProfileSaved({ outcome: kind });
    } else if (kind === "rejected" && outcome.field) {
      setSection("identity"); // said in place, under the field
    } else if (kind === "rejected" || kind === "refused") {
      failRora(outcome.message);
    } else if (kind === "unknown") {
      failRora("Your changes couldn't be confirmed. They're kept here.");
    }
    return outcome;
  };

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
    <section ref={settingsRootRef} className="av-phone-fullroute av-phone-settings" data-role="phone-settings">
      <header className="av-phone-fullroute__bar">
        <button type="button" className="av-phone-fullroute__icon" onClick={close} aria-label="Back to profile">
          <ArrowLeft size={20} />
        </button>
        <span>Settings</span>
        <button type="button" className="av-phone-fullroute__icon" onClick={save} disabled={!dirty || model.locked} aria-label="Save settings">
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

          {/* Release 2.2.18 (owner item 12): the settings scroll in their own container under the tabs, so a long page
              can't squash the tabs into a strip with the settings showing through. */}
          <div className="av-phone-settings__scroll" data-role="settings-scroll">
          {/* On Profile, a hold is explained under the held field itself. */}
          {section === "identity" && model.review.items.length && !model.saveError && !model.review.error && !model.pending ? null : <VerseSettingsReview model={model} />}
          <fieldset disabled={model.locked} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
          {section === "identity" ? (
            <SettingsGroup title="Profile" dataRole="settings-identity">
              <AestheticPhoneProfileEditor model={model} verseType={verseType} verseId={verseId} accountId={runtime.userId} />
            </SettingsGroup>
          ) : null}

          {section === "general" ? (
            <SettingsGroup title="General" dataRole="settings-general">
              {/* Release 2.2.18 (owner item 12): the phone shows only settings that work on the phone. Theme, accent and
                  compact mode style the desktop Verse surface, which the phone never renders, so they stay on the desktop. */}
              <ToggleRow label="Reduce motion" hint="Cuts down animations and transitions." checked={Boolean(getAtPath(draft, "ui.reduceMotion"))} onChange={(value) => setValue("ui.reduceMotion", value)} />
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
              {/* Autoplay and sensitive-content blurring belong to the desktop feed: the phone feed has neither. The phone
                  feed has two orders, so "Trending" and "For You" (the same ranked order) show as one. */}
              <SelectRow
                label="Default sort"
                hint="How the feed is sorted when you open it."
                value={getAtPath(draft, "feed.defaultSort") === "latest" ? "latest" : "trending"}
                options={PHONE_SORT_OPTIONS}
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
              <ToggleRow label="Save search history" hint="Remember your aesthetic searches for quick access." checked={getAtPath(draft, "discovery.saveSearchHistory") !== false} onChange={(value) => setValue("discovery.saveSearchHistory", value)} />
            </SettingsGroup>
          ) : null}

          {section === "tracker" ? (
            <SettingsGroup title="Aesthetic Tracker" dataRole="settings-tracker">
              {/* The widget, pulse, explanation, badge and refresh settings drive the desktop tracker card; the phone's
                  Tracker page always shows its full picture and refreshes when opened. */}
              <SelectRow
                label="Tracker focus"
                hint="Whether your tracker leads with your long-term core or your recent mood."
                value={getAtPath(draft, "tracker.focus") || "balanced"}
                options={FOCUS_OPTIONS}
                onChange={(value) => setValue("tracker.focus", value)}
              />
              <ToggleRow label="Show recent mood" hint="Include your short-term taste alongside your core identity." checked={getAtPath(draft, "tracker.showLatelyLayer") !== false} onChange={(value) => setValue("tracker.showLatelyLayer", value)} />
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
          </fieldset>
          </div>
        </div>
      ) : null}

      {dirty ? (
        <div className="av-phone-settings__dirty" data-role="settings-dirty-bar">
          <span>{model.pending ? "Submitted changes kept" : "Unsaved changes"}</span>
          <button type="button" onClick={discard} disabled={model.locked}>Discard</button>
          <button type="button" onClick={save} disabled={model.locked} aria-busy={saving ? "true" : undefined}>{saving ? "Saving…" : "Save changes"}</button>
        </div>
      ) : null}

      {confirmClose ? (
        <AestheticBottomSheet open onClose={() => setConfirmClose(false)} ariaLabel="Discard changes" dataRole="settings-dirty-confirm" bodyClassName="av-phone-sheet__card">
          <h3>Discard changes?</h3>
          <p>{model.pending ? "Your submitted changes are kept on this device. Closing does not cancel the server action." : "Your settings edits have not been saved."}</p>
          <button type="button" className="is-danger" disabled={model.locked} onClick={async () => { if (await discard()) onClose?.(); }}><X size={17} />Discard and close</button>
          <button type="button" className="av-phone-sheet__primary" disabled={model.locked} onClick={async () => {
            const outcome = await save();
            setConfirmClose(false);
            if (outcome?.outcome === "saved" || outcome?.outcome === "held") onClose?.();
          }}><Save size={17} />Save</button>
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
