import { useMemo, useState } from "react";
import { useVerse } from "../../verseContext.js";
import "../../verse.css";

export default function SettingsBlock({ data, ui }) {
  const { emitIntent, userSubAccount, verseName } = useVerse();
  const [prefs, setPrefs] = useState(() => (data?.prefs || {}));

  const handleIntent = (type, payload = {}, meta = {}) =>
    emitIntent({ type, from: "SettingsBlock", payload, meta });

  const items = useMemo(
    () => [
      { key: "nsfw", label: "Content sensitivity", hint: "Filter harsher content" },
      { key: "autoplay", label: "Autoplay media", hint: "Clips start automatically" },
      { key: "notifications", label: "Notifications", hint: "Verse updates + mentions" },
    ],
    []
  );

  const toggle = (key) => {
    const nextVal = !prefs[key];
    const next = { ...prefs, [key]: nextVal };
    setPrefs(next);
    handleIntent("UPDATE_VERSE_PREF", { key, value: nextVal });
  };

  const title = ui?.title || "Settings";

  return (
    <div className="v-settings">
      <div className="v-settings-head">
        <div className="v-settings-title">{title}</div>
        <div className="v-settings-meta">
          <span className="v-settings-pill">{verseName}</span>
          <span className="v-settings-pill">@{userSubAccount?.username || "unknown"}</span>
        </div>
      </div>

      <div className="v-settings-list">
        {items.map((it) => {
          const on = Boolean(prefs[it.key]);
          return (
            <div key={it.key} className="v-settings-row">
              <div className="v-settings-left">
                <div className="v-settings-label">{it.label}</div>
                <div className="v-settings-hint muted">{it.hint}</div>
              </div>

              <button
                type="button"
                className={`v-toggle ${on ? "is-on" : "is-off"}`}
                onClick={() => toggle(it.key)}
                aria-pressed={on}
              >
                <span className="v-toggle-dot" />
                <span className="v-toggle-text">{on ? "On" : "Off"}</span>
              </button>
            </div>
          );
        })}
      </div>

      <div className="v-settings-actions">
        <button
          type="button"
          className="v-action v-action-ghost"
          onClick={() => handleIntent("OPEN_TOS")}
        >
          Terms
        </button>

        <button
          type="button"
          className="v-action v-action-primary"
          onClick={() => handleIntent("SUBSCRIBE_VERSE", { tier: "pro" })}
        >
          Upgrade
        </button>

        <button
          type="button"
          className="v-action v-action-danger"
          onClick={() => handleIntent("LOGOUT_REQUEST")}
        >
          Logout
        </button>
      </div>
    </div>
  );
}
