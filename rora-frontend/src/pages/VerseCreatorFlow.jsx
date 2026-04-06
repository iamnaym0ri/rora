import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import axios from "../axios.jsx";
import "../index.css";

const PALETTES = {
  dusk:     { label: "Dusk",     gradient: "linear-gradient(135deg, #2d1b69 0%, #1a3a5c 100%)" },
  ember:    { label: "Ember",    gradient: "linear-gradient(135deg, #5c3a1a 0%, #3d2b1a 100%)" },
  void:     { label: "Void",     gradient: "linear-gradient(135deg, #111111 0%, #1a1a1a 100%)" },
  bloom:    { label: "Bloom",    gradient: "linear-gradient(135deg, #5c1a3a 0%, #3d1a2b 100%)" },
  forest:   { label: "Forest",   gradient: "linear-gradient(135deg, #1a3d2b 0%, #1a3a3a 100%)" },
  slate:    { label: "Slate",    gradient: "linear-gradient(135deg, #2a2e35 0%, #1e2a35 100%)" },
  midnight: { label: "Midnight", gradient: "linear-gradient(135deg, #0d0d2b 0%, #050510 100%)" },
  ash:      { label: "Ash",      gradient: "linear-gradient(135deg, #2a2a2a 0%, #1e1e1e 100%)" },
};

const PALETTE_ACCENT_DEFAULTS = {
  dusk: "#7c5cbf", ember: "#c78a4e", void: "#666666", bloom: "#c75c8a",
  forest: "#4ec78a", slate: "#7c8fa0", midnight: "#5c6cbf", ash: "#888888",
};

const TONES = [
  { key: "intimate",   label: "Intimate",   descLines: ["A close, personal space.", "Comfortable and warm.", "Built for depth, not scale."] },
  { key: "expressive", label: "Expressive", descLines: ["A vibrant, open space.", "Built for sharing and discovery."] },
  { key: "archival",   label: "Archival",   descLines: ["A dense, collected space.", "Built for curation and memory."] },
  { key: "electric",   label: "Electric",   descLines: ["A fast, high-energy space.", "Built for movement and reaction."] },
];

const PRIVACY_OPTIONS = [
  { key: "invite_only", label: "Invite Only", desc: "Only people with your invite link can join.\nYou control exactly who enters." },
  { key: "unlisted",    label: "Unlisted",    desc: "Anyone with your link can join.\nNot publicly listed." },
  { key: "public",      label: "Public",      desc: "Anyone can discover and join.\nPublicly listed in the Verse catalog.", disabled: true, badge: "Coming soon" },
];

function slugify(name) {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .slice(0, 40);
}

