import { useMemo, useState } from "react";
import { useVerse } from "../../verseContext.js";
import "../../index.css";

/**
 * SettingsBlock (core)
 * Intents:
 * - OPEN_TOS {}
 * - UPDATE_VERSE_PREF { key, value }
 * - SUBSCRIBE_VERSE { tier }
 * - LOGOUT_REQUEST {}
 */
export default function SettingsBlock({ data, ui }) {
  const { emitIntent, userSubAccount, verseName } = useVerse();
  const [prefs, setPrefs] = useState(data?.prefs || {});

  const handleIntent = (type, payload = {}, meta = {}) =>
    emitIntent({ type, from: "SettingsBlock", payload, meta });

  const items = useMemo(() => ([
    { key: "nsfw", label: "Content sensitivity", type: "toggle" },
    { key: "autoplay", label: "Autoplay media", type: "toggle" },
    { key: "notifications", label: "Notifications", type: "toggle" },
  ]), []);

  const toggle = (key) => {
    const next = { ...prefs, [key]: !prefs[key] };
    setPrefs(next);
    handleIntent("UPDATE_VERSE_PREF", { key, value: next[key] });
  };

  return (
    <div className="settings-block">
      <h3>{ui?.title || "Settings"}</h3>
      <p className="muted">Verse: {verseName} • @{userSubAccount?.username || "unknown"}</p>

      <div className="settings-list">
        {items.map(it => (
          <div key={it.key} className="settings-row">
            <span>{it.label}</span>
            <button type="button" onClick={() => toggle(it.key)}>
              {prefs[it.key] ? "On" : "Off"}
            </button>
          </div>
        ))}
      </div>

      <div className="settings-actions">
        <button type="button" onClick={() => handleIntent("OPEN_TOS")}>Terms</button>
        <button type="button" onClick={() => handleIntent("SUBSCRIBE_VERSE", { tier: "pro" })}>Upgrade</button>
        <button type="button" onClick={() => handleIntent("LOGOUT_REQUEST")}>Logout</button>
      </div>
    </div>
  );
}
