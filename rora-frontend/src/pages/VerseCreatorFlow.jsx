// SELF-VERSE REBUILD — Phase 1 Boundary Banner
// Owner: self-verse-only
// Policy: Self-verse creator flow. The frontend still posts the internal
// single compiler entry; Verse Studio presents only catalog recipe truth.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router";
import {
  Activity,
  Check,
  ChevronLeft,
  ChevronRight,
  Eye,
  Globe2,
  Layers3,
  Link2,
  ListChecks,
  Lock,
  Monitor,
  Palette,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  TerminalSquare,
  Users,
  X,
} from "lucide-react";
import axios from "../axios.jsx";
import useBodyScrollLock from "../main/mobile/useBodyScrollLock.js";
import {
  CHANNEL_HUB_CANONICAL_LAYOUT,
  CHANNEL_HUB_LAYOUT_CATALOG,
  CHANNEL_HUB_LAYOUT_RECIPE_KEY,
  channelHubLayoutLabel,
  isRegisteredChannelHubLayoutId,
} from "../blocks/features/channel-hub/presentation/channelHubLayoutCatalog.js";
// The Reader's own layout vocabulary. It is a SEPARATE namespace from the
// Channel Hub's on purpose: layout-bearing recipes share the create-request field and
// nothing else, and the server validates each against its own allowlist.
import {
  READER_CANONICAL_LAYOUT,
  READER_LAYOUT_CATALOG,
  READER_LAYOUT_RECIPE_KEY,
  isRegisteredReaderLayoutId,
  readerLayoutLabel,
} from "../blocks/features/reader/presentation/readerLayoutCatalog.js";
import {
  SHOWCASE_CANONICAL_LAYOUT,
  SHOWCASE_LAYOUT_CATALOG,
  SHOWCASE_LAYOUT_RECIPE_KEY,
  isRegisteredShowcaseLayoutId,
  showcaseLayoutLabel,
} from "../blocks/features/showcase/presentation/showcaseLayoutCatalog.js";
import "../index.css";

const INTERNAL_TEMPLATE_KEY = "aesthetic_club";

const STEPS = [
  { id: 1, key: "identity", label: "Name", title: "Name the place" },
  { id: 2, key: "kind", label: "Kind", title: "Choose the kind" },
  { id: 3, key: "behavior", label: "Behavior", title: "Shape how it works" },
  { id: 4, key: "look", label: "Look", title: "Look & feel" },
  { id: 5, key: "access", label: "Access", title: "Access & safety" },
  { id: 6, key: "launch", label: "Launch", title: "Launch & create" },
];

const PREVIEW_STEP = {
  1: "identity",
  2: "recipe",
  3: "variant",
  4: "design",
  5: "review",
  6: "review",
};

const PRIVACY_OPTIONS = [
  {
    key: "invite_only",
    label: "Invite only",
    consequence: "Only invited people can enter. Best when trust matters more than reach.",
    icon: Lock,
  },
  {
    key: "unlisted",
    label: "Unlisted",
    consequence: "Anyone with the link can enter. The place stays out of public discovery.",
    icon: Link2,
  },
  {
    key: "public",
    label: "Public",
    consequence: "Visible and open when the selected kind supports public entry.",
    icon: Globe2,
  },
];

const DEFAULT_SHOWCASE_STATS = [
  { label: "Launch state", value: "Ready" },
  { label: "Owner setup", value: "Command Panel" },
];

const RECIPE_ACCENT_THEMES = {
  channel_hub: {
    accent: "#050505",
    soft: "rgba(255,255,255,0.08)",
    line: "rgba(255,255,255,0.34)",
    ink: "#f8fafc",
    text: "#f8fafc",
  },
};

const PALETTE_PREVIEW_TOKENS = {
  ember: "#e8a24a",
  twilight: "#8fdcff",
  graphite: "#050505",
};

const DEFAULT_RORA_ACCENT = "#d83a7b";

const KNOWN_RECIPE_COPY = {
  channel_hub: {
    title: "Channel Hub",
    outcome: "A structured community.",
    memberBehavior: ["Enter rooms", "Follow channels", "Use member tools"],
    ownerControls: ["Rooms", "Channels", "Access", "Reports"],
    bestFor: "Active communities and multi-topic groups.",
    notFor: "Quiet single-room presence.",
    structural: "Room-and-channel community",
    changeLater: "Rooms, channels, design, access",
  },
};

const GENERIC_CAPABILITY_BLOCKS = {
  promptEngine: { title: "Live prompt", body: "A prompt gives members a clear first action." },
  ambientMood: { title: "Room mood", body: "The place opens with a felt atmosphere." },
  presenceTraces: { title: "Presence", body: "Members can tell who is around and what they left." },
  dropsPins: { title: "Pinned focus", body: "A small shared object can anchor the room." },
  cadence: { title: "Gathering rhythm", body: "A timed ritual gives the place a heartbeat." },
  scheduler: { title: "Schedule", body: "Open and close windows guide recurring rituals." },
  archive: { title: "Memory", body: "Closed moments remain available later." },
  streaks: { title: "Participation", body: "Showing up becomes visible without pressure." },
  featuredResponses: { title: "Featured answer", body: "The owner can highlight a strong response." },
  roomsChannels: { title: "Room network", body: "Members move through named spaces and topics." },
  memberDirectory: { title: "Members", body: "People can see the community around them." },
  moderation: { title: "Safety tools", body: "Reports and moderation stay attached." },
  analytics: { title: "Signals", body: "The owner gets useful activity context." },
  designControls: { title: "Design controls", body: "The look can be tuned safely." },
  commandPanelSetup: { title: "Owner setup", body: "Command Panel continues launch setup after creation." },
};

function slugify(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .slice(0, 40);
}

function cx(...values) {
  return values.filter(Boolean).join(" ");
}

function normalizeDesignProfile(profile) {
  if (!profile || typeof profile !== "object") return {};
  return Object.fromEntries(
    Object.entries(profile).filter(([, value]) => value !== undefined && value !== null && value !== ""),
  );
}