export default function VerseCreatorFlow({ onClose }) {
  const navigate = useNavigate();
  const [stage, setStage] = useState(1);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");

  // Stage 1 — Identity
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugManual, setSlugManual] = useState(false);
  const [slugStatus, setSlugStatus] = useState(null); // null | "checking" | "available" | "taken"
  const [tagline, setTagline] = useState("");
  const [description, setDescription] = useState("");
  const slugCheckRef = useRef(null);

  // Stage 2 — Atmosphere
  const [heroMode, setHeroMode] = useState("palette");
  const [paletteKey, setPaletteKey] = useState("dusk");
  const [heroImageUrl, setHeroImageUrl] = useState("");
  const [accentColor, setAccentColor] = useState(PALETTE_ACCENT_DEFAULTS.dusk);
  const [tone, setTone] = useState("expressive");

  // Stage 3 — Structure
  const [chatRoom, setChatRoom] = useState(true);
  const [boards, setBoards] = useState(true);
  const [discoveryRail, setDiscoveryRail] = useState(true);

  // Stage 4 — Access
  const [privacy, setPrivacy] = useState("invite_only");

  // Auto-generate slug from name
  useEffect(() => {
    if (!slugManual) setSlug(slugify(name));
  }, [name, slugManual]);

  // Debounced slug uniqueness check
  useEffect(() => {
    if (slugCheckRef.current) clearTimeout(slugCheckRef.current);
    if (!slug || slug.length < 2) { setSlugStatus(null); return; }
    setSlugStatus("checking");
    slugCheckRef.current = setTimeout(async () => {
      try {
        await axios.get(`/verses/resolve/${slug}`);
        setSlugStatus("taken");
      } catch {
        setSlugStatus("available");
      }
    }, 400);
    return () => { if (slugCheckRef.current) clearTimeout(slugCheckRef.current); };
  }, [slug]);

  // Auto-update accent when palette changes
  useEffect(() => {
    if (heroMode === "palette") {
      setAccentColor(PALETTE_ACCENT_DEFAULTS[paletteKey] || "#888888");
    }
  }, [paletteKey, heroMode]);

  const canAdvance = useMemo(() => {
    if (stage === 1) return name.trim().length >= 2 && slug.length >= 2 && slugStatus !== "taken";
    return true;
  }, [stage, name, slug, slugStatus]);

  const builderConfig = useMemo(() => ({
    name: name.trim(),
    slug,
    tagline: tagline.trim(),
    description: description.trim(),
    tone,
    privacy,
    hero: { type: heroMode, value: heroMode === "palette" ? paletteKey : heroImageUrl },
    accent_color: accentColor || null,
    features: { boards, chat_room: chatRoom, discovery_rail: discoveryRail },
  }), [name, slug, tagline, description, tone, privacy, heroMode, paletteKey, heroImageUrl, accentColor, boards, chatRoom, discoveryRail]);

  const create = useCallback(async () => {
    setCreating(true);
    setError("");
    try {
      const res = await axios.post("/verses/create", {
        template_key: "aesthetic_club",
        builder_config: builderConfig,
      });
      const verseSlug = res.data?.verse?.slug;
      onClose?.();
      if (verseSlug) {
        navigate(`/verse/${verseSlug}/feed`, { state: { freshCreation: true } });
      }
    } catch (err) {
      const code = err?.response?.data?.code;
      if (code === "SLUG_TAKEN") {
        setError("That slug is already taken. Go back and choose another.");
        setStage(1);
      } else {
        setError(err?.response?.data?.error || "Something went wrong. Try again.");
      }
      setCreating(false);
    }
  }, [builderConfig, navigate, onClose]);

  const heroPreviewStyle = heroMode === "image" && heroImageUrl
    ? { backgroundImage: `url(${heroImageUrl})`, backgroundSize: "cover", backgroundPosition: "center" }
    : { background: PALETTES[paletteKey]?.gradient || PALETTES.dusk.gradient };

  return (
    <div className="vc-root">
      <div className="vc-backdrop" onClick={onClose} />

      <div className="vc-panel">
        <div className="vc-header">
          <span className="vc-headerStage">Stage {stage} of 4</span>
          <button className="vc-closeBtn" onClick={onClose} aria-label="Close">×</button>
        </div>

        <div className="vc-body">
          <div className="vc-main">
            {stage === 1 && (
              <div className="vc-stage">
                <h2 className="vc-stageTitle">What is this place?</h2>
                <div className="vc-field">
                  <label className="vc-label">Verse name</label>
                  <input
                    className="vc-input vc-input--large"
                    value={name}
                    onChange={e => setName(e.target.value.slice(0, 40))}
                    placeholder="Name your domain"
                    autoFocus
                  />
                  <span className="vc-charCount">{name.length}/40</span>
                </div>

                <div className="vc-field">
                  <label className="vc-label">rora.app/verse/{slug || "…"}</label>
                  <input
                    className="vc-input"
                    value={slug}
                    onChange={e => { setSlugManual(true); setSlug(e.target.value.replace(/[^a-z0-9-]/g, "").slice(0, 40)); }}
                    placeholder="your-slug"
                  />
                  {slugStatus === "checking" && <span className="vc-slugHint">Checking…</span>}
                  {slugStatus === "available" && <span className="vc-slugHint vc-slugHint--ok">Available</span>}
                  {slugStatus === "taken" && <span className="vc-slugHint vc-slugHint--err">Already taken</span>}
                </div>

                <div className="vc-field">
                  <label className="vc-label">Tagline <span className="vc-optional">optional</span></label>
                  <input
                    className="vc-input"
                    value={tagline}
                    onChange={e => setTagline(e.target.value.slice(0, 100))}
                    placeholder="What is this place for? One sentence."
                  />
                </div>

                <div className="vc-field">
                  <label className="vc-label">Description <span className="vc-optional">optional</span></label>
                  <textarea
                    className="vc-textarea"
                    value={description}
                    onChange={e => setDescription(e.target.value.slice(0, 300))}
                    placeholder="Tell people what they'll find here."
                    rows={3}
                  />
                  <span className="vc-charCount">{description.length}/300</span>
                </div>
              </div>
            )}

            {stage === 2 && (
              <div className="vc-stage">
                <h2 className="vc-stageTitle">What does this place feel like?</h2>

                <div className="vc-field">
                  <label className="vc-label">Hero visual</label>
                  <div className="vc-toggleRow">
                    <button className={`vc-toggleBtn ${heroMode === "palette" ? "is-active" : ""}`} onClick={() => setHeroMode("palette")}>Palette</button>
                    <button className={`vc-toggleBtn ${heroMode === "image" ? "is-active" : ""}`} onClick={() => setHeroMode("image")}>Image</button>
                  </div>

                  {heroMode === "palette" ? (
                    <div className="vc-paletteGrid">
                      {Object.entries(PALETTES).map(([key, p]) => (
                        <button
                          key={key}
                          className={`vc-paletteSwatch ${paletteKey === key ? "is-active" : ""}`}
                          style={{ background: p.gradient }}
                          onClick={() => setPaletteKey(key)}
                          title={p.label}
                        >
                          <span className="vc-paletteLabel">{p.label}</span>
                        </button>
                      ))}
                    </div>
                  ) : (
                    <input
                      className="vc-input"
                      value={heroImageUrl}
                      onChange={e => setHeroImageUrl(e.target.value)}
                      placeholder="Paste image URL"
                    />
                  )}
                </div>

                <div className="vc-field">
                  <label className="vc-label">Accent color</label>
                  <div className="vc-colorRow">
                    <input
                      type="color"
                      className="vc-colorPicker"
                      value={accentColor}
                      onChange={e => setAccentColor(e.target.value)}
                    />
                    <span className="vc-colorValue">{accentColor}</span>
                  </div>
                </div>

                <div className="vc-field">
                  <label className="vc-label">Tone</label>
                  <div className="vc-toneGrid">
                    {TONES.map(t => (
                      <button
                        key={t.key}
                        className={`vc-toneCard ${tone === t.key ? "is-active" : ""}`}
                        onClick={() => setTone(t.key)}
                      >
                        <span className="vc-toneCardLabel">{t.label}</span>
                        <span className="vc-toneCardDesc">
                          {t.descLines.map((line, index) => (
                            <span key={`${t.key}-${index}`} className="vc-toneCardDescLine">{line}</span>
                          ))}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {stage === 3 && (
              <div className="vc-stage">
                <h2 className="vc-stageTitle">What will this space contain?</h2>

                <div className="vc-toggleField">
                  <div className="vc-toggleFieldText">
                    <span className="vc-toggleFieldQ">Will this space have a gathering room?</span>
                    <span className="vc-toggleFieldSub">A live space where members can talk.</span>
                  </div>
                  <button className={`vc-switch ${chatRoom ? "is-on" : ""}`} onClick={() => setChatRoom(v => !v)}>
                    <span className="vc-switchThumb" />
                  </button>
                </div>

                <div className="vc-toggleField">
                  <div className="vc-toggleFieldText">
                    <span className="vc-toggleFieldQ">Will this space collect and archive things?</span>
                    <span className="vc-toggleFieldSub">Boards let members save and organize content.</span>
                  </div>
                  <button className={`vc-switch ${boards ? "is-on" : ""}`} onClick={() => setBoards(v => !v)}>
                    <span className="vc-switchThumb" />
                  </button>
                </div>

                <div className="vc-toggleField">
                  <div className="vc-toggleFieldText">
                    <span className="vc-toggleFieldQ">Will this space surface aesthetic discovery?</span>
                    <span className="vc-toggleFieldSub">A discovery rail for finding taste and inspiration.</span>
                  </div>
                  <button className={`vc-switch ${discoveryRail ? "is-on" : ""}`} onClick={() => setDiscoveryRail(v => !v)}>
                    <span className="vc-switchThumb" />
                  </button>
                </div>
              </div>
            )}

            {stage === 4 && (
              <div className="vc-stage">
                <h2 className="vc-stageTitle">Who can enter?</h2>

                <div className="vc-privacyGrid">
                  {PRIVACY_OPTIONS.map(opt => (
                    <button
                      key={opt.key}
                      className={`vc-privacyCard ${privacy === opt.key ? "is-active" : ""} ${opt.disabled ? "is-disabled" : ""}`}
                      onClick={() => !opt.disabled && setPrivacy(opt.key)}
                      disabled={opt.disabled}
                    >
                      <span className="vc-privacyLabel">{opt.label}</span>
                      {opt.badge ? <span className="vc-privacyBadge">{opt.badge}</span> : null}
                      <span className="vc-privacyDesc">{opt.desc}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {stage === 5 && (
              <div className="vc-stage vc-confirm">
                <h2 className="vc-stageTitle">Your Verse</h2>

                <div className="vc-confirmCard">
                  <div className="vc-confirmRow"><span className="vc-confirmKey">Name</span><span className="vc-confirmVal">{name}</span></div>
                  <div className="vc-confirmRow"><span className="vc-confirmKey">Slug</span><span className="vc-confirmVal">rora.app/verse/{slug}</span></div>
                  {tagline && <div className="vc-confirmRow"><span className="vc-confirmKey">Tagline</span><span className="vc-confirmVal">{tagline}</span></div>}
                  <div className="vc-confirmRow"><span className="vc-confirmKey">Tone</span><span className="vc-confirmVal">{tone}</span></div>
                  <div className="vc-confirmRow"><span className="vc-confirmKey">Hero</span><span className="vc-confirmVal">{heroMode === "palette" ? paletteKey : "Image"}</span></div>
                  <div className="vc-confirmRow"><span className="vc-confirmKey">Privacy</span><span className="vc-confirmVal">{privacy.replace("_", " ")}</span></div>
                  <div className="vc-confirmRow"><span className="vc-confirmKey">Features</span><span className="vc-confirmVal">{[chatRoom && "Chat", boards && "Boards", discoveryRail && "Discovery"].filter(Boolean).join(", ") || "Feed only"}</span></div>
                </div>

                {error && <div className="vc-error">{error}</div>}

                <button className="vc-createBtn" onClick={create} disabled={creating} style={accentColor ? { background: accentColor } : undefined}>
                  {creating ? "Creating…" : "Create My Verse"}
                </button>
              </div>
            )}
          </div>

          <div className="vc-preview">
            <div className="vc-previewHero" style={heroPreviewStyle}>
              <div className="vc-previewOverlay" />
              <div className="vc-previewContent">
                <h3 className="vc-previewName" style={accentColor ? { color: accentColor } : undefined}>
                  {name || "Your Verse"}
                </h3>
                {tagline && <p className="vc-previewTagline">{tagline}</p>}
                <p className="vc-previewTone">{tone}</p>
              </div>
            </div>
          </div>
        </div>

        <div className="vc-footer">
          {stage > 1 ? (
            <button className="vc-navBtn" onClick={() => setStage(s => s - 1)}>Back</button>
          ) : <span />}
          {stage < 4 ? (
            <button className="vc-navBtn vc-navBtn--next" onClick={() => setStage(s => s + 1)} disabled={!canAdvance}>Next</button>
          ) : stage === 4 ? (
            <button className="vc-navBtn vc-navBtn--next" onClick={() => setStage(5)}>Review</button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
