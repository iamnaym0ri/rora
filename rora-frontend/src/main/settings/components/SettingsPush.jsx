import { useCallback, useEffect, useState, useId } from "react";
import SettingsToggle from "./SettingsToggle.jsx";
import { isNativeTrial } from "../../../platform/native.js";
import {
  enablePush, detachPush, openDeviceSettings, pushPermission,
  readPushState, setDeviceEnabled, syncPush,
} from "../../../platform/pushController.js";

/**
 * Phone notifications.
 *
 * ─── TWO FACTS, NOT ONE ────────────────────────────────────────────────────
 *
 * The OS permission and Rora's own preference are separate, and this surface
 * has to be able to say which one is standing in the way. "Off" and "you said
 * no to iOS six months ago" need different sentences and different buttons —
 * one is a toggle, the other is a trip to the Settings app.
 *
 * ─── WHAT IT SHOWS ON THE WEB ──────────────────────────────────────────────
 *
 * Nothing that pretends. Push here means the installed app; a browser gets an
 * honest line saying so rather than a switch that would do nothing. Existing
 * web notification behaviour is untouched.
 *
 * ─── AND WHEN THE BUILD CANNOT SEND ────────────────────────────────────────
 *
 * A build with no provider configured says it is not available yet and stops.
 * It does not retry, and it does not leave a switch on that silently enables
 * nothing.
 */
const COPY = {
  unsupported: "Phone notifications are part of the Rora app. Install it to turn them on.",
  unavailable: "Phone notifications aren't available on this build yet.",
  denied: "Notifications are turned off for Rora in your phone's settings.",
  prompt: "Rora will ask your phone for permission when you turn this on.",
  pending: "Finishing setup with your phone…",
  failed: "Your phone couldn't finish setting up notifications. Try again.",
};

export default function SettingsPush({ value, disabled = false, onChange }) {
  const pushIds = useId();
  const preference = value && typeof value === "object" ? value : {};
  const enabled = preference.enabled === true;

  const [state, setState] = useState({ loading: true, available: false, devices: [], permission: "unsupported" });
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");

  const refresh = useCallback(async () => {
    if (!isNativeTrial()) {
      setState({ loading: false, available: false, devices: [], permission: "unsupported" });
      return;
    }
    try {
      const [server, permission] = await Promise.all([readPushState(), pushPermission()]);
      const platform = permission === "unsupported" ? null : server.available;
      setState({
        loading: false,
        // Either platform being configured is enough for this device to try;
        // the server refuses anything it cannot actually send.
        available: Boolean(platform && (platform.ios || platform.android)),
        devices: server.devices || [],
        permission,
      });
    } catch {
      setState({ loading: false, available: false, devices: [], permission: "unsupported" });
    }
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);

  // Coming back from the OS settings screen is the one moment a denial may
  // have become a grant. Reconcile then, rather than prompting again.
  useEffect(() => {
    if (!isNativeTrial()) return undefined;
    const onVisible = () => { if (document.visibilityState === "visible") void refresh(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [refresh]);

  async function turnOn() {
    setBusy(true);
    setNotice("");
    try {
      const result = await enablePush();
      if (result.state === "active" || result.state === "pending") {
        onChange({ ...preference, enabled: true });
        setNotice(result.state === "pending" ? COPY.pending : "");
      } else {
        setNotice(COPY[result.state] || COPY.failed);
      }
      await refresh();
    } finally { setBusy(false); }
  }

  async function turnOff() {
    setBusy(true);
    setNotice("");
    try {
      // The account preference goes off, and this device stops being sent to.
      // The registration itself is kept, so turning it back on later does not
      // need a fresh permission prompt.
      onChange({ ...preference, enabled: false });
      await detachPush();
      await refresh();
    } finally { setBusy(false); }
  }

  if (!isNativeTrial()) {
    return <p className="main-settings-connected-note">{COPY.unsupported}</p>;
  }
  if (state.loading) {
    return <p className="main-settings-connected-note">Checking your phone…</p>;
  }
  if (!state.available) {
    return <p className="main-settings-connected-note">{COPY.unavailable}</p>;
  }

  const blockedByOs = state.permission === "denied";
  // The switch is unavailable while the phone blocks Rora: the note below says
  // why, and the switch names it. "On"/"Off" repeats the switch's own state.
  const deniedNoteId = `${pushIds}-denied`;

  return (
    <div className="main-settings-digest main-settings-push">
      <div className="main-settings-digest-row">
        <SettingsToggle
          checked={enabled}
          disabled={disabled || busy || blockedByOs}
          ariaLabel="Phone notifications"
          ariaDescribedBy={blockedByOs ? deniedNoteId : undefined}
          onChange={(next) => { void (next ? turnOn() : turnOff()); }}
        />
        <span className="main-settings-digest-state" aria-hidden="true">{enabled ? "On" : "Off"}</span>
      </div>

      {blockedByOs ? (
        <>
          <p id={deniedNoteId} className="main-settings-connected-note">{COPY.denied}</p>
          {/* A second in-app prompt would do nothing: once denied, only the
              OS settings screen can change this. */}
          <button type="button" className="main-settings-link-btn" onClick={() => { void openDeviceSettings(); }}>
            Open phone settings
          </button>
        </>
      ) : null}

      {!blockedByOs && !enabled ? <p className="main-settings-connected-note">{COPY.prompt}</p> : null}
      {/* One status region that is always there, so a new notice is spoken; empty, it takes no space. */}
      <p className={notice ? "main-settings-connected-note" : "rora-sr-only"} role="status">{notice || ""}</p>

      {enabled && state.devices.length > 1 ? (
        <ul className="main-settings-device-list">
          {state.devices.map((device) => (
            <li key={device.installationId} className="main-settings-digest-row">
              <span className="main-settings-digest-state">
                {device.platform === "ios" ? "iPhone" : "Android phone"}
                {device.unavailable ? " — stopped working" : ""}
              </span>
              <SettingsToggle
                checked={device.notificationsEnabled && !device.unavailable}
                disabled={disabled || busy || device.unavailable}
                ariaLabel={`Notifications on this ${device.platform === "ios" ? "iPhone" : "Android phone"}`}
                onChange={async (next) => {
                  setBusy(true);
                  try {
                    await setDeviceEnabled(device.installationId, next);
                    await refresh();
                  } finally { setBusy(false); }
                }}
              />
            </li>
          ))}
        </ul>
      ) : null}

      {enabled ? (
        <button
          type="button"
          className="main-settings-link-btn"
          disabled={busy}
          onClick={async () => { setBusy(true); try { await syncPush(); await refresh(); } finally { setBusy(false); } }}
        >
          Check this phone again
        </button>
      ) : null}
    </div>
  );
}
