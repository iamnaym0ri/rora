// SELF-VERSE REBUILD — Phase 1 Boundary Banner
// Owner: self-verse-only
// Policy: Self-verse creator flow. Single template hard-coded today (`aesthetic_club`). Predefined verses are not created via this surface.
// Phase 9 (builder expansion) layered archetype/style/runtime selection on
// top of the current self-verse compiler family. The request contract still
// targets the single `aesthetic_club` compiler entry while runtime diversity
// comes from builder-config presets.
// See: docs/self-verse-rebuild/phase-1/PHASE_1_OWNERSHIP_MAP.md

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import axios from "../axios.jsx";
import {
  DEFAULT_SURFACE_OPTIONS,
  STYLE_PROFILE_OPTIONS,
  VERSE_ARCHETYPE_OPTIONS,
  getArchetypeOption,
  getStyleProfileOption,
} from "../verseBuilderCatalog.js";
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
  { key: "intimate", label: "Intimate", descLines: ["A close, personal room.", "Reader-first and warm."] },
  { key: "expressive", label: "Expressive", descLines: ["A public social surface.", "Discovery and movement stay visible."] },
  { key: "archival", label: "Archival", descLines: ["A collected domain.", "Dense, curation-forward rhythm."] },
  { key: "electric", label: "Electric", descLines: ["Fast and reactive.", "Built for velocity and response."] },
];

const PRIVACY_OPTIONS = [
  { key: "invite_only", label: "Invite only", desc: "Only people with your invite link can join.\nYou keep the gate." },
  { key: "unlisted", label: "Unlisted", desc: "Anyone with the link can join.\nNot surfaced publicly." },
];

// PHASE 11UX — Recipe registry mirrors the diversityCatalog entries that
// extend an archetype with a richer regionPolicy + starter structure.
// The compiler reads builderConfig.recipe + builderConfig.recipeStarter
// and emits manifest.recipe.starterStructure (chatrooms + channels) plus
// the matching route layout.
const RECIPE_OPTIONS = {
  chat_community: [
    {
      key: "channel_hub",
      label: "Room Network",
      tagline: "Discord-style hub: rooms with channels under each.",
      starters: [
        {
          key: "cozy_crew",
          label: "Cozy Crew",
          desc: "Single room, single channel. Perfect for tight crews.",
          rooms: ["Main"],
          channelHints: "1 channel · open posting",
        },
        {
          key: "topic_network",
          label: "Topic Network",
          desc: "Welcome, community, and media rooms with named channels.",
          rooms: ["Welcome", "Community", "Media"],
          channelHints: "8+ channels · mixed restrictions",
        },
        {
          key: "staff_and_stage",
          label: "Staff & Stage",
          desc: "Adds a private staff room with planning and mod-log on top of the topic network.",
          rooms: ["Welcome", "Community", "Staff (private)"],
          channelHints: "Mod-only staff channels",
        },
      ],
    },
  ],
};

const FEED_FAMILIES = [
  { key: "image_dominant", label: "Image dominant", desc: "Masonry/gallery surfaces for visual domains." },
  { key: "text_only", label: "Text only", desc: "Longform reader-first posts." },
  { key: "text_image", label: "Text + image", desc: "Mixed essays, notes, and image-led pieces." },
  { key: "video_long", label: "Long video", desc: "Watch-page video programming." },
  { key: "video_short", label: "Short video", desc: "Rail-style short clips and discovery." },
];

const FEED_SORT_OPTIONS = [
  { key: "trending", label: "Trending first", desc: "Discovery-led ordering for active, public, or visual verses." },
  { key: "latest", label: "Latest first", desc: "Chronological ordering for journals, rooms, and archive-heavy spaces." },
];

const NAVBAR_PRESETS = {
  standard: {
    label: "Standard",
    slots: {
      left: [{ type: "title" }],
      center: [{ type: "search" }],
      right: [{ type: "action", label: "Rooms", intent: "OPEN_ROOMS" }, { type: "profile" }],
    },
  },
  control: {
    label: "Control",
    slots: {
      left: [{ type: "title" }],
      center: [],
      right: [{ type: "inbox" }, { type: "settings" }, { type: "profile" }],
    },
  },
  quiet: {
    label: "Quiet",
    slots: {
      left: [{ type: "title" }],
      center: [],
      right: [{ type: "action", label: "Rooms", intent: "OPEN_ROOMS" }, { type: "exit" }],
    },
  },
};

const EMPTY_SHOWCASE_STATS = Array.from({ length: 4 }, () => ({ label: "", value: "" }));

function slugify(name) {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .slice(0, 40);
}

