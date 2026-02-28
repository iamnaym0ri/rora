import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import axios from "../axios.jsx";
import { Back, LogOutIcon } from "../assets/svg.jsx";
import CardContain from "../MainComponents/CardContain.jsx";
import Contain from "../MainComponents/Contain.jsx";
import { useAuth } from "../useAuth.js";
import "../main/main.css";
import "../main/mainSettings.css";

const NOTIFICATION_LABELS = {
  friendRequests: "Friend Requests",
  mentions: "Mentions",
  verseActivity: "Verse Activity",
  directMessages: "Direct Messages",
};

const SOCIAL_LABELS = {
  prioritizeFriendsInFeed: "Prioritize Friends In Feed",
  includeFriendVerseActivityInOverview: "Include Friend Verse Activity In Overview",
};

function parsePinnedVerses(value) {
  if (!value) return [];
  return String(value)
    .split(",")
    .map((x) => x.trim().toLowerCase())
    .filter(Boolean);
}

function formatTime(value) {
  if (!value) return "Never";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Never";
  return date.toLocaleString();
}

export default function Settings() {
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const [settings, setSettings] = useState(null);
  const [meta, setMeta] = useState({ source: "unknown", updatedAt: null });
  const [dirtySections, setDirtySections] = useState({});
  const [loading, setLoading] = useState(true);
  const [savingSection, setSavingSection] = useState("");
  const [savingAll, setSavingAll] = useState(false);
  const [error, setError] = useState("");

  const loadSettings = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await axios.get("/rora/main/settings");
      setSettings(res.data.settings || {});
      setMeta({
        source: res.data.meta?.source || "unknown",
        updatedAt: res.data.meta?.updatedAt || null,
      });
      setDirtySections({});
    } catch (err) {
      console.error("Settings fetch failed:", err);
      setError(err?.response?.data?.message || "Failed to load settings");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const updateSectionState = (section, key, value) => {
    setSettings((prev) => ({
      ...(prev || {}),
      [section]: {
        ...(prev?.[section] || {}),
        [key]: value,
      },
    }));
    setDirtySections((prev) => ({ ...prev, [section]: true }));
  };

  const saveSection = async (section) => {
    const payload = settings?.[section] || {};
    setSavingSection(section);
    try {
      const response = await axios.patch("/rora/main/settings", { section, updates: payload });
      setMeta({
        source: response.data?.meta?.source || meta.source,
        updatedAt: response.data?.meta?.updatedAt || new Date().toISOString(),
      });
      setDirtySections((prev) => ({ ...prev, [section]: false }));
      toast.success(`${section} settings saved`);
    } catch (err) {
      if (err?.response?.status === 404 || err?.response?.status === 405) {
        const response = await axios.post("/rora/main/settings", { section, updates: payload });
        setMeta({
          source: response.data?.meta?.source || meta.source,
          updatedAt: response.data?.meta?.updatedAt || new Date().toISOString(),
        });
        setDirtySections((prev) => ({ ...prev, [section]: false }));
        toast.success(`${section} settings saved`);
      } else {
        console.error(`Failed saving ${section}:`, err);
        const message = err?.response?.data?.message || `Failed to save ${section}`;
        toast.error(message);
      }
    } finally {
      setSavingSection("");
    }
  };

  const saveAll = async () => {
    const sections = Object.keys(dirtySections).filter((key) => dirtySections[key]);
    if (!sections.length) return;
    setSavingAll(true);
    try {
      for (const section of sections) {
        await saveSection(section);
      }
      toast.success("All pending settings saved");
    } finally {
      setSavingAll(false);
    }
  };

  const pinnedVersesText = useMemo(
    () => (settings?.platform?.quickSwitchPinnedVerses || []).join(", "),
    [settings?.platform?.quickSwitchPinnedVerses]
  );

  const hasDirty = useMemo(
    () => Object.values(dirtySections).some(Boolean),
    [dirtySections]
  );

  const handleLogout = async () => {
    try {
      await logout();
      navigate("/", { replace: true });
    } catch (error) {
      console.error("Logout failed:", error);
      toast.error("Logout failed");
    }
  };

  return (
    <div className="subPages settings main-settings-page">
      <div className="back">
        <CardContain
          dataType="image"
          bgColor="black"
          width="fit-content"
          height="fit-content"
          shape="circle"
          type="button"
          route="/app"
        >
          <Back />
        </CardContain>
      </div>

      <div className="main-settings-header">
        <h1 className="main-settings-title">Settings</h1>
        <p className="main-settings-subtitle">
          Persisted platform controls for account, privacy, social, and recommendation behavior.
        </p>
        <div className="main-settings-meta">
          <span>Storage: {meta.source}</span>
          <span>Last update: {formatTime(meta.updatedAt)}</span>
          <button
            className="main-settings-save"
            disabled={!hasDirty || savingAll}
            onClick={saveAll}
          >
            {savingAll ? "Saving all..." : "Save All Changes"}
          </button>
        </div>
      </div>

      {loading ? (
        <div className="main-dashboard-card">
          <p className="main-dashboard-card-detail">Loading settings...</p>
        </div>
      ) : error ? (
        <div className="main-dashboard-card">
          <p className="main-dashboard-card-detail">{error}</p>
        </div>
      ) : (
        <div className="main-settings-sections">
          <section className="main-settings-section">
            <div className="main-settings-section-header">
              <h3 className="main-settings-section-title">Account</h3>
              {dirtySections.account && <span className="main-settings-dirty">Unsaved</span>}
            </div>
            <div className="main-settings-section-body">
              <label className="main-settings-field">
                <span>Username</span>
                <input value={settings?.account?.username || user?.username || ""} readOnly />
              </label>
              <label className="main-settings-field">
                <span>Email</span>
                <input value={settings?.account?.email || user?.email || ""} readOnly />
              </label>
              <label className="main-settings-field">
                <span>Display Name</span>
                <input
                  value={settings?.account?.name || ""}
                  onChange={(e) => updateSectionState("account", "name", e.target.value)}
                />
              </label>
              <button
                className="main-settings-save"
                onClick={() => saveSection("account")}
                disabled={savingSection === "account" || !dirtySections.account}
              >
                {savingSection === "account" ? "Saving..." : "Save Account"}
              </button>
            </div>
          </section>

          <section className="main-settings-section">
            <div className="main-settings-section-header">
              <h3 className="main-settings-section-title">Privacy</h3>
              {dirtySections.privacy && <span className="main-settings-dirty">Unsaved</span>}
            </div>
            <div className="main-settings-section-body">
              <label className="main-settings-field">
                <span>Profile Visibility</span>
                <select
                  value={settings?.privacy?.profileVisibility || "public"}
                  onChange={(e) => updateSectionState("privacy", "profileVisibility", e.target.value)}
                >
                  <option value="public">Public</option>
                  <option value="friends">Friends</option>
                  <option value="private">Private</option>
                </select>
              </label>
              <label className="main-settings-field">
                <span>Friend Request Policy</span>
                <select
                  value={settings?.privacy?.friendRequestPolicy || "everyone"}
                  onChange={(e) => updateSectionState("privacy", "friendRequestPolicy", e.target.value)}
                >
                  <option value="everyone">Everyone</option>
                  <option value="friends_of_friends">Friends of Friends</option>
                  <option value="none">No One</option>
                </select>
              </label>
              <label className="main-settings-toggle">
                <input
                  type="checkbox"
                  checked={!!settings?.privacy?.showOnlineStatus}
                  onChange={(e) => updateSectionState("privacy", "showOnlineStatus", e.target.checked)}
                />
                <span>Show Online Status</span>
              </label>
              <button
                className="main-settings-save"
                onClick={() => saveSection("privacy")}
                disabled={savingSection === "privacy" || !dirtySections.privacy}
              >
                {savingSection === "privacy" ? "Saving..." : "Save Privacy"}
              </button>
            </div>
          </section>

          <section className="main-settings-section">
            <div className="main-settings-section-header">
              <h3 className="main-settings-section-title">Notifications</h3>
              {dirtySections.notifications && <span className="main-settings-dirty">Unsaved</span>}
            </div>
            <div className="main-settings-section-body">
              {Object.entries(NOTIFICATION_LABELS).map(([key, label]) => (
                <label key={key} className="main-settings-toggle">
                  <input
                    type="checkbox"
                    checked={!!settings?.notifications?.[key]}
                    onChange={(e) => updateSectionState("notifications", key, e.target.checked)}
                  />
                  <span>{label}</span>
                </label>
              ))}
              <button
                className="main-settings-save"
                onClick={() => saveSection("notifications")}
                disabled={savingSection === "notifications" || !dirtySections.notifications}
              >
                {savingSection === "notifications" ? "Saving..." : "Save Notifications"}
              </button>
            </div>
          </section>

          <section className="main-settings-section">
            <div className="main-settings-section-header">
              <h3 className="main-settings-section-title">Social & Feed</h3>
              {dirtySections.social && <span className="main-settings-dirty">Unsaved</span>}
            </div>
            <div className="main-settings-section-body">
              {Object.entries(SOCIAL_LABELS).map(([key, label]) => (
                <label key={key} className="main-settings-toggle">
                  <input
                    type="checkbox"
                    checked={!!settings?.social?.[key]}
                    onChange={(e) => updateSectionState("social", key, e.target.checked)}
                  />
                  <span>{label}</span>
                </label>
              ))}
              <button
                className="main-settings-save"
                onClick={() => saveSection("social")}
                disabled={savingSection === "social" || !dirtySections.social}
              >
                {savingSection === "social" ? "Saving..." : "Save Social Settings"}
              </button>
            </div>
          </section>

          <section className="main-settings-section">
            <div className="main-settings-section-header">
              <h3 className="main-settings-section-title">Platform</h3>
              {dirtySections.platform && <span className="main-settings-dirty">Unsaved</span>}
            </div>
            <div className="main-settings-section-body">
              <label className="main-settings-field">
                <span>Dashboard Density</span>
                <select
                  value={settings?.platform?.dashboardDensity || "comfortable"}
                  onChange={(e) => updateSectionState("platform", "dashboardDensity", e.target.value)}
                >
                  <option value="compact">Compact</option>
                  <option value="comfortable">Comfortable</option>
                  <option value="expanded">Expanded</option>
                </select>
              </label>
              <label className="main-settings-field">
                <span>Quick Switch Pinned Verses</span>
                <input
                  value={pinnedVersesText}
                  onChange={(e) =>
                    updateSectionState(
                      "platform",
                      "quickSwitchPinnedVerses",
                      parsePinnedVerses(e.target.value)
                    )
                  }
                  placeholder="aesthetics, tech, anime"
                />
              </label>
              <button
                className="main-settings-save"
                onClick={() => saveSection("platform")}
                disabled={savingSection === "platform" || !dirtySections.platform}
              >
                {savingSection === "platform" ? "Saving..." : "Save Platform Settings"}
              </button>
            </div>
          </section>

          <section className="main-settings-section">
            <div className="main-settings-section-header">
              <h3 className="main-settings-section-title">Verses</h3>
              {dirtySections.verses && <span className="main-settings-dirty">Unsaved</span>}
            </div>
            <div className="main-settings-section-body">
              <label className="main-settings-field">
                <span>Default Verse</span>
                <input
                  value={settings?.verses?.defaultVerse || ""}
                  onChange={(e) => updateSectionState("verses", "defaultVerse", e.target.value.toLowerCase())}
                  placeholder="aesthetics"
                />
              </label>
              <label className="main-settings-toggle">
                <input
                  type="checkbox"
                  checked={!!settings?.verses?.autoSyncSubaccounts}
                  onChange={(e) => updateSectionState("verses", "autoSyncSubaccounts", e.target.checked)}
                />
                <span>Auto Sync Subaccounts</span>
              </label>
              <button
                className="main-settings-save"
                onClick={() => saveSection("verses")}
                disabled={savingSection === "verses" || !dirtySections.verses}
              >
                {savingSection === "verses" ? "Saving..." : "Save Verse Settings"}
              </button>
            </div>
          </section>

          <section className="main-settings-section">
            <div className="main-settings-section-header">
              <h3 className="main-settings-section-title">Platform Intelligence</h3>
              {dirtySections.intelligence && <span className="main-settings-dirty">Unsaved</span>}
            </div>
            <div className="main-settings-section-body">
              <label className="main-settings-toggle">
                <input
                  type="checkbox"
                  checked={!!settings?.intelligence?.recommendVerses}
                  onChange={(e) => updateSectionState("intelligence", "recommendVerses", e.target.checked)}
                />
                <span>Enable verse recommendations</span>
              </label>
              <label className="main-settings-toggle">
                <input
                  type="checkbox"
                  checked={!!settings?.intelligence?.explainRecommendations}
                  onChange={(e) => updateSectionState("intelligence", "explainRecommendations", e.target.checked)}
                />
                <span>Show recommendation explanations</span>
              </label>
              <button
                className="main-settings-save"
                onClick={() => saveSection("intelligence")}
                disabled={savingSection === "intelligence" || !dirtySections.intelligence}
              >
                {savingSection === "intelligence" ? "Saving..." : "Save Intelligence Settings"}
              </button>
            </div>
          </section>

          <section className="main-settings-section">
            <div className="main-settings-section-header">
              <h3 className="main-settings-section-title">Session</h3>
            </div>
            <div className="main-settings-section-body">
              <button className="main-settings-logout-btn" onClick={handleLogout}>
                Log Out
                <Contain width="fit-content" height="fit-content" bgColor="transparent" m="2px 0 0 0">
                  <LogOutIcon />
                </Contain>
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
