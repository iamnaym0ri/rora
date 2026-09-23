import NativeFileInput from "../../platform/NativeFileInput.jsx";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ACCENT_CHOICES } from "../../verses/aestheticAccentChoices.js";
import { Compass, GalleryVertical } from "lucide-react";
import axios from "../../axios.jsx";
import { useVerse, useVerseRuntime } from "../../verseContext.js";
import LoadingState from "../../components/LoadingState.jsx";
import { BellI, PrivateI, RightI, Settings as SettingsI, SparklesI, UserI, XI } from "../../assets/svg.jsx";

function isObj(x) {
  return x && typeof x === "object" && !Array.isArray(x);
}

function deepClone(x) {
  return JSON.parse(JSON.stringify(x ?? {}));
}

function getAtPath(obj, path) {
  if (!path) return obj;
  const parts = String(path).split(".");
  let cur = obj;
  for (const p of parts) {
    if (!isObj(cur) && !Array.isArray(cur)) return undefined;
    cur = cur?.[p];
  }
  return cur;
}

function setAtPath(obj, path, value) {
  const parts = String(path).split(".");
  const root = isObj(obj) ? obj : {};
  let cur = root;
  for (let i = 0; i < parts.length - 1; i++) {
    const k = parts[i];
    if (!isObj(cur[k])) cur[k] = {};
    cur = cur[k];
  }
  cur[parts[parts.length - 1]] = value;
  return root;
}

function buildPatchFromDirtyPaths(draft, dirtyPaths) {
  const patch = {};
  for (const path of dirtyPaths) {
    const v = getAtPath(draft, path);
    setAtPath(patch, path, v);
  }
  return patch;
}

