import React, { useEffect, useMemo, useRef, useState } from "react";
import axios from "../../axios.jsx";
import { useVerse } from "../../verseContext.js";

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
                options: [
                  { value: "pink", label: "Pink" },
                  { value: "goth-black", label: "Goth black" },
                  { value: "y2k-chrome", label: "Y2K chrome" },
                  { value: "neon-green", label: "Neon green" },
                  { value: "pastel-lilac", label: "Pastel lilac" },
                ],
              },
            ],
          },
          {
            title: "Motion & density",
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
                desc: "Display AI-discovered aesthetic trends in Explore.",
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

function Field({ field, value, onChange }) {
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
          onChange={(e) => onChange(e.target.value)}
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

  return null;
}

export default function VerseSettingsBlock(props) {
  const { routeState, emitIntent, verseName, userSubAccount, refetchVerseSettings } = useVerse();

  const verseType =
    props.verseType ||
    userSubAccount?.versetype ||
    verseName ||
    "aesthetics";

  const sections = useMemo(() => {
    return Array.isArray(props.sections) && props.sections.length > 0
      ? props.sections
      : defaultSectionsFor(verseType);
  }, [props.sections, verseType]);

  const activeSectionId =
    routeState?.settings?.section ||
    sections?.[0]?.id ||
    "general";

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState("");
  const [serverSettings, setServerSettings] = useState({});
  const [draft, setDraft] = useState({});
  const dirtyRef = useRef(new Set());

  const dirtyCount = dirtyRef.current.size;

  async function load() {
    setErr("");
    setLoading(true);
    try {
      const r = await axios.get("/verses/settings", {
        params: { verseType },
      });

      const settings = r?.data?.settings ?? {};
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
  }, [verseType]);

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
        patch,
      });

      const nextSettings = r?.data?.settings ?? deepClone(draft);
      setServerSettings(nextSettings);
      setDraft(deepClone(nextSettings));
      dirtyRef.current = new Set();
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
      const r = await axios.post("/verses/settings/reset", { verseType });
      const nextSettings = r?.data?.settings ?? {};
      setServerSettings(nextSettings);
      setDraft(deepClone(nextSettings));
      dirtyRef.current = new Set();
      refetchVerseSettings?.();
    } catch (e) {
      setErr(e?.response?.data?.error || e?.message || "Failed to reset settings");
    } finally {
      setSaving(false);
    }
  }

  const activeSection = sections.find((s) => s.id === activeSectionId) || sections[0];

  return (
    <div className="vs-root">
      <div className="vs-shell vs-shell-noAside">
        <main className="vs-right">
          {loading ? (
            <div className="vs-state">Loading…</div>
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
                <div className="vs-section-title">{activeSection?.label}</div>
                <div className="vs-section-meta">
                  {dirtyCount > 0 ? `${dirtyCount} unsaved change${dirtyCount === 1 ? "" : "s"}` : "Up to date"}
                </div>
              </div>

              <div className="vs-content">
                {(activeSection?.groups || []).map((g) => (
                  <div key={g.title} className="vs-group">
                    <div className="vs-group-title">{g.title}</div>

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
                            value={v}
                            onChange={(val) => setField(f.path, val)}
                          />
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>

              <div className={`vs-savebar ${dirtyCount > 0 ? "is-open" : ""}`}>
                <div className="vs-savebar-left">
                  {saving ? "Working…" : dirtyCount > 0 ? "You have unsaved changes." : ""}
                </div>
                <div className="vs-savebar-right">
                  <button className="vs-btn ghost" disabled={saving} onClick={reset}>
                    Reset
                  </button>
                  <button className="vs-btn primary" disabled={saving || dirtyCount === 0} onClick={save}>
                    Save
                  </button>
                </div>
              </div>
            </>
          )}
        </main>
      </div>
    </div>
  );
}
