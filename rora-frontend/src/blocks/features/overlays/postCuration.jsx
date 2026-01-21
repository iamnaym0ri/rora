import { useEffect, useMemo, useRef, useState } from "react";
import axios from "../../../axios.jsx";
import "../../../verse.css"
import { useVerse } from "../../../verseContext.js";

const DEFAULT_AESTHETICS = [
  { key: "grunge", label: "Grunge" },
  { key: "y2k", label: "Y2K" },
  { key: "softgirl", label: "Soft Girl" },
  { key: "scene", label: "Scene" },
  { key: "pink", label: "Pink" },
  { key: "goth", label: "Goth" },
];

function uid() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID();
  return `id_${Math.random().toString(16).slice(2)}_${Date.now()}`;
}

function parseHashtags(text) {
  if (!text) return [];
  const hits = text.match(/#[\p{L}\p{N}_]+/gu) || [];
  return Array.from(new Set(hits.map((t) => t.replace("#", "").trim()).filter(Boolean)));
}

export default function PostCurationBlock({ verseId, data = {}, ui = {}, behavior = {} }) {
  const { emitIntent } = useVerse();

  const draftKey = useMemo(() => `rora:aesthetics:postDraft:${verseId}`, [verseId]);

  const maxFiles = behavior?.maxFiles ?? 10;
  const verseType = behavior?.verseType || "aesthetics";

  const [loading, setLoading] = useState(false);
  const [booting, setBooting] = useState(true);
  const [error, setError] = useState(null);

  const [activeMediaId, setActiveMediaId] = useState(null);

  const [draft, setDraft] = useState(() => ({
    mode: data?.mode || "create",
    postId: data?.postId || null,

    caption: "",
    location: "",
    mood: "",

    primaryAesthetic: data?.presetAesthetic || "",
    vibeTags: [],

    hashtags: [],

    visibility: "public", // public | followers | private
    allowComments: true,
    allowRemix: true,
    contentWarning: false,

    style: {
      layout: "carousel", // carousel | collage | single
      grain: 20,
      blur: 0,
      contrast: 10,
    },

    media: [], // { id, file?, url, kind, name, size, alt, isCover }
  }));

  // --- Boot: load saved draft, and optionally load edit post ---
  useEffect(() => {
    let mounted = true;

    const load = async () => {
      try {
        // 1) local draft restore (only for create mode)
        if ((data?.mode || "create") === "create") {
          const raw = localStorage.getItem(draftKey);
          if (raw) {
            const parsed = JSON.parse(raw);
            // media files cannot be restored; keep UI fields only
            setDraft((d) => ({
              ...d,
              ...parsed,
              media: d.media, // keep current media array
            }));
          }
        }

        // 2) edit mode: fetch post
        if ((data?.mode || "create") === "edit" && data?.postId && behavior?.fetchEndpoint) {
          const res = await axios.get(behavior.fetchEndpoint, {
            params: { verseId, postId: data.postId, verseType },
          });

          const post = res?.data?.post || res?.data || null;
          if (post && mounted) {
            const mediaFromServer = Array.isArray(post.media)
              ? post.media.map((m) => ({
                  id: m.id || uid(),
                  file: null,
                  url: m.url, // already hosted
                  kind: m.kind || "image",
                  name: m.name || "media",
                  size: m.size || 0,
                  alt: m.alt || "",
                  isCover: Boolean(m.isCover),
                }))
              : [];

            setDraft((d) => ({
              ...d,
              mode: "edit",
              postId: data.postId,
              caption: post.caption || post.text || "",
              location: post.location || "",
              mood: post.mood || "",
              primaryAesthetic: post.primaryAesthetic || "",
              vibeTags: Array.isArray(post.vibeTags) ? post.vibeTags : [],
              hashtags: Array.isArray(post.hashtags) ? post.hashtags : [],
              visibility: post.visibility || "public",
              allowComments: post.allowComments ?? true,
              allowRemix: post.allowRemix ?? true,
              contentWarning: post.contentWarning ?? false,
              style: { ...d.style, ...(post.style || {}) },
              media: mediaFromServer,
            }));

            const cover = mediaFromServer.find((x) => x.isCover) || mediaFromServer[0] || null;
            setActiveMediaId(cover?.id || null);
          }
        }
      } catch (e) {
        console.error("PostCuration boot failed:", e);
      } finally {
        if (mounted) setBooting(false);
      }
    };

    load();
    return () => {
      mounted = false;
    };
  }, [behavior?.fetchEndpoint, data?.mode, data?.postId, draftKey, verseId, verseType]);

  // --- Persist draft UI fields (create mode only) ---
  useEffect(() => {
    if (draft.mode !== "create") return;
    // don’t persist media file blobs
    const { media, ...rest } = draft;
    localStorage.setItem(draftKey, JSON.stringify(rest));
  }, [draft, draftKey]);

  // --- Derived hashtags from caption ---
  useEffect(() => {
    const extracted = parseHashtags(draft.caption);
    setDraft((d) => ({
      ...d,
      hashtags: Array.from(new Set([...(d.hashtags || []), ...extracted])).slice(0, 24),
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft.caption]);

  // --- Media handlers ---
  const addFiles = (files) => {
    const list = Array.from(files || []);
    if (!list.length) return;

    setError(null);

    setDraft((d) => {
      const remaining = Math.max(0, maxFiles - (d.media?.length || 0));
      const take = list.slice(0, remaining);

      const nextItems = take.map((file) => {
        const url = URL.createObjectURL(file);
        const kind = file.type.startsWith("video") ? "video" : "image";
        return {
          id: uid(),
          file,
          url,
          kind,
          name: file.name,
          size: file.size,
          alt: "",
          isCover: false,
        };
      });

      const nextMedia = [...(d.media || []), ...nextItems];

      // set first media as cover if none exists
      const hasCover = nextMedia.some((m) => m.isCover);
      if (!hasCover && nextMedia[0]) nextMedia[0] = { ...nextMedia[0], isCover: true };

      return { ...d, media: nextMedia };
    });
  };

  const removeMedia = (id) => {
    setDraft((d) => {
      const next = (d.media || []).filter((m) => m.id !== id);
      const removed = (d.media || []).find((m) => m.id === id);

      // revoke objectURL if it was local
      if (removed?.file && removed?.url) {
        try { URL.revokeObjectURL(removed.url); } catch (_) {}
      }

      // ensure at least one cover
      if (next.length && !next.some((m) => m.isCover)) {
        next[0] = { ...next[0], isCover: true };
      }

      // fix active media selection
      if (activeMediaId === id) {
        const cover = next.find((m) => m.isCover) || next[0] || null;
        setActiveMediaId(cover?.id || null);
      }

      return { ...d, media: next };
    });
  };

  const setCover = (id) => {
    setDraft((d) => ({
      ...d,
      media: (d.media || []).map((m) => ({ ...m, isCover: m.id === id })),
    }));
  };

  const moveMedia = (id, dir) => {
    setDraft((d) => {
      const arr = [...(d.media || [])];
      const idx = arr.findIndex((m) => m.id === id);
      if (idx < 0) return d;

      const nextIdx = dir === "up" ? idx - 1 : idx + 1;
      if (nextIdx < 0 || nextIdx >= arr.length) return d;

      const tmp = arr[idx];
      arr[idx] = arr[nextIdx];
      arr[nextIdx] = tmp;
      return { ...d, media: arr };
    });
  };

  const updateMediaAlt = (id, alt) => {
    setDraft((d) => ({
      ...d,
      media: (d.media || []).map((m) => (m.id === id ? { ...m, alt } : m)),
    }));
  };

  // --- Tag / vibe helpers ---
  const addVibeTag = (tag) => {
    const clean = String(tag || "").trim();
    if (!clean) return;
    setDraft((d) => ({
      ...d,
      vibeTags: Array.from(new Set([...(d.vibeTags || []), clean])).slice(0, 24),
    }));
  };

  const removeVibeTag = (tag) => {
    setDraft((d) => ({ ...d, vibeTags: (d.vibeTags || []).filter((t) => t !== tag) }));
  };

  const addHashtag = (tag) => {
    const clean = String(tag || "").replace(/^#/, "").trim();
    if (!clean) return;
    setDraft((d) => ({
      ...d,
      hashtags: Array.from(new Set([...(d.hashtags || []), clean])).slice(0, 24),
    }));
  };

  const removeHashtag = (tag) => {
    setDraft((d) => ({ ...d, hashtags: (d.hashtags || []).filter((t) => t !== tag) }));
  };

  // --- Submit ---
  const canPost = useMemo(() => {
    const hasMedia = (draft.media || []).length > 0;
    const hasCaption = (draft.caption || "").trim().length > 0;
    return hasMedia || hasCaption;
  }, [draft.caption, draft.media]);

  const submit = async () => {
    if (!canPost || loading) return;

    setLoading(true);
    setError(null);

    try {
      // Build meta payload
      const meta = {
        verseId,
        verseType,

        caption: draft.caption,
        location: draft.location,
        mood: draft.mood,

        primaryAesthetic: draft.primaryAesthetic || null,
        vibeTags: draft.vibeTags || [],
        hashtags: draft.hashtags || [],

        visibility: draft.visibility,
        allowComments: !!draft.allowComments,
        allowRemix: !!draft.allowRemix,
        contentWarning: !!draft.contentWarning,

        style: draft.style || {},
        coverIndex: (draft.media || []).findIndex((m) => m.isCover),
        mediaMeta: (draft.media || []).map((m) => ({
          id: m.id,
          kind: m.kind,
          name: m.name,
          size: m.size,
          alt: m.alt || "",
          isCover: !!m.isCover,
          url: m.file ? null : m.url, // server media already has URL
        })),
      };

      const isEdit = draft.mode === "edit" && draft.postId;
      if (isEdit) meta.postId = draft.postId;

      const endpoint = isEdit ? behavior.updateEndpoint : behavior.createEndpoint;

      // If you don’t want multipart, swap to axios.post(endpoint, meta)
      const fd = new FormData();
      fd.append("meta", JSON.stringify(meta));

      // Attach only local files (new uploads)
      (draft.media || []).forEach((m) => {
        if (m.file) fd.append("media", m.file, m.file.name);
      });

      const res = await axios.post(endpoint, fd, {
        headers: { "Content-Type": "multipart/form-data" },
      });

      const postId = res?.data?.postId || res?.data?.id || res?.data?.post?.id || null;

      // clear saved draft (create mode)
      try { localStorage.removeItem(draftKey); } catch (_) {}

      // notify + close
      emitIntent({ type: "POST_CREATED", payload: { postId } });
      emitIntent({ type: "CLOSE_OVERLAY", payload: { from: "postCuration" } });
    } catch (e) {
      console.error("Post submit failed:", e);
      setError(e?.response?.data?.error || e?.message || "Failed to publish post");
    } finally {
      setLoading(false);
    }
  };

  const close = () => emitIntent({ type: "CLOSE_OVERLAY", payload: { from: "postCuration" } });

  // --- UI ---
  const activeMedia = useMemo(
    () => (draft.media || []).find((m) => m.id === activeMediaId) || null,
    [draft.media, activeMediaId]
  );

  useEffect(() => {
    // pick cover as default active media
    if (!activeMediaId && (draft.media || []).length) {
      const cover = (draft.media || []).find((m) => m.isCover) || draft.media[0];
      if (cover) setActiveMediaId(cover.id);
    }
  }, [activeMediaId, draft.media]);

  if (booting) {
    return (
      <div className="pc-root" style={{ padding: 16 }}>
        <div style={{ opacity: 0.8 }}>Loading composer…</div>
      </div>
    );
  }

  return (
    <div className="pc-root" style={{ display: "flex", flexDirection: "column", gap: 12, padding: 16 }}>
      {/* header */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: 18, fontWeight: 700 }}>{ui?.title || "Create post"}</div>
          <div style={{ fontSize: 12, opacity: 0.75 }}>
            Curate vibe • set cover • tweak style • publish
          </div>
        </div>

        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <button className="btn" onClick={close} disabled={loading}>
            Cancel
          </button>
          <button className="btn btn-primary" onClick={submit} disabled={!canPost || loading}>
            {loading ? "Posting…" : draft.mode === "edit" ? "Save" : "Post"}
          </button>
        </div>
      </div>

      {error && (
        <div style={{ padding: 10, borderRadius: 10, background: "rgba(255,0,0,0.08)" }}>
          <div style={{ fontSize: 12 }}>{error}</div>
        </div>
      )}

      {/* body */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "1.2fr 0.8fr",
          gap: 12,
          minHeight: 0,
        }}
      >
        {/* LEFT: Media + caption */}
        <div style={{ display: "flex", flexDirection: "column", gap: 10, minHeight: 0 }}>
          <div
            style={{
              padding: 12,
              borderRadius: 14,
              border: "1px solid rgba(255,255,255,0.08)",
              background: "rgba(255,255,255,0.03)",
              display: "flex",
              flexDirection: "column",
              gap: 10,
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "center" }}>
              <div style={{ fontWeight: 700 }}>Media</div>
              <label className="btn" style={{ cursor: "pointer" }}>
                Add
                <input
                  type="file"
                  multiple
                  accept="image/*,video/*"
                  style={{ display: "none" }}
                  onChange={(e) => addFiles(e.target.files)}
                />
              </label>
            </div>

            {(draft.media || []).length === 0 ? (
              <div style={{ padding: 14, borderRadius: 12, opacity: 0.75 }}>
                No media yet. Add images/videos — or post text-only if you want.
              </div>
            ) : (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 8 }}>
                {(draft.media || []).map((m) => {
                  const selected = m.id === activeMediaId;
                  return (
                    <button
                      key={m.id}
                      onClick={() => setActiveMediaId(m.id)}
                      style={{
                        borderRadius: 12,
                        overflow: "hidden",
                        border: selected ? "1px solid rgba(255,255,255,0.35)" : "1px solid rgba(255,255,255,0.08)",
                        background: "rgba(255,255,255,0.02)",
                        position: "relative",
                        aspectRatio: "1/1",
                        padding: 0,
                        cursor: "pointer",
                      }}
                      title={m.isCover ? "Cover" : "Media"}
                    >
                      {m.kind === "video" ? (
                        <video src={m.url} style={{ width: "100%", height: "100%", objectFit: "cover" }} muted />
                      ) : (
                        <img src={m.url} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                      )}

                      {m.isCover && (
                        <div
                          style={{
                            position: "absolute",
                            left: 6,
                            top: 6,
                            fontSize: 10,
                            padding: "2px 6px",
                            borderRadius: 999,
                            background: "rgba(0,0,0,0.55)",
                          }}
                        >
                          Cover
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            {/* active media controls */}
            {activeMedia && (
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <button className="btn" onClick={() => setCover(activeMedia.id)} disabled={loading}>
                    Set cover
                  </button>
                  <button className="btn" onClick={() => moveMedia(activeMedia.id, "up")} disabled={loading}>
                    Up
                  </button>
                  <button className="btn" onClick={() => moveMedia(activeMedia.id, "down")} disabled={loading}>
                    Down
                  </button>
                  <button className="btn" onClick={() => removeMedia(activeMedia.id)} disabled={loading}>
                    Remove
                  </button>
                </div>

                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  <div style={{ fontSize: 12, opacity: 0.8 }}>Alt text (optional)</div>
                  <input
                    value={activeMedia.alt || ""}
                    onChange={(e) => updateMediaAlt(activeMedia.id, e.target.value)}
                    placeholder="Describe the image for accessibility"
                    style={{
                      width: "100%",
                      padding: "10px 12px",
                      borderRadius: 12,
                      border: "1px solid rgba(255,255,255,0.10)",
                      background: "rgba(0,0,0,0.25)",
                      color: "inherit",
                    }}
                  />
                </div>
              </div>
            )}
          </div>

          {/* Caption */}
          <div
            style={{
              padding: 12,
              borderRadius: 14,
              border: "1px solid rgba(255,255,255,0.08)",
              background: "rgba(255,255,255,0.03)",
              display: "flex",
              flexDirection: "column",
              gap: 8,
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "center" }}>
              <div style={{ fontWeight: 700 }}>Caption</div>
              <div style={{ fontSize: 12, opacity: 0.7 }}>{(draft.caption || "").length}/2200</div>
            </div>

            <textarea
              value={draft.caption}
              onChange={(e) => setDraft((d) => ({ ...d, caption: e.target.value }))}
              placeholder="Say something. Drop #tags. Set the tone."
              rows={6}
              style={{
                width: "100%",
                resize: "vertical",
                padding: 12,
                borderRadius: 12,
                border: "1px solid rgba(255,255,255,0.10)",
                background: "rgba(0,0,0,0.25)",
                color: "inherit",
              }}
            />

            {/* hashtags chips */}
            {(draft.hashtags || []).length > 0 && (
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                {(draft.hashtags || []).map((t) => (
                  <button
                    key={t}
                    onClick={() => removeHashtag(t)}
                    className="chip"
                    style={{
                      padding: "6px 10px",
                      borderRadius: 999,
                      border: "1px solid rgba(255,255,255,0.10)",
                      background: "rgba(255,255,255,0.03)",
                      cursor: "pointer",
                      fontSize: 12,
                    }}
                    title="Click to remove"
                  >
                    #{t}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* RIGHT: Aesthetic + settings */}
        <div style={{ display: "flex", flexDirection: "column", gap: 10, minHeight: 0 }}>
          {/* Aesthetic */}
          <div
            style={{
              padding: 12,
              borderRadius: 14,
              border: "1px solid rgba(255,255,255,0.08)",
              background: "rgba(255,255,255,0.03)",
              display: "flex",
              flexDirection: "column",
              gap: 10,
            }}
          >
            <div style={{ fontWeight: 700 }}>Aesthetic</div>

            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <div style={{ fontSize: 12, opacity: 0.8 }}>Primary vibe</div>
              <select
                value={draft.primaryAesthetic}
                onChange={(e) => setDraft((d) => ({ ...d, primaryAesthetic: e.target.value }))}
                style={{
                  width: "100%",
                  padding: "10px 12px",
                  borderRadius: 12,
                  border: "1px solid rgba(255,255,255,0.10)",
                  background: "rgba(0,0,0,0.25)",
                  color: "inherit",
                }}
              >
                <option value="">(none)</option>
                {DEFAULT_AESTHETICS.map((a) => (
                  <option key={a.key} value={a.key}>
                    {a.label}
                  </option>
                ))}
              </select>
            </div>

            <VibeTagsEditor
              vibeTags={draft.vibeTags}
              addVibeTag={addVibeTag}
              removeVibeTag={removeVibeTag}
              seed={data?.seed}
            />
          </div>

          {/* Style */}
          <div
            style={{
              padding: 12,
              borderRadius: 14,
              border: "1px solid rgba(255,255,255,0.08)",
              background: "rgba(255,255,255,0.03)",
              display: "flex",
              flexDirection: "column",
              gap: 10,
            }}
          >
            <div style={{ fontWeight: 700 }}>Style</div>

            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <div style={{ fontSize: 12, opacity: 0.8 }}>Layout</div>
              <select
                value={draft.style.layout}
                onChange={(e) => setDraft((d) => ({ ...d, style: { ...d.style, layout: e.target.value } }))}
                style={{
                  width: "100%",
                  padding: "10px 12px",
                  borderRadius: 12,
                  border: "1px solid rgba(255,255,255,0.10)",
                  background: "rgba(0,0,0,0.25)",
                  color: "inherit",
                }}
              >
                <option value="carousel">Carousel</option>
                <option value="collage">Collage</option>
                <option value="single">Single</option>
              </select>
            </div>

            <Slider
              label="Grain"
              value={draft.style.grain}
              onChange={(v) => setDraft((d) => ({ ...d, style: { ...d.style, grain: v } }))}
            />
            <Slider
              label="Blur"
              value={draft.style.blur}
              onChange={(v) => setDraft((d) => ({ ...d, style: { ...d.style, blur: v } }))}
              max={20}
            />
            <Slider
              label="Contrast"
              value={draft.style.contrast}
              onChange={(v) => setDraft((d) => ({ ...d, style: { ...d.style, contrast: v } }))}
              max={30}
            />
          </div>

          {/* Settings */}
          <div
            style={{
              padding: 12,
              borderRadius: 14,
              border: "1px solid rgba(255,255,255,0.08)",
              background: "rgba(255,255,255,0.03)",
              display: "flex",
              flexDirection: "column",
              gap: 10,
            }}
          >
            <div style={{ fontWeight: 700 }}>Settings</div>

            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <div style={{ fontSize: 12, opacity: 0.8 }}>Visibility</div>
              <select
                value={draft.visibility}
                onChange={(e) => setDraft((d) => ({ ...d, visibility: e.target.value }))}
                style={{
                  width: "100%",
                  padding: "10px 12px",
                  borderRadius: 12,
                  border: "1px solid rgba(255,255,255,0.10)",
                  background: "rgba(0,0,0,0.25)",
                  color: "inherit",
                }}
              >
                <option value="public">Public</option>
                <option value="followers">Followers</option>
                <option value="private">Private</option>
              </select>
            </div>

            <ToggleRow
              label="Allow comments"
              value={draft.allowComments}
              onChange={(v) => setDraft((d) => ({ ...d, allowComments: v }))}
            />
            <ToggleRow
              label="Allow remix"
              value={draft.allowRemix}
              onChange={(v) => setDraft((d) => ({ ...d, allowRemix: v }))}
            />
            <ToggleRow
              label="Content warning"
              value={draft.contentWarning}
              onChange={(v) => setDraft((d) => ({ ...d, contentWarning: v }))}
            />

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
              <input
                value={draft.location}
                onChange={(e) => setDraft((d) => ({ ...d, location: e.target.value }))}
                placeholder="Location (optional)"
                style={{
                  width: "100%",
                  padding: "10px 12px",
                  borderRadius: 12,
                  border: "1px solid rgba(255,255,255,0.10)",
                  background: "rgba(0,0,0,0.25)",
                  color: "inherit",
                }}
              />
              <input
                value={draft.mood}
                onChange={(e) => setDraft((d) => ({ ...d, mood: e.target.value }))}
                placeholder="Mood (optional)"
                style={{
                  width: "100%",
                  padding: "10px 12px",
                  borderRadius: 12,
                  border: "1px solid rgba(255,255,255,0.10)",
                  background: "rgba(0,0,0,0.25)",
                  color: "inherit",
                }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* footer quick tips */}
      <div style={{ fontSize: 12, opacity: 0.7 }}>
        Tip: make the first image the strongest. That’s your cover.
      </div>
    </div>
  );
}

function Slider({ label, value, onChange, min = 0, max = 100 }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, opacity: 0.85 }}>
        <span>{label}</span>
        <span>{value}</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        value={Number(value || 0)}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </div>
  );
}

function ToggleRow({ label, value, onChange }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
      <div style={{ fontSize: 13, opacity: 0.9 }}>{label}</div>
      <button
        className="btn"
        onClick={() => onChange(!value)}
        style={{ minWidth: 86 }}
        type="button"
      >
        {value ? "On" : "Off"}
      </button>
    </div>
  );
}

function VibeTagsEditor({ vibeTags, addVibeTag, removeVibeTag, seed }) {
  const [input, setInput] = useState("");

  const suggested = useMemo(() => {
    const seedTags = Array.isArray(seed?.seedTags) ? seed.seedTags : [];
    return seedTags.slice(0, 10);
  }, [seed]);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      <div style={{ fontSize: 12, opacity: 0.8 }}>Vibe tags</div>

      <div style={{ display: "flex", gap: 8 }}>
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Add tag (e.g. distressed, chrome, lace)"
          style={{
            flex: 1,
            padding: "10px 12px",
            borderRadius: 12,
            border: "1px solid rgba(255,255,255,0.10)",
            background: "rgba(0,0,0,0.25)",
            color: "inherit",
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              addVibeTag(input);
              setInput("");
            }
          }}
        />
        <button
          className="btn"
          onClick={() => {
            addVibeTag(input);
            setInput("");
          }}
          type="button"
        >
          Add
        </button>
      </div>

      {(vibeTags || []).length > 0 && (
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {(vibeTags || []).map((t) => (
            <button
              key={t}
              onClick={() => removeVibeTag(t)}
              style={{
                padding: "6px 10px",
                borderRadius: 999,
                border: "1px solid rgba(255,255,255,0.10)",
                background: "rgba(255,255,255,0.03)",
                cursor: "pointer",
                fontSize: 12,
              }}
              title="Click to remove"
              type="button"
            >
              {t}
            </button>
          ))}
        </div>
      )}

      {suggested.length > 0 && (
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <div style={{ fontSize: 12, opacity: 0.65 }}>Suggested (from search seed)</div>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {suggested.map((t) => (
              <button
                key={t}
                onClick={() => addVibeTag(t)}
                style={{
                  padding: "6px 10px",
                  borderRadius: 999,
                  border: "1px solid rgba(255,255,255,0.08)",
                  background: "rgba(0,0,0,0.18)",
                  cursor: "pointer",
                  fontSize: 12,
                  opacity: 0.9,
                }}
                type="button"
              >
                + {t}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