function parseChatRooms(text) {
  const lines = String(text || "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const rooms = [];
  for (const line of lines) {
    const [nameRaw, topicRaw = "", privacyRaw = ""] = line.split("|").map((part) => String(part || "").trim());
    const name = nameRaw.slice(0, 40);
    if (!name) continue;
    rooms.push({
      name,
      topic: topicRaw.slice(0, 100),
      is_private: /^private$/i.test(privacyRaw),
    });
  }
  return rooms.length ? rooms : [{ name: "main", topic: "", is_private: false }];
}

export default function VerseCreatorFlow({ onClose }) {
  const navigate = useNavigate();
  const [stage, setStage] = useState(1);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");

  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugManual, setSlugManual] = useState(false);
  const [slugStatus, setSlugStatus] = useState(null);
  const [tagline, setTagline] = useState("");
  const [description, setDescription] = useState("");
  const [showcaseTitle, setShowcaseTitle] = useState("");
  const [showcaseDescription, setShowcaseDescription] = useState("");
  const [showcaseHeroImageUrl, setShowcaseHeroImageUrl] = useState("");
  const [showcaseBackgroundImageUrl, setShowcaseBackgroundImageUrl] = useState("");
  const [showcaseBrowseAnimationUrl, setShowcaseBrowseAnimationUrl] = useState("");
  const [showcaseStats, setShowcaseStats] = useState(() => EMPTY_SHOWCASE_STATS.map((row) => ({ ...row })));
  const slugCheckRef = useRef(null);

  const [heroMode, setHeroMode] = useState("palette");
  const [paletteKey, setPaletteKey] = useState("dusk");
  const [heroImageUrl, setHeroImageUrl] = useState("");
  const [accentColor, setAccentColor] = useState(PALETTE_ACCENT_DEFAULTS.dusk);
  const [tone, setTone] = useState("expressive");
  const [archetype, setArchetype] = useState("hybrid_club");
  const [styleProfile, setStyleProfile] = useState("social_dark");

  const [boards, setBoards] = useState(true);
  const [discoveryRail, setDiscoveryRail] = useState(true);
  const [feedFamily, setFeedFamily] = useState("text_image");
  const [feedCompositionMode, setFeedCompositionMode] = useState("text_first");
  const [feedSort, setFeedSort] = useState("trending");
  const [layoutPreset, setLayoutPreset] = useState("three_region");
  const [useDrawer, setUseDrawer] = useState(false);
  const [navbarPreset, setNavbarPreset] = useState("standard");
  const [defaultSurface, setDefaultSurface] = useState("feed");

  const [roomsEnabled, setRoomsEnabled] = useState(true);
  const [roomsText, setRoomsText] = useState("main | Main gathering room");
  const [privacy, setPrivacy] = useState("invite_only");

  // PHASE 11UX — Recipe + starter selection. Only surfaced for archetypes
  // that declare recipes in the diversity catalog (currently chat_community
  // → channel_hub). When a recipe is set, the manifest.recipe.starterStructure
  // replaces the manual chatRooms textarea entirely.
  const [recipe, setRecipe] = useState(null);
  const [recipeStarter, setRecipeStarter] = useState(null);

  useEffect(() => {
    if (!slugManual) setSlug(slugify(name));
  }, [name, slugManual]);

  useEffect(() => {
    if (slugCheckRef.current) clearTimeout(slugCheckRef.current);
    if (!slug || slug.length < 2) {
      setSlugStatus(null);
      return;
    }
    setSlugStatus("checking");
    slugCheckRef.current = setTimeout(async () => {
      try {
        await axios.get(`/verses/resolve/${slug}`);
        setSlugStatus("taken");
      } catch {
        setSlugStatus("available");
      }
    }, 400);
    return () => {
      if (slugCheckRef.current) clearTimeout(slugCheckRef.current);
    };
  }, [slug]);

  useEffect(() => {
    if (heroMode === "palette") {
      setAccentColor(PALETTE_ACCENT_DEFAULTS[paletteKey] || "#888888");
    }
  }, [paletteKey, heroMode]);

  useEffect(() => {
    if (defaultSurface === "messages" && !roomsEnabled) {
      setDefaultSurface("feed");
    }
    if (defaultSurface === "board" && !boards) {
      setDefaultSurface("feed");
    }
  }, [boards, defaultSurface, roomsEnabled]);

  const parsedChatRooms = useMemo(
    () => (roomsEnabled ? parseChatRooms(roomsText) : []),
    [roomsEnabled, roomsText]
  );

  const normalizedShowcaseStats = useMemo(() => (
    (showcaseStats || [])
      .map((row) => ({
        label: String(row?.label || "").trim().slice(0, 32),
        value: String(row?.value || "").trim().slice(0, 48),
      }))
      .filter((row) => row.label && row.value)
      .slice(0, 4)
  ), [showcaseStats]);

  const selectedArchetype = useMemo(
    () => getArchetypeOption(archetype),
    [archetype],
  );
  const selectedStyleProfile = useMemo(
    () => getStyleProfileOption(styleProfile),
    [styleProfile],
  );
  const defaultSurfaceAvailability = useMemo(() => ({
    feed: true,
    messages: roomsEnabled,
    board: boards,
    profile: true,
    settings: true,
  }), [boards, roomsEnabled]);
  const feedSortLabel = useMemo(
    () => FEED_SORT_OPTIONS.find((option) => option.key === feedSort)?.label || feedSort,
    [feedSort],
  );

  const applyArchetypePreset = useCallback((nextKey) => {
    const option = getArchetypeOption(nextKey);
    const preset = option?.preset || {};
    setArchetype(option.key);
    setStyleProfile(option.styleProfile || "social_dark");
    setTone(preset.tone || "expressive");
    setFeedFamily(preset.feedFamily || "text_image");
    setFeedCompositionMode(preset.feedCompositionMode ?? null);
    setLayoutPreset(preset.layoutPreset || "three_region");
    setUseDrawer(preset.useDrawer === true);
    setNavbarPreset(preset.navbarPreset || "standard");
    setBoards(preset.boards !== false);
    setDiscoveryRail(preset.discoveryRail === true);
    setRoomsEnabled(preset.roomsEnabled === true);
    setDefaultSurface(preset.defaultSurface || "feed");
    setFeedSort(preset.feedSort || "trending");

    const archetypeRecipes = RECIPE_OPTIONS[option.key] || null;
    if (archetypeRecipes && archetypeRecipes.length > 0) {
      const defaultRecipe = archetypeRecipes[0];
      setRecipe(defaultRecipe.key);
      setRecipeStarter(defaultRecipe.starters?.[0]?.key || null);
    } else {
      setRecipe(null);
      setRecipeStarter(null);
    }
  }, []);

  const builderConfig = useMemo(() => ({
    name: name.trim(),
    slug,
    tagline: tagline.trim(),
    description: description.trim(),
    archetype,
    styleProfile,
    showcase: {
      title: showcaseTitle.trim() || name.trim(),
      description: showcaseDescription.trim() || description.trim(),
      heroImageUrl: showcaseHeroImageUrl.trim() || (heroMode === "image" ? heroImageUrl.trim() : ""),
      backgroundImageUrl:
        showcaseBackgroundImageUrl.trim()
        || showcaseHeroImageUrl.trim()
        || (heroMode === "image" ? heroImageUrl.trim() : ""),
      browseAnimationUrl: showcaseBrowseAnimationUrl.trim(),
      stats: normalizedShowcaseStats,
    },
    tone,
    privacy,
    hero: { type: heroMode, value: heroMode === "palette" ? paletteKey : heroImageUrl },
    accent_color: accentColor || null,
    feedSort,
    features: {
      boards,
      chat_room: roomsEnabled,
      discovery_rail: discoveryRail,
    },
    feedFamily,
    feedCompositionMode: feedFamily === "text_image" ? feedCompositionMode : null,
    layoutPreset,
    useDrawer,
    navbarPreset,
    defaultSurface,
    navbar: {
      slots: NAVBAR_PRESETS[navbarPreset]?.slots || NAVBAR_PRESETS.standard.slots,
    },
    // PHASE 11UX — When a recipe + starter are chosen, the compiler emits
    // manifest.recipe.starterStructure (chatrooms + channels + restrictions)
    // and the verse-create handler seeds verse_chat_channels accordingly.
    // Manual chatRooms is suppressed in that path so the manifest is the
    // single source of truth.
    ...(recipe ? { recipe } : {}),
    ...(recipe && recipeStarter ? { recipeStarter } : {}),
    chatRooms: recipe ? [] : parsedChatRooms,
  }), [
    accentColor,
    archetype,
    boards,
    defaultSurface,
    description,
    discoveryRail,
    feedCompositionMode,
    feedFamily,
    feedSort,
    heroImageUrl,
    heroMode,
    layoutPreset,
    name,
    navbarPreset,
    normalizedShowcaseStats,
    paletteKey,
    parsedChatRooms,
    privacy,
    recipe,
    recipeStarter,
    roomsEnabled,
    showcaseBackgroundImageUrl,
    showcaseBrowseAnimationUrl,
    showcaseDescription,
    showcaseHeroImageUrl,
    showcaseTitle,
    slug,
    styleProfile,
    tagline,
    tone,
    useDrawer,
  ]);

  const create = useCallback(async () => {
    setCreating(true);
    setError("");
    try {
      // Phase 9 expands builder diversity through archetypes/style/runtime
      // presets, while the backend compiler entry remains `aesthetic_club`.
      const res = await axios.post("/verses/create", {
        template_key: "aesthetic_club",
        builder_config: builderConfig,
      });
      const verseSlug = res.data?.verse?.slug;
      onClose?.();
      if (verseSlug) {
        navigate(`/verse/${verseSlug}/${builderConfig.defaultSurface || "feed"}`, { state: { freshCreation: true } });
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

  const canAdvance = useMemo(() => {
    if (stage === 1) {
      return name.trim().length >= 2 && slug.length >= 2 && slugStatus !== "taken";
    }
    return true;
  }, [name, slug, slugStatus, stage]);

  const heroPreviewStyle = heroMode === "image" && heroImageUrl
    ? { backgroundImage: `url(${heroImageUrl})`, backgroundSize: "cover", backgroundPosition: "center" }
    : { background: PALETTES[paletteKey]?.gradient || PALETTES.dusk.gradient };

  const showcasePreviewTitle = showcaseTitle.trim() || name.trim() || "Your Verse";
  const showcasePreviewDescription = showcaseDescription.trim()
    || description.trim()
    || "Set the carousel copy here so My Verses uses your own title, description, and right-rail story.";
  const showcasePreviewHeroImage = showcaseHeroImageUrl.trim() || (heroMode === "image" ? heroImageUrl.trim() : "");
  const showcasePreviewBackgroundImage = showcaseBackgroundImageUrl.trim() || showcasePreviewHeroImage;
  const showcasePreviewShellStyle = showcasePreviewBackgroundImage
    ? { backgroundImage: `linear-gradient(180deg, rgba(0,0,0,0.54), rgba(0,0,0,0.82)), url(${showcasePreviewBackgroundImage})`, backgroundSize: "cover", backgroundPosition: "center" }
    : { background: PALETTES[paletteKey]?.gradient || PALETTES.dusk.gradient };
  const showcasePreviewHeroStyle = showcasePreviewHeroImage
    ? { backgroundImage: `linear-gradient(180deg, rgba(8,10,16,0.12), rgba(8,10,16,0.74)), url(${showcasePreviewHeroImage})`, backgroundSize: "cover", backgroundPosition: "center" }
    : heroPreviewStyle;
  const showcasePreviewStats = normalizedShowcaseStats.length > 0
    ? normalizedShowcaseStats
    : [
        { label: "Stats", value: "Add 1-4 showcase metrics" },
        { label: "Background", value: showcasePreviewBackgroundImage ? "Configured" : "Optional" },
      ];

  const reviewSummary = [
    selectedArchetype.label,
    selectedStyleProfile.label,
    `${feedFamily.replaceAll("_", " ")} feed`,
    `${DEFAULT_SURFACE_OPTIONS.find((option) => option.key === defaultSurface)?.label || "Feed"} home`,
  ].join(" · ");

  const previewSlots = NAVBAR_PRESETS[navbarPreset]?.slots || NAVBAR_PRESETS.standard.slots;
  const previewSurfaceBlueprint = useMemo(() => {
    if (defaultSurface === "messages") {
      return [
        { title: "Room stack", desc: "Community entry stays anchored in live rooms.", kind: "command" },
        { title: "Active conversation", desc: "Center lane privileges chat over browsing.", kind: "command" },
      ];
    }
    if (defaultSurface === "board") {
      return [
        { title: "Collections board", desc: "Pins, saves, and references lead the verse.", kind: "board" },
        { title: "Recent drops", desc: "The feed becomes supporting context.", kind: "board" },
      ];
    }
    if (selectedArchetype.key === "gallery_showcase") {
      return [
        { title: "Showcase wall", desc: "Larger media tiles with more room around each piece.", kind: "image" },
        { title: "Gallery detail", desc: "The shell stays sparse and visual.", kind: "image" },
      ];
    }
    if (selectedArchetype.key === "editorial_journal") {
      return [
        { title: "Lead essay", desc: "Reader-first publishing stays above social velocity.", kind: "reader" },
        { title: "Notebook stack", desc: "Pieces land in an editorial rhythm.", kind: "reader" },
      ];
    }
    if (feedFamily === "text_only") {
      return [
        { title: "Reader note", desc: "Longform, essay, or field memo.", kind: "reader" },
        { title: "Archive piece", desc: "Dense text stays at the center.", kind: "reader" },
      ];
    }
    if (feedFamily === "text_image") {
      return [
        { title: feedCompositionMode === "image_first" ? "Image-first dispatch" : "Text-first dispatch", desc: "Mixed visual + text story block.", kind: "split" },
        { title: "Companion note", desc: "Secondary card keeps the essay rhythm alive.", kind: "split" },
      ];
    }
    if (feedFamily === "video_long") {
      return [
        { title: "Watch page", desc: "Longform video programming.", kind: "watch" },
        { title: "Queue", desc: "Contextual next watches.", kind: "watch" },
      ];
    }
    if (feedFamily === "video_short") {
      return [
        { title: "Rail feed", desc: "Short clips stack in sequence.", kind: "rail" },
        { title: "Clip detail", desc: "Fast looping discovery.", kind: "rail" },
      ];
    }
    return [
      { title: "Hero post", desc: "Visual-first masonry surface.", kind: "image" },
      { title: "Gallery card", desc: "Image-led discovery stays dominant.", kind: "image" },
    ];
  }, [defaultSurface, feedCompositionMode, feedFamily, selectedArchetype.key]);

  const previewHeroLabel = heroMode === "image" && heroImageUrl ? "Hero image live" : `${PALETTES[paletteKey]?.label || "Palette"} shell`;
  const previewHomeSurfaceLabel = DEFAULT_SURFACE_OPTIONS.find((option) => option.key === defaultSurface)?.label || "Feed";

  const updateShowcaseStat = useCallback((index, field, value) => {
    setShowcaseStats((prev) => prev.map((row, rowIndex) => (
      rowIndex === index
        ? { ...row, [field]: String(value || "") }
        : row
    )));
  }, []);

  return (
    <div className="vc-root">
      <div className="vc-backdrop" onClick={onClose} />

      <div className="vc-panel">
        <div className="vc-header">
          <span className="vc-headerStage">Stage {stage} of 5</span>
          <button className="vc-closeBtn" onClick={onClose} aria-label="Close">×</button>
        </div>

        <div className="vc-body">
          <div className="vc-main">
            {stage === 1 ? (
              <div className="vc-stage">
                <h2 className="vc-stageTitle">What is this place?</h2>

                <div className="vc-field">
                  <label className="vc-label">Verse name</label>
                  <input
                    className="vc-input vc-input--large"
                    value={name}
                    onChange={(event) => setName(event.target.value.slice(0, 40))}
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
                    onChange={(event) => {
                      setSlugManual(true);
                      setSlug(event.target.value.replace(/[^a-z0-9-]/g, "").slice(0, 40));
                    }}
                    placeholder="your-slug"
                  />
                  {slugStatus === "checking" ? <span className="vc-slugHint">Checking…</span> : null}
                  {slugStatus === "available" ? <span className="vc-slugHint vc-slugHint--ok">Available</span> : null}
                  {slugStatus === "taken" ? <span className="vc-slugHint vc-slugHint--err">Already taken</span> : null}
                </div>

                <div className="vc-field">
                  <label className="vc-label">Tagline <span className="vc-optional">optional</span></label>
                  <input
                    className="vc-input"
                    value={tagline}
                    onChange={(event) => setTagline(event.target.value.slice(0, 100))}
                    placeholder="One line that tells people what this domain is."
                  />
                </div>

                <div className="vc-field">
                  <label className="vc-label">Description <span className="vc-optional">optional</span></label>
                  <textarea
                    className="vc-textarea"
                    value={description}
                    onChange={(event) => setDescription(event.target.value.slice(0, 300))}
                    placeholder="What kind of world are people stepping into?"
                    rows={4}
                  />
                  <span className="vc-charCount">{description.length}/300</span>
                </div>
              </div>
            ) : null}

            {stage === 2 ? (
              <div className="vc-stage">
                <h2 className="vc-stageTitle">What does it feel like?</h2>

                <div className="vc-field">
                  <label className="vc-label">Archetype</label>
                  <div className="vc-toneGrid">
                    {VERSE_ARCHETYPE_OPTIONS.map((option) => (
                      <button
                        key={option.key}
                        className={`vc-toneCard ${archetype === option.key ? "is-active" : ""}`}
                        onClick={() => applyArchetypePreset(option.key)}
                      >
                        <span className="vc-toneCardLabel">{option.label}</span>
                        <span className="vc-toneCardDesc">
                          <span className="vc-toneCardDescLine">{option.purpose}</span>
                          <span className="vc-toneCardDescLine">{option.bestUse}</span>
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="vc-field">
                  <label className="vc-label">Style profile</label>
                  <div className="vc-feedGrid">
                    {STYLE_PROFILE_OPTIONS.map((option) => (
                      <button
                        key={option.key}
                        className={`vc-feedCard ${styleProfile === option.key ? "is-active" : ""}`}
                        onClick={() => setStyleProfile(option.key)}
                      >
                        <span className="vc-feedCardLabel">{option.label}</span>
                        <span className="vc-feedCardDesc">{option.description}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="vc-field">
                  <label className="vc-label">Hero visual</label>
                  <div className="vc-toggleRow">
                    <button className={`vc-toggleBtn ${heroMode === "palette" ? "is-active" : ""}`} onClick={() => setHeroMode("palette")}>Palette</button>
                    <button className={`vc-toggleBtn ${heroMode === "image" ? "is-active" : ""}`} onClick={() => setHeroMode("image")}>Image</button>
                  </div>

                  {heroMode === "palette" ? (
                    <div className="vc-paletteGrid">
                      {Object.entries(PALETTES).map(([key, palette]) => (
                        <button
                          key={key}
                          className={`vc-paletteSwatch ${paletteKey === key ? "is-active" : ""}`}
                          style={{ background: palette.gradient }}
                          onClick={() => setPaletteKey(key)}
                          title={palette.label}
                        >
                          <span className="vc-paletteLabel">{palette.label}</span>
                        </button>
                      ))}
                    </div>
                  ) : (
                    <input
                      className="vc-input"
                      value={heroImageUrl}
                      onChange={(event) => setHeroImageUrl(event.target.value)}
                      placeholder="Paste image URL"
                    />
                  )}
                </div>

                <div className="vc-field">
                  <label className="vc-label">Accent color</label>
                  <div className="vc-colorRow">
                    <input type="color" className="vc-colorPicker" value={accentColor} onChange={(event) => setAccentColor(event.target.value)} />
                    <span className="vc-colorValue">{accentColor}</span>
                  </div>
                </div>

                <div className="vc-field">
                  <label className="vc-label">Tone</label>
                  <div className="vc-toneGrid">
                    {TONES.map((item) => (
                      <button key={item.key} className={`vc-toneCard ${tone === item.key ? "is-active" : ""}`} onClick={() => setTone(item.key)}>
                        <span className="vc-toneCardLabel">{item.label}</span>
                        <span className="vc-toneCardDesc">
                          {item.descLines.map((line, index) => (
                            <span key={`${item.key}-${index}`} className="vc-toneCardDescLine">{line}</span>
                          ))}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="vc-choiceSection vc-showcaseSection">
                  <div className="vc-showcaseSectionHead">
                    <span className="vc-label">My Verse carousel setup</span>
                    <p>These fields control the title above the hero, the hero image, the full-screen background, the library/search animation, the right-side description, and the stats shown in My Verses.</p>
                  </div>

                  <div className="vc-field">
                    <label className="vc-label">Carousel title <span className="vc-optional">defaults to verse name</span></label>
                    <input
                      className="vc-input"
                      value={showcaseTitle}
                      onChange={(event) => setShowcaseTitle(event.target.value.slice(0, 80))}
                      placeholder="Title shown above the hero image"
                    />
                  </div>

                  <div className="vc-field">
                    <label className="vc-label">Carousel description <span className="vc-optional">defaults to description</span></label>
                    <textarea
                      className="vc-textarea"
                      value={showcaseDescription}
                      onChange={(event) => setShowcaseDescription(event.target.value.slice(0, 360))}
                      placeholder="Copy shown in the right-side description panel"
                      rows={4}
                    />
                    <span className="vc-charCount">{showcaseDescription.length}/360</span>
                  </div>

                  <div className="vc-field">
                    <label className="vc-label">Carousel hero image URL <span className="vc-optional">defaults to the verse hero image if present</span></label>
                    <input
                      className="vc-input"
                      value={showcaseHeroImageUrl}
                      onChange={(event) => setShowcaseHeroImageUrl(event.target.value)}
                      placeholder="Image shown inside the hero rectangle"
                    />
                  </div>

                  <div className="vc-field">
                    <label className="vc-label">Carousel background image URL <span className="vc-optional">defaults to the carousel hero image</span></label>
                    <input
                      className="vc-input"
                      value={showcaseBackgroundImageUrl}
                      onChange={(event) => setShowcaseBackgroundImageUrl(event.target.value)}
                      placeholder="Image shown behind the entire My Verses screen"
                    />
                  </div>

                  <div className="vc-field">
                    <label className="vc-label">Verse library animation URL <span className="vc-optional">used in search + library cards, falls back to the hero image</span></label>
                    <input
                      className="vc-input"
                      value={showcaseBrowseAnimationUrl}
                      onChange={(event) => setShowcaseBrowseAnimationUrl(event.target.value)}
                      placeholder="Paste a GIF or animated image URL for library/search previews"
                    />
                  </div>

                  <div className="vc-field">
                    <label className="vc-label">Carousel stats <span className="vc-optional">up to 4 rows</span></label>
                    <div className="vc-showcaseStatsGrid">
                      {showcaseStats.map((row, index) => (
                        <div key={`showcase-stat-${index}`} className="vc-showcaseStatRow">
                          <input
                            className="vc-input"
                            value={row.label}
                            onChange={(event) => updateShowcaseStat(index, "label", event.target.value.slice(0, 32))}
                            placeholder={`Label ${index + 1}`}
                          />
                          <input
                            className="vc-input"
                            value={row.value}
                            onChange={(event) => updateShowcaseStat(index, "value", event.target.value.slice(0, 48))}
                            placeholder="Value"
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            ) : null}

            {stage === 3 ? (
              <div className="vc-stage">
                <h2 className="vc-stageTitle">What structure does the domain need?</h2>

                <div className="vc-choiceSection">
                  <span className="vc-label">Layout preset</span>
                  <div className="vc-pillRow">
                    <button className={`vc-pill ${layoutPreset === "three_region" ? "is-active" : ""}`} onClick={() => setLayoutPreset("three_region")}>Three region</button>
                    <button className={`vc-pill ${layoutPreset === "one_region" ? "is-active" : ""}`} onClick={() => setLayoutPreset("one_region")}>One region</button>
                  </div>
                </div>

                <div className="vc-choiceSection">
                  <span className="vc-label">Default home surface</span>
                  <div className="vc-pillRow">
                    {DEFAULT_SURFACE_OPTIONS.map((option) => (
                      <button
                        key={option.key}
                        type="button"
                        className={`vc-pill ${defaultSurface === option.key ? "is-active" : ""} ${defaultSurfaceAvailability[option.key] ? "" : "is-disabled"}`.trim()}
                        onClick={() => setDefaultSurface(option.key)}
                        disabled={!defaultSurfaceAvailability[option.key]}
                        title={
                          option.key === "messages" && !defaultSurfaceAvailability.messages
                            ? "Enable rooms to make Messages the home surface."
                            : option.key === "board" && !defaultSurfaceAvailability.board
                            ? "Enable boards to make Board the home surface."
                            : undefined
                        }
                      >
                        {option.label}
                      </button>
                    ))}
                  </div>
                  <p className="vc-choiceNote">
                    Messages requires rooms. Board requires boards. Feed, profile, and settings are always available.
                  </p>
                </div>

                <label className="vc-toggleField">
                  <div className="vc-toggleFieldText">
                    <span className="vc-toggleFieldQ">Use a drawer for control links?</span>
                    <span className="vc-toggleFieldSub">Keeps utility actions tucked behind a sharper owner-facing shell.</span>
                  </div>
                  <button className={`vc-switch ${useDrawer ? "is-on" : ""}`} onClick={() => setUseDrawer((value) => !value)}>
                    <span className="vc-switchThumb" />
                  </button>
                </label>

                <div className="vc-field">
                  <label className="vc-label">Feed family</label>
                  <div className="vc-feedGrid">
                    {FEED_FAMILIES.map((family) => (
                      <button key={family.key} className={`vc-feedCard ${feedFamily === family.key ? "is-active" : ""}`} onClick={() => setFeedFamily(family.key)}>
                        <span className="vc-feedCardLabel">{family.label}</span>
                        <span className="vc-feedCardDesc">{family.desc}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {feedFamily === "text_image" ? (
                  <div className="vc-choiceSection">
                    <span className="vc-label">Composition</span>
                    <div className="vc-pillRow">
                      <button className={`vc-pill ${feedCompositionMode === "text_first" ? "is-active" : ""}`} onClick={() => setFeedCompositionMode("text_first")}>Text first</button>
                      <button className={`vc-pill ${feedCompositionMode === "image_first" ? "is-active" : ""}`} onClick={() => setFeedCompositionMode("image_first")}>Image first</button>
                    </div>
                  </div>
                ) : null}

                <div className="vc-field">
                  <label className="vc-label">Feed posture</label>
                  <div className="vc-feedGrid">
                    {FEED_SORT_OPTIONS.map((option) => (
                      <button
                        key={option.key}
                        className={`vc-feedCard ${feedSort === option.key ? "is-active" : ""}`}
                        onClick={() => setFeedSort(option.key)}
                      >
                        <span className="vc-feedCardLabel">{option.label}</span>
                        <span className="vc-feedCardDesc">{option.desc}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="vc-productTruthGrid">
                  <div className="vc-productTruthCard">
                    <span className="vc-label">Behavior outcome</span>
                    <p>{feedSortLabel}; {feedFamily.replaceAll("_", " ")} emphasis; {previewHomeSurfaceLabel} opens first.</p>
                  </div>
                  <div className="vc-productTruthCard">
                    <span className="vc-label">Owner controls later</span>
                    <p>Identity, default surface, capabilities, feed sort, content emphasis, error recovery, owner guidance, and integrity posture remain editable through the control room when the backend marks them owner-safe.</p>
                  </div>
                </div>

                <div className="vc-choiceSection">
                  <span className="vc-label">Navbar posture</span>
                  <div className="vc-pillRow">
                    {Object.entries(NAVBAR_PRESETS).map(([key, preset]) => (
                      <button key={key} className={`vc-pill ${navbarPreset === key ? "is-active" : ""}`} onClick={() => setNavbarPreset(key)}>
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : null}

            {stage === 4 ? (
              <div className="vc-stage">
                <h2 className="vc-stageTitle">Who can enter, and where do people gather?</h2>

                <div className="vc-privacyGrid">
                  {PRIVACY_OPTIONS.map((option) => (
                    <button key={option.key} className={`vc-privacyCard ${privacy === option.key ? "is-active" : ""}`} onClick={() => setPrivacy(option.key)}>
                      <span className="vc-privacyLabel">{option.label}</span>
                      <span className="vc-privacyDesc">{option.desc}</span>
                    </button>
                  ))}
                </div>

                <label className="vc-toggleField">
                  <div className="vc-toggleFieldText">
                    <span className="vc-toggleFieldQ">Will this domain collect boards?</span>
                    <span className="vc-toggleFieldSub">Boards keep curation, saves, and archives inside the place.</span>
                  </div>
                  <button className={`vc-switch ${boards ? "is-on" : ""}`} onClick={() => setBoards((value) => !value)}>
                    <span className="vc-switchThumb" />
                  </button>
                </label>

                <label className="vc-toggleField">
                  <div className="vc-toggleFieldText">
                    <span className="vc-toggleFieldQ">Keep a discovery rail alive?</span>
                    <span className="vc-toggleFieldSub">Useful for aesthetic and interest-led verses.</span>
                  </div>
                  <button className={`vc-switch ${discoveryRail ? "is-on" : ""}`} onClick={() => setDiscoveryRail((value) => !value)}>
                    <span className="vc-switchThumb" />
                  </button>
                </label>

                {(RECIPE_OPTIONS[archetype] || []).length > 0 ? (
                  <div className="vc-choiceSection">
                    <span className="vc-label">Room recipe</span>
                    <p className="vc-choiceNote">
                      Recipes pre-build a coherent room + channel layout for this archetype. Pick one to skip the manual room list.
                    </p>
                    <div className="vc-feedGrid">
                      <button
                        type="button"
                        className={`vc-feedCard ${recipe === null ? "is-active" : ""}`}
                        onClick={() => { setRecipe(null); setRecipeStarter(null); }}
                      >
                        <span className="vc-feedCardLabel">Manual rooms</span>
                        <span className="vc-feedCardDesc">List the rooms yourself. No channels under each room.</span>
                      </button>
                      {(RECIPE_OPTIONS[archetype] || []).map((rec) => (
                        <button
                          key={rec.key}
                          type="button"
                          className={`vc-feedCard ${recipe === rec.key ? "is-active" : ""}`}
                          onClick={() => {
                            setRecipe(rec.key);
                            setRecipeStarter(rec.starters?.[0]?.key || null);
                            setRoomsEnabled(true);
                          }}
                        >
                          <span className="vc-feedCardLabel">{rec.label}</span>
                          <span className="vc-feedCardDesc">{rec.tagline}</span>
                        </button>
                      ))}
                    </div>

                    {recipe ? (
                      <div className="vc-field">
                        <label className="vc-label">Starter structure</label>
                        <div className="vc-feedGrid">
                          {((RECIPE_OPTIONS[archetype] || []).find((r) => r.key === recipe)?.starters || []).map((starter) => (
                            <button
                              key={starter.key}
                              type="button"
                              className={`vc-feedCard ${recipeStarter === starter.key ? "is-active" : ""}`}
                              onClick={() => setRecipeStarter(starter.key)}
                            >
                              <span className="vc-feedCardLabel">{starter.label}</span>
                              <span className="vc-feedCardDesc">{starter.desc}</span>
                              <span className="vc-feedCardDesc" style={{ opacity: 0.7, marginTop: 6 }}>
                                Rooms: {(starter.rooms || []).join(" · ")}
                              </span>
                              <span className="vc-feedCardDesc" style={{ opacity: 0.7 }}>
                                {starter.channelHints}
                              </span>
                            </button>
                          ))}
                        </div>
                      </div>
                    ) : null}
                  </div>
                ) : null}

                {!recipe ? (
                  <>
                    <label className="vc-toggleField">
                      <div className="vc-toggleFieldText">
                        <span className="vc-toggleFieldQ">Seed chat rooms now?</span>
                        <span className="vc-toggleFieldSub">One room per line: <code>name | topic | private</code>. Use <code>private</code> only for private rooms.</span>
                      </div>
                      <button className={`vc-switch ${roomsEnabled ? "is-on" : ""}`} onClick={() => setRoomsEnabled((value) => !value)}>
                        <span className="vc-switchThumb" />
                      </button>
                    </label>

                    {roomsEnabled ? (
                      <div className="vc-field">
                        <label className="vc-label">Chat rooms</label>
                        <textarea
                          className="vc-textarea"
                          value={roomsText}
                          onChange={(event) => setRoomsText(event.target.value)}
                          rows={5}
                          placeholder={"main | Main gathering room\nradio | Slow room for soundtrack drops\nbackroom | Owners only | private"}
                        />
                      </div>
                    ) : null}
                  </>
                ) : null}

                <div className="vc-productTruthGrid">
                  <div className="vc-productTruthCard">
                    <span className="vc-label">Required support</span>
                    <p>Platform safety, policy enforcement, and content delivery attach automatically and cannot be removed by the owner.</p>
                  </div>
                  <div className="vc-productTruthCard">
                    <span className="vc-label">Requestable support</span>
                    <p>Moderation assist can be toggled. Search and recommendation are request surfaces. Scale, federation, ads, and identity verification remain future or platform-managed.</p>
                  </div>
                </div>
              </div>
            ) : null}

            {stage === 5 ? (
              <div className="vc-stage vc-confirm">
                <h2 className="vc-stageTitle">Review your domain</h2>

                <div className="vc-confirmCard">
                  <div className="vc-confirmRow"><span className="vc-confirmKey">Name</span><span className="vc-confirmVal">{name}</span></div>
                  <div className="vc-confirmRow"><span className="vc-confirmKey">Slug</span><span className="vc-confirmVal">rora.app/verse/{slug}</span></div>
                  {tagline ? <div className="vc-confirmRow"><span className="vc-confirmKey">Tagline</span><span className="vc-confirmVal">{tagline}</span></div> : null}
                  <div className="vc-confirmRow"><span className="vc-confirmKey">Archetype</span><span className="vc-confirmVal">{selectedArchetype.label}</span></div>
                  <div className="vc-confirmRow"><span className="vc-confirmKey">Style</span><span className="vc-confirmVal">{selectedStyleProfile.label}</span></div>
                  <div className="vc-confirmRow"><span className="vc-confirmKey">Tone</span><span className="vc-confirmVal">{tone}</span></div>
                  <div className="vc-confirmRow"><span className="vc-confirmKey">Structure</span><span className="vc-confirmVal">{reviewSummary}</span></div>
                  <div className="vc-confirmRow"><span className="vc-confirmKey">Default surface</span><span className="vc-confirmVal">{previewHomeSurfaceLabel}</span></div>
                  <div className="vc-confirmRow"><span className="vc-confirmKey">Feed posture</span><span className="vc-confirmVal">{feedSortLabel}</span></div>
                  <div className="vc-confirmRow"><span className="vc-confirmKey">Privacy</span><span className="vc-confirmVal">{privacy.replace("_", " ")}</span></div>
                  {recipe ? (
                    <div className="vc-confirmRow">
                      <span className="vc-confirmKey">Recipe</span>
                      <span className="vc-confirmVal">
                        {(RECIPE_OPTIONS[archetype] || []).find((r) => r.key === recipe)?.label || recipe}
                        {recipeStarter ? ` · ${(((RECIPE_OPTIONS[archetype] || []).find((r) => r.key === recipe)?.starters || []).find((s) => s.key === recipeStarter)?.label) || recipeStarter}` : ""}
                      </span>
                    </div>
                  ) : null}
                </div>

                <div className="vc-productTruthGrid">
                  <div className="vc-productTruthCard">
                    <span className="vc-label">Generated world</span>
                    <p>{selectedArchetype.label} with {selectedStyleProfile.label} styling, {layoutPreset.replace("_", " ")} structure, {previewHomeSurfaceLabel} as home, and {boards ? "boards enabled" : "boards disabled"}.</p>
                  </div>
                  <div className="vc-productTruthCard">
                    <span className="vc-label">Support posture</span>
                    <p>Required Rora protections attach at launch. Owner-requested and future services stay visible but do not become active unless the platform contract says they are active.</p>
                  </div>
                </div>

                {error ? <div className="vc-error">{error}</div> : null}

                <button className="vc-createBtn" onClick={create} disabled={creating} style={accentColor ? { background: accentColor } : undefined}>
                  {creating ? "Creating…" : "Create my Verse"}
                </button>
              </div>
            ) : null}
          </div>

          <div className="vc-preview" style={showcasePreviewShellStyle}>
            <div className="vc-previewBackdrop" />
            <div className="vc-previewInner">
              <div className="vc-previewShowcase">
                <div className="vc-previewShowcaseHead">
                  <div className="vc-previewEyebrow">My Verse carousel</div>
                  <h3 className="vc-previewShowcaseTitle">{showcasePreviewTitle}</h3>
                </div>

                <div className="vc-previewShowcaseHero" style={showcasePreviewHeroStyle} />

                <div className="vc-previewShowcaseRail">
                  <div className="vc-previewShowcaseCard">
                    <h4>{showcasePreviewTitle}</h4>
                    <p>{showcasePreviewDescription}</p>
                  </div>

                  <div className="vc-previewShowcaseCard vc-previewShowcaseCard--stats">
                    {showcasePreviewStats.map((row, index) => (
                      <div key={`preview-stat-${index}`} className="vc-previewShowcaseStat">
                        <span>{row.label}</span>
                        <strong>{row.value}</strong>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="vc-previewHero" style={heroPreviewStyle}>
                <div className="vc-previewOverlay" />
                <div className="vc-previewContent">
                  <div className="vc-previewEyebrow">{previewHeroLabel}</div>
                  <h3 className="vc-previewName" style={accentColor ? { color: accentColor } : undefined}>{name || "Your Verse"}</h3>
                  {tagline ? <p className="vc-previewTagline">{tagline}</p> : null}
                  <p className="vc-previewTone">{tone}</p>
                  <div className="vc-previewMeta">
                    <span>{selectedArchetype.label}</span>
                    <span>{selectedStyleProfile.label}</span>
                    <span>{feedFamily.replace("_", " ")}</span>
                    <span>{layoutPreset === "three_region" ? "three region" : "one region"}</span>
                    <span>{previewHomeSurfaceLabel} home</span>
                  </div>
                </div>
              </div>

              <div className={`vc-previewBuild vc-previewBuild--${styleProfile} vc-previewBuild--${archetype}`}>
                <div className="vc-previewNavShell">
                  <div className="vc-previewNavRow">
                    <div className="vc-previewSlotGroup">
                      {previewSlots.left.map((item, index) => <span key={`left-${item.type}-${index}`} className="vc-previewSlot">{item.label || item.type}</span>)}
                    </div>
                    <div className="vc-previewSlotGroup is-center">
                      {previewSlots.center.length > 0 ? previewSlots.center.map((item, index) => (
                        <span key={`center-${item.type}-${index}`} className={`vc-previewSlot${item.type === "search" ? " is-search" : ""}`}>{item.label || item.type}</span>
                      )) : <span className="vc-previewSlot is-muted">No center slot</span>}
                    </div>
                    <div className="vc-previewSlotGroup is-right">
                      {previewSlots.right.map((item, index) => <span key={`right-${item.type}-${index}`} className="vc-previewSlot">{item.label || item.type}</span>)}
                    </div>
                  </div>
                </div>

                <div className={`vc-previewLayout vc-previewLayout--${layoutPreset}`}>
                  {layoutPreset === "three_region" ? (
                    <div className="vc-previewSideRail">
                      <div className="vc-previewRailLabel">Left rail</div>
                      <span className={`vc-previewRailChip${selectedArchetype.key === "chat_community" || boards ? " is-live" : ""}`}>
                        {selectedArchetype.key === "chat_community" ? "Rooms" : "Boards"}
                      </span>
                      <span className={`vc-previewRailChip${discoveryRail ? " is-live" : ""}`}>
                        {selectedArchetype.key === "editorial_journal" ? "Notebook" : "Discovery"}
                      </span>
                      {useDrawer ? <span className="vc-previewRailChip is-live">Drawer</span> : null}
                    </div>
                  ) : null}

                  <div className="vc-previewFeedShell">
                    {previewSurfaceBlueprint.map((card) => (
                      <div key={card.title} className={`vc-previewFeedCard is-${card.kind}`}>
                        <strong>{card.title}</strong>
                        <span>{card.desc}</span>
                      </div>
                    ))}
                  </div>

                  {layoutPreset === "three_region" ? (
                    <div className="vc-previewSideRail is-right">
                      <div className="vc-previewRailLabel">Rooms</div>
                      {parsedChatRooms.slice(0, 4).map((room) => (
                        <span key={room.name} className={`vc-previewRailChip${room.is_private ? " is-private" : " is-live"}`}>
                          {room.name}
                        </span>
                      ))}
                    </div>
                  ) : null}
                </div>

                <div className="vc-previewStatus">
                  <span>Privacy: {privacy.replace("_", " ")}</span>
                  <span>{navbarPreset} navbar</span>
                  <span>{feedSort === "latest" ? "Latest-first" : "Trending-first"}</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="vc-footer">
          {stage > 1 ? <button className="vc-navBtn" onClick={() => setStage((value) => value - 1)}>Back</button> : <span />}
          {stage < 4 ? <button className="vc-navBtn vc-navBtn--next" onClick={() => setStage((value) => value + 1)} disabled={!canAdvance}>Next</button> : null}
          {stage === 4 ? <button className="vc-navBtn vc-navBtn--next" onClick={() => setStage(5)}>Review</button> : null}
        </div>
      </div>
    </div>
  );
}