function formatKeyLabel(value) {
  return String(value || "")
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

function sentenceList(value, fallback = []) {
  if (Array.isArray(value)) return value.map((item) => String(item || "").trim()).filter(Boolean);
  return String(value || "")
    .split(/[,.;]/)
    .map((item) => item.trim())
    .filter(Boolean)
    .slice(0, 4)
    .concat(fallback)
    .slice(0, 4);
}

function getRecipeTitle(recipe) {
  return KNOWN_RECIPE_COPY[recipe?.key]?.title
    || recipe?.userFacingName
    || recipe?.label
    || formatKeyLabel(recipe?.key || "future place");
}

function getRecipeOutcome(recipe) {
  return KNOWN_RECIPE_COPY[recipe?.key]?.outcome
    || recipe?.productPromise
    || recipe?.shortDescription
    || "A catalog-backed place with member loops and owner controls.";
}

function getRecipeCopy(recipe) {
  const known = KNOWN_RECIPE_COPY[recipe?.key] || {};
  return {
    title: getRecipeTitle(recipe),
    outcome: getRecipeOutcome(recipe),
    memberBehavior: known.memberBehavior || sentenceList(recipe?.coreBehaviors, ["Enter", "Participate", "Return"]),
    ownerControls: known.ownerControls || sentenceList(recipe?.primaryJob, ["Invite", "Tune", "Moderate"]),
    bestFor: known.bestFor || recipe?.bestFor || recipe?.audience || "A focused community with a clear purpose.",
    notFor: known.notFor || recipe?.notFor || "A different structure if your members need another loop.",
    structural: known.structural || (
      isSingleRoomRecipe(recipe) ? "Single shared room" : "Structured community"
    ),
    changeLater: known.changeLater || "Design, access, owner setup",
  };
}

function isSingleRoomRecipe(recipe, livePreview = null) {
  return recipe?.structureType === "single_room"
    || recipe?.navigationModel === "single-room"
    || livePreview?.summary?.structureType === "single_room"
    || livePreview?.summary?.softPresence === true;
}

function recipeHasCapability(recipe, key) {
  return Array.isArray(recipe?.capabilities) && recipe.capabilities.includes(key);
}

function getRecipeAccentTheme(recipe) {
  const known = RECIPE_ACCENT_THEMES[recipe?.key];
  if (known) return known;
  const accent = recipe?.visual?.accent || DEFAULT_RORA_ACCENT;
  return {
    accent,
    soft: `color-mix(in srgb, ${accent} 16%, transparent)`,
    line: `color-mix(in srgb, ${accent} 42%, transparent)`,
    ink: "#08080b",
    text: accent,
  };
}

function recipeAccent(recipe, activeVariant = null, designTokens = null) {
  return RECIPE_ACCENT_THEMES[recipe?.key]?.accent
    || designTokens?.accent
    || activeVariant?.visual?.accent
    || recipe?.visual?.accent
    || DEFAULT_RORA_ACCENT;
}

function recipeThemeStyle(recipe) {
  const theme = getRecipeAccentTheme(recipe);
  return {
    "--vs-accent": theme.accent,
    "--vs-accent-soft": theme.soft,
    "--vs-accent-line": theme.line,
    "--vs-accent-ink": theme.ink,
    "--vs-accent-text": theme.text,
    "--vs-focus-ring": theme.soft,
  };
}

function flattenRecipes(catalog) {
  const rows = [];
  for (const archetype of catalog?.archetypes || []) {
    for (const recipe of archetype.recipes || []) {
      rows.push({
        ...recipe,
        archetypeKey: archetype.key,
        archetypeLabel: archetype.userFacingName || archetype.label || formatKeyLabel(archetype.key),
        archetypeDefaults: archetype.defaults || {},
      });
    }
  }
  return rows;
}

function getDefaultVariant(recipe) {
  return (recipe?.variants || []).find((item) => item.key === recipe?.defaultVariant)
    || recipe?.variants?.[0]
    || null;
}

function getDefaultMode(recipe, variant) {
  return variant?.defaultMode || recipe?.defaultMode || recipe?.modes?.[0]?.key || null;
}

function getDefaultStarter(recipe, variant) {
  return variant?.defaultStarter || recipe?.defaultStarter || recipe?.starters?.[0]?.key || null;
}

function getDefaultDesignProfile(recipe, variant) {
  return normalizeDesignProfile(
    variant?.designDefaults
    || recipe?.designPresets?.[0]?.designProfile
    || {},
  );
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

function findDesignOption(catalog, control, key) {
  if (!key) return null;
  return designOptionList(catalog, control).find((item) => item.key === key) || null;
}

function designOptionAccent(catalog, control, key, fallback) {
  if (control === "palette" && PALETTE_PREVIEW_TOKENS[key]) return PALETTE_PREVIEW_TOKENS[key];
  return findDesignOption(catalog, control, key)?.accent || fallback;
}

function isNearBlack(value) {
  const color = String(value || "").trim().toLowerCase();
  return color === "#000" || color === "#000000" || color === "#050505" || color === "#0a0a0a";
}

function getPreviewDesignState(catalog, activeRecipe, activeVariant, designProfile = {}) {
  const recipeTheme = getRecipeAccentTheme(activeRecipe);
  const paletteKey = designProfile?.palette || getDefaultDesignProfile(activeRecipe, activeVariant)?.palette || null;
  const surface = designProfile?.surface || "black";
  const density = designProfile?.density || "comfortable";
  const typography = designProfile?.typography || "editorial";
  const accent = designOptionAccent(catalog, "palette", paletteKey, recipeTheme.accent);
  const accentIsBlack = isNearBlack(accent);

  return {
    accent,
    accentSoft: accentIsBlack ? "rgba(255,255,255,0.08)" : `color-mix(in srgb, ${accent} 17%, transparent)`,
    accentLine: accentIsBlack ? "rgba(255,255,255,0.32)" : `color-mix(in srgb, ${accent} 42%, transparent)`,
    accentInk: accentIsBlack ? "#f8fafc" : "#071016",
    paletteLabel: findDesignOption(catalog, "palette", paletteKey)?.label || formatKeyLabel(paletteKey || "Default"),
    surface,
    density,
    typography,
  };
}

function getAllowedDesignOptions(catalog, recipe, control) {
  const allOptions = designOptionList(catalog, control);
  const spec = recipe?.designControls?.[control];
  if (!spec) return allOptions;
  if (Array.isArray(spec.allowed)) return allOptions.filter((item) => spec.allowed.includes(item.key));
  return allOptions;
}

function stepTitle(step) {
  return STEPS.find((item) => item.id === step)?.title || "Verse Studio";
}

function statusIcon(status) {
  if (status === "optional") return "○";
  if (status === "platform") return "◇";
  if (status === "deferred") return "…";
  return "✓";
}

function StatusChip({ status = "included", children }) {
  return (
    <span className={`vs-status vs-status--${status}`}>
      <span aria-hidden="true">{statusIcon(status)}</span>
      {children}
    </span>
  );
}

function CreatorStepper({ step, onStep }) {
  return (
    <nav className="vs-stepper" aria-label="Verse Studio steps">
      {STEPS.map((item, index) => {
        const done = item.id < step;
        const current = item.id === step;
        return (
          <div className="vs-stepWrap" key={item.key}>
            <button
              type="button"
              className={cx("vs-step", done && "is-done", current && "is-current")}
              onClick={() => onStep(item.id)}
              aria-current={current ? "step" : undefined}
              aria-label={`${item.id}. ${item.title}`}
            >
              <span className="vs-stepNum">{done ? <Check size={13} /> : item.id}</span>
              <span className="vs-stepText">{item.title}</span>
            </button>
            {index < STEPS.length - 1 ? <span className={cx("vs-stepLine", item.id < step && "is-on")} /> : null}
          </div>
        );
      })}
    </nav>
  );
}

function MobileStepBar({ step }) {
  const pct = `${Math.round((step / STEPS.length) * 100)}%`;
  return (
    <div className="vs-mobileStep" aria-label={`Step ${step} of ${STEPS.length}: ${stepTitle(step)}`}>
      <span>{stepTitle(step)}</span>
      <div className="vs-mobileTrack"><i style={{ width: pct }} /></div>
    </div>
  );
}

function OutcomeRecipeCard({ recipe, selected, onSelect }) {
  const copy = getRecipeCopy(recipe);
  const AccentIcon = recipe.key === "channel_hub" ? Users : Sparkles;
  const cardAccent = recipeAccent(recipe);
  return (
    <button
      type="button"
      className={cx("vs-recipeCard", selected && "is-selected")}
      style={{ "--vs-card-accent": cardAccent }}
      onClick={() => onSelect(recipe)}
      aria-pressed={selected}
      data-recipe-key={recipe.key}
    >
      <RecipeThumbnail recipe={recipe} compact />
      <span className="vs-recipeTop">
        <span className="vs-recipeIcon">
          <AccentIcon size={16} />
        </span>
        <span className="vs-recipeTitle">
          <strong>{copy.title}</strong>
          <small>{copy.outcome}</small>
        </span>
        <span className="vs-selectedMark" aria-hidden="true">{selected ? <Check size={14} /> : null}</span>
      </span>

      <span className="vs-cardGrid">
        <span><b>Members</b>{copy.memberBehavior.slice(0, 3).join(" · ")}</span>
        <span><b>Owner</b>{copy.ownerControls.slice(0, 3).join(" · ")}</span>
      </span>

      <span className="vs-cardText"><b>Best for</b>{copy.bestFor}</span>
      <span className="vs-cardText"><b>Not for</b>{copy.notFor}</span>

      <span className="vs-chipRow">
        {(recipe.supportSystems || []).slice(0, 4).map((system) => (
          <span className="vs-chip" key={system.key}>{system.label}</span>
        ))}
      </span>

      <span className="vs-labelRow">
        <span className="vs-choiceLabel is-structural">{copy.structural}</span>
        <span className="vs-choiceLabel is-later">Can tune later</span>
      </span>
    </button>
  );
}

function RecipeThumbnail({ recipe, compact = false }) {
  const kind = recipe?.key || "generic";
  const copy = getRecipeCopy(recipe);

  if (kind === "hearth") {
    return (
      <span className={cx("vs-thumb", compact && "is-compact", "is-hearth")}>
        <span className="vs-thumbBand">slow & golden</span>
        <span className="vs-thumbPrompt">What is one small good thing?</span>
        <span className="vs-thumbPresence"><i /> <i /> <i /> present</span>
      </span>
    );
  }
  if (kind === "open_hours") {
    return (
      <span className={cx("vs-thumb", compact && "is-compact", "is-openHours")}>
        <span className="vs-thumbBand">live ritual · closes in 4h</span>
        <span className="vs-thumbPrompt">Three words for today</span>
        <span className="vs-thumbPresence">Mon ● Wed ○ Fri ○</span>
      </span>
    );
  }
  if (kind === "channel_hub") {
    return (
      <span className={cx("vs-thumb", compact && "is-compact", "is-channel")}>
        <span className="vs-thumbRails"><i /> <i /> <i /></span>
        <span className="vs-thumbPrompt">#announcements</span>
        <span className="vs-thumbPresence">general · media · staff</span>
      </span>
    );
  }

  return (
    <span className={cx("vs-thumb", compact && "is-compact")}>
      <span className="vs-thumbBand">{copy.title}</span>
      <span className="vs-thumbPrompt">{copy.outcome}</span>
      <span className="vs-thumbPresence">{(recipe?.capabilities || []).slice(0, 3).map(formatKeyLabel).join(" · ")}</span>
    </span>
  );
}

function DynamicRecipeGallery({ recipes, activeRecipe, onSelect, catalogError }) {
  if (catalogError) return <div className="vs-callout is-error">{catalogError}</div>;
  if (!recipes.length) return <div className="vs-callout">Loading place kinds from the catalog…</div>;
  return (
    <div className="vs-recipeGallery" data-testid="dynamic-recipe-gallery">
      {recipes.map((recipe) => (
        <OutcomeRecipeCard
          key={`${recipe.archetypeKey}-${recipe.key}`}
          recipe={recipe}
          selected={activeRecipe?.key === recipe.key}
          onSelect={onSelect}
        />
      ))}
    </div>
  );
}

function ChoiceButton({ selected, onClick, title, description, meta, accent }) {
  return (
    <button
      type="button"
      className={cx("vs-choice", selected && "is-selected")}
      style={accent ? { "--vs-card-accent": accent } : undefined}
      onClick={onClick}
      aria-pressed={selected}
    >
      <span className="vs-choiceHead">
        <strong>{title}</strong>
        <span className="vs-selectedMark">{selected ? <Check size={14} /> : null}</span>
      </span>
      {description ? <span>{description}</span> : null}
      {meta ? <small>{meta}</small> : null}
    </button>
  );
}

// A Channel Hub Verse's structural layout. This is arrangement, not appearance:
// every layout keeps the same rooms, channels, messages, permissions, members,
// moderation, resources and Design Studio styling — only the shape of the room
// changes. The server independently validates the choice, so this control is an
// offer, never an authority.
//
// Native radios inside the cards keep the group to one tab stop with arrow-key
// movement, a programmatic group name from the <legend>, and a real checked
// state — none of which a button/aria-pressed grid gives for free.
function LayoutSelector({ value, onChange }) {
  return (
    <fieldset className="vs-layoutGroup" data-testid="channel-hub-layout-selector">
      <legend className="vs-inlineHead">
        <strong>Layout</strong>
      </legend>
      <p>Choose how the community and the conversation are arranged. The rooms, channels, members, and tools are the same in every layout.</p>
      <div className="vs-layoutGrid">
        {CHANNEL_HUB_LAYOUT_CATALOG.map((entry) => {
          const selected = value === entry.id;
          return (
            <label className="vs-layoutCard" key={entry.id} data-layout-id={entry.id}>
              <input
                type="radio"
                name="channel-hub-layout"
                value={entry.id}
                checked={selected}
                onChange={() => onChange(entry.id)}
              />
              <span className="vs-layoutHead">
                <strong>{entry.label}</strong>
                <span className="vs-layoutMark" aria-hidden="true">{selected ? <Check size={12} /> : null}</span>
              </span>
              <span>{entry.summary}</span>
              {entry.canonical ? <span className="vs-layoutDefault">Default</span> : null}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

// A Reader Verse's structural layout. Like the Channel Hub's, this is
// ARRANGEMENT, not appearance: every layout keeps the same works, topics,
// references, discussions, members, permissions and Design Studio styling —
// only the shape of the archive changes. The server independently validates the
// choice, so this control is an offer, never an authority.
//
// Native radios inside the cards keep the group to one tab stop with arrow-key
// movement, a programmatic group name from the <legend>, and a real checked
// state. Selection is stated in text and shape (the "Selected" word plus the
// check glyph), never in colour alone.
function ReaderLayoutSelector({ value, onChange }) {
  return (
    <fieldset className="vs-layoutGroup" data-testid="reader-layout-selector">
      <legend className="vs-inlineHead">
        <strong>Layout</strong>
      </legend>
      <p>
        Layout is chosen when the Verse is created and changes the structure of the Reader.
        Colours, type, and Reader surfaces remain editable in Design Studio.
      </p>
      <div className="vs-layoutGrid">
        {READER_LAYOUT_CATALOG.map((entry) => {
          const selected = value === entry.id;
          return (
            <label className="vs-layoutCard" key={entry.id} data-layout-id={entry.id}>
              <input
                type="radio"
                name="reader-layout"
                value={entry.id}
                checked={selected}
                onChange={() => onChange(entry.id)}
              />
              <span className="vs-layoutHead">
                <strong>{entry.label}</strong>
                <span className="vs-layoutMark" aria-hidden="true">{selected ? <Check size={12} /> : null}</span>
              </span>
              <span>{entry.summary}</span>
              <span className="vs-layoutBullets">
                {entry.highlights.map((line) => <span key={line}>{line}</span>)}
              </span>
              <span className="vs-layoutResponsive">
                <span><b>Desktop</b> {entry.responsive.desktop}</span>
                <span><b>Tablet</b> {entry.responsive.tablet}</span>
                <span><b>Phone</b> {entry.responsive.phone}</span>
              </span>
              {entry.canonical ? <span className="vs-layoutDefault">Default</span> : null}
              {selected ? <span className="vs-srOnly">Selected</span> : null}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

function ShowcaseLayoutSelector({ value, onChange }) {
  return (
    <fieldset className="vs-layoutGroup" data-testid="showcase-layout-selector">
      <legend className="vs-inlineHead"><strong>Layout</strong></legend>
      <p>
        Choose how visitors move through the Showcase. Works, permissions,
        materials, discussion, and Design Studio styling stay the same.
      </p>
      <div className="vs-layoutGrid">
        {SHOWCASE_LAYOUT_CATALOG.map((entry) => {
          const selected = value === entry.id;
          return (
            <label className="vs-layoutCard" key={entry.id} data-layout-id={entry.id}>
              <input
                type="radio"
                name="showcase-layout"
                value={entry.id}
                checked={selected}
                onChange={() => onChange(entry.id)}
              />
              <span className="vs-layoutHead">
                <strong>{entry.label}</strong>
                <span className="vs-layoutMark" aria-hidden="true">{selected ? <Check size={12} /> : null}</span>
              </span>
              <span>{entry.summary}</span>
              <span className="vs-layoutBullets">
                {entry.highlights.map((line) => <span key={line}>{line}</span>)}
              </span>
              <span className="vs-layoutResponsive">
                <span><b>Desktop</b> {entry.responsive.desktop}</span>
                <span><b>Tablet</b> {entry.responsive.tablet}</span>
                <span><b>Phone</b> {entry.responsive.phone}</span>
              </span>
              {entry.canonical ? <span className="vs-layoutDefault">Default</span> : null}
              {selected ? <span className="vs-srOnly">Selected</span> : null}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

function BehaviorConfigurator({
  activeRecipe,
  activeVariant,
  activeMode,
  activeStarter,
  setVariant,
  setMode,
  setRecipeStarter,
  setDesignProfile,
  behaviorProfile,
  setBehaviorProfile,
  recipeLayout,
  setRecipeLayout,
  readerLayout,
  setReaderLayout,
  showcaseLayout,
  setShowcaseLayout,
}) {
  if (!activeRecipe) return <div className="vs-callout">Choose a kind of place first.</div>;
  const variants = activeRecipe.variants || [];
  const modes = activeRecipe.modes || [];
  const starters = activeRecipe.starters || [];
  const singleRoom = isSingleRoomRecipe(activeRecipe);

  const chooseVariant = (item) => {
    setVariant(item.key);
    setMode(getDefaultMode(activeRecipe, item));
    if (item.defaultStarter) setRecipeStarter(item.defaultStarter);
    setDesignProfile(getDefaultDesignProfile(activeRecipe, item));
  };

  const recipeKey = activeRecipe.key;
  const heading = recipeKey === "channel_hub" ? "Set the community shape" : "Set the member loop";

  return (
    <div className="vs-sectionStack">
      <section className="vs-block">
        <div className="vs-blockHead">
          <SlidersHorizontal size={17} />
          <div>
            <h3>{heading}</h3>
            <p>
              {singleRoom
                ? "These choices shape the shared room members enter on day one."
                : "These choices shape how members move, gather, and participate on day one."}
            </p>
          </div>
        </div>
        {variants.length ? (
          <div className="vs-choiceGrid">
            {variants.map((item) => (
              <ChoiceButton
                key={item.key}
                selected={activeVariant?.key === item.key}
                onClick={() => chooseVariant(item)}
                title={item.userFacingName || item.label || formatKeyLabel(item.key)}
                description={item.useCase || item.shortDescription}
                meta={item.bestFor ? `Best for: ${item.bestFor}` : item.menu?.recommendedFor}
                accent={item.visual?.accent}
              />
            ))}
          </div>
        ) : (
          <CapabilityControls activeRecipe={activeRecipe} />
        )}
      </section>

      {recipeKey === CHANNEL_HUB_LAYOUT_RECIPE_KEY ? (
        <section className="vs-block">
          <LayoutSelector value={recipeLayout} onChange={setRecipeLayout} />
        </section>
      ) : null}

      {recipeKey === READER_LAYOUT_RECIPE_KEY ? (
        <section className="vs-block">
          <ReaderLayoutSelector value={readerLayout} onChange={setReaderLayout} />
        </section>
      ) : null}

      {recipeKey === SHOWCASE_LAYOUT_RECIPE_KEY ? (
        <section className="vs-block">
          <ShowcaseLayoutSelector value={showcaseLayout} onChange={setShowcaseLayout} />
        </section>
      ) : null}

      {modes.length > 1 ? (
        <section className="vs-block">
          <h3>{recipeKey === "channel_hub" ? "Community size" : "Participation style"}</h3>
          <div className="vs-segmentRow">
            {modes.map((item) => (
              <button
                type="button"
                key={item.key}
                className={cx("vs-segment", activeMode?.key === item.key && "is-on")}
                onClick={() => setMode(item.key)}
              >
                {item.userFacingName || item.label || formatKeyLabel(item.key)}
              </button>
            ))}
          </div>
        </section>
      ) : null}

      {starters.length ? (
        <section className="vs-block">
          <h3>Day-one setup</h3>
          <div className="vs-choiceGrid">
            {starters.map((item) => (
              <ChoiceButton
                key={item.key}
                selected={activeStarter?.key === item.key}
                onClick={() => setRecipeStarter(item.key)}
                title={item.userFacingName || item.label || formatKeyLabel(item.key)}
                description={item.shortDescription || item.longDescription}
                meta={singleRoom ? "Single shared room" : `${item.roomCount || 0} rooms · ${item.channelCount || 0} channels`}
                accent={item.visual?.accent}
              />
            ))}
          </div>
        </section>
      ) : null}

      <section className="vs-block">
        <h3>Participation tuning</h3>
        <div className="vs-controlList">
          <SegmentControl
            label="Participation feel"
            description="Choose whether the member loop opens quiet or active."
            value={behaviorProfile.energy}
            options={[
              { key: "quiet", label: "Quiet" },
              { key: "balanced", label: "Balanced" },
              { key: "active", label: "Active" },
            ]}
            onChange={(value) => setBehaviorProfile((prev) => ({ ...prev, energy: value }))}
          />
          <SegmentControl
            label={recipeKey === "channel_hub" ? "Conversation density" : "Response shape"}
            description={recipeKey === "channel_hub" ? "Tune whether the community starts compact or busy." : "Tune how lightweight the first response should feel."}
            value={behaviorProfile.response}
            options={[
              { key: "tap", label: "Tap" },
              { key: "short", label: "Short" },
              { key: "open", label: "Open" },
            ]}
            onChange={(value) => setBehaviorProfile((prev) => ({ ...prev, response: value }))}
          />
          <ToggleControl
            label="Start with stricter access checks"
            description="The preview shows owner moderation and access surfaces."
            checked={behaviorProfile.supportVisible}
            onChange={(checked) => setBehaviorProfile((prev) => ({ ...prev, supportVisible: checked }))}
          />
        </div>
      </section>
    </div>
  );
}

function CapabilityControls({ activeRecipe }) {
  const capabilities = activeRecipe?.capabilities || [];
  return (
    <div className="vs-capabilityGrid">
      {capabilities.slice(0, 8).map((key) => {
        const block = GENERIC_CAPABILITY_BLOCKS[key] || { title: formatKeyLabel(key), body: "This capability is attached to the launch shape." };
        return (
          <div className="vs-capabilityCard" key={key}>
            <strong>{block.title}</strong>
            <span>{block.body}</span>
          </div>
        );
      })}
    </div>
  );
}

function SegmentControl({ label, description, value, options, onChange }) {
  return (
    <div className="vs-controlRow">
      <div>
        <strong>{label}</strong>
        <span>{description}</span>
      </div>
      <div className="vs-segmented" role="group" aria-label={label}>
        {options.map((item) => (
          <button
            type="button"
            key={item.key}
            className={cx(value === item.key && "is-on")}
            onClick={() => onChange(item.key)}
          >
            {item.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function ToggleControl({ label, description, checked, onChange }) {
  return (
    <div className="vs-controlRow">
      <div>
        <strong>{label}</strong>
        <span>{description}</span>
      </div>
      <button
        type="button"
        className={cx("vs-toggle", checked && "is-on")}
        onClick={() => onChange(!checked)}
        aria-pressed={checked}
        aria-label={label}
      >
        <span />
      </button>
    </div>
  );
}

function LookAndFeel({
  catalog,
  activeRecipe,
  activeVariant,
  designProfile,
  setDesignProfile,
  lookProfile,
  setLookProfile,
}) {
  const controls = Object.keys(activeRecipe?.designControls || {});
  const primaryControls = controls.length ? controls : ["palette", "surface", "density", "typography"];
  const accent = recipeAccent(activeRecipe, activeVariant);

  return (
    <div className="vs-sectionStack">
      {activeRecipe?.designPresets?.length ? (
        <section className="vs-block">
          <div className="vs-blockHead">
            <Palette size={17} />
            <div>
              <h3>Design starting point</h3>
              <p>Pick a safe look for this kind of place. You can tune these later in Command Panel.</p>
            </div>
          </div>
          <div className="vs-choiceGrid">
            {activeRecipe.designPresets.map((preset) => {
              const selected = JSON.stringify(normalizeDesignProfile(designProfile)) === JSON.stringify(normalizeDesignProfile(preset.designProfile));
              return (
                <ChoiceButton
                  key={preset.key}
                  selected={selected}
                  onClick={() => setDesignProfile(normalizeDesignProfile(preset.designProfile))}
                  title={preset.label || formatKeyLabel(preset.key)}
                  description={preset.description || preset.bestFor}
                  meta="Can change later in Command Panel"
                  accent={preset.previewTokens?.accent || accent}
                />
              );
            })}
          </div>
        </section>
      ) : null}

      <section className="vs-block">
        <h3>Safe design controls</h3>
        <div className="vs-designControls">
          {primaryControls.map((control) => {
            const options = getAllowedDesignOptions(catalog, activeRecipe, control);
            if (!options.length) return null;
            if (control === "palette") {
              return (
                <div className="vs-designControl" key={control}>
                  <div className="vs-inlineHead">
                    <strong>Palette</strong>
                    <span>Can change later</span>
                  </div>
                  <div className="vs-swatchGrid">
                    {options.slice(0, 6).map((item) => (
                      <button
                        type="button"
                        key={item.key}
                        className={cx("vs-swatch", designProfile?.palette === item.key && "is-on")}
                        style={{ background: designOptionAccent(catalog, "palette", item.key, item.accent || accent) }}
                        onClick={() => setDesignProfile((prev) => normalizeDesignProfile({ ...prev, palette: item.key }))}
                        aria-label={`Palette ${item.label || formatKeyLabel(item.key)}`}
                      >
                        <span>{item.label || formatKeyLabel(item.key)}</span>
                        <i>{designProfile?.palette === item.key ? <Check size={12} /> : null}</i>
                      </button>
                    ))}
                  </div>
                </div>
              );
            }
            return (
              <div className="vs-designControl" key={control}>
                <div className="vs-inlineHead">
                  <strong>{formatKeyLabel(control)}</strong>
                  <span>Can change later</span>
                </div>
                <div className="vs-segmentRow">
                  {options.map((item) => (
                    <button
                      type="button"
                      key={item.key}
                      className={cx("vs-segment", designProfile?.[control] === item.key && "is-on")}
                      onClick={() => setDesignProfile((prev) => normalizeDesignProfile({ ...prev, [control]: item.key }))}
                    >
                      {item.label || formatKeyLabel(item.key)}
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section className="vs-block">
        <h3>Motion and empty-state feel</h3>
        <div className="vs-controlList">
          <SegmentControl
            label="Motion"
            description="Controls how lively the preview feels while keeping reduced-motion users safe."
            value={lookProfile.motion}
            options={[
              { key: "still", label: "Still" },
              { key: "soft", label: "Soft" },
              { key: "live", label: "Live" },
            ]}
            onChange={(value) => setLookProfile((prev) => ({ ...prev, motion: value }))}
          />
          <SegmentControl
            label="Empty state"
            description="Choose how a fresh place feels before members arrive."
            value={lookProfile.emptyState}
            options={[
              { key: "calm", label: "Calm" },
              { key: "guided", label: "Guided" },
              { key: "active", label: "Active" },
            ]}
            onChange={(value) => setLookProfile((prev) => ({ ...prev, emptyState: value }))}
          />
        </div>
      </section>

      <ChangeLaterPanel activeRecipe={activeRecipe} />
    </div>
  );
}

function SupportSystemsPanel({ activeRecipe, compact = false }) {
  const recipeSystems = activeRecipe?.supportSystems || [];
  const ownerSystems = recipeSystems.filter((item) => ["owner", "design", "insight"].includes(item.category));
  const kindSystems = recipeSystems.filter((item) => !["owner", "design", "insight", "safety"].includes(item.category));
  const safetySystems = recipeSystems.filter((item) => item.category === "safety");

  const groups = [
    {
      key: "required",
      label: "Required Rora systems",
      rows: [
        { key: "identity", label: "Identity & membership", description: "Accounts, membership, and roles attach automatically.", status: "platform" },
        { key: "routing", label: "Routing", description: "People land on the compiled home for this place.", status: "platform" },
        { key: "safety", label: "Safety floor", description: "Baseline policy and reporting remain on.", status: "included" },
      ],
    },
    {
      key: "kind",
      label: "Place systems",
      rows: kindSystems.map((item) => ({ ...item, status: "included" })),
    },
    {
      key: "owner",
      label: "Owner tools",
      rows: [
        ...ownerSystems.map((item) => ({ ...item, status: item.category === "owner" ? "included" : "optional" })),
        { key: "members", label: "Members", description: "Member directory and invite management continue in Command Panel.", status: "included" },
      ],
    },
    {
      key: "managed",
      label: "Platform-managed / future",
      rows: [
        ...safetySystems.map((item) => ({ ...item, status: "platform" })),
        { key: "recommendations", label: "Recommendations", description: "Discovery expansion is platform-managed.", status: "deferred" },
      ],
    },
  ].filter((group) => group.rows.length > 0);

  return (
    <div className={cx("vs-supportPanel", compact && "is-compact")} data-testid="support-systems-panel">
      {groups.map((group) => (
        <section className="vs-supportGroup" key={group.key}>
          <h4>{group.label}</h4>
          <div className="vs-supportRows">
            {group.rows.slice(0, compact ? 3 : undefined).map((row) => (
              <div className="vs-supportRow" key={`${group.key}-${row.key}`}>
                <span>
                  <strong>{row.label}</strong>
                  <small>{row.description}</small>
                </span>
                <StatusChip status={row.status}>
                  {row.status === "included" ? "Included" : row.status === "optional" ? "Optional" : row.status === "platform" ? "Managed" : "Deferred"}
                </StatusChip>
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

function AccessSafety({ activeRecipe, privacy, setPrivacy }) {
  const publicSupported = activeRecipe?.key === "channel_hub" || recipeHasCapability(activeRecipe, "roomsChannels");
  return (
    <div className="vs-sectionStack">
      <section className="vs-block">
        <div className="vs-blockHead">
          <ShieldCheck size={17} />
          <div>
            <h3>Who can enter</h3>
            <p>Access starts simple. More detailed member and moderation controls continue after creation.</p>
          </div>
        </div>
        <div className="vs-choiceGrid">
          {PRIVACY_OPTIONS.map((option) => {
            const Icon = option.icon;
            const disabled = option.key === "public" && !publicSupported;
            return (
              <button
                type="button"
                className={cx("vs-accessCard", privacy === option.key && "is-selected", disabled && "is-disabled")}
                key={option.key}
                onClick={() => !disabled && setPrivacy(option.key)}
                disabled={disabled}
                aria-pressed={privacy === option.key}
              >
                <span className="vs-accessIcon"><Icon size={16} /></span>
                <strong>{option.label}</strong>
                <span>{disabled ? "Not supported for this day-one shape." : option.consequence}</span>
                <span className="vs-selectedMark">{privacy === option.key ? <Check size={14} /> : null}</span>
              </button>
            );
          })}
        </div>
      </section>

      <section className="vs-block">
        <h3>Safety level</h3>
        <div className="vs-controlList">
          <SegmentControl
            label="Member permissions"
            description="Day one starts with member-safe defaults; deeper roles continue in Command Panel."
            value="members"
            options={[
              { key: "members", label: "Members" },
              { key: "moderated", label: "Moderated" },
            ]}
            onChange={() => {}}
          />
          <SegmentControl
            label="Moderation level"
            description="Reporting and owner review are attached at launch."
            value="standard"
            options={[
              { key: "standard", label: "Standard" },
              { key: "stricter", label: "Stricter" },
            ]}
            onChange={() => {}}
          />
        </div>
      </section>

      <SupportSystemsPanel activeRecipe={activeRecipe} />
    </div>
  );
}

function ChangeLaterPanel({ activeRecipe }) {
  const single = isSingleRoomRecipe(activeRecipe);
  return (
    <section className="vs-changePanel">
      <div>
        <h3>Can change later</h3>
        <p>Design, prompts, mood, access, members, support visibility, and setup tasks continue in Command Panel.</p>
      </div>
      <div>
        <h3>Structural choice</h3>
        <p>{single ? "The single-room shape is the foundation of this place." : "The room-and-channel shape is the foundation of this place."}</p>
      </div>
    </section>
  );
}

function CommandPanelHandoffCard() {
  return (
    <section className="vs-handoff" data-testid="command-panel-handoff-card">
      <TerminalSquare size={18} />
      <div>
        <h3>After creation</h3>
        <p>The new place opens at its compiled home and Command Panel Setup continues the launch checklist.</p>
      </div>
    </section>
  );
}

function LaunchReview({
  activeRecipe,
  activeVariant,
  activeStarter,
  livePreview,
  livePreviewError,
  privacy,
  recipeLayout,
  readerLayout,
  showcaseLayout,
  create,
  creating,
  error,
}) {
  const progress = livePreview?.progressBuild || {};
  const generated = progress.generated || {};
  const explanation = progress.userExplanation || {};
  const single = isSingleRoomRecipe(activeRecipe, livePreview);
  const runtimeLine = explanation.launchState
    || (single
      ? "Launches as one shared room with the selected member loop and owner setup tasks."
      : "Launches with a structured community shape and owner setup tasks.");
  const tasks = generated.firstRunTasks || livePreview?.summary?.firstRunTasks || [];
  // Each layout-bearing recipe names the selection through its OWN catalogue.
  const layoutLabel = activeRecipe?.key === CHANNEL_HUB_LAYOUT_RECIPE_KEY
    ? channelHubLayoutLabel(recipeLayout)
    : activeRecipe?.key === READER_LAYOUT_RECIPE_KEY
      ? readerLayoutLabel(readerLayout)
      : activeRecipe?.key === SHOWCASE_LAYOUT_RECIPE_KEY
        ? showcaseLayoutLabel(showcaseLayout)
        : null;

  return (
    <div className="vs-sectionStack">
      <section className="vs-launchHero">
        <span className="vs-launchBadge">Day-one preview</span>
        <h3>{getRecipeTitle(activeRecipe)} will open as {activeVariant?.userFacingName || activeVariant?.label || "the selected shape"}</h3>
        <p>{runtimeLine}</p>
      </section>

      {livePreviewError ? <div className="vs-callout is-error">{livePreviewError}</div> : null}
      {Array.isArray(livePreview?.warnings) && livePreview.warnings.length ? (
        <div className="vs-callout is-warn">
          {livePreview.warnings.map((warning) => String(warning).replace(/[_-]+/g, " ")).join(" · ")}
        </div>
      ) : null}
      {Array.isArray(livePreview?.errors) && livePreview.errors.length ? (
        <div className="vs-callout is-error">
          {livePreview.errors.map((warning) => String(warning).replace(/[_-]+/g, " ")).join(" · ")}
        </div>
      ) : null}

      <section className="vs-launchGrid">
        <div className="vs-block">
          <h3>Members see</h3>
          <p>{explanation.memberExperience || getRecipeCopy(activeRecipe).memberBehavior.join(", ")}</p>
        </div>
        <div className="vs-block">
          <h3>Owner controls</h3>
          <p>{explanation.ownerExperience || getRecipeCopy(activeRecipe).ownerControls.join(", ")}</p>
        </div>
        <div className="vs-block">
          <h3>Access</h3>
          <p>{privacy === "invite_only" ? "Invite-only launch." : privacy === "public" ? "Public launch where supported." : "Unlisted launch with link-based entry."}</p>
        </div>
        <div className="vs-block">
          <h3>Day-one setup</h3>
          <p>{activeStarter?.userFacingName || activeStarter?.label || "Selected setup"} continues in Command Panel.</p>
        </div>
        {layoutLabel ? (
          <div className="vs-block" data-testid="channel-hub-layout-summary" data-role="recipe-layout-summary">
            <h3>Layout</h3>
            <p>{layoutLabel}</p>
          </div>
        ) : null}
      </section>

      {tasks.length ? (
        <section className="vs-block">
          <h3>Setup checklist</h3>
          <div className="vs-taskList">
            {tasks.slice(0, 6).map((task, index) => (
              <div className="vs-task" key={task.key || task.id || index}>
                <span className="vs-taskBox"><Check size={12} /></span>
                <span>{task.label || task.title || formatKeyLabel(task.key || `Task ${index + 1}`)}</span>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      <SupportSystemsPanel activeRecipe={activeRecipe} compact />
      <ChangeLaterPanel activeRecipe={activeRecipe} />
      <CommandPanelHandoffCard />

      {error ? <div className="vs-callout is-error">{error}</div> : null}
      <button type="button" className="vs-createButton" onClick={create} disabled={creating} data-testid="verse-studio-create">
        {creating ? "Creating…" : "Create my Verse"}
      </button>
    </div>
  );
}

function LivePreviewPanel({
  catalog,
  activeRecipe,
  activeVariant,
  activeStarter,
  activeMode,
  name,
  slug,
  tagline,
  description,
  privacy,
  livePreview,
  livePreviewError,
  previewRole,
  setPreviewRole,
  previewDevice,
  setPreviewDevice,
  designProfile,
  lookProfile,
}) {
  const recipeKey = activeRecipe?.key || "generic";
  const hasRecipe = Boolean(activeRecipe);
  const isPhone = previewDevice === "mobile";
  const designState = getPreviewDesignState(catalog, activeRecipe, activeVariant, designProfile);
  const previewStyle = {
    "--vs-preview-accent": designState.accent,
    "--vs-preview-accent-soft": designState.accentSoft,
    "--vs-preview-accent-line": designState.accentLine,
    "--vs-preview-accent-ink": designState.accentInk,
    "--vs-card-accent": designState.accent,
  };
  const deviceClassName = cx(
    "vs-device",
    isPhone && "is-phone",
    `is-surface-${designState.surface}`,
    `is-density-${designState.density}`,
    `is-type-${designState.typography}`,
    `is-motion-${lookProfile.motion}`,
    `is-empty-${lookProfile.emptyState}`,
  );
  return (
    <aside className="vs-previewPane" data-testid="live-preview-panel">
      <div className="vs-previewHead">
        <div>
          <span>Live Preview</span>
          <strong>{hasRecipe ? getRecipeTitle(activeRecipe) : "Verse preview"}</strong>
        </div>
        <div className="vs-previewToggles">
          <button type="button" className={cx(previewRole === "member" && "is-on")} onClick={() => setPreviewRole("member")} aria-label="Preview member view">
            <Eye size={14} /> Member
          </button>
          <button type="button" className={cx(previewRole === "owner" && "is-on")} onClick={() => setPreviewRole("owner")} aria-label="Preview owner view">
            <ShieldCheck size={14} /> Owner
          </button>
        </div>
      </div>

      <div className="vs-previewDeviceToggle">
        <button type="button" className={cx(previewDevice === "desktop" && "is-on")} onClick={() => setPreviewDevice("desktop")} aria-label="Desktop preview">
          <Monitor size={14} /> Desktop
        </button>
        <button type="button" className={cx(previewDevice === "mobile" && "is-on")} onClick={() => setPreviewDevice("mobile")} aria-label="Mobile preview">
          <Smartphone size={14} /> Mobile
        </button>
      </div>

      <div className="vs-previewScroll">
        <div
          className={deviceClassName}
          style={previewStyle}
          data-palette={designProfile?.palette || ""}
          data-surface={designState.surface}
          data-density={designState.density}
          data-typography={designState.typography}
          data-motion={lookProfile.motion}
          data-empty-state={lookProfile.emptyState}
        >
          <div className="vs-deviceTop">
            <span className="vs-deviceDot" />
            <strong>{name || "Your Verse"}</strong>
            <span>{privacy.replace("_", " ")}</span>
          </div>
          <div className="vs-deviceBody" tabIndex={0} aria-label="Scrollable Verse preview">
            <div className="vs-previewIdentity">
              {hasRecipe ? <RecipeThumbnail recipe={activeRecipe} /> : <DefaultVerseThumbnail />}
              <div>
                <h3>{name || "Your Verse"}</h3>
                <p>{tagline || description || (hasRecipe ? getRecipeOutcome(activeRecipe) : "A place taking shape before you choose how it works.")}</p>
                <small>rora.app/verse/{slug || "your-slug"}</small>
              </div>
            </div>

            {!hasRecipe ? (
              <DefaultVersePreview name={name} description={description} lookProfile={lookProfile} />
            ) : recipeKey === "channel_hub" ? (
              <ChannelHubPreview role={previewRole} activeStarter={activeStarter} activeMode={activeMode} lookProfile={lookProfile} />
            ) : (
              <GenericRecipePreview role={previewRole} activeRecipe={activeRecipe} lookProfile={lookProfile} />
            )}
          </div>
        </div>
      </div>

      <div className="vs-previewFoot">
        {livePreviewError ? (
          <span>{livePreviewError}</span>
        ) : livePreview?.ok ? (
          <span>{lookProfile.motion === "live" ? "Live motion" : "Preview synced"} · {designState.paletteLabel} · {formatKeyLabel(designState.surface)} · {formatKeyLabel(designState.typography)}</span>
        ) : (
          <span>Preview updates after naming the place.</span>
        )}
      </div>
    </aside>
  );
}

function DefaultVerseThumbnail() {
  return (
    <span className="vs-thumb is-neutral">
      <span className="vs-thumbBand">preview</span>
      <span className="vs-thumbPrompt">Name, description, and address</span>
      <span className="vs-thumbPresence">kind not selected</span>
    </span>
  );
}

function DefaultVersePreview({ name, description, lookProfile }) {
  return (
    <>
      <div className="vs-moodBand is-neutral">{name ? "Identity preview is live" : "Start with a name"}</div>
      <div className="vs-previewCard is-prompt">
        <span>PLACE SUMMARY</span>
        <strong>{name || "Your Verse"}</strong>
        <p>{description || "Add a description, then choose what kind of place this becomes."}</p>
        <div className="vs-previewChips">
          <i>name</i><i>description</i><i>address</i>
        </div>
      </div>
      <div className="vs-previewRows">
        <div><span className="vs-avatarDot" /> The entry card updates as you type</div>
        {lookProfile.emptyState === "active" ? <div><span className="vs-avatarDot" /> Member loop unlocks after kind selection</div> : null}
      </div>
    </>
  );
}

function ChannelHubPreview({ role, activeStarter, activeMode, lookProfile }) {
  const rooms = activeStarter?.rooms?.length
    ? activeStarter.rooms
    : [
      { name: "Welcome", channels: [{ name: "start-here" }, { name: "rules" }] },
      { name: "Community", channels: [{ name: "general" }, { name: "drops" }] },
    ];
  return (
    <>
      <div className="vs-channelShell">
        <div className="vs-channelRail">
          {rooms.slice(0, 4).map((room) => <span key={room.slug || room.name}>{room.name}</span>)}
        </div>
        <div className="vs-channelCenter">
          <strong>#general</strong>
          <div className="vs-previewRows">
            <div><span className="vs-avatarDot" /> Welcome in.</div>
            <div><span className="vs-avatarDot" /> Drop your first note here.</div>
            {lookProfile.emptyState === "active" ? <div><span className="vs-avatarDot" /> New member request waiting</div> : null}
          </div>
          <small>{activeMode?.label || "Member community"} · access checks on</small>
        </div>
      </div>
      {role === "owner" ? (
        <OwnerActionStrip actions={["Manage rooms", "Review access", "Open reports", "Invite"]} />
      ) : null}
    </>
  );
}

function GenericRecipePreview({ role, activeRecipe, lookProfile }) {
  const capabilities = activeRecipe?.capabilities?.length ? activeRecipe.capabilities : ["commandPanelSetup", "designControls"];
  return (
    <>
      <div className="vs-previewCard is-prompt">
        <span>MEMBER LOOP</span>
        <strong>{getRecipeOutcome(activeRecipe)}</strong>
      </div>
      <div className="vs-capabilityGrid is-preview">
        {capabilities.slice(0, 4).map((key) => {
          const block = GENERIC_CAPABILITY_BLOCKS[key] || { title: formatKeyLabel(key), body: "Attached to this launch shape." };
          return (
            <div className="vs-capabilityCard" key={key}>
              <strong>{block.title}</strong>
              <span>{block.body}</span>
            </div>
          );
        })}
      </div>
      {lookProfile.emptyState === "active" ? (
        <div className="vs-previewRows">
          <div><span className="vs-avatarDot" /> First member action is ready</div>
        </div>
      ) : null}
      {role === "owner" ? <OwnerActionStrip actions={["Open setup", "Tune design", "Invite", "Review safety"]} /> : null}
    </>
  );
}

function OwnerActionStrip({ actions }) {
  return (
    <div className="vs-ownerStrip">
      <span><TerminalSquare size={13} /> Owner actions</span>
      <div>{actions.map((action) => <i key={action}>{action}</i>)}</div>
    </div>
  );
}

function MobilePreviewDrawer({ open, onClose, children }) {
  if (!open) return null;
  return (
    <div className="vs-mobileDrawer" role="dialog" aria-modal="true" aria-label="Live preview">
      <div className="vs-mobileDrawerBackdrop" onClick={onClose} />
      <div className="vs-mobileDrawerPanel">
        <button type="button" className="vs-mobileGrab" onClick={onClose} aria-label="Close preview drawer" />
        {children}
      </div>
    </div>
  );
}

export default function VerseCreatorFlow({ onClose }) {
  const navigate = useNavigate();
  useBodyScrollLock(true);

  const [step, setStep] = useState(1);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");

  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugManual, setSlugManual] = useState(false);
  const [slugStatus, setSlugStatus] = useState(null);
  const slugCheckRef = useRef(null);
  const [tagline, setTagline] = useState("");
  const [description, setDescription] = useState("");
  const [privacy, setPrivacy] = useState("invite_only");

  const [catalog, setCatalog] = useState(null);
  const [catalogError, setCatalogError] = useState("");

  const [archetype, setArchetype] = useState("hybrid_club");
  const [recipe, setRecipe] = useState(null);
  const [variant, setVariant] = useState(null);
  const [mode, setMode] = useState(null);
  const [recipeStarter, setRecipeStarter] = useState(null);
  // Channel Hub-only structural layout. It defaults to the canonical
  // arrangement, is reset the moment the chosen recipe is not Channel Hub, and
  // never reaches another recipe's payload.
  const [recipeLayout, setRecipeLayout] = useState(CHANNEL_HUB_CANONICAL_LAYOUT);
  // Reader-only structural layout, kept in its OWN state beside the Channel
  // Hub's. It defaults to the canonical Ink Archive, is reset the moment the
  // chosen recipe is not Reader, and never reaches another recipe's payload.
  const [readerLayout, setReaderLayout] = useState(READER_CANONICAL_LAYOUT);
  const [showcaseLayout, setShowcaseLayout] = useState(SHOWCASE_CANONICAL_LAYOUT);
  const [styleProfile, setStyleProfile] = useState("social_dark");
  const [designProfile, setDesignProfile] = useState({});
  const [behaviorProfile, setBehaviorProfile] = useState({
    energy: "balanced",
    response: "short",
    supportVisible: true,
  });
  const [lookProfile, setLookProfile] = useState({
    motion: "soft",
    emptyState: "guided",
  });

  const [livePreview, setLivePreview] = useState(null);
  const [livePreviewError, setLivePreviewError] = useState("");
  const previewRef = useRef(null);

  const [previewRole, setPreviewRole] = useState("member");
  const [previewDevice, setPreviewDevice] = useState("desktop");
  const [mobilePreviewOpen, setMobilePreviewOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await axios.get("/verses/builder/catalog");
        if (!cancelled) setCatalog(res.data?.catalog || null);
      } catch (err) {
        if (!cancelled) setCatalogError(err?.response?.data?.error || "Could not load the place catalog.");
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const recipes = useMemo(() => flattenRecipes(catalog), [catalog]);
  const activeRecipe = useMemo(
    () => recipes.find((item) => item.key === recipe) || null,
    [recipe, recipes],
  );
  const activeVariant = useMemo(
    () => (activeRecipe?.variants || []).find((item) => item.key === variant) || getDefaultVariant(activeRecipe),
    [activeRecipe, variant],
  );
  const activeMode = useMemo(
    () => (activeRecipe?.modes || []).find((item) => item.key === mode) || null,
    [activeRecipe, mode],
  );
  const activeStarter = useMemo(
    () => (activeRecipe?.starters || []).find((item) => item.key === recipeStarter) || null,
    [activeRecipe, recipeStarter],
  );

  const selectRecipe = useCallback((nextRecipe) => {
    if (!nextRecipe) return;
    const nextVariant = getDefaultVariant(nextRecipe);
    setArchetype(nextRecipe.archetypeKey || "hybrid_club");
    setRecipe(nextRecipe.key);
    setStyleProfile(nextRecipe.archetypeDefaults?.styleProfile || "social_dark");
    setVariant(nextVariant?.key || null);
    setMode(getDefaultMode(nextRecipe, nextVariant));
    setRecipeStarter(getDefaultStarter(nextRecipe, nextVariant));
    setDesignProfile(getDefaultDesignProfile(nextRecipe, nextVariant));
    // Leaving Channel Hub discards the Channel Hub-only choice; returning to it
    // starts from the canonical default again. Either way the value can never
    // leak into another recipe's create payload. The Reader's own choice follows
    // exactly the same rule.
    setRecipeLayout(CHANNEL_HUB_CANONICAL_LAYOUT);
    setReaderLayout(READER_CANONICAL_LAYOUT);
    setShowcaseLayout(SHOWCASE_CANONICAL_LAYOUT);
  }, []);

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

  const singleRoom = activeRecipe ? isSingleRoomRecipe(activeRecipe, livePreview) : true;
  const defaultSurface = activeRecipe?.defaultSurfaceKey || activeRecipe?.archetypeDefaults?.surface || "feed";
  const accentColor = recipeAccent(activeRecipe, activeVariant, livePreview?.progressBuild?.visual?.designTokens);

  const builderConfig = useMemo(() => ({
    name: name.trim(),
    slug,
    tagline: tagline.trim(),
    description: description.trim(),
    archetype,
    styleProfile,
    showcase: {
      title: name.trim(),
      description: description.trim() || tagline.trim(),
      heroImageUrl: "",
      backgroundImageUrl: "",
      browseAnimationUrl: "",
      stats: DEFAULT_SHOWCASE_STATS,
    },
    tone: "expressive",
    privacy,
    hero: { type: "palette", value: designProfile.palette || "dusk" },
    accent_color: accentColor || null,
    feedSort: "latest",
    features: {
      boards: recipeHasCapability(activeRecipe, "boards"),
      chat_room: recipeHasCapability(activeRecipe, "roomsChannels"),
      discovery_rail: false,
    },
    feedFamily: "text_image",
    feedCompositionMode: "text_first",
    layoutPreset: singleRoom ? "one_region" : "three_region",
    useDrawer: !singleRoom,
    navbarPreset: singleRoom ? "quiet" : "control",
    defaultSurface,
    navbar: { slots: { left: [{ type: "title" }], center: [], right: [{ type: "profile" }] } },
    ...(activeRecipe ? { recipe: activeRecipe.key } : {}),
    ...(activeVariant ? { variant: activeVariant.key } : {}),
    ...(activeMode ? { mode: activeMode.key } : (mode ? { mode } : {})),
    ...(activeStarter ? { recipeStarter: activeStarter.key } : {}),
    // Channel Hub-only. The key is absent from every other recipe's payload,
    // and an unregistered local value is never sent — the server rejects one
    // anyway, but the client must not offer it.
    ...(activeRecipe?.key === CHANNEL_HUB_LAYOUT_RECIPE_KEY && isRegisteredChannelHubLayoutId(recipeLayout)
      ? { recipeLayout }
      : {}),
    // Reader-only, under the identical rule and through the SAME create-request
    // field. The two are mutually exclusive by recipe, so only one can ever be
    // present, and an unregistered local value is never sent.
    ...(activeRecipe?.key === READER_LAYOUT_RECIPE_KEY && isRegisteredReaderLayoutId(readerLayout)
      ? { recipeLayout: readerLayout }
      : {}),
    ...(activeRecipe?.key === SHOWCASE_LAYOUT_RECIPE_KEY && isRegisteredShowcaseLayoutId(showcaseLayout)
      ? { recipeLayout: showcaseLayout }
      : {}),
    ...(Object.keys(designProfile || {}).length ? { designProfile } : {}),
    chatRooms: [],
  }), [
    accentColor,
    activeMode,
    activeRecipe,
    activeStarter,
    activeVariant,
    archetype,
    defaultSurface,
    description,
    designProfile,
    mode,
    name,
    privacy,
    readerLayout,
    recipeLayout,
    showcaseLayout,
    singleRoom,
    slug,
    styleProfile,
    tagline,
  ]);

  useEffect(() => {
    if (!name.trim() || !slug || slug.length < 2 || !activeRecipe) return;
    if (previewRef.current) clearTimeout(previewRef.current);
    previewRef.current = setTimeout(async () => {
      try {
        const res = await axios.post("/verses/builder/compile-preview", {
          template_key: INTERNAL_TEMPLATE_KEY,
          builder_config: builderConfig,
          currentStep: PREVIEW_STEP[step] || "review",
        });
        setLivePreview(res.data || null);
        setLivePreviewError("");
      } catch (err) {
        setLivePreview(null);
        setLivePreviewError(err?.response?.data?.message || err?.response?.data?.error || "Preview unavailable.");
      }
    }, 300);
    return () => {
      if (previewRef.current) clearTimeout(previewRef.current);
    };
  }, [activeRecipe, builderConfig, name, slug, step]);

  const canAdvance = useMemo(() => {
    if (step === 1) return name.trim().length >= 2 && slug.length >= 2 && slugStatus !== "taken";
    if (step === 2) return !!activeRecipe;
    return true;
  }, [activeRecipe, name, slug, slugStatus, step]);

  const goNext = useCallback(() => setStep((value) => Math.min(6, value + 1)), []);
  const goBack = useCallback(() => setStep((value) => Math.max(1, value - 1)), []);

  const create = useCallback(async () => {
    setCreating(true);
    setError("");
    try {
      const res = await axios.post("/verses/create", {
        template_key: INTERNAL_TEMPLATE_KEY,
        builder_config: builderConfig,
      });
      const createdVerse = res.data?.verse || {};
      const verseSlug = createdVerse.slug;
      onClose?.();
      if (verseSlug) {
        const compiledSurface = createdVerse.defaultSurface || null;
        navigate(compiledSurface ? `/verse/${verseSlug}/${compiledSurface}` : `/verse/${verseSlug}`, {
          state: {
            freshCreation: true,
            openCommandPanelSetup: true,
            recipeKey: createdVerse.recipeKey || activeRecipe?.key || null,
          },
        });
      }
    } catch (err) {
      const code = err?.response?.data?.code;
      if (code === "SLUG_TAKEN") {
        setError("That address is already taken. Choose another address.");
        setStep(1);
      } else if (code === "recipe_creation_retired") {
        setError(err?.response?.data?.message || "This recipe is no longer available for new Verses.");
        setRecipe(null);
        setStep(2);
      } else if (typeof code === "string" && code.startsWith("channel_hub_layout_")) {
        // The server refused the layout. Nothing was created, so fall back to
        // the canonical arrangement and send the owner back to the choice.
        setError(err?.response?.data?.error || "That layout is not available. The default layout was restored.");
        setRecipeLayout(CHANNEL_HUB_CANONICAL_LAYOUT);
        setStep(3);
      } else if (typeof code === "string" && code.startsWith("reader_layout_")) {
        // Same rule for the Reader's own layout authority.
        setError(err?.response?.data?.error || "That layout is not available. The default layout was restored.");
        setReaderLayout(READER_CANONICAL_LAYOUT);
        setStep(3);
      } else if (typeof code === "string" && code.startsWith("showcase_layout_")) {
        setError(err?.response?.data?.error || "That layout is not available. The default layout was restored.");
        setShowcaseLayout(SHOWCASE_CANONICAL_LAYOUT);
        setStep(3);
      } else {
        setError(err?.response?.data?.error || "Something went wrong. Try again.");
      }
      setCreating(false);
    }
  }, [activeRecipe?.key, builderConfig, navigate, onClose]);

  const renderStep = () => {
    if (step === 1) {
      return (
        <div className="vs-stepPanel">
          <h2>Name the place</h2>
          <p>Start with the identity people will see when they enter.</p>
          <label className="vs-field">
            <span>Verse name</span>
            <input
              className="vs-input is-large"
              value={name}
              onChange={(event) => setName(event.target.value.slice(0, 40))}
              placeholder="Ember House"
              autoFocus
            />
            <small>{name.length}/40</small>
          </label>
          <label className="vs-field">
            <span>Address</span>
            <div className="vs-slugField">
              <b>rora.app/verse/</b>
              <input
                value={slug}
                onChange={(event) => {
                  setSlugManual(true);
                  setSlug(event.target.value.replace(/[^a-z0-9-]/g, "").slice(0, 40));
                }}
                placeholder="ember-house"
              />
            </div>
            {slugStatus === "checking" ? <small>Checking address…</small> : null}
            {slugStatus === "available" ? <small className="is-ok">✓ Available</small> : null}
            {slugStatus === "taken" ? <small className="is-error">Address already taken</small> : null}
          </label>
          <label className="vs-field">
            <span>Tagline <em>optional</em></span>
            <input
              className="vs-input"
              value={tagline}
              onChange={(event) => setTagline(event.target.value.slice(0, 100))}
              placeholder="A warm room for daily check-ins"
            />
          </label>
          <label className="vs-field">
            <span>Description <em>optional</em></span>
            <textarea
              className="vs-textarea"
              value={description}
              onChange={(event) => setDescription(event.target.value.slice(0, 300))}
              placeholder="Tell members what kind of place they are stepping into."
              rows={4}
            />
            <small>{description.length}/300</small>
          </label>
        </div>
      );
    }

    if (step === 2) {
      return (
        <div className="vs-stepPanel">
          <h2>Choose the kind of place</h2>
          <p>Pick the member experience first. The catalog provides the structure, systems, and safe defaults.</p>
          <DynamicRecipeGallery
            recipes={recipes}
            activeRecipe={activeRecipe}
            onSelect={selectRecipe}
            catalogError={catalogError}
          />
        </div>
      );
    }

    if (step === 3) {
      return (
        <div className="vs-stepPanel">
          <h2>Shape how it works</h2>
          <p>Frame the day-one member loop without exposing internal build knobs.</p>
          <BehaviorConfigurator
            activeRecipe={activeRecipe}
            activeVariant={activeVariant}
            activeMode={activeMode}
            activeStarter={activeStarter}
            setVariant={setVariant}
            setMode={setMode}
            setRecipeStarter={setRecipeStarter}
            setDesignProfile={setDesignProfile}
            behaviorProfile={behaviorProfile}
            setBehaviorProfile={setBehaviorProfile}
            recipeLayout={recipeLayout}
            setRecipeLayout={setRecipeLayout}
            readerLayout={readerLayout}
            setReaderLayout={setReaderLayout}
            showcaseLayout={showcaseLayout}
            setShowcaseLayout={setShowcaseLayout}
          />
        </div>
      );
    }

    if (step === 4) {
      return (
        <div className="vs-stepPanel">
          <h2>Set look & feel</h2>
          <p>Use the safe design slice for this kind of place. The live preview updates as you tune it.</p>
          <LookAndFeel
            catalog={catalog}
            activeRecipe={activeRecipe}
            activeVariant={activeVariant}
            designProfile={designProfile}
            setDesignProfile={setDesignProfile}
            lookProfile={lookProfile}
            setLookProfile={setLookProfile}
          />
        </div>
      );
    }

    if (step === 5) {
      return (
        <div className="vs-stepPanel">
          <h2>Access & safety</h2>
          <p>Set entry expectations and see the systems attached at launch.</p>
          <AccessSafety activeRecipe={activeRecipe} privacy={privacy} setPrivacy={setPrivacy} />
        </div>
      );
    }

    return (
      <div className="vs-stepPanel">
        <h2>Launch preview</h2>
        <p>Review the member view, owner handoff, support systems, and what changes later.</p>
        <LaunchReview
          activeRecipe={activeRecipe}
          activeVariant={activeVariant}
          activeStarter={activeStarter}
          livePreview={livePreview}
          livePreviewError={livePreviewError}
          privacy={privacy}
          recipeLayout={recipeLayout}
          readerLayout={readerLayout}
          showcaseLayout={showcaseLayout}
          create={create}
          creating={creating}
          error={error}
        />
      </div>
    );
  };

  const preview = (
    <LivePreviewPanel
      catalog={catalog}
      activeRecipe={activeRecipe}
      activeVariant={activeVariant}
      activeStarter={activeStarter}
      activeMode={activeMode}
      name={name}
      slug={slug}
      tagline={tagline}
      description={description}
      privacy={privacy}
      livePreview={livePreview}
      livePreviewError={livePreviewError}
      previewRole={previewRole}
      setPreviewRole={setPreviewRole}
      previewDevice={previewDevice}
      setPreviewDevice={setPreviewDevice}
      designProfile={designProfile}
      lookProfile={lookProfile}
    />
  );

  const overlayMount = typeof document !== "undefined"
    ? (document.querySelector(".main-shell-root") || document.body)
    : null;

  const overlay = (
    <div
      className="vc-root vs-root"
      role="dialog"
      aria-modal="true"
      aria-label="Verse Studio"
      data-recipe-key={activeRecipe?.key || "none"}
      style={recipeThemeStyle(activeRecipe)}
    >
      <div className="vc-backdrop vs-backdrop" onClick={onClose} />
      <section className="vs-panel" data-testid="verse-studio">
        <header className="vs-topbar">
          <div>
            <span>Verse Studio</span>
            <strong>{stepTitle(step)}</strong>
          </div>
          <button type="button" className="vs-close" onClick={onClose} aria-label="Close Verse Studio">
            <X size={18} />
          </button>
        </header>
        <CreatorStepper step={step} onStep={setStep} />
        <MobileStepBar step={step} />

        <main className="vs-body">
          <section className="vs-workPane" tabIndex={0} aria-label="Verse creation steps">
            {error ? <div className="vs-error" role="alert">{error}</div> : null}
            {renderStep()}
          </section>
          <div className="vs-previewDesktop">{preview}</div>
        </main>

        <footer className="vs-footer">
          <button type="button" className="vs-footerPreview" onClick={() => setMobilePreviewOpen(true)}>
            <Eye size={15} /> Preview
          </button>
          <span className="vs-footerHint">
            {activeRecipe ? `${getRecipeTitle(activeRecipe)} · ${singleRoom ? "single shared room" : "structured community"}` : "Choose a kind to continue"}
          </span>
          {step > 1 ? (
            <button type="button" className="vs-footerButton" onClick={goBack}>
              <ChevronLeft size={16} /> Back
            </button>
          ) : null}
          {step < 6 ? (
            <button type="button" className="vs-footerButton is-primary" onClick={goNext} disabled={!canAdvance}>
              Next <ChevronRight size={16} />
            </button>
          ) : null}
        </footer>

        <MobilePreviewDrawer open={mobilePreviewOpen} onClose={() => setMobilePreviewOpen(false)}>
          {preview}
        </MobilePreviewDrawer>
      </section>
    </div>
  );

  return overlayMount ? createPortal(overlay, overlayMount) : overlay;
}
