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

      console.log("payload data is: ", fd);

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
      close();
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
    <div className="pc-root">
      {/* Sticky header */}
      <div className="pc-header">
        <div className="pc-headerLeft">
          <div className="pc-titleRow">
            <div className="pc-title">{ui?.title || "Create post"}</div>
            <div className={`pc-pill ${draft.mode === "edit" ? "is-edit" : "is-create"}`}>
              {draft.mode === "edit" ? "Editing" : "New"}
            </div>
          </div>
          <div className="pc-subtitle">Curate vibe • set cover • tweak style • publish</div>
        </div>

        <div className="pc-actions">
          <button className="pc-btn pc-btn--ghost" onClick={close} disabled={loading} type="button">
            Cancel
          </button>
          <button
            className="pc-btn pc-btn--primary"
            onClick={submit}
            disabled={!canPost || loading}
            type="button"
          >
            {loading ? "Posting…" : draft.mode === "edit" ? "Save" : "Post"}
          </button>
        </div>
      </div>

      {/* Error banner */}
      {error && (
        <div className="pc-alert pc-alert--error" role="alert">
          <div className="pc-alertTitle">Couldn’t publish</div>
          <div className="pc-alertMsg">{error}</div>
        </div>
      )}

      {/* Scrollable body */}
      <div className="pc-body">
        <div className="pc-body-scroll">
          <div className="pc-col">
            {/* Media */}
            <section className="pc-card pc-card--media">
              <div className="pc-cardHeader">
                <div>
                  <div className="pc-cardTitle">Media</div>
                  <div className="pc-cardHint">Upload up to {maxFiles} images/videos</div>
                </div>

                <label className={`pc-btn pc-btn--ghost pc-fileBtn ${loading ? "is-disabled" : ""}`}>
                  Add media
                  <input
                    type="file"
                    multiple
                    accept="image/*,video/*"
                    onChange={(e) => addFiles(e.target.files)}
                    disabled={loading}
                  />
                </label>
              </div>

              {(draft.media || []).length === 0 ? (
                <div className="pc-empty">
                  <div className="pc-emptyTitle">No media yet</div>
                  <div className="pc-emptyMsg">Add images/videos — or post text-only if you want.</div>
                </div>
              ) : (
                <>
                  {/* Big preview */}
                  <div className="pc-preview">
                    {activeMedia?.kind === "video" ? (
                      <video
                        src={activeMedia.url}
                        className="pc-previewMedia"
                        muted
                        controls
                        playsInline
                      />
                    ) : (
                      <img src={activeMedia?.url} alt="" className="pc-previewMedia" />
                    )}

                    {activeMedia?.isCover && <div className="pc-badge">Cover</div>}
                  </div>

                  {/* Thumbs strip */}
                  <div className="pc-thumbs" aria-label="Media thumbnails">
                    {(draft.media || []).map((m) => {
                      const selected = m.id === activeMediaId;
                      return (
                        <button
                          key={m.id}
                          onClick={() => setActiveMediaId(m.id)}
                          className={`pc-thumb ${selected ? "is-active" : ""}`}
                          title={m.isCover ? "Cover" : "Media"}
                          type="button"
                        >
                          {m.kind === "video" ? (
                            <video src={m.url} muted className="pc-thumbMedia" />
                          ) : (
                            <img src={m.url} alt="" className="pc-thumbMedia" />
                          )}
                          {m.isCover && <span className="pc-thumbBadge">Cover</span>}
                        </button>
                      );
                    })}
                  </div>

                  {/* Media controls */}
                  {activeMedia && (
                    <div className="pc-mediaControls">
                      <div className="pc-row pc-row--wrap">
                        <button
                          className="pc-btn pc-btn--ghost"
                          onClick={() => setCover(activeMedia.id)}
                          disabled={loading}
                          type="button"
                        >
                          Set cover
                        </button>
                        <button
                          className="pc-btn pc-btn--ghost"
                          onClick={() => moveMedia(activeMedia.id, "up")}
                          disabled={loading}
                          type="button"
                        >
                          Move up
                        </button>
                        <button
                          className="pc-btn pc-btn--ghost"
                          onClick={() => moveMedia(activeMedia.id, "down")}
                          disabled={loading}
                          type="button"
                        >
                          Move down
                        </button>
                        <button
                          className="pc-btn pc-btn--danger"
                          onClick={() => removeMedia(activeMedia.id)}
                          disabled={loading}
                          type="button"
                        >
                          Remove
                        </button>
                      </div>

                      <div className="pc-field">
                        <div className="pc-labelRow">
                          <div className="pc-label">Alt text</div>
                          <div className="pc-help">Optional • improves accessibility</div>
                        </div>
                        <input
                          className="pc-input"
                          value={activeMedia.alt || ""}
                          onChange={(e) => updateMediaAlt(activeMedia.id, e.target.value)}
                          placeholder="Describe the image for accessibility"
                        />
                      </div>
                    </div>
                  )}
                </>
              )}
            </section>

            {/* Caption */}
            <section className="pc-card">
              <div className="pc-cardHeader pc-cardHeader--tight">
                <div className="pc-cardTitle">Caption</div>
                <div className="pc-counter">{(draft.caption || "").length}/2200</div>
              </div>

              <textarea
                className="pc-textarea"
                value={draft.caption}
                onChange={(e) => setDraft((d) => ({ ...d, caption: e.target.value }))}
                placeholder="Say something. Drop #tags. Set the tone."
                rows={7}
              />

              {(draft.hashtags || []).length > 0 && (
                <div className="pc-chipRow" aria-label="Hashtags">
                  {(draft.hashtags || []).map((t) => (
                    <button
                      key={t}
                      onClick={() => removeHashtag(t)}
                      className="pc-chip pc-chip--removable"
                      title="Remove"
                      type="button"
                    >
                      <span className="pc-chipText">#{t}</span>
                      <span className="pc-chipX">×</span>
                    </button>
                  ))}
                </div>
              )}
            </section>
             {/* Aesthetic */}
            <section className="pc-card">
              <div className="pc-cardTitle">Aesthetic</div>

              <div className="pc-field">
                <div className="pc-labelRow">
                  <div className="pc-label">Primary vibe</div>
                  <div className="pc-help">Optional</div>
                </div>
                <select
                  className="pc-select"
                  value={draft.primaryAesthetic}
                  onChange={(e) => setDraft((d) => ({ ...d, primaryAesthetic: e.target.value }))}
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
                disabled={loading}
              />
            </section>

            {/* Style */}
            <section className="pc-card">
              <div className="pc-cardTitle">Style</div>

              <div className="pc-field">
                <div className="pc-labelRow">
                  <div className="pc-label">Layout</div>
                  <div className="pc-help">How media is presented</div>
                </div>
                <select
                  className="pc-select"
                  value={draft.style.layout}
                  onChange={(e) => setDraft((d) => ({ ...d, style: { ...d.style, layout: e.target.value } }))}
                >
                  <option value="carousel">Carousel</option>
                  <option value="collage">Collage</option>
                  <option value="single">Single</option>
                </select>
              </div>

              <div className="pc-sliders">
                <Slider
                  label="Grain"
                  value={draft.style.grain}
                  onChange={(v) => setDraft((d) => ({ ...d, style: { ...d.style, grain: v } }))}
                  disabled={loading}
                />
                <Slider
                  label="Blur"
                  value={draft.style.blur}
                  onChange={(v) => setDraft((d) => ({ ...d, style: { ...d.style, blur: v } }))}
                  max={20}
                  disabled={loading}
                />
                <Slider
                  label="Contrast"
                  value={draft.style.contrast}
                  onChange={(v) => setDraft((d) => ({ ...d, style: { ...d.style, contrast: v } }))}
                  max={30}
                  disabled={loading}
                />
              </div>
            </section>

            {/* Settings */}
            <section className="pc-card">
              <div className="pc-cardTitle">Settings</div>

              <div className="pc-field">
                <div className="pc-labelRow">
                  <div className="pc-label">Visibility</div>
                  <div className="pc-help">Who can see this post</div>
                </div>
                <select
                  className="pc-select"
                  value={draft.visibility}
                  onChange={(e) => setDraft((d) => ({ ...d, visibility: e.target.value }))}
                >
                  <option value="public">Public</option>
                  <option value="followers">Followers</option>
                  <option value="private">Private</option>
                </select>
              </div>

              <div className="pc-toggles">
                <ToggleRow
                  label="Allow comments"
                  value={draft.allowComments}
                  onChange={(v) => setDraft((d) => ({ ...d, allowComments: v }))}
                  disabled={loading}
                />
                <ToggleRow
                  label="Allow remix"
                  value={draft.allowRemix}
                  onChange={(v) => setDraft((d) => ({ ...d, allowRemix: v }))}
                  disabled={loading}
                />
                <ToggleRow
                  label="Content warning"
                  value={draft.contentWarning}
                  onChange={(v) => setDraft((d) => ({ ...d, contentWarning: v }))}
                  disabled={loading}
                />
              </div>

              <div className="pc-metaGrid">
                <div className="pc-field">
                  <div className="pc-label">Location</div>
                  <input
                    className="pc-input"
                    value={draft.location}
                    onChange={(e) => setDraft((d) => ({ ...d, location: e.target.value }))}
                    placeholder="Optional"
                    disabled={loading}
                  />
                </div>
                <div className="pc-field">
                  <div className="pc-label">Mood</div>
                  <input
                    className="pc-input"
                    value={draft.mood}
                    onChange={(e) => setDraft((d) => ({ ...d, mood: e.target.value }))}
                    placeholder="Optional"
                    disabled={loading}
                  />
                </div>
              </div>
            </section>
          </div>
         
        </div>
      </div>      
    </div>
  );
}

