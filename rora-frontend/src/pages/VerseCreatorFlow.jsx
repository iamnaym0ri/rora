// SELF-VERSE REBUILD — Phase 1 Boundary Banner
// Owner: self-verse-only
// Policy: Self-verse creator flow. Single template hard-coded today (`aesthetic_club`). Predefined verses are not created via this surface.
// Phase 9 (builder expansion) layered archetype/style/runtime selection on
// top of the current self-verse compiler family. The request contract still
// targets the single `aesthetic_club` compiler entry while runtime diversity
// comes from builder-config presets.
// See: docs/self-verse-rebuild/phase-1/PHASE_1_OWNERSHIP_MAP.md

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import axios from "../axios.jsx";
import useBodyScrollLock from "../main/mobile/useBodyScrollLock.js";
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

const STEP_BY_STAGE = {
  1: "identity",
  2: "archetype",
  3: "variant",
  4: "design",
  5: "review",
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

function swatchStyleFromVisual(visual, fallback = "#3DD1B3") {
  const swatch = visual?.swatch || {};
  const primary = swatch.primary || visual?.accent || fallback;
  const surface = swatch.surface || "#09090b";
  const rail = swatch.rail || surface;
  return { background: `linear-gradient(135deg, ${primary} 0%, ${surface} 54%, ${rail} 100%)` };
}

function tokenShellStyle(tokens, fallbackStyle) {
  if (!tokens) return fallbackStyle;
  const bgBase = tokens.bgBase || "#09090b";
  const bgRail = tokens.bgRail || bgBase;
  const accent = tokens.accent || "#3DD1B3";
  return {
    background:
      `linear-gradient(180deg, rgba(0,0,0,0.26), rgba(0,0,0,0.74)), ` +
      `linear-gradient(135deg, ${bgBase} 0%, ${bgRail} 62%, ${accent} 140%)`,
  };
}

function optionTitle(option) {
  return option?.menu?.title || option?.userFacingName || option?.label || option?.key || "";
}

function optionSubtitle(option) {
  return option?.menu?.subtitle || option?.shortDescription || option?.purpose || "";
}

function optionDescription(option) {
  return option?.menu?.recommendedFor || option?.longDescription || option?.bestUse || option?.bestFor || "";
}

function formatKeyLabel(key) {
  return String(key || "")
    .replace(/_/g, " ")
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

function normalizeDesignProfile(profile) {
  if (!profile || typeof profile !== "object") return {};
  return Object.fromEntries(Object.entries(profile).filter(([, value]) => value !== undefined && value !== null && value !== ""));
}

function designOptionList(catalog, control) {
  const map = {
    palette: "palettes",
    surface: "surfaces",
    density: "densities",
    typography: "typography",
    railStyle: "railStyles",
    channelRowStyle: "channelRowStyles",
    memberRailStyle: "memberRailStyles",
    navigationSkin: "navigationSkins",
    accountStyle: "accountStyles",
  };
  return catalog?.designOptions?.[map[control]] || [];
}

function visibleDesignControls(recipeDef) {
  const entries = Object.entries(recipeDef?.designControls || {});
  const preferred = ["palette", "surface", "density", "navigationSkin", "accountStyle", "typography"];
  return preferred
    .filter((key) => entries.some(([control]) => control === key))
    .map((key) => [key, recipeDef.designControls[key]]);
}

export default function VerseCreatorFlow({ onClose }) {
  const navigate = useNavigate();
  // This is a top-level modal: lock the page behind it so nothing in the
  // background can be scrolled or interacted with until it's closed.
  useBodyScrollLock(true);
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
  // Channel Hub v2 variant pass — variant and mode complete the recipe-first
  // model (Archetype → Recipe → Mode → Variant → Starter → Design). Variant
  // gates which modes apply; the dry-run preview endpoint coerces invalid
  // pairs and reports a warning we surface inline.
  const [recipe, setRecipe] = useState(null);
  const [recipeStarter, setRecipeStarter] = useState(null);
  const [variant, setVariant] = useState(null);
  const [mode, setMode] = useState(null);
  const [designProfile, setDesignProfile] = useState({});

  // Channel Hub v2 variant pass — catalog fetch. The catalog is the single
  // source of truth for archetypes, recipes, variants, modes, and starters.
  // We fetch once on mount; the surface is small (a few KB) and never
  // changes for the lifetime of this modal.
  const [catalog, setCatalog] = useState(null);
  const [catalogError, setCatalogError] = useState("");
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await axios.get("/verses/builder/catalog");
        if (!cancelled) setCatalog(res.data?.catalog || null);
      } catch (err) {
        if (!cancelled) setCatalogError(err?.response?.data?.error || "Could not load recipe catalog.");
      }
    })();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (!catalog || recipe) return;
    const archCatalog = (catalog.archetypes || []).find((item) => item.key === archetype);
    const firstRecipe = archCatalog?.recipes?.[0] || null;
    if (!firstRecipe) return;
    const defaultVariant = (firstRecipe.variants || []).find((item) => item.key === firstRecipe.defaultVariant)
      || firstRecipe.variants?.[0]
      || null;
    setRecipe(firstRecipe.key);
    setVariant(defaultVariant?.key || null);
    setMode(defaultVariant?.defaultMode || firstRecipe.defaultMode || null);
    setRecipeStarter(defaultVariant?.defaultStarter || firstRecipe.defaultStarter || firstRecipe.starters?.[0]?.key || null);
    setDesignProfile(normalizeDesignProfile(defaultVariant?.designDefaults || firstRecipe.designPresets?.[0]?.designProfile));
    setRoomsEnabled(true);
    setDefaultSurface("messages");
  }, [archetype, catalog, recipe]);

  // Channel Hub v2 variant pass — live preview from the backend. Posts the
  // current builder_config to /verses/builder/compile-preview after every
  // meaningful change (debounced) and renders the resolved summary inline.
  // The owner sees the real region/feature map the compiler will emit, not
  // a hand-maintained React mirror.
  const [livePreview, setLivePreview] = useState(null);
  const [livePreviewError, setLivePreviewError] = useState("");
  const previewRef = useRef(null);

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
    const catalogOption = (catalog?.archetypes || []).find((item) => item.key === nextKey);
    const defaults = catalogOption?.defaults || {};
    const features = defaults.features || {};
    const preset = option?.preset || {};
    setArchetype(option.key);
    setStyleProfile(defaults.styleProfile || option.styleProfile || "social_dark");
    setTone(preset.tone || "expressive");
    setFeedFamily(defaults.feedFamily || preset.feedFamily || "text_image");
    setFeedCompositionMode(preset.feedCompositionMode ?? null);
    setLayoutPreset(defaults.layoutPreset || preset.layoutPreset || "three_region");
    setUseDrawer(defaults.useDrawer === true || preset.useDrawer === true);
    setNavbarPreset(defaults.navbarPreset || preset.navbarPreset || "standard");
    setBoards(features.boards ?? (preset.boards !== false));
    setDiscoveryRail(features.discovery_rail ?? (preset.discoveryRail === true));
    setRoomsEnabled(features.chat_room ?? (preset.roomsEnabled === true));
    setDefaultSurface(defaults.surface || preset.defaultSurface || "feed");
    setFeedSort(preset.feedSort || "trending");

    // Channel Hub v2 variant pass — defaults flow from the live catalog
    // when available so a new variant declared on the backend is reachable
    // without a frontend release.
    const archCatalog = (catalog?.archetypes || []).find((a) => a.key === option.key);
    const firstRecipe = archCatalog?.recipes?.[0] || null;
    if (firstRecipe) {
      setRecipe(firstRecipe.key);
      const defaultVariantKey = firstRecipe.defaultVariant || firstRecipe.variants?.[0]?.key || null;
      const defaultVariant = (firstRecipe.variants || []).find((v) => v.key === defaultVariantKey) || firstRecipe.variants?.[0] || null;
      setVariant(defaultVariant?.key || null);
      setMode(defaultVariant?.defaultMode || firstRecipe.defaultMode || null);
      setRecipeStarter(defaultVariant?.defaultStarter || firstRecipe.defaultStarter || firstRecipe.starters?.[0]?.key || null);
      setDesignProfile(normalizeDesignProfile(defaultVariant?.designDefaults || firstRecipe.designPresets?.[0]?.designProfile));
    } else {
      setRecipe(null);
      setVariant(null);
      setMode(null);
      setRecipeStarter(null);
      setDesignProfile({});
    }
  }, [catalog]);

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
    // Channel Hub v2 variant pass — variant + mode are now first-class
    // builder inputs. The compiler coerces incompatible (variant, mode)
    // pairs and emits a warning; the preview endpoint surfaces that
    // warning inline so the owner sees it before publish.
    ...(recipe ? { recipe } : {}),
    ...(recipe && variant ? { variant } : {}),
    ...(recipe && mode ? { mode } : {}),
    ...(recipe && recipeStarter ? { recipeStarter } : {}),
    ...(Object.keys(designProfile || {}).length ? { designProfile } : {}),
    chatRooms: recipe ? [] : parsedChatRooms,
  }), [
    accentColor,
    archetype,
    boards,
    defaultSurface,
    description,
    designProfile,
    discoveryRail,
    feedCompositionMode,
    feedFamily,
    feedSort,
    heroImageUrl,
    heroMode,
    layoutPreset,
    mode,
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
    variant,
  ]);

  // Channel Hub v2 variant pass — debounced live compile preview. Runs
  // once selections settle (300ms quiet) so the owner sees the resolved
  // region/feature map, warnings, and design tokens without flooding the
  // backend. The preview endpoint is rate-limited; the debounce keeps us
  // well inside that envelope.
  useEffect(() => {
    if (!name.trim() || !slug || slug.length < 2) return;
    if (previewRef.current) clearTimeout(previewRef.current);
    previewRef.current = setTimeout(async () => {
      try {
        const res = await axios.post("/verses/builder/compile-preview", {
          template_key: "aesthetic_club",
          builder_config: builderConfig,
          currentStep: STEP_BY_STAGE[stage] || "review",
        });
        setLivePreview(res.data || null);
        setLivePreviewError("");
      } catch (err) {
        setLivePreview(null);
        setLivePreviewError(err?.response?.data?.error || "Preview unavailable.");
      }
    }, 300);
    return () => {
      if (previewRef.current) clearTimeout(previewRef.current);
    };
  }, [builderConfig, name, slug, stage]);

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
  const catalogArchetypeOptions = catalog?.archetypes?.length
    ? catalog.archetypes
    : VERSE_ARCHETYPE_OPTIONS.map((item) => ({
        ...item,
        userFacingName: item.label,
        shortDescription: item.purpose,
        bestUse: item.bestUse,
        defaults: {
          styleProfile: item.styleProfile,
          surface: item.defaultSurface,
          feedFamily: item.preset?.feedFamily,
          layoutPreset: item.preset?.layoutPreset,
          navbarPreset: item.preset?.navbarPreset,
          useDrawer: item.preset?.useDrawer,
          features: {
            boards: item.preset?.boards,
            chat_room: item.preset?.roomsEnabled,
            discovery_rail: item.preset?.discoveryRail,
          },
        },
        recipes: [],
        recipeRoadmap: { plannedCount: 0, planned: [] },
      }));
  const activeArchetypeCatalog = (catalog?.archetypes || []).find((item) => item.key === archetype) || null;
  const recipeOptions = activeArchetypeCatalog?.recipes || [];
  const hasRecipeModel = recipeOptions.length > 0 || selectedArchetype.key === "chat_community";
  const activeRecipe = recipeOptions.find((item) => item.key === recipe) || recipeOptions[0] || null;
  const variantOptions = activeRecipe?.variants || [];
  const activeVariant = variantOptions.find((item) => item.key === variant) || null;
  const allowedModeOptions = activeVariant?.modes?.length
    ? (activeRecipe?.modes || []).filter((item) => activeVariant.modes.includes(item.key))
    : (activeRecipe?.modes || []);
  const starterOptions = activeRecipe?.starters || [];
  const activeMode = allowedModeOptions.find((item) => item.key === mode)
    || (activeRecipe?.modes || []).find((item) => item.key === mode)
    || null;
  const activeStarter = starterOptions.find((item) => item.key === recipeStarter) || null;
  const activeProgress = livePreview?.progressBuild || null;
  const activeDesignTokens = activeProgress?.visual?.designTokens || null;
  const activePreviewCards = activeProgress?.visual?.previewCards || activeVariant?.visual?.previewCards || activeRecipe?.visual?.previewCards || activeArchetypeCatalog?.visual?.previewCards || [];
  const activeLayoutSketch = activeProgress?.visual?.layoutSketch || activeVariant?.visual?.layoutSketch || activeRecipe?.visual?.layoutSketch || activeArchetypeCatalog?.visual?.layoutSketch || null;
  const activeStarterRooms = activeProgress?.visual?.starterRooms || activeStarter?.rooms || [];
  const activeDesignControls = visibleDesignControls(activeRecipe);

  const updateShowcaseStat = useCallback((index, field, value) => {
    setShowcaseStats((prev) => prev.map((row, rowIndex) => (
      rowIndex === index
        ? { ...row, [field]: String(value || "") }
        : row
    )));
  }, []);

  // Portal to the shell root so the overlay escapes the verses section's
  // stacking-context / `contain` trap and renders above all app chrome
  // (topbar, dock, drawers). Falls back to body if the shell isn't mounted.
  const overlayMount = typeof document !== "undefined"
    ? (document.querySelector(".main-shell-root") || document.body)
    : null;

  const overlay = (
    <div className="vc-root" role="dialog" aria-modal="true">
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
                <h2 className="vc-stageTitle">Pick the kind of Verse</h2>

                <div className="vc-field">
                  <label className="vc-label">Archetype menu</label>
                  {catalogError ? <div className="vc-error">{catalogError}</div> : null}
                  <div className="vc-menuGrid">
                    {catalogArchetypeOptions.map((option) => {
                      const planned = option.recipeRoadmap?.planned || [];
                      return (
                      <button
                        key={option.key}
                        className={`vc-menuCard ${archetype === option.key ? "is-active" : ""}`}
                        onClick={() => applyArchetypePreset(option.key)}
                      >
                        <span className="vc-menuCardTop">
                          <span className="vc-menuSwatch" style={swatchStyleFromVisual(option.visual)} />
                          <span>
                            <span className="vc-menuEyebrow">{option.menu?.eyebrow || (option.hasRecipes ? "Recipe-ready" : "Archetype")}</span>
                            <span className="vc-menuTitle">{optionTitle(option)}</span>
                          </span>
                        </span>
                        <span className="vc-menuSubtitle">{optionSubtitle(option)}</span>
                        <span className="vc-menuDesc">{optionDescription(option)}</span>
                        <span className="vc-menuMeta">
                          {option.hasRecipes ? `${option.recipes?.length || 0} recipe available` : planned.length ? `${planned.length} planned recipes` : "Base builder"}
                        </span>
                        {option.menu?.avoidIf ? <span className="vc-menuAvoid">Avoid if: {option.menu.avoidIf}</span> : null}
                      </button>
                      );
                    })}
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
                <h2 className="vc-stageTitle">
                  {hasRecipeModel ? "Choose the recipe and variant" : "What structure does the domain need?"}
                </h2>

                {hasRecipeModel ? (
                  <>
                    {catalogError ? <div className="vc-error">{catalogError}</div> : null}
                    {!catalog ? <div className="vc-choiceNote">Loading recipe catalog…</div> : null}

                    <div className="vc-choiceSection">
                      <span className="vc-label">Recipe</span>
                      <p className="vc-choiceNote">
                        Recipes define the behavior and layout model. Pick the recipe first, then choose the variant that matches the kind of community you are launching.
                      </p>
                      <div className="vc-feedGrid">
                        {recipeOptions.map((rec) => (
                            <button
                              key={rec.key}
                              type="button"
                              className={`vc-feedCard ${recipe === rec.key ? "is-active" : ""}`}
                              onClick={() => {
                                setRecipe(rec.key);
                                const defVariant = (rec.variants || []).find((v) => v.key === rec.defaultVariant) || rec.variants?.[0] || null;
                                setVariant(defVariant?.key || null);
                                setMode(defVariant?.defaultMode || rec.defaultMode || null);
                                setRecipeStarter(defVariant?.defaultStarter || rec.defaultStarter || rec.starters?.[0]?.key || null);
                                setDesignProfile(normalizeDesignProfile(defVariant?.designDefaults || rec.designPresets?.[0]?.designProfile));
                                setRoomsEnabled(true);
                                setDefaultSurface("messages");
                              }}
                            >
                              <span className="vc-menuCardTop">
                                <span className="vc-menuSwatch" style={swatchStyleFromVisual(rec.visual)} />
                                <span className="vc-feedCardLabel">{rec.userFacingName || rec.label}</span>
                              </span>
                              <span className="vc-feedCardDesc">{rec.shortDescription || `${rec.variants?.length || 0} variants · ${rec.starters?.length || 0} starters`}</span>
                              <span className="vc-feedCardDesc" style={{ opacity: 0.72, marginTop: 6 }}>{rec.productPromise || rec.bestFor}</span>
                              <span className="vc-feedCardDesc" style={{ opacity: 0.62 }}>
                                {rec.variants?.length || 0} variants · {rec.starters?.length || 0} starters · {rec.designPresets?.length || 0} design presets
                              </span>
                            </button>
                        ))}
                      </div>
                    </div>

                    {activeRecipe && variantOptions.length ? (
                      <div className="vc-field">
                        <label className="vc-label">Variant</label>
                        <p className="vc-choiceNote">
                          A variant is the exact layout and use-case posture for this recipe. It decides whether the Verse feels like a public room network, private club, creator hub, friend group, or project workspace.
                        </p>
                        <div className="vc-feedGrid">
                          {variantOptions.map((item) => {
                            const visibilityHint = item.visibilityPosture === "public" ? "Public" : item.visibilityPosture === "invite_only" ? "Invite-only" : "Unlisted";
                            return (
                              <button
                                key={item.key}
                                type="button"
                                className={`vc-feedCard ${variant === item.key ? "is-active" : ""}`}
                                onClick={() => {
                                  setVariant(item.key);
                                  setMode(item.defaultMode || allowedModeOptions[0]?.key || null);
                                  if (item.defaultStarter) setRecipeStarter(item.defaultStarter);
                                  setDesignProfile(normalizeDesignProfile(item.designDefaults || activeRecipe?.designPresets?.[0]?.designProfile));
                                }}
                              >
                                <span className="vc-feedCardLabel" style={{ display: "flex", alignItems: "center", gap: 8 }}>
                                  <span className="vc-menuSwatch is-small" style={swatchStyleFromVisual(item.visual)} />
                                  {item.userFacingName || item.label}
                                </span>
                                <span className="vc-feedCardDesc">{item.useCase || item.shortDescription || `${visibilityHint} community variant.`}</span>
                                <span className="vc-feedCardDesc" style={{ opacity: 0.76, marginTop: 6 }}>
                                  Best for: {item.bestFor || `${visibilityHint.toLowerCase()} communities.`}
                                </span>
                                <span className="vc-feedCardDesc" style={{ opacity: 0.7, marginTop: 6 }}>
                                  {item.examples?.[0]?.description || `${formatKeyLabel(item.designDefaults?.navigationSkin || "rails")} navigation · ${formatKeyLabel(item.designDefaults?.density || "compact")} density`}
                                </span>
                                {item.suggestedCluster?.length ? (
                                  <span className="vc-feedCardDesc" style={{ opacity: 0.68, marginTop: 6 }}>
                                    Suggested: {item.suggestedCluster.map((s) => `#${s.slug}`).join(" · ")}
                                  </span>
                                ) : null}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ) : null}

                    {activeVariant ? (
                      <div className="vc-productTruthGrid">
                        <div className="vc-productTruthCard">
                          <span className="vc-label">Owner loop</span>
                          <p>{activeVariant.ownerLoop || "Configure rooms, invite members, set rules, and guide the community."}</p>
                        </div>
                        <div className="vc-productTruthCard">
                          <span className="vc-label">Member loop</span>
                          <p>{activeVariant.memberLoop || "Join the Verse, pick a channel, read context, and participate."}</p>
                        </div>
                      </div>
                    ) : null}

                    {activeRecipe && allowedModeOptions.length > 1 ? (
                      <div className="vc-choiceSection">
                        <span className="vc-label">Scale mode</span>
                        <p className="vc-choiceNote">Mode controls scale, density, and the navigation posture the variant is allowed to use.</p>
                        <div className="vc-pillRow">
                          {allowedModeOptions.map((item) => (
                            <button
                              key={item.key}
                              type="button"
                              className={`vc-pill ${mode === item.key ? "is-active" : ""}`}
                              onClick={() => setMode(item.key)}
                              title={`Up to ${item.maxStarterChannels || "many"} starter channels`}
                            >
                              {item.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    ) : null}

                    {activeRecipe && starterOptions.length ? (
                      <div className="vc-field">
                        <label className="vc-label">Starter structure</label>
                        <p className="vc-choiceNote">The starter is the first room/channel package. You can edit the live rooms after creation, but this is what the Verse launches with.</p>
                        <div className="vc-feedGrid">
                          {starterOptions.map((starter) => (
                            <button
                              key={starter.key}
                              type="button"
                              className={`vc-feedCard ${recipeStarter === starter.key ? "is-active" : ""}`}
                              onClick={() => setRecipeStarter(starter.key)}
                            >
                              <span className="vc-feedCardLabel">{starter.userFacingName || starter.label}</span>
                              <span className="vc-feedCardDesc">{starter.shortDescription || starter.description}</span>
                              {starter.bestFor ? <span className="vc-feedCardDesc" style={{ opacity: 0.72 }}>Best for: {starter.bestFor}</span> : null}
                              <span className="vc-feedCardDesc" style={{ opacity: 0.72, marginTop: 6 }}>
                                {starter.roomCount} room{starter.roomCount === 1 ? "" : "s"} · {starter.channelCount} channel{starter.channelCount === 1 ? "" : "s"}
                              </span>
                              {starter.rooms?.length ? (
                                <span className="vc-feedCardDesc" style={{ opacity: 0.62 }}>
                                  {starter.rooms.map((room) => room.name).join(" · ")}
                                </span>
                              ) : null}
                            </button>
                          ))}
                        </div>
                      </div>
                    ) : null}

                    <div className="vc-productTruthGrid">
                      <div className="vc-productTruthCard">
                        <span className="vc-label">Build so far</span>
                        <p>
                          {(activeRecipe?.userFacingName || activeRecipe?.label || "Recipe")} · {(activeVariant?.label || "Variant")} · {(activeMode?.label || mode || "Mode")} · {(activeStarter?.label || recipeStarter || "Starter")}
                        </p>
                      </div>
                      <div className="vc-productTruthCard">
                        <span className="vc-label">What will be generated</span>
                        <p>
                          {livePreview?.summary
                            ? `${livePreview.summary.roomCount} rooms, ${livePreview.summary.channelCount} channels, ${livePreview.summary.navigationModel || "recipe"} navigation, ${livePreview.summary.accountStyle || "default"} member cards.`
                            : "The live compiler preview will show rooms, channels, navigation, account style, suggestions, and setup tasks before publish."}
                        </p>
                      </div>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="vc-choiceSection">
                      <span className="vc-label">Recipe menu</span>
                      <div className="vc-productTruthGrid">
                        <div className="vc-productTruthCard">
                          <span className="vc-label">{activeArchetypeCatalog?.userFacingName || selectedArchetype.label}</span>
                          <p>{activeArchetypeCatalog?.longDescription || selectedArchetype.purpose}</p>
                        </div>
                        <div className="vc-productTruthCard">
                          <span className="vc-label">Recipes coming later</span>
                          <p>
                            {activeArchetypeCatalog?.recipeRoadmap?.planned?.length
                              ? activeArchetypeCatalog.recipeRoadmap.planned.map((item) => item.userFacingName || item.name || item.key).join(" · ")
                              : "This archetype currently uses its base builder defaults until recipe variants are added to the backend catalog."}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="vc-choiceSection">
                      <span className="vc-label">Base layout default</span>
                      <div className="vc-pillRow">
                        <button className={`vc-pill ${layoutPreset === "three_region" ? "is-active" : ""}`} onClick={() => setLayoutPreset("three_region")}>Multi-panel workspace</button>
                        <button className={`vc-pill ${layoutPreset === "one_region" ? "is-active" : ""}`} onClick={() => setLayoutPreset("one_region")}>Single-stage surface</button>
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
                  </>
                )}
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

                {hasRecipeModel && activeRecipe ? (
                  <div className="vc-choiceSection">
                    <span className="vc-label">Design defaults</span>
                    <p className="vc-choiceNote">
                      These options come from the recipe catalog. Pick a preset or tune the allowed controls; the live preview compiles the same design profile that will be sent at publish.
                    </p>

                    {activeRecipe.designPresets?.length ? (
                      <div className="vc-feedGrid">
                        {activeRecipe.designPresets.map((preset) => (
                          <button
                            key={preset.key}
                            type="button"
                            className={`vc-feedCard ${JSON.stringify(normalizeDesignProfile(designProfile)) === JSON.stringify(normalizeDesignProfile(preset.designProfile)) ? "is-active" : ""}`}
                            onClick={() => setDesignProfile(normalizeDesignProfile(preset.designProfile))}
                          >
                            <span className="vc-menuCardTop">
                              <span className="vc-menuSwatch" style={{ background: `linear-gradient(135deg, ${preset.previewTokens?.accent || "#3DD1B3"} 0%, ${preset.previewTokens?.bgBase || "#09090b"} 55%, ${preset.previewTokens?.bgRail || "#111"} 100%)` }} />
                              <span className="vc-feedCardLabel">{preset.label}</span>
                            </span>
                            <span className="vc-feedCardDesc">{preset.description || preset.bestFor}</span>
                            {preset.bestFor ? <span className="vc-feedCardDesc" style={{ opacity: 0.72 }}>Best for: {preset.bestFor}</span> : null}
                          </button>
                        ))}
                      </div>
                    ) : null}

                    {activeDesignControls.map(([control, spec]) => {
                      const allOptions = designOptionList(catalog, control);
                      const allowed = Array.isArray(spec.allowed)
                        ? allOptions.filter((item) => spec.allowed.includes(item.key))
                        : allOptions;
                      if (!allowed.length) return null;
                      return (
                        <div key={control} className="vc-choiceSection">
                          <span className="vc-label">{formatKeyLabel(control)}</span>
                          <div className="vc-pillRow">
                            {allowed.map((item) => (
                              <button
                                key={item.key}
                                type="button"
                                className={`vc-pill ${designProfile?.[control] === item.key ? "is-active" : ""}`}
                                onClick={() => setDesignProfile((prev) => normalizeDesignProfile({ ...prev, [control]: item.key }))}
                                title={item.description || item.bestFor || item.label}
                              >
                                {item.label || formatKeyLabel(item.key)}
                              </button>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : null}

                {!hasRecipeModel ? (
                  <>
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
                  </>
                ) : (
                  <div className="vc-productTruthGrid">
                    <div className="vc-productTruthCard">
                      <span className="vc-label">Recipe controls structure</span>
                      <p>{activeRecipe?.userFacingName || activeRecipe?.label || "This recipe"} owns rooms, channels, navigation, and member surfaces. You can tune the launch privacy here without falling back to legacy layout switches.</p>
                    </div>
                    <div className="vc-productTruthCard">
                      <span className="vc-label">Selected variant</span>
                      <p>{activeVariant?.label || "Variant"} launches as {activeMode?.label || mode || "its default mode"} with {activeStarter?.label || recipeStarter || "its default starter"}.</p>
                    </div>
                  </div>
                )}

                {(() => {
                  if (hasRecipeModel) return null;
                  // Channel Hub v2 variant pass — recipe-first selector.
                  // Reads the live catalog so a new archetype/recipe/variant
                  // declared on the backend appears here without a frontend
                  // release. Falls back to a quiet inline error if the
                  // catalog endpoint failed to load (network, auth, etc.).
                  const archCatalog = (catalog?.archetypes || []).find((a) => a.key === archetype);
                  const recipes = archCatalog?.recipes || [];
                  if (catalogError) {
                    return <div className="vc-error">{catalogError}</div>;
                  }
                  if (!catalog) {
                    return <div className="vc-choiceNote">Loading recipe catalog…</div>;
                  }
                  if (!recipes.length) return null;
                  const activeRecipe = recipes.find((r) => r.key === recipe) || null;
                  const variants = activeRecipe?.variants || [];
                  const activeVariant = variants.find((v) => v.key === variant) || null;
                  const allowedModes = activeVariant?.modes?.length
                    ? activeRecipe.modes.filter((m) => activeVariant.modes.includes(m.key))
                    : (activeRecipe?.modes || []);
                  const starters = activeRecipe?.starters || [];
                  return (
                    <div className="vc-choiceSection">
                      <span className="vc-label">Room recipe</span>
                      <p className="vc-choiceNote">
                        Recipes pre-build a coherent room + channel layout for this archetype. Pick one to skip the manual room list, then pick a variant to lock in the layout and feel.
                      </p>
                      <div className="vc-feedGrid">
                        <button
                          type="button"
                          className={`vc-feedCard ${recipe === null ? "is-active" : ""}`}
                          onClick={() => {
                            setRecipe(null);
                            setVariant(null);
                            setMode(null);
                            setRecipeStarter(null);
                          }}
                        >
                          <span className="vc-feedCardLabel">Manual rooms</span>
                          <span className="vc-feedCardDesc">List the rooms yourself. No channels under each room.</span>
                        </button>
                        {recipes.map((rec) => (
                          <button
                            key={rec.key}
                            type="button"
                            className={`vc-feedCard ${recipe === rec.key ? "is-active" : ""}`}
                            onClick={() => {
                              setRecipe(rec.key);
                              const defVariant = (rec.variants || []).find((v) => v.key === rec.defaultVariant) || rec.variants?.[0] || null;
                              setVariant(defVariant?.key || null);
                              setMode(defVariant?.defaultMode || rec.defaultMode || null);
                              setRecipeStarter(defVariant?.defaultStarter || rec.defaultStarter || null);
                              setDesignProfile(normalizeDesignProfile(defVariant?.designDefaults || rec.designPresets?.[0]?.designProfile));
                              setRoomsEnabled(true);
                            }}
                          >
                            <span className="vc-feedCardLabel">{rec.userFacingName || rec.label}</span>
                            <span className="vc-feedCardDesc">
                              {rec.variants?.length || 0} variants · {rec.starters?.length || 0} starters
                            </span>
                          </button>
                        ))}
                      </div>

                      {activeRecipe && variants.length ? (
                        <div className="vc-field">
                          <label className="vc-label">Variant</label>
                          <p className="vc-choiceNote">
                            Each variant ships with its own posture, layout, suggested channels, and visual identity. Pick the one that matches the kind of community you want.
                          </p>
                          <div className="vc-feedGrid">
                            {variants.map((v) => {
                              const visibilityHint = v.visibilityPosture === "public" ? "Public" : v.visibilityPosture === "invite_only" ? "Invite-only" : "Unlisted";
                              return (
                                <button
                                  key={v.key}
                                  type="button"
                                  className={`vc-feedCard ${variant === v.key ? "is-active" : ""}`}
                                  onClick={() => {
                                    setVariant(v.key);
                                    setMode(v.defaultMode || allowedModes[0]?.key || null);
                                    if (v.defaultStarter) setRecipeStarter(v.defaultStarter);
                                    setDesignProfile(normalizeDesignProfile(v.designDefaults || activeRecipe?.designPresets?.[0]?.designProfile));
                                  }}
                                >
                                  <span
                                    className="vc-feedCardLabel"
                                    style={{ display: "flex", alignItems: "center", gap: 8 }}
                                  >
                                    <span className="vc-menuSwatch is-small" style={swatchStyleFromVisual(v.visual)} />
                                    {v.label}
                                  </span>
                                  <span className="vc-feedCardDesc">
                                    {visibilityHint} · {v.designDefaults?.density || "compact"} · {v.designDefaults?.navigationSkin || "rails"}
                                  </span>
                                  {v.suggestedCluster?.length ? (
                                    <span className="vc-feedCardDesc" style={{ opacity: 0.7, marginTop: 6 }}>
                                      Adds: {v.suggestedCluster.map((s) => `#${s.slug}`).join(" · ")}
                                    </span>
                                  ) : null}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      ) : null}

                      {activeRecipe && allowedModes.length > 1 ? (
                        <div className="vc-choiceSection">
                          <span className="vc-label">Scale mode</span>
                          <div className="vc-pillRow">
                            {allowedModes.map((m) => (
                              <button
                                key={m.key}
                                type="button"
                                className={`vc-pill ${mode === m.key ? "is-active" : ""}`}
                                onClick={() => setMode(m.key)}
                                title={`Up to ${m.maxStarterChannels || "many"} starter channels`}
                              >
                                {m.label}
                              </button>
                            ))}
                          </div>
                        </div>
                      ) : null}

                      {recipe && starters.length ? (
                        <div className="vc-field">
                          <label className="vc-label">Starter structure</label>
                          <div className="vc-feedGrid">
                            {starters.map((starter) => (
                              <button
                                key={starter.key}
                                type="button"
                                className={`vc-feedCard ${recipeStarter === starter.key ? "is-active" : ""}`}
                                onClick={() => setRecipeStarter(starter.key)}
                              >
                                <span className="vc-feedCardLabel">{starter.label}</span>
                                <span className="vc-feedCardDesc">{starter.description}</span>
                                <span className="vc-feedCardDesc" style={{ opacity: 0.7, marginTop: 6 }}>
                                  {starter.roomCount} room{starter.roomCount === 1 ? "" : "s"} · {starter.channelCount} channel{starter.channelCount === 1 ? "" : "s"}
                                </span>
                                {starter.rooms?.length ? (
                                  <span className="vc-feedCardDesc" style={{ opacity: 0.6 }}>
                                    {starter.rooms.map((r) => r.name).join(" · ")}
                                  </span>
                                ) : null}
                              </button>
                            ))}
                          </div>
                        </div>
                      ) : null}
                    </div>
                  );
                })()}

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
                {recipe ? (() => {
                  // Channel Hub v2 variant pass — review rows read from the
                  // live catalog (or fall back to keys if the catalog isn't
                  // loaded yet). Variant + mode + starter all appear here so
                  // owners see exactly what they picked.
                  const archCatalog = (catalog?.archetypes || []).find((a) => a.key === archetype);
                  const recDef = (archCatalog?.recipes || []).find((r) => r.key === recipe);
                  const varDef = (recDef?.variants || []).find((v) => v.key === variant);
                  const modeDef = (recDef?.modes || []).find((m) => m.key === mode);
                  const starterDef = (recDef?.starters || []).find((s) => s.key === recipeStarter);
                  return (
                    <>
                      <div className="vc-confirmRow">
                        <span className="vc-confirmKey">Recipe</span>
                        <span className="vc-confirmVal">{recDef?.userFacingName || recDef?.label || recipe}</span>
                      </div>
                      {varDef ? (
                        <div className="vc-confirmRow">
                          <span className="vc-confirmKey">Variant</span>
                          <span className="vc-confirmVal">{varDef.label}</span>
                        </div>
                      ) : null}
                      {modeDef ? (
                        <div className="vc-confirmRow">
                          <span className="vc-confirmKey">Scale</span>
                          <span className="vc-confirmVal">{modeDef.label}</span>
                        </div>
                      ) : null}
                      {starterDef ? (
                        <div className="vc-confirmRow">
                          <span className="vc-confirmKey">Starter</span>
                          <span className="vc-confirmVal">{starterDef.label} · {starterDef.roomCount} rooms · {starterDef.channelCount} channels</span>
                        </div>
                      ) : null}
                    </>
                  );
                })() : null}
                </div>

                {/* Channel Hub v2 variant pass — live compile preview panel.
                    Surfaces the real resolved tuple, region/feature map, and
                    any non-fatal warnings the compiler emitted. The owner
                    sees what /verses/create will actually do before submit. */}
                {livePreview ? (
                  <div className="vc-confirmCard">
                    <div className="vc-confirmRow">
                      <span className="vc-confirmKey">Preview</span>
                      <span className="vc-confirmVal">
                        {livePreview.ok ? "Compile OK" : `Blocked at ${livePreview.stage}`}
                      </span>
                    </div>
                    {livePreview.summary ? (
                      <>
                        <div className="vc-confirmRow">
                          <span className="vc-confirmKey">Resolved</span>
                          <span className="vc-confirmVal">
                            {livePreview.summary.archetype} → {livePreview.summary.recipe || "(none)"} → {livePreview.summary.variant || "(none)"} · {livePreview.summary.mode || "—"} · {livePreview.summary.starter || "—"}
                          </span>
                        </div>
                        <div className="vc-confirmRow">
                          <span className="vc-confirmKey">Layout</span>
                          <span className="vc-confirmVal">
                            {livePreview.summary.regionPolicyShape || "—"} · {livePreview.summary.navigationModel || "—"} nav
                          </span>
                        </div>
                        <div className="vc-confirmRow">
                          <span className="vc-confirmKey">Rooms / channels</span>
                          <span className="vc-confirmVal">{livePreview.summary.roomCount} rooms · {livePreview.summary.channelCount} channels</span>
                        </div>
                        {Array.isArray(livePreview.summary.suggestedChannels) && livePreview.summary.suggestedChannels.length ? (
                          <div className="vc-confirmRow">
                            <span className="vc-confirmKey">Suggested</span>
                            <span className="vc-confirmVal">
                              {livePreview.summary.suggestedChannels.map((s) => `#${s.slug}`).join(" · ")}
                            </span>
                          </div>
                        ) : null}
                      </>
                    ) : null}
                    {Array.isArray(livePreview.warnings) && livePreview.warnings.length ? (
                      <div className="vc-confirmRow">
                        <span className="vc-confirmKey">Warnings</span>
                        <span className="vc-confirmVal" style={{ opacity: 0.85 }}>
                          {livePreview.warnings.join(" · ")}
                        </span>
                      </div>
                    ) : null}
                    {Array.isArray(livePreview.errors) && livePreview.errors.length ? (
                      <div className="vc-confirmRow">
                        <span className="vc-confirmKey">Errors</span>
                        <span className="vc-confirmVal" style={{ color: "#ff6b6b" }}>
                          {livePreview.errors.join(" · ")}
                        </span>
                      </div>
                    ) : null}
                  </div>
                ) : livePreviewError ? (
                  <div className="vc-error">{livePreviewError}</div>
                ) : null}

                <div className="vc-productTruthGrid">
                  <div className="vc-productTruthCard">
                    <span className="vc-label">Generated world</span>
                    <p>
                      {hasRecipeModel
                        ? `${selectedArchetype.label} using ${(activeRecipe?.userFacingName || activeRecipe?.label || recipe || "a recipe")} / ${(activeVariant?.label || variant || "variant")}. It launches with ${(activeStarter?.label || recipeStarter || "the selected starter")} and ${(activeMode?.label || mode || "the selected mode")}.`
                        : `${selectedArchetype.label} with ${selectedStyleProfile.label} styling, ${layoutPreset.replace("_", " ")} structure, ${previewHomeSurfaceLabel} as home, and ${boards ? "boards enabled" : "boards disabled"}.`}
                    </p>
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
                    {hasRecipeModel ? (
                      <>
                        <span>{activeRecipe?.userFacingName || activeRecipe?.label || "Recipe"}</span>
                        <span>{activeVariant?.label || "Variant"}</span>
                        <span>{activeMode?.label || mode || "Mode"}</span>
                      </>
                    ) : (
                      <>
                        <span>{feedFamily.replace("_", " ")}</span>
                        <span>{layoutPreset === "three_region" ? "multi-panel" : "single-stage"}</span>
                        <span>{previewHomeSurfaceLabel} home</span>
                      </>
                    )}
                  </div>
                </div>
              </div>

              <div
                className={`vc-previewBuild vc-previewBuild--${styleProfile} vc-previewBuild--${archetype}`}
                style={tokenShellStyle(activeDesignTokens, undefined)}
              >
                {hasRecipeModel ? (
                  <>
                    <div className="vc-progressHeader">
                      <span className="vc-previewEyebrow">Verse being built</span>
                      <strong>{activeProgress?.userExplanation?.headline || `${activeVariant?.userFacingName || activeVariant?.label || "Variant"} - ${activeRecipe?.userFacingName || activeRecipe?.label || "Recipe"}`}</strong>
                      <p>{activeProgress?.userExplanation?.whatYouAreMaking || activeVariant?.longDescription || activeRecipe?.longDescription || "Your selections compile into a live Verse preview as you move through the builder."}</p>
                    </div>

                    <div className="vc-previewNavShell">
                      <div className="vc-previewNavRow">
                        <div className="vc-previewSlotGroup">
                          <span className="vc-previewSlot">{activeProgress?.selections?.recipe?.userFacingName || activeRecipe?.userFacingName || activeRecipe?.label || "Recipe"}</span>
                        </div>
                        <div className="vc-previewSlotGroup is-center">
                          <span className="vc-previewSlot is-search">{activeProgress?.selections?.variant?.userFacingName || activeVariant?.label || "Variant"}</span>
                        </div>
                        <div className="vc-previewSlotGroup is-right">
                          <span className="vc-previewSlot">{activeProgress?.selections?.mode?.label || activeMode?.label || mode || "Mode"}</span>
                        </div>
                      </div>
                    </div>

                    <div className="vc-previewLayout vc-previewLayout--three_region">
                      <div className="vc-previewSideRail">
                        <div className="vc-previewRailLabel">Rooms</div>
                        {activeStarterRooms.slice(0, 4).map((room) => (
                          <span key={room.slug || room.name} className={`vc-previewRailChip${room.isPrivate ? " is-private" : " is-live"}`}>
                            {room.name}
                          </span>
                        ))}
                      </div>

                      <div className="vc-previewFeedShell">
                        {(activePreviewCards.length ? activePreviewCards : [
                          { title: activeVariant?.label || "Variant", body: activeProgress?.userExplanation?.summary || activeVariant?.useCase || "Recipe-specific community layout." },
                          { title: "Launch shape", body: `${activeProgress?.generated?.roomCount || activeStarter?.roomCount || 0} rooms · ${activeProgress?.generated?.channelCount || activeStarter?.channelCount || 0} channels` },
                          { title: "Example", body: activeVariant?.examples?.[0]?.description || activeRecipe?.examples?.[0]?.description || "The build preview updates as you choose a variant." },
                        ]).slice(0, 3).map((card) => (
                          <div key={`${card.title}-${card.body}`} className="vc-previewFeedCard is-command">
                            <strong>{card.title}</strong>
                            <span>{card.body}</span>
                          </div>
                        ))}
                      </div>

                      <div className="vc-previewSideRail is-right">
                        <div className="vc-previewRailLabel">Suggested</div>
                        {(activeProgress?.generated?.suggestedChannels || activeVariant?.suggestedCluster || []).slice(0, 5).map((suggestion) => (
                          <span key={suggestion.slug} className="vc-previewRailChip is-live">
                            #{suggestion.slug}
                          </span>
                        ))}
                      </div>
                    </div>

                    {activeLayoutSketch?.regions?.length ? (
                      <div className="vc-regionSketch">
                        {activeLayoutSketch.regions.map((region) => (
                          <span key={region.id}>
                            <strong>{region.label}</strong>
                            <small>{region.role}</small>
                          </span>
                        ))}
                      </div>
                    ) : null}

                    <div className="vc-previewStatus">
                      <span>Privacy: {privacy.replace("_", " ")}</span>
                      <span>{activeProgress?.selections?.starter?.userFacingName || activeStarter?.label || recipeStarter || "Starter"}</span>
                      {activeProgress?.generated ? <span>{activeProgress.generated.roomCount} rooms / {activeProgress.generated.channelCount} channels</span> : null}
                      <span>{livePreview?.ok ? "Compiler preview OK" : "Compiler preview pending"}</span>
                    </div>
                  </>
                ) : (
                  <>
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
                  </>
                )}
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

  return overlayMount ? createPortal(overlay, overlayMount) : overlay;
}