function safeUrl(apiBase, u) {
  if (!u) return null;
  const raw = String(u).trim();
  if (!raw) return null;
  if (/^(https?:)?\/\//i.test(raw)) return raw;
  if (raw.startsWith("data:") || raw.startsWith("blob:")) return raw;
  const path = raw.startsWith("/") ? raw : `/${raw}`;
  return `${apiBase}${path}`;
}

function clampNum(v, min, max, fallback) {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function normalizeProfileDraft(value) {
  const raw = isObj(value) ? value : {};
  return {
    username: typeof raw.username === "string" ? raw.username : "",
    displayName: typeof raw.displayName === "string" ? raw.displayName : "",
    bio: typeof raw.bio === "string" ? raw.bio : "",
    banner: typeof raw.banner === "string" ? raw.banner : "",
    pfp: typeof raw.pfp === "string" ? raw.pfp : "",
    bannerPosX: clampNum(raw.bannerPosX, 0, 100, 50),
    bannerPosY: clampNum(raw.bannerPosY, 0, 100, 50),
    bannerZoom: clampNum(raw.bannerZoom, 1, 3, 1),
    pfpPosX: clampNum(raw.pfpPosX, 0, 100, 50),
    pfpPosY: clampNum(raw.pfpPosY, 0, 100, 50),
    pfpZoom: clampNum(raw.pfpZoom, 1, 3, 1),
  };
}

// You can override these per-verse via payload props later.
// This is a sane default so the block is usable immediately.
function defaultSectionsFor(verseType) {
  // Keep it generic: other verses can pass props.sections to fully replace.

  // Aesthetics Verse MVP sections (Blueprint)
  if (String(verseType || "").toLowerCase() === "aesthetics") {
    return [
      {
        id: "general",
        label: "General",
        groups: [
          {
            title: "Appearance",
            description: "Choose the base theme and accent color used throughout Aesthetic Verse.",
            fields: [
              {
                path: "ui.theme",
                kind: "select",
                label: "Theme",
                desc: "Light, dark, or system.",
                defaultValue: "dark",
                options: [
                  { value: "system", label: "System" },
                  { value: "dark", label: "Dark" },
                  { value: "light", label: "Light" },
                ],
              },
              {
                path: "ui.accent",
                kind: "select",
                label: "Accent color",
                desc: "UI highlight color.",
                defaultValue: "pink",
                // From the generated accent list. This block is only the FALLBACK
                // for a payload that predates the served declaration, but a stale
                // fallback is still a wrong surface for whoever hits it.
                options: ACCENT_CHOICES.map((c) => ({ value: c.value, label: c.label })),
              },
            ],
          },
          {
            title: "Motion & density",
            description: "Tune animation and spacing together without changing the Verse's visual theme.",
            fields: [
              {
                path: "ui.reduceMotion",
                kind: "toggle",
                label: "Reduce motion",
                desc: "Cuts down animations and transitions.",
                defaultValue: false,
              },
              {
                path: "ui.compactMode",
                kind: "toggle",
                label: "Compact mode",
                desc: "Denser spacing across the verse UI.",
                defaultValue: false,
              },
            ],
          },
          {
            title: "Account visibility",
            description: "Control who can see the identity and activity attached to this Verse profile.",
            fields: [
              {
                path: "privacy.accountPrivate",
                kind: "toggle",
                label: "Private account",
                desc: "Only mutual follows can view your posts, boards, followers, and following.",
                defaultValue: false,
              },
            ],
          },
        ],
      },
      {
        id: "profile",
        label: "Profile",
        groups: [
          {
            title: "Profile editor",
            description: "Edit the profile people see when you post, interact and appear inside this Verse.",
            className: "is-profile-editor",
            fields: [
              {
                path: "profile",
                kind: "profileEditor",
                label: "Aesthetic profile",
                desc: "Upload images, frame your crop, and preview before saving.",
                defaultValue: {
                  username: "",
                  displayName: "",
                  bio: "",
                  banner: "",
                  pfp: "",
                  bannerPosX: 50,
                  bannerPosY: 50,
                  bannerZoom: 1,
                  pfpPosX: 50,
                  pfpPosY: 50,
                  pfpZoom: 1,
                },
              },
            ],
          },
        ],
      },
      {
        id: "feed",
        label: "Feed",
        groups: [
          {
            title: "Browsing",
            fields: [
              {
                path: "feed.defaultLane",
                kind: "select",
                label: "Default lane",
                desc: "Which lane opens first.",
                defaultValue: "fits",
                options: [
                  { value: "fits", label: "Fits" },
                  { value: "bands", label: "Bands" },
                  { value: "albums", label: "Albums" },
                  { value: "textures", label: "Textures" },
                  { value: "tattoos", label: "Tattoos" },
                  { value: "photos", label: "Photos" },
                ],
              },
              {
                path: "feed.autoplay",
                kind: "toggle",
                label: "Autoplay media",
                desc: "Auto-play videos/GIFs while scrolling.",
                defaultValue: false,
              },
              {
                path: "feed.showSensitive",
                kind: "toggle",
                label: "Show sensitive content",
                desc: "If off, sensitive posts are blurred.",
                defaultValue: false,
              },
              {
                path: "feed.defaultSort",
                kind: "select",
                label: "Default sort",
                desc: "How the feed is sorted when you open it.",
                defaultValue: "trending",
                options: [
                  { value: "trending", label: "Trending" },
                  { value: "latest", label: "Latest" },
                  { value: "for_you", label: "For You" },
                ],
              },
            ],
          },
        ],
      },
      {
        id: "discovery",
        label: "Discovery",
        groups: [
          {
            title: "Explore",
            fields: [
              {
                path: "discovery.showEmergentStyles",
                kind: "toggle",
                label: "Show emerging styles",
                desc: "Show available aesthetic trends in Explore. New AI trend discovery is paused.",
                defaultValue: true,
              },
              {
                path: "discovery.showTasteRow",
                kind: "toggle",
                label: "Show my taste profile",
                desc: "Display your top aesthetics at the top of Explore.",
                defaultValue: true,
              },
              {
                path: "discovery.saveSearchHistory",
                kind: "toggle",
                label: "Save search history",
                desc: "Remember your aesthetic searches for quick access.",
                defaultValue: true,
              },
            ],
          },
        ],
      },
      {
        id: "tracker",
        label: "Tracker",
        groups: [
          {
            title: "Aesthetic Tracker",
            fields: [
              {
                path: "tracker.showWidget",
                kind: "toggle",
                label: "Show tracker widget",
                desc: "Display tracker card in chat lobby and discovery surfaces.",
                defaultValue: true,
              },
              {
                path: "tracker.autoRefresh",
                kind: "toggle",
                label: "Auto-refresh tracker",
                desc: "Keep your tracker state fresh in the background.",
                defaultValue: true,
              },
              {
                path: "tracker.refreshIntervalSec",
                kind: "select",
                label: "Refresh interval",
                desc: "How often tracker data refreshes automatically.",
                defaultValue: 45,
                options: [
                  { value: 20, label: "20 seconds" },
                  { value: 30, label: "30 seconds" },
                  { value: 45, label: "45 seconds" },
                  { value: 60, label: "1 minute" },
                  { value: 120, label: "2 minutes" },
                ],
              },
              {
                path: "tracker.showPulse",
                kind: "toggle",
                label: "Show lately pulse",
                desc: "Display pulse trend bars in the tracker card.",
                defaultValue: true,
              },
              {
                path: "tracker.showExplanations",
                kind: "toggle",
                label: "Show explanations",
                desc: "Display 'Why it matters' and trend context text.",
                defaultValue: true,
              },
              {
                path: "tracker.showBadges",
                kind: "toggle",
                label: "Show status badges",
                desc: "Display compact tracker summary badges at the bottom.",
                defaultValue: true,
              },
            ],
          },
        ],
      },
      {
        id: "notifications",
        label: "Notifications",
        groups: [
          {
            title: "Activity",
            fields: [
              {
                path: "notifications.likes",
                kind: "toggle",
                label: "Likes",
                defaultValue: true,
              },
              {
                path: "notifications.comments",
                kind: "toggle",
                label: "Comments",
                defaultValue: true,
              },
              {
                path: "notifications.follows",
                kind: "toggle",
                label: "Follows",
                defaultValue: true,
              },
              {
                path: "notifications.dms",
                kind: "toggle",
                label: "Direct messages",
                defaultValue: true,
              },
            ],
          },
        ],
      },
      {
        id: "privacy",
        label: "Privacy",
        groups: [
          {
            title: "Controls",
            fields: [
              {
                path: "privacy.allowDMs",
                kind: "select",
                label: "Who can DM you",
                defaultValue: "followers",
                options: [
                  { value: "everyone", label: "Everyone" },
                  { value: "followers", label: "Followers only" },
                  { value: "no_one", label: "No one" },
                ],
              },
              {
                path: "privacy.allowFollows",
                kind: "toggle",
                label: "Allow follows",
                defaultValue: true,
              },
              {
                path: "privacy.profileVisibility",
                kind: "select",
                label: "Profile visibility",
                desc: "Who can see your aesthetic canvas.",
                defaultValue: "everyone",
                options: [
                  { value: "everyone", label: "Everyone" },
                  { value: "followers", label: "Followers only" },
                  { value: "no_one", label: "No one" },
                ],
              },
            ],
          },
        ],
      },
    ];
  }

  // Generic fallback (non-aesthetics)
  return [
    {
      id: "general",
      label: "General",
      groups: [
        {
          title: "Basics",
          fields: [
            {
              path: "ui.reduceMotion",
              kind: "toggle",
              label: "Reduce motion",
              desc: "Cuts down animations and transitions.",
              defaultValue: false,
            },
            {
              path: "ui.compactMode",
              kind: "toggle",
              label: "Compact mode",
              desc: "Denser spacing across the verse UI.",
              defaultValue: false,
            },
          ],
        },
      ],
    },
  ];
}

function SettingsSectionIcon({ sectionId }) {
  switch (String(sectionId || "").trim().toLowerCase()) {
    case "general":
      return <SettingsI />;
    case "profile":
      return <UserI size={18} />;
    case "feed":
      return <GalleryVertical size={18} />;
    case "discovery":
      return <Compass size={18} />;
    case "tracker":
      return <SparklesI />;
    case "notifications":
      return <BellI size={18} />;
    case "privacy":
      return <PrivateI size={18} />;
    default:
      return <SettingsI />;
  }
}

function ProfileEditorField({
  field,
  value,
  onChange,
  userSubAccount,
  apiBase,
  verseType,
  verseId,
}) {
  const pd =
    userSubAccount?.profiledata ||
    userSubAccount?.profileData ||
    userSubAccount?.profile ||
    {};

  const profileValue = useMemo(() => normalizeProfileDraft(value), [value]);
  const [uploading, setUploading] = useState({ banner: false, pfp: false });
  const [uploadError, setUploadError] = useState("");
  const [localPreview, setLocalPreview] = useState({ banner: null, pfp: null });

  const displayNameFallback = pd?.displayName || pd?.name || "Unnamed";
  const displayName = profileValue.displayName.trim() || displayNameFallback;
  const username = String(profileValue.username.trim() || pd?.username || "user");
  const bio = String(profileValue.bio || pd?.bio || "");

  const bannerUrl =
    localPreview.banner ||
    safeUrl(apiBase, profileValue.banner) ||
    safeUrl(apiBase, pd?.banner);
  const pfpUrl =
    localPreview.pfp ||
    safeUrl(apiBase, profileValue.pfp) ||
    safeUrl(apiBase, pd?.pfp);

  const initials = String(displayName || username || "?").trim().slice(0, 1).toUpperCase();

  useEffect(() => {
    return () => {
      for (const key of ["banner", "pfp"]) {
        const url = localPreview[key];
        if (typeof url === "string" && url.startsWith("blob:")) {
          URL.revokeObjectURL(url);
        }
      }
    };
  }, [localPreview]);

  const setProfile = (patch) => {
    onChange({
      ...profileValue,
      ...patch,
    });
  };

  const setTempPreview = (kind, nextUrl) => {
    setLocalPreview((prev) => {
      const prevUrl = prev[kind];
      if (
        typeof prevUrl === "string" &&
        prevUrl.startsWith("blob:") &&
        prevUrl !== nextUrl
      ) {
        URL.revokeObjectURL(prevUrl);
      }
      return { ...prev, [kind]: nextUrl };
    });
  };

  const uploadMedia = async (kind, file) => {
    if (!file) return;
    setUploadError("");

    const blobUrl = URL.createObjectURL(file);
    setTempPreview(kind, blobUrl);
    setUploading((prev) => ({ ...prev, [kind]: true }));

    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("verseType", verseType);
      if (verseId != null) fd.append("verseId", String(verseId));
      fd.append("kind", kind);

      const r = await axios.post("/verses/settings/profile-media", fd);
      const uploaded = safeUrl(apiBase, r?.data?.url || "");
      if (!uploaded) throw new Error("No uploaded URL returned");

      setProfile({ [kind]: uploaded });
      setTempPreview(kind, null);
    } catch (e) {
      setTempPreview(kind, null);
      setUploadError(e?.response?.data?.error || e?.message || "Upload failed");
    } finally {
      setUploading((prev) => ({ ...prev, [kind]: false }));
    }
  };

  const bannerPreviewStyle = bannerUrl
    ? {
        backgroundImage: `url(${bannerUrl})`,
        backgroundPosition: `${profileValue.bannerPosX}% ${profileValue.bannerPosY}%`,
        backgroundSize: `${Math.max(100, profileValue.bannerZoom * 100)}%`,
      }
    : undefined;

  const pfpPreviewStyle = {
    objectPosition: `${profileValue.pfpPosX}% ${profileValue.pfpPosY}%`,
    transform: `scale(${profileValue.pfpZoom})`,
    transformOrigin: "center center",
  };

  return (
    <div className="vs-profEdit">
      <div className="vs-field-text">
        <div className="vs-field-label">{field.label || "Aesthetic profile"}</div>
        {field.desc ? <div className="vs-field-desc">{field.desc}</div> : null}
      </div>

      <div className="vs-profEdit-grid">
        <div className="vs-profEdit-form-container">
          <div className="vs-profEdit-form">
        <label className="vs-profEdit-control">
          <span className="vs-profEdit-controlLabel">Username</span>
          <input
            className="vs-input"
            type="text"
            value={profileValue.username || username}
            onChange={(e) => setProfile({ username: e.target.value })}
          />
        </label>

        <label className="vs-profEdit-control">
          <span className="vs-profEdit-controlLabel">Display name</span>
          <input
            className="vs-input"
            type="text"
            value={profileValue.displayName}
            onChange={(e) => setProfile({ displayName: e.target.value })}
          />
        </label>

        <label className="vs-profEdit-control">
          <span className="vs-profEdit-controlLabel">Bio</span>
          <textarea
            className="vs-input vs-profEdit-bioInput"
            value={profileValue.bio}
            onChange={(e) => setProfile({ bio: e.target.value })}
          />
        </label>

        <div className="vs-profEdit-mediaCard">
          <div className="vs-profEdit-mediaHead">
            <div className="vs-profEdit-mediaTitle">Banner</div>
            <div className="vs-profEdit-mediaActions">
              <label className="vs-profEdit-fileBtn">
                <NativeFileInput
                  type="file"
                  accept="image/*"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = "";
                    uploadMedia("banner", file);
                  }}
                />
                {uploading.banner ? "Uploading..." : "Choose image"}
              </label>
              <button
                type="button"
                className="vs-btn ghost"
                onClick={() => setProfile({ banner: "" })}
              >
                Clear
              </button>
            </div>
          </div>

          <label className="vs-profEdit-slider">
            <span>Zoom</span>
            <input
              type="range"
              min="1"
              max="3"
              step="0.01"
              value={profileValue.bannerZoom}
              onChange={(e) => setProfile({ bannerZoom: Number(e.target.value) })}
            />
          </label>
          <label className="vs-profEdit-slider">
            <span>Horizontal framing</span>
            <input
              type="range"
              min="0"
              max="100"
              step="1"
              value={profileValue.bannerPosX}
              onChange={(e) => setProfile({ bannerPosX: Number(e.target.value) })}
            />
          </label>
          <label className="vs-profEdit-slider">
            <span>Vertical framing</span>
            <input
              type="range"
              min="0"
              max="100"
              step="1"
              value={profileValue.bannerPosY}
              onChange={(e) => setProfile({ bannerPosY: Number(e.target.value) })}
            />
          </label>
        </div>

        <div className="vs-profEdit-mediaCard">
          <div className="vs-profEdit-mediaHead">
            <div className="vs-profEdit-mediaTitle">Profile photo</div>
            <div className="vs-profEdit-mediaActions">
              <label className="vs-profEdit-fileBtn">
                <NativeFileInput
                  type="file"
                  accept="image/*"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = "";
                    uploadMedia("pfp", file);
                  }}
                />
                {uploading.pfp ? "Uploading..." : "Choose image"}
              </label>
              <button
                type="button"
                className="vs-btn ghost"
                onClick={() => setProfile({ pfp: "" })}
              >
                Clear
              </button>
            </div>
          </div>

          <label className="vs-profEdit-slider">
            <span>Zoom</span>
            <input
              type="range"
              min="1"
              max="3"
              step="0.01"
              value={profileValue.pfpZoom}
              onChange={(e) => setProfile({ pfpZoom: Number(e.target.value) })}
            />
          </label>
          <label className="vs-profEdit-slider">
            <span>Horizontal framing</span>
            <input
              type="range"
              min="0"
              max="100"
              step="1"
              value={profileValue.pfpPosX}
              onChange={(e) => setProfile({ pfpPosX: Number(e.target.value) })}
            />
          </label>
          <label className="vs-profEdit-slider">
            <span>Vertical framing</span>
            <input
              type="range"
              min="0"
              max="100"
              step="1"
              value={profileValue.pfpPosY}
              onChange={(e) => setProfile({ pfpPosY: Number(e.target.value) })}
            />
          </label>
        </div>

        {uploadError ? <div className="vs-profEdit-error">{uploadError}</div> : null}
          </div>
        </div>
        
        <div className="vs-profEdit-previewWrap">
          <div className="vs-profEdit-previewLabel">Live preview</div>

          <div className="vs-profCard">
            <div className="vs-profCard-banner" style={bannerPreviewStyle}>
              <div className="vs-profCard-shade" />

              <div className="vs-profCard-pfp">
                {pfpUrl ? <img src={pfpUrl} alt="" style={pfpPreviewStyle} /> : <span>{initials}</span>}
              </div>
            </div>

            <div className="vs-profCard-body">
              <div className="vs-profCard-name">{displayName}</div>
              <div className="vs-profCard-user">@{username}</div>
              {bio ? <div className="vs-profCard-bio">{bio}</div> : null}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function Field({ field, value, onChange, userSubAccount, apiBase, verseType, verseId, disabled = false }) {
  const kind = field.kind;

  if (kind === "toggle") {
    return (
      <label className="vs-field vs-toggle">
        <div className="vs-field-text">
          <div className="vs-field-label">{field.label}</div>
          {field.desc ? <div className="vs-field-desc">{field.desc}</div> : null}
        </div>
        <input
          type="checkbox"
          checked={!!value}
          disabled={disabled}
          onChange={(e) => onChange(!!e.target.checked)}
        />
      </label>
    );
  }

  if (kind === "select") {
    return (
      <div className="vs-field">
        <div className="vs-field-text">
          <div className="vs-field-label">{field.label}</div>
          {field.desc ? <div className="vs-field-desc">{field.desc}</div> : null}
        </div>
        <select
          className="vs-select"
          value={value ?? ""}
          onChange={(e) => {
            const raw = e.target.value;
            const asNumber =
              typeof field.defaultValue === "number" ? Number(raw) : raw;
            onChange(asNumber);
          }}
        >
          {(field.options || []).map((opt) => (
            <option key={String(opt.value)} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>
    );
  }

  if (kind === "text") {
    return (
      <div className="vs-field">
        <div className="vs-field-text">
          <div className="vs-field-label">{field.label}</div>
          {field.desc ? <div className="vs-field-desc">{field.desc}</div> : null}
        </div>
        <input
          className="vs-input"
          type="text"
          value={value ?? ""}
          onChange={(e) => onChange(e.target.value)}
        />
      </div>
    );
  }

  if (kind === "number") {
    return (
      <div className="vs-field">
        <div className="vs-field-text">
          <div className="vs-field-label">{field.label}</div>
          {field.desc ? <div className="vs-field-desc">{field.desc}</div> : null}
        </div>
        <input
          className="vs-input"
          type="number"
          value={Number.isFinite(value) ? value : ""}
          onChange={(e) => onChange(Number(e.target.value))}
        />
      </div>
    );
  }

  if (kind === "action") {
    return (
      <div className="vs-field vs-action-field">
        <div className="vs-field-text">
          <div className="vs-field-label">{field.label}</div>
          {field.desc ? <div className="vs-field-desc">{field.desc}</div> : null}
        </div>
        <button
          type="button"
          className="vs-btn ghost vs-field-action"
          onClick={() => onChange(new Date().toISOString())}
        >
          {value ? "Start over again" : "Start over"}
        </button>
      </div>
    );
  }

  if (kind === "profileEditor" || kind === "profile") {
    return (
      <ProfileEditorField
        field={field}
        value={value}
        onChange={onChange}
        userSubAccount={userSubAccount}
        apiBase={apiBase}
        verseType={verseType}
        verseId={verseId}
      />
    );
  }

  return null;
}

export default function VerseSettingsBlock(props) {
  const {
    routeState,
    verseName,
    userSubAccount,
    patchUserSubAccount,
    refetchVerseSettings,
    emitIntent,
    isAestheticTablet,
  } = useVerse();
  const runtime = useVerseRuntime();
  const API_BASE = import.meta.env.VITE_API_BASE_URL || "http://localhost:5000";

  const verseType =
    props.verseType ||
    runtime.verseType ||
    userSubAccount?.versetype ||
    verseName ||
    "aesthetics";
  const verseId = props.verseId ?? runtime.verseId;

  // The server declares which settings this verse type has. Before the
  // 2026-08-26 repair the field list was hand-maintained here, on the phone
  // block, and in the backend defaults — and only `aesthetics` was ever
  // declared, so every self-verse rendered a two-toggle stub.
  const [declaredSections, setDeclaredSections] = useState(null);

  // Precedence: an explicit prop (a recipe overriding its own surface), then
  // the server's declaration, then the local fallback for a payload that
  // predates the declaration being served.
  const sections = useMemo(() => {
    if (Array.isArray(props.sections) && props.sections.length > 0) return props.sections;
    if (Array.isArray(declaredSections) && declaredSections.length > 0) return declaredSections;
    return defaultSectionsFor(verseType);
  }, [props.sections, declaredSections, verseType]);

  const activeSectionId =
    routeState?.settings?.section ||
    sections?.[0]?.id ||
    "general";
  const isAestheticTabletSettings =
    isAestheticTablet &&
    String(verseType || verseName || "").trim().toLowerCase() === "aesthetics";

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState("");
  const [serverSettings, setServerSettings] = useState({});
  const [draft, setDraft] = useState({});
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTriggerTop, setDrawerTriggerTop] = useState(0);
  const [drawerTriggerDragging, setDrawerTriggerDragging] = useState(false);
  const dirtyRef = useRef(new Set());
  const drawerTriggerDragRef = useRef(null);
  const drawerTriggerCleanupRef = useRef(null);
  const drawerTriggerSuppressClickRef = useRef(false);

  const dirtyCount = dirtyRef.current.size;

  async function load() {
    setErr("");
    setLoading(true);
    try {
      const r = await axios.get("/verses/settings", {
        params: { verseType, verseId },
      });

      const settings = r?.data?.settings ?? {};
      const served = r?.data?.declaration?.sections;
      setDeclaredSections(Array.isArray(served) && served.length > 0 ? served : null);
      setServerSettings(settings);
      setDraft(deepClone(settings));
      dirtyRef.current = new Set();
    } catch (e) {
      setErr(e?.response?.data?.error || e?.message || "Failed to load settings");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [verseId, verseType]);

  useEffect(() => {
    if (!isAestheticTabletSettings) {
      setDrawerOpen(false);
      return;
    }
    setDrawerOpen(false);
  }, [activeSectionId, isAestheticTabletSettings]);

  const clampDrawerTriggerTop = useCallback((value) => {
    if (typeof window === "undefined") return Number(value) || 0;
    const min = 104;
    const max = Math.max(min, window.innerHeight - 104);
    const next = Number.isFinite(Number(value)) ? Number(value) : Math.round(window.innerHeight * 0.5);
    return Math.max(min, Math.min(max, next));
  }, []);

  useEffect(() => {
    if (!isAestheticTabletSettings) {
      drawerTriggerCleanupRef.current?.();
      drawerTriggerDragRef.current = null;
      drawerTriggerSuppressClickRef.current = false;
      setDrawerTriggerDragging(false);
      return undefined;
    }

    const sync = () => {
      setDrawerTriggerTop((prev) => {
        const base = Number.isFinite(Number(prev)) && Number(prev) > 0
          ? Number(prev)
          : Math.round(window.innerHeight * 0.5);
        return clampDrawerTriggerTop(base);
      });
    };

    sync();
    window.addEventListener("resize", sync);
    return () => window.removeEventListener("resize", sync);
  }, [clampDrawerTriggerTop, isAestheticTabletSettings]);

  useEffect(() => () => drawerTriggerCleanupRef.current?.(), []);

  useEffect(() => {
    if (!isAestheticTabletSettings || !drawerOpen) return undefined;
    const onKeyDown = (event) => {
      if (event.key === "Escape") setDrawerOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [drawerOpen, isAestheticTabletSettings]);

  function setField(path, value) {
    setDraft((prev) => {
      const next = deepClone(prev);
      setAtPath(next, path, value);
      return next;
    });
    dirtyRef.current.add(path);
  }

  async function save() {
    if (dirtyRef.current.size === 0) return;
    setErr("");
    setSaving(true);
    try {
      const patch = buildPatchFromDirtyPaths(draft, dirtyRef.current);

      const r = await axios.patch("/verses/settings", {
        verseType,
        verseId,
        patch,
      });

      const nextSettings = r?.data?.settings ?? deepClone(draft);
      setServerSettings(nextSettings);
      setDraft(deepClone(nextSettings));
      dirtyRef.current = new Set();
      if (r?.data?.subAccount) {
        patchUserSubAccount?.((prev) => (
          prev
            ? {
                ...prev,
                ...r.data.subAccount,
                membership: r.data.subAccount.membership ?? prev.membership,
              }
            : r.data.subAccount
        ));
      }
      refetchVerseSettings?.();
    } catch (e) {
      setErr(e?.response?.data?.error || e?.message || "Failed to save settings");
    } finally {
      setSaving(false);
    }
  }

  async function reset() {
    setErr("");
    setSaving(true);
    try {
      const r = await axios.post("/verses/settings/reset", { verseType, verseId });
      const nextSettings = r?.data?.settings ?? {};
      setServerSettings(nextSettings);
      setDraft(deepClone(nextSettings));
      dirtyRef.current = new Set();
      if (r?.data?.subAccount) {
        patchUserSubAccount?.((prev) => (
          prev
            ? {
                ...prev,
                ...r.data.subAccount,
                membership: r.data.subAccount.membership ?? prev.membership,
              }
            : r.data.subAccount
        ));
      }
      refetchVerseSettings?.();
    } catch (e) {
      setErr(e?.response?.data?.error || e?.message || "Failed to reset settings");
    } finally {
      setSaving(false);
    }
  }

  const activeSection = sections.find((s) => s.id === activeSectionId) || sections[0];
  const sectionTitle = activeSection?.label || "Settings";

  const openDrawer = useCallback(() => {
    if (!isAestheticTabletSettings) return;
    setDrawerOpen(true);
  }, [isAestheticTabletSettings]);

  const closeDrawer = useCallback(() => {
    setDrawerOpen(false);
    setDrawerTriggerDragging(false);
    drawerTriggerSuppressClickRef.current = false;
  }, []);

  const startDrawerTriggerDrag = useCallback((event) => {
    if (!isAestheticTabletSettings || drawerOpen) return;

    const target = event.currentTarget;
    const pointerId = event.pointerId;
    const pointerY = Number(event.clientY || 0);
    const startTop = clampDrawerTriggerTop(
      drawerTriggerTop || Math.round((typeof window !== "undefined" ? window.innerHeight : 0) * 0.5)
    );

    drawerTriggerCleanupRef.current?.();
    drawerTriggerSuppressClickRef.current = false;
    drawerTriggerDragRef.current = {
      pointerY,
      top: startTop,
      moved: false,
    };

    setDrawerTriggerDragging(false);
    target?.setPointerCapture?.(pointerId);

    const cleanup = () => {
      try {
        target?.releasePointerCapture?.(pointerId);
      } catch {
        void 0;
      }
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      drawerTriggerCleanupRef.current = null;
    };

    const onMove = (moveEvent) => {
      if (!drawerTriggerDragRef.current) return;
      const delta = Number(moveEvent.clientY || 0) - drawerTriggerDragRef.current.pointerY;
      if (Math.abs(delta) > 4) {
        drawerTriggerDragRef.current.moved = true;
        drawerTriggerSuppressClickRef.current = true;
        setDrawerTriggerDragging(true);
      }
      setDrawerTriggerTop(clampDrawerTriggerTop(drawerTriggerDragRef.current.top + delta));
    };

    const onUp = () => {
      const moved = !!drawerTriggerDragRef.current?.moved;
      drawerTriggerDragRef.current = null;
      setDrawerTriggerDragging(false);
      drawerTriggerSuppressClickRef.current = moved;
      cleanup();
    };

    drawerTriggerCleanupRef.current = cleanup;
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  }, [clampDrawerTriggerTop, drawerOpen, drawerTriggerTop, isAestheticTabletSettings]);

  const handleDrawerTriggerClick = useCallback((event) => {
    if (drawerTriggerSuppressClickRef.current) {
      drawerTriggerSuppressClickRef.current = false;
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    openDrawer();
  }, [openDrawer]);

  const openSection = (sectionId) => {
    if (!sectionId) return;
    emitIntent?.({
      type: "OPEN_VERSE_SETTINGS_SECTION",
      from: "VerseSettingsBlock",
      payload: { section: String(sectionId) },
    });
    closeDrawer();
  };

  return (
    <div
      className={`vs-root verse-settings-root${isAestheticTabletSettings ? " is-aesthetic-tablet-settings" : ""}`}
      data-testid="verse-settings"
    >
      {isAestheticTabletSettings ? (
        <>
          {!drawerOpen ? (
            <button
              type="button"
              className={`vs-drawer-triggerOverlay${drawerTriggerDragging ? " is-dragging" : ""}`}
              style={drawerTriggerTop ? { top: `${drawerTriggerTop}px` } : undefined}
              onPointerDown={startDrawerTriggerDrag}
              onClick={handleDrawerTriggerClick}
              aria-label="Open controls"
              title="Controls"
            >
              <span className="vs-drawer-triggerOverlayIcon" aria-hidden="true">
                <RightI size={16} />
              </span>
            </button>
          ) : null}

          <button
            type="button"
            className={`vs-drawer-backdrop${drawerOpen ? " is-open" : ""}`}
            aria-label="Close controls"
            onClick={closeDrawer}
          />

          <aside
            className={`vs-drawer-shell${drawerOpen ? " is-open" : ""}`}
            aria-hidden={drawerOpen ? "false" : "true"}
          >
            <div className="vs-drawer-header">
              <div className="vs-drawer-title">Controls</div>
              <button
                type="button"
                className="vs-drawer-close"
                aria-label="Close controls"
                onClick={closeDrawer}
              >
                <span className="vs-drawer-closeIcon" aria-hidden="true">
                  <XI size={16} />
                </span>
              </button>
            </div>

            <div className="vs-nav">
              {sections.map((section) => {
                const isActive = section?.id === activeSectionId;
                return (
                  <button
                    key={section.id}
                    type="button"
                    className={`vs-nav-item${isActive ? " is-active" : ""}`}
                    onClick={() => openSection(section.id)}
                  >
                    <span className="vs-nav-itemIcon" aria-hidden="true">
                      <SettingsSectionIcon sectionId={section.id} />
                    </span>
                    <span className="vs-nav-itemLabel">{section.label}</span>
                  </button>
                );
              })}
            </div>
          </aside>
        </>
      ) : null}

      <div className="vs-shell vs-shell-noAside">
        <main className="vs-right">
          {loading ? (
            <LoadingState />
          ) : err ? (
            <div className="vs-state vs-error">
              <div className="vs-error-text">{err}</div>
              <button className="vs-btn" onClick={load}>
                Retry
              </button>
            </div>
          ) : (
            <>
              <div className="vs-right-header">
                <div className="vs-header-left">
                  <div className="vs-section-title">{sectionTitle}</div>
                </div>

                <div className="vs-header-right">
                  <div className="vs-section-meta">
                    {dirtyCount > 0 ? `${dirtyCount} unsaved change${dirtyCount === 1 ? "" : "s"}` : "Up to date"}
                  </div>
                  <div className="vs-header-actions">
                    <button className="vs-btn ghost" disabled={saving} onClick={reset}>
                      Reset
                    </button>
                    <button className="vs-btn primary" disabled={saving || dirtyCount === 0} onClick={save}>
                      Save
                    </button>
                  </div>
                </div>
              </div>

              <div className={`vs-content${activeSection?.id === "profile" ? " is-profile-section" : ""}`}>
                {(activeSection?.groups || []).map((g) => {
                  const isProfileEditorGroup = (g.fields || []).some((field) => (
                    field?.kind === "profile" || field?.kind === "profileEditor"
                  ));

                  return (
                    <section
                      key={g.title}
                      className={[
                        "vs-group",
                        g.className || "",
                        isProfileEditorGroup ? "is-profile-editor" : "",
                      ].filter(Boolean).join(" ")}
                    >
                      <div className="vs-group-heading">
                        <div className="vs-group-title">{g.title}</div>
                        {g.description || g.subtitle ? (
                          <div className="vs-group-description">{g.description || g.subtitle}</div>
                        ) : null}
                      </div>

                      <div className="vs-group-body">
                        {(g.fields || []).map((f) => {
                          const v =
                            getAtPath(draft, f.path) ??
                            getAtPath(serverSettings, f.path) ??
                            f.defaultValue;

                          return (
                            <Field
                              key={f.path}
                              field={f}
                              disabled={f.path === "taste.tracking" && Boolean(getAtPath(draft, "taste.resetAt") || getAtPath(serverSettings, "taste.resetAt"))}
                              value={v}
                              onChange={(val) => setField(f.path, val)}
                              userSubAccount={userSubAccount}
                              apiBase={API_BASE}
                              verseType={verseType}
                              verseId={verseId}
                            />
                          );
                        })}
                      </div>
                    </section>
                  );
                })}
              </div>
            </>
          )}
        </main>
      </div>
    </div>
  );
}