function Slider({ label, value, onChange, min = 0, max = 100, disabled = false }) {
  return (
    <div className={`pc-slider ${disabled ? "is-disabled" : ""}`}>
      <div className="pc-sliderTop">
        <span className="pc-sliderLabel">{label}</span>
        <span className="pc-sliderValue">{Number(value || 0)}</span>
      </div>
      <input
        className="pc-range"
        type="range"
        min={min}
        max={max}
        value={Number(value || 0)}
        onChange={(e) => onChange(Number(e.target.value))}
        disabled={disabled}
      />
    </div>
  );
}

function ToggleRow({ label, value, onChange, disabled = false }) {
  return (
    <div className={`pc-toggleRow ${disabled ? "is-disabled" : ""}`}>
      <div className="pc-toggleLabel">{label}</div>
      <button
        type="button"
        className={`pc-switch ${value ? "is-on" : ""}`}
        role="switch"
        aria-checked={value}
        onClick={() => onChange(!value)}
        disabled={disabled}
      >
        <span className="pc-switchKnob" />
      </button>
    </div>
  );
}

function VibeTagsEditor({ vibeTags, addVibeTag, removeVibeTag, seed, disabled = false }) {
  const [input, setInput] = useState("");

  const suggested = useMemo(() => {
    const seedTags = Array.isArray(seed?.seedTags) ? seed.seedTags : [];
    return seedTags.slice(0, 10);
  }, [seed]);

  return (
    <div className="pc-vibes">
      <div className="pc-labelRow">
        <div className="pc-label">Vibe tags</div>
        <div className="pc-help">Press Enter to add</div>
      </div>

      <div className="pc-vibeInputRow">
        <input
          className="pc-input"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="distressed, chrome, lace…"
          disabled={disabled}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              addVibeTag(input);
              setInput("");
            }
          }}
        />
        <button
          className="pc-btn pc-btn--ghost"
          onClick={() => {
            addVibeTag(input);
            setInput("");
          }}
          type="button"
          disabled={disabled}
        >
          Add
        </button>
      </div>

      {(vibeTags || []).length > 0 && (
        <div className="pc-chipRow" aria-label="Vibe tags">
          {(vibeTags || []).map((t) => (
            <button
              key={t}
              onClick={() => removeVibeTag(t)}
              className="pc-chip pc-chip--removable"
              title="Remove"
              type="button"
              disabled={disabled}
            >
              <span className="pc-chipText">{t}</span>
              <span className="pc-chipX">×</span>
            </button>
          ))}
        </div>
      )}

      {suggested.length > 0 && (
        <div className="pc-suggest">
          <div className="pc-suggestTitle">Suggested</div>
          <div className="pc-suggestRow">
            {suggested.map((t) => (
              <button
                key={t}
                onClick={() => addVibeTag(t)}
                className="pc-suggestBtn"
                type="button"
                disabled={disabled}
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