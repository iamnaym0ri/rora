import { useRef, useState } from "react";
import { formatDateTime, formatTierLabel } from "../lib/format.js";
import { usePortal } from "../portal/PortalContext.jsx";

export default function SettingsScreen() {
  const { account, appearance, sessionExpiresAt, setBackgroundFromFile, setBackgroundOpacity, setProfilePhotoFromFile, resetAppearance } = usePortal();
  const [error, setError] = useState("");
  const pfpInputRef = useRef(null);
  const backgroundInputRef = useRef(null);

  async function handleImageUpload(event, callback) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    try {
      setError("");
      await callback(file);
    } catch (uploadError) {
      setError(uploadError?.message || "Unable to process that image.");
    }
  }

  return (
    <section className="screen-panel">
      <div className="panel-header">
        <div>
          <p className="eyebrow">Portal</p>
          <h1>Settings</h1>
        </div>
      </div>

      {error ? <div className="inline-error" role="alert">{error}</div> : null}

      <div className="detail-layout">
        <div className="detail-panel">
          <div className="detail-panel__section">
            <h2>Session</h2>
            <div className="detail-meta-grid">
              <div>
                <span className="detail-meta-grid__label">Operator</span>
                <span className="mono">{account?.username || "Unknown"}</span>
              </div>
              <div>
                <span className="detail-meta-grid__label">Tier</span>
                <span>{formatTierLabel(account?.tier)}</span>
              </div>
              <div>
                <span className="detail-meta-grid__label">Last login</span>
                <span className="mono">{formatDateTime(account?.last_login_at)}</span>
              </div>
              <div>
                <span className="detail-meta-grid__label">Session target expiry</span>
                <span className="mono">{sessionExpiresAt ? formatDateTime(sessionExpiresAt) : "Server-managed"}</span>
              </div>
            </div>
          </div>

          <div className="detail-panel__section">
            <h2>Portal defaults</h2>
            <p className="screen-note">
              The redesigned portal uses the same black-shell operator theme for every tier. Root can additionally personalize the background and sidebar profile image below.
            </p>
          </div>
        </div>

        <div className="detail-panel detail-panel--rail">
          {account?.tier === "root" ? (
            <div className="detail-panel__section">
              <h2>Portal appearance</h2>
              <div className="field">
                <span>Profile picture</span>
                <div className="inline-actions">
                  <button type="button" className="button button--secondary" onClick={() => pfpInputRef.current?.click()}>
                    {appearance.profilePhoto ? "Replace image" : "Upload image"}
                  </button>
                </div>
                <input
                  ref={pfpInputRef}
                  type="file"
                  accept="image/*"
                  className="sr-only"
                  onChange={(event) => handleImageUpload(event, setProfilePhotoFromFile)}
                />
              </div>

              <div className="field">
                <span>Background image</span>
                <div className="inline-actions">
                  <button type="button" className="button button--secondary" onClick={() => backgroundInputRef.current?.click()}>
                    {appearance.backgroundImage ? "Replace background" : "Upload background"}
                  </button>
                </div>
                <input
                  ref={backgroundInputRef}
                  type="file"
                  accept="image/*"
                  className="sr-only"
                  onChange={(event) => handleImageUpload(event, setBackgroundFromFile)}
                />
              </div>

              <label className="field">
                <span>Darkness</span>
                <input
                  type="range"
                  min="0.75"
                  max="0.95"
                  step="0.01"
                  value={appearance.backgroundOpacity}
                  onChange={(event) => setBackgroundOpacity(Number(event.target.value))}
                />
              </label>

              <div className="inline-actions">
                <button type="button" className="button button--ghost" onClick={resetAppearance}>
                  Reset to default
                </button>
              </div>
            </div>
          ) : (
            <div className="detail-panel__section">
              <h2>Appearance</h2>
              <div className="empty-state empty-state--compact">
                Root-exclusive personalization controls are not available for this tier.
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

