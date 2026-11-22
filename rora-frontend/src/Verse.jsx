import useVerseFieldReveal from './platform/useVerseFieldReveal.js';
import useDismissLayer from "./platform/useDismissLayer.js";
import useVerseLiveStats from "./verses/useVerseLiveStats.js";
import { useVerseExitTransition } from "./verses/verseExitTransition.js";
// SELF-VERSE REBUILD — Phase 1 Boundary Banner (refreshed in Phase 10B)
// Owner: shared core
// Policy: Pure block renderer for both predefined and self-verse runs.
//   Layout payload IDs may be slugs, including on published self-verses.
//   Blocks and overlays receive only the provider's canonical runtime ID.
//   Presentation props must not override the authenticated coordinate.
// See: docs/self-verse-rebuild/phase-1/PHASE_1_OWNERSHIP_MAP.md
//      docs/self-verse-rebuild/phase-10/PHASE_10B_CLAUDE_REPAIR_PLAN.md

import { lazy, Suspense, useSyncExternalStore, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { MAIN_TABLET_MEDIA_QUERY } from './main/utils/tabletMedia.js';
import { readLayoutViewport, toLayoutLength } from "./displayScale/displayScale.js";
import blockPayload from "./blocks/blockPayload.js";
import BlockShell from "./blocks/blockShell.jsx";
import SelfVerseCommandLauncher from "./blocks/features/selfVerseCommandLauncher.jsx";
import { SwitchboardRuntime } from "./blocks/features/channel-hub/runtime/index.js";
import ChannelHubPresentationUnavailable from "./blocks/features/channel-hub/runtime/ChannelHubPresentationUnavailable.jsx";
import { CHANNEL_HUB_PRODUCTION_LAUNCHER_KEY } from "./blocks/features/channel-hub/presentation/channelHubLauncherGeometry.js";
import { channelHubLayoutIdFromProjection } from "./blocks/features/channel-hub/presentation/channelHubLayoutCatalog.js";
import { channelHubLauncherKeyForLayout } from "./blocks/features/channel-hub/presentation/channelHubLayoutRegistry.js";
import {
  CHANNEL_HUB_PRESENTATION_FAMILY,
  selectChannelHubPresentation,
} from "./blocks/features/channel-hub/runtime/presentationSelection.js";
import {
  isLegacyChannelHubDesignIntentRetired,
  resolveDesignStudioRuntimeVerseId,
} from "./main/utils/channelHubDesignAuthority.js";
import useBodyScrollLock from "./main/mobile/useBodyScrollLock.js";
import { clearTranslate, settleTranslate, startsOnSideways, trackSidewaysSwipe } from "./main/mobile/swipeGestures.js";
import { isNativeTrial } from "./platform/native.js";
import useMobileViewport from "./main/mobile/useMobileViewport.js";
import { readerPresentationStyle } from "./blocks/features/reader/readerPresentationTokens.js";
import { showcaseCommandStyle } from "./blocks/features/showcase/presentation/showcaseCommandStyle.js";
import { channelHubCommandStyle } from "./blocks/features/channel-hub/presentation/channelHubCommandStyle.js";
import { useVerse, useVerseManifest, useVerseBlockMode } from "./verseContext.js";
import { GridLayout, ChatLayout, ChatHubLayout, PanelLayout, FreeformLayout, StackLayout, MasonryLayout } from "./layout.jsx";
import "./verse-channel-hub.css";

// Entry seams only. Both frozen builds erase the large-screen imports and hook.
const DesktopAestheticBlock = import.meta.env.VITE_MOBILE_BUNDLED !== '1' && import.meta.env.VITE_RORA_DESKTOP !== '0'
  ? lazy(() => import('./desktop/aesthetic/AestheticBlock.jsx')) : null;
const TabletAestheticFeed = import.meta.env.VITE_MOBILE_BUNDLED !== '1' && import.meta.env.VITE_RORA_DESKTOP !== '0'
  ? lazy(() => import('./tablet/aesthetic/TabletAestheticFeed.jsx')) : null;
function readAestheticViewport() {
  // A phone requesting a wide desktop site must still keep its old renderer.
  // These conservative device checks mirror the saved design's phone guard.
  const ua = navigator.userAgent || '';
  const phoneAgent = /\b(iPhone|iPod)\b/.test(ua) || (/\bAndroid\b/.test(ua) && /\bMobile\b/.test(ua));
  const shortSide = Math.min(window.screen.width || innerWidth, window.screen.height || innerHeight);
  const phoneScreen = shortSide < 600 && (navigator.maxTouchPoints > 0 || window.matchMedia('(any-pointer: coarse)').matches);
  if (phoneAgent || phoneScreen) return false;
  if (window.matchMedia('(max-width: 599.98px)').matches) return false;
  return window.matchMedia(MAIN_TABLET_MEDIA_QUERY).matches ? 'tablet' : 'desktop';
}
function subscribeDesktopAestheticViewport(listener) {
  const queries = [window.matchMedia('(max-width: 599.98px)'), window.matchMedia(MAIN_TABLET_MEDIA_QUERY)];
  queries.forEach(query => query.addEventListener('change', listener));
  return () => queries.forEach(query => query.removeEventListener('change', listener));
}

const SELF_VERSE_FULL_SURFACE_BLOCKS = new Set([
  "chat",
  "chatLobby",
  "chatroomMembers",
  "discoverRooms",
  "dmEmpty",
  "dmThreads",
  // PHASE 11UX — Channel Hub recipe blocks render full-surface in
  // their respective regions, with no card chrome.
  "chatroomRail",
  "channelList",
  "channelStage",
]);

/* The Switchboard's default canvas is deliberately neutral rather than the
 * Channel Hub's older blue-black skin. Keep these on the Verse root so the
 * full-viewport surface and the nested Switchboard shell share one controlled
 * grayscale hierarchy even when legacy design tokens are present. */
const SWITCHBOARD_NEUTRAL_SURFACES = Object.freeze({
  "--rora-bg-base": "#09090a",
  "--rora-bg-rail": "#0e0e0f",
  "--rora-bg-stage": "#101011",
  "--rora-bg-elevated": "#181819",
  "--sbw-runtime-bg": "#0c0c0d",
});

// A panel sheet's edge swipe starts as close to the edge as Main's swipe Back.
const SHEET_BACK_EDGE_PX = 32;
// Main's open-overlay selector (main/mobile/swipeGestures.js), less the sheet
// itself and the layers holding it: what remains sits above the sheet.
const OPEN_LAYER = '[aria-modal="true"], .main-mobile-sheet-layer, .main-mobile-drawer-layer, .rora-device-overlay';
function layerAbove(root) {
  return [...document.querySelectorAll(OPEN_LAYER)]
    .some((node) => node !== root && !node.contains(root) && node.getClientRects().length > 0);
}

const OVERLAY_FOCUSABLE_SELECTOR = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  "[tabindex]:not([tabindex='-1'])",
].join(",");

function getOverlayFocusableElements(container) {
  if (!container) return [];
  return Array.from(container.querySelectorAll(OVERLAY_FOCUSABLE_SELECTOR)).filter((node) => (
    !node.hasAttribute("hidden")
    && node.getAttribute("aria-hidden") !== "true"
    && node.getClientRects().length > 0
  ));
}

// FINAL UI REALIGNMENT — the Hybrid Club lounge is a complete, full-bleed
// recipe surface that owns its own topbar/canvas; it must render with ZERO
// block chrome (no card border, no padding, no width cap) so it can fuse into
// one immersive room instead of a centered proof card.
const SELF_VERSE_BLEED_BLOCKS = new Set([
  "hybridClubLounge",
  // READER (editorial_journal.reader) — the archive is a complete, full-bleed
  // recipe surface that owns its own top chrome, masthead, and sections; it
  // must render with ZERO block chrome so it reads as one immersive reading
  // room instead of a centered card.
  "readerArchive",
  // Showcase Wall owns the wall shell and should not render inside card chrome.
  "showcaseWall",
  // Collection Atlas owns the board/atlas surface and should not render inside card chrome.
  "collectionAtlas",
  // Discovery Loop owns the full-bleed Signal Room (top console + tuner + mosaic
  // + rails) and must render with ZERO block chrome, edge-to-edge.
  "discoveryLoop",
]);

function resolveBlockShell(feature, blockMode, shellOverride = null) {
  const type = feature?.type;
  const source = shellOverride || feature?.props?.ui || {};
  let chrome = source.chrome || "card";
  let pad = source.pad || "md";

  if (blockMode === "self_verse" && SELF_VERSE_BLEED_BLOCKS.has(type)) {
    // Full-bleed recipe surface: no shell chrome at all — the block paints
    // edge-to-edge and owns every pixel (topbar, canvas, sections).
    return { title: undefined, chrome: "none", join: "none", pad: "none" };
  }

  if (blockMode === "self_verse" && SELF_VERSE_FULL_SURFACE_BLOCKS.has(type)) {
    chrome = chrome === "none" ? "none" : "surface";
    pad = "none";
  }

  return {
    title: source.title,
    chrome,
    join: source.join || "none",
    pad,
  };
}

export default function Verse({ payload }) {
  const {
    routeState,
    emitIntent,
    verseSettings,
    isAestheticTablet,
    recipeState,
    recipeStateStatus,
    refreshRecipeState,
    verseId: canonicalVerseId,
    rawPayload,
  } = useVerse();
  // Refinement list 02 (owner, 22 Nov 2026): every recipe's numbers follow the server's live stats in place.
  useVerseLiveStats({ verseId: canonicalVerseId });
  // Refinement list 02 (owner, 22 Nov 2026): leaving the Verse for Main plays its exit (verseExitTransition.js).
  useVerseExitTransition();
  const manifest = useVerseManifest();
  const blockMode = useVerseBlockMode();
  let desktopAesthetic = false;
  let tabletAesthetic = false;
  if (import.meta.env.VITE_MOBILE_BUNDLED !== '1' && import.meta.env.VITE_RORA_DESKTOP !== '0') {
    // Build constants cannot change hook order within a running build.
    // eslint-disable-next-line react-hooks/rules-of-hooks
    const viewport = useSyncExternalStore(subscribeDesktopAestheticViewport, readAestheticViewport, () => false);
    // Predefined entry returns the compiled payload; it need not have a key
    // or slug. Its subaccount carries the canonical verse type.
    const key = rawPayload?.subAcc?.versetype || rawPayload?.verse?.key || rawPayload?.verse?.template_key || rawPayload?.verse?.slug || rawPayload?.verse?.id;
    const aesthetic = blockMode === 'predefined' && ['aesthetic', 'aesthetics'].includes(String(key).trim().toLowerCase());
    desktopAesthetic = viewport === 'desktop' && aesthetic;
    tabletAesthetic = viewport === 'tablet' && aesthetic && isAestheticTablet;
  }
  const { isPhone } = useMobileViewport();
  const inkPhone = isPhone && manifest?.recipe?.key === 'reader'
    && (!recipeState?.layoutKey || ['reader.layout.ink_archive.v1', 'reader.layout.reading_room.v1', 'reader.layout.broadsheet.v1'].includes(recipeState.layoutKey));
  const commandBackRef = useRef(null);
  const channelPhone = isPhone && manifest?.recipe?.key === 'channel_hub';
  const showcasePhone = isPhone && manifest?.recipe?.key === "showcase_wall";
  const phonePages = inkPhone || channelPhone || showcasePhone;

  const { layout, features, regions } = payload;

  const compiledTheme = useMemo(() => {
    const identityFeature = (features || []).find(f => f.type === "verseIdentity");
    const accentColor = identityFeature?.props?.ui?.accentColor || null;
    const tone = payload.tone || null;
    const runtime = manifest?.runtime || {};
    // PHASE 10B-A2 Task 2 — regionPolicy is now an object
    // ({ shape, regions, acceptedBlockRoles, sharedDataHints }). The
    // `data-region-policy` attribute carries the shape slug for CSS
    // selectors. The full policy object is exposed on the React
    // context (see Verse.jsx layout consumer) for blocks that need
    // to read region role / priority.
    const regionPolicy = (runtime.regionPolicy && typeof runtime.regionPolicy === 'object')
      ? runtime.regionPolicy
      : null;
    // PHASE 11UX Phase 3 — Design Primitive v1 tokens. The compiler emits
    // a resolved CSS-variable map (accent, surfaces, typography, density,
    // rail/row/member tokens). We stamp them as inline custom properties
    // on the verse-surface root so verse-channel-hub.css can read them via
    // var(--rora-accent), var(--rora-bg-base), etc. Each block consumes
    // tokens through the CSS — no per-block JS plumbing required.
    const designTokens = (runtime.designTokens && typeof runtime.designTokens === 'object')
      ? runtime.designTokens
      : null;
    return {
      accentColor,
      tone,
      archetype: runtime.archetype || null,
      styleProfile: runtime.styleProfile || null,
      defaultSurface: runtime.defaultSurface || null,
      regionPolicy,
      regionPolicyShape: regionPolicy ? regionPolicy.shape || null : null,
      designTokens,
      navigationSkin: runtime.navigationModel || (designTokens && designTokens.navigationSkin) || null,
    };
  }, [features, manifest?.runtime, payload.tone]);

  const designStyle = useMemo(() => {
    if (blockMode !== "self_verse") return undefined;
    const t = compiledTheme.designTokens;
    const baseAccent = compiledTheme.accentColor;
    const style = {};
    if (baseAccent) style["--verse-accent"] = baseAccent;
    if (!t) return Object.keys(style).length ? style : undefined;
    if (t.accent)            style["--rora-accent"]              = t.accent;
    if (t.accentSoft)        style["--rora-accent-soft"]         = t.accentSoft;
    if (t.accentStrong)      style["--rora-accent-strong"]       = t.accentStrong;
    if (t.bgBase)            style["--rora-bg-base"]             = t.bgBase;
    if (t.bgRail)            style["--rora-bg-rail"]             = t.bgRail;
    if (t.bgStage)           style["--rora-bg-stage"]            = t.bgStage;
    if (t.bgElevated)        style["--rora-bg-elevated"]         = t.bgElevated;
    if (t.textBase)          style["--rora-text-base"]           = t.textBase;
    if (t.fontDisplay)       style["--rora-font-display"]        = t.fontDisplay;
    if (t.fontBody)          style["--rora-font-body"]           = t.fontBody;
    if (t.densityRow)        style["--rora-density-row"]         = t.densityRow;
    if (t.densityRowTouch)   style["--rora-density-row-touch"]   = t.densityRowTouch;
    if (t.railBorder)        style["--rora-rail-border"]         = t.railBorder;
    if (t.railShadow)        style["--rora-rail-shadow"]         = t.railShadow;
    if (t.channelRowRadius)  style["--rora-channel-row-radius"]  = t.channelRowRadius;
    if (t.channelRowPad)     style["--rora-channel-row-pad"]     = t.channelRowPad;
    if (t.memberRowGap)      style["--rora-member-row-gap"]      = t.memberRowGap;
    if (t.banner)            style["--rora-banner-url"]          = `url(${t.banner})`;
    return Object.keys(style).length ? style : undefined;
  }, [blockMode, compiledTheme]);

  const switchboardDesignStyle = useMemo(() => ({
    ...(designStyle || {}),
    ...SWITCHBOARD_NEUTRAL_SURFACES,
    "--sbw-runtime-accent": compiledTheme.designTokens?.accent
      || compiledTheme.accentColor
      || "#f07a4b",
  }), [compiledTheme.accentColor, compiledTheme.designTokens?.accent, designStyle]);

  // creates region buckets to hold blocks
  const regionBuckets = {};

  // initializes all declared regions
  Object.keys(regions || {}).forEach(region => {
    regionBuckets[region] = [];
  });

  //Just a precaution :)
  if (!regionBuckets.center) {
    regionBuckets.center = [];
  }

  (features || [])
  .slice() // avoids mutating original array
  .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
  .forEach((feature, index) => {
    const Block = blockPayload[feature.type];
    if (!Block) {
      console.warn(`Unknown block type: ${feature.type}`);
      return;
    }

    const region = feature.region || "center";
    if (!regionBuckets[region]) {
      console.warn(
        `Feature "${feature.type}" targets unknown region "${region}"`
      );
      return;
    }

    const shell = resolveBlockShell(feature, blockMode);

    regionBuckets[region].push(
      <BlockShell
        key={`${feature.type}-${index}`}
        title={shell.title}
        chrome={shell.chrome}
        join={shell.join}
        pad={shell.pad}
        className={`block-${feature.type}`}
      >
        {import.meta.env.VITE_MOBILE_BUNDLED !== '1' && import.meta.env.VITE_RORA_DESKTOP !== '0' && desktopAesthetic && ['navbar', 'aestheticFeed', 'explore'].includes(feature.type) ? (
          <Suspense fallback={<Block {...feature.props} verseId={canonicalVerseId} />}>
            <DesktopAestheticBlock type={feature.type} original={Block} blockProps={{ ...feature.props, verseId: canonicalVerseId }} />
          </Suspense>
        ) : import.meta.env.VITE_MOBILE_BUNDLED !== '1' && import.meta.env.VITE_RORA_DESKTOP !== '0' && tabletAesthetic && feature.type === 'aestheticFeed' ? (
          <Suspense fallback={<Block {...feature.props} verseId={canonicalVerseId} />}>
            <TabletAestheticFeed original={Block} blockProps={{ ...feature.props, verseId: canonicalVerseId }} />
          </Suspense>
        ) : <Block
          {...feature.props}
          verseId={canonicalVerseId}
        />}
      </BlockShell>
    );

  });

  // ---- GENERIC REGION OVERRIDES (data-driven) ----
  const overrides =
    routeState?.regionOverride && typeof routeState.regionOverride === "object"
      ? routeState.regionOverride
      : 
      {}
    ;

  Object.entries(overrides).forEach(([regionKey, ov]) => {
    if (!regionBuckets[regionKey]) return;

    if (ov?.clear === true) {
      regionBuckets[regionKey] = [];
      return;
    }

    const type = ov?.type;
    if(!type) return;

    const Block = blockPayload?.[type];
    if (!Block) {
      console.warn("Unknown override block type:", ov?.type);
      return;
    }

    const shell = resolveBlockShell({ type }, blockMode, ov?.shell || {});
    const props = ov?.props || {};

    regionBuckets[regionKey] = [
      <BlockShell
        key={`override-${regionKey}-${type}-${ov?.key || ""}`}
        title={shell.title}
        chrome={shell.chrome}
        join={shell.join}
        pad={shell.pad}
        className={`block-${type}`}
      >
        {import.meta.env.VITE_MOBILE_BUNDLED !== '1' && import.meta.env.VITE_RORA_DESKTOP !== '0' && desktopAesthetic && ['navbar', 'aestheticFeed', 'explore'].includes(type) ? (
          <Suspense fallback={<Block {...props} verseId={canonicalVerseId} />}>
            <DesktopAestheticBlock type={type} original={Block} blockProps={{ ...props, verseId: canonicalVerseId }} />
          </Suspense>
        ) : import.meta.env.VITE_MOBILE_BUNDLED !== '1' && import.meta.env.VITE_RORA_DESKTOP !== '0' && tabletAesthetic && type === 'aestheticFeed' ? (
          <Suspense fallback={<Block {...props} verseId={canonicalVerseId} />}>
            <TabletAestheticFeed original={Block} blockProps={{ ...props, verseId: canonicalVerseId }} />
          </Suspense>
        ) : <Block {...props} verseId={canonicalVerseId} />}
      </BlockShell>
    ];
  });

  // ---- GENERIC OVERLAY OVERRIDE (data-driven) ----

  function clamp(n, min, max) {
    return Math.max(min, Math.min(max, n));
  }

  const isChannelHubSurface =
    blockMode === "self_verse" && compiledTheme.regionPolicyShape === "four_region_chat";

  function parsePx(val, fallback) {
    if (val == null) return fallback;
    if (typeof val === "number" && Number.isFinite(val)) return val;
    const n = Number(String(val).replace("px", ""));
    return Number.isFinite(n) ? n : fallback;
  }

  function pickAnchorRect(overlay, shell, props) {
    const r =
      shell?.anchorRect ||
      overlay?.anchorRect ||
      props?.anchorRect ||
      overlay?.props?.anchorRect ||
      null;

    if (!r || typeof r.x !== "number" || typeof r.y !== "number") return null;
    return r;
  }

  function computePopoverStyle({ overlay, shell, props }) {
    const offset = Number(shell?.offset ?? 8);

    // NEW: tiny manual nudges
    const nudgeX = Number(shell?.nudgeX ?? 0);
    const nudgeY = Number(shell?.nudgeY ?? 0);

    // NEW: optional alignment (discord-ish default is "end")
    const align = (shell?.align || "end").toLowerCase(); // "start" | "center" | "end"

    // Anchor rects arrive in viewport pixels (getBoundingClientRect of the
    // opening control) and the result is written as fixed layout offsets:
    // convert once so placement survives large-display root zoom.
    const viewport = readLayoutViewport();
    const fallback = { x: viewport.width - 60, y: 16, w: 32, h: 32 };
    const anchor = pickAnchorRect(overlay, shell, props);
    const r = anchor
      ? { x: toLayoutLength(anchor.x), y: toLayoutLength(anchor.y), w: toLayoutLength(Number(anchor.w) || 0), h: toLayoutLength(Number(anchor.h) || 0) }
      : fallback;

    const w = parsePx(shell?.width, 360);
    const h = parsePx(shell?.height, 520);

    // horizontal placement
    let left;
    if (align === "start") left = r.x;
    else if (align === "center") left = r.x + (r.w / 2) - (w / 2);
    else left = r.x + r.w - w; // "end"

    // vertical placement (prefer below)
    let top = r.y + r.h + offset;

    // flip above if bottom clipped
    const EDGE = 8;
    if (top + h > viewport.height - EDGE) {
      top = r.y - h - offset;
    }

    // apply nudges (this is where “slight move” happens)
    left += nudgeX;
    top += nudgeY;

    // clamp within viewport
    left = clamp(left, EDGE, viewport.width - w - EDGE);
    top = clamp(top, EDGE, viewport.height - h - EDGE);

    return {
      position: "fixed",
      left: `${left}px`,
      top: `${top}px`,
    };                    
  }

  // PHASE 11UX Phase 4 — Adaptive Verse Command Panel hotkey.
  // Cmd/Ctrl+K opens the command panel from anywhere in the Verse,
  // including form inputs. This matches the Discord/Slack/VS Code
  // convention where the command palette is globally reachable and
  // takes precedence over the literal 'k' keystroke. Users who need
  // to type a literal Cmd+K (rare) can fall through the panel.
  useEffect(() => {
    if (typeof window === "undefined") return undefined;
    const onKey = (event) => {
      const isCmdK = (event.metaKey || event.ctrlKey) && (event.key === "k" || event.key === "K");
      if (!isCmdK) return;
      event.preventDefault();
      emitIntent({ type: "OPEN_COMMAND_PANEL", from: "VerseHotkey", payload: {} });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [emitIntent]);

  const routeOverlay = routeState?.overlayOverride || null;
  const [retainedOverlay, setRetainedOverlay] = useState(null);
  const [overlayPhase, setOverlayPhase] = useState("closed");
  const routeOverlayIdentity = routeOverlay?.type
    ? `${routeOverlay.type}:${routeOverlay?.props?.sheet || routeOverlay?.props?.id || routeOverlay?.key || "root"}`
    : "";

  useEffect(() => {
    if (routeOverlay?.type) setRetainedOverlay(routeOverlay);
  }, [routeOverlay]);

  useEffect(() => {
    let frame = 0;
    let timer = 0;
    if (routeOverlayIdentity) {
      setOverlayPhase("entering");
      frame = window.requestAnimationFrame(() => setOverlayPhase("open"));
    } else if (retainedOverlay?.type) {
      setOverlayPhase("exiting");
      timer = window.setTimeout(() => {
        setRetainedOverlay(null);
        setOverlayPhase("closed");
      }, 160);
    }
    return () => {
      if (frame) window.cancelAnimationFrame(frame);
      if (timer) window.clearTimeout(timer);
    };
  }, [retainedOverlay?.type, routeOverlayIdentity]);

  // A phone command hands off directly to Reader's editor. Keeping its
  // invisible closing modal alive would leave that new editor inert for 160ms
  // and then steal its focus back to the command launcher.
  const overlay = routeOverlay || (phonePages && retainedOverlay?.props?.sheet === 'commandPanel' ? null : retainedOverlay);
  const commandPage = phonePages && overlay?.type === 'actionSheet' && overlay?.props?.sheet === 'commandPanel';
  const readerStudio = phonePages && overlay?.type === 'designStudioRuntime';
  const readerDesign = overlay?.type === 'actionSheet' && !commandPage
    && (channelPhone || showcasePhone || (inkPhone && overlay?.props?.sheet === 'designCustomize'));
  const readerOverlay = commandPage || readerStudio || readerDesign;
  const studioCloseRef = useRef(null);
  const studioOriginRef = useRef(null);
  const previousOverlayRef = useRef(null);
  // Capture the mounted panel's task before its cleanup clears the Back ref.
  if (overlay?.type === 'designStudioRuntime' && previousOverlayRef.current !== 'designStudioRuntime') {
    studioOriginRef.current = commandBackRef.current?.returnPayload || null;
  }
  previousOverlayRef.current = overlay?.type;
  // Owner, 28 Oct: a sheet a phone Command Panel page opened (a report, a
  // request, pinned rules) closes back onto that page, never out of the panel.
  const sheetOriginRef = useRef(null);
  const previousSheetRef = useRef(null);
  const currentSheet = overlay?.type === 'actionSheet' ? overlay?.props?.sheet || null : null;
  if (currentSheet !== previousSheetRef.current) {
    if (phonePages && currentSheet && currentSheet !== 'commandPanel' && previousSheetRef.current === 'commandPanel') {
      sheetOriginRef.current = commandBackRef.current?.returnPayload || {};
    } else if (!currentSheet || currentSheet === 'commandPanel') sheetOriginRef.current = null;
  }
  previousSheetRef.current = currentSheet;
  const panelSheet = phonePages && Boolean(currentSheet) && currentSheet !== 'commandPanel' && sheetOriginRef.current != null;
  const returnToPanel = useCallback(() => {
    const origin = sheetOriginRef.current;
    sheetOriginRef.current = null;
    emitIntent(origin
      ? { type: 'OPEN_COMMAND_PANEL', from: 'PanelSheetReturn', payload: origin }
      : { type: 'CLOSE_OVERLAY', from: 'PanelSheetReturn' });
  }, [emitIntent]);
  const closeStudio = useCallback(() => {
    const origin = studioOriginRef.current;
    studioOriginRef.current = null;
    emitIntent(origin
      ? { type: 'OPEN_COMMAND_PANEL', from: 'DesignStudioReturn', payload: origin }
      : { type: 'CLOSE_OVERLAY', from: 'DesignStudioReturn' });
  }, [emitIntent]);
  const dismissOverlay = () => {
    if (overlay?.type === 'designStudioRuntime') {
      if (studioCloseRef.current) studioCloseRef.current();
      else closeStudio();
    } else if (commandPage && commandBackRef.current) {
      // The phone Command Panel's index is left only by its own button.
      if (!commandBackRef.current.atIndex) commandBackRef.current();
    } else if (panelSheet) returnToPanel();
    else emitIntent({ type: 'CLOSE_OVERLAY', from: 'VerseLayerBack' });
  };
  const dismissOverlayRef = useRef(dismissOverlay);
  dismissOverlayRef.current = dismissOverlay;
  const overlayRootRef = useRef(null);
  const overlayPanelRef = useRef(null);
  useVerseFieldReveal(overlayRootRef, readerOverlay);
  const overlayTriggerRef = useRef(null);
  const overlayVariant = overlay?.shell?.variant || "modal";
  const overlayIsModal = Boolean(overlay?.type) && overlayVariant === "modal";
  const overlayIdentity = overlay?.type
    ? `${overlay.type}:${overlay?.props?.sheet || overlay?.props?.id || overlay?.key || "root"}`
    : "";

  useBodyScrollLock(overlayIsModal);

  // An iPhone has no Back button. A full-screen sheet a panel page opened goes
  // back on a swipe from the left edge, as Android Back and its Cancel do (iMac,
  // 28 Oct: SHEET-BACK-02). Main's swipe Back stays off under every modal; this
  // one listens on the sheet only, and not while a layer sits above it (a nested
  // picker keeps its own gestures).
  useEffect(() => {
    const root = overlayRootRef.current, panel = overlayPanelRef.current;
    if (!panelSheet || !root || !panel) return undefined;
    let leaned = false;
    return trackSidewaysSwipe(root, {
      canStart: (target, touch) => touch.clientX <= SHEET_BACK_EDGE_PX && (isNativeTrial() || touch.clientX >= 24)
        && !layerAbove(root) && !startsOnSideways(target, root),
      onDrag: (dx) => {
        leaned = true;
        panel.style.transition = 'none';
        panel.style.translate = `${Math.max(0, dx)}px 0`;
      },
      onRelease: (dx, speed) => {
        const back = dx > Math.min(120, panel.clientWidth * 0.3) || (dx > 40 && speed > 0.5);
        if (!leaned) return;
        leaned = false;
        if (!back) { settleTranslate(panel, 0, () => clearTranslate(panel)); return; }
        settleTranslate(panel, panel.clientWidth, () => {
          dismissOverlayRef.current();
          requestAnimationFrame(() => clearTranslate(panel));
        });
      },
    });
  }, [panelSheet, overlayIdentity]);

  useEffect(() => {
    if (!overlayIdentity || typeof document === "undefined") return undefined;

    const root = overlayRootRef.current;
    const panel = overlayPanelRef.current;
    if (!root || !panel) return undefined;

    const activeAtOpen = document.activeElement;
    if (activeAtOpen instanceof HTMLElement && !root.contains(activeAtOpen)) {
      overlayTriggerRef.current = activeAtOpen;
    }

    const focusPanel = () => {
      if (root.contains(document.activeElement)) return;
      const firstFocusable = getOverlayFocusableElements(panel)[0];
      (firstFocusable || panel).focus({ preventScroll: true });
    };
    const frame = window.requestAnimationFrame(focusPanel);

    const onKeyDown = (event) => {
      if (event.defaultPrevented) return;
      if (event.key === "Escape") {
        event.preventDefault();
        dismissOverlayRef.current();
        return;
      }
      if (!overlayIsModal || event.key !== "Tab") return;

      const focusable = getOverlayFocusableElements(panel);
      if (!focusable.length) {
        event.preventDefault();
        panel.focus({ preventScroll: true });
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const current = document.activeElement;
      if (event.shiftKey && (current === first || !panel.contains(current))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (current === last || !panel.contains(current))) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", onKeyDown);
    return () => {
      window.cancelAnimationFrame(frame);
      document.removeEventListener("keydown", onKeyDown);
      const trigger = overlayTriggerRef.current;
      overlayTriggerRef.current = null;
      if (trigger?.isConnected) {
        window.requestAnimationFrame(() => {
          const active = document.activeElement;
          if (phonePages && active && active !== document.body && !root.contains(active)) return;
          trigger.focus({ preventScroll: true });
        });
      }
    };
  }, [emitIntent, phonePages, overlayIdentity, overlayIsModal]);

  // A hardware back press closes the open overlay (Command Panel, Design
  // Studio, an action sheet) through the same intent Escape and the backdrop
  // use, before the router is asked to leave the Verse.
  useDismissLayer(Boolean(overlay?.type), () => dismissOverlayRef.current(),
    () => commandPage && commandBackRef.current?.atIndex === true);

  let OverlayNode = null;

  if (overlay?.type) {
    const OverlayBlock = blockPayload?.[overlay.type];
    const shell = overlay.shell || {};
    const props = overlay.props || {};
    const legacyDesignSheetRetired = overlay.type === "actionSheet"
      && props.sheet === "designCustomize"
      && isLegacyChannelHubDesignIntentRetired({
        intentType: "OPEN_DESIGN_CUSTOMIZE_SHEET",
        recipeKey: manifest?.recipe?.key,
        descriptor: recipeState?.design_studio,
        verseId: canonicalVerseId,
      });

    if (legacyDesignSheetRetired) {
      OverlayNode = null;
    } else if (!OverlayBlock) {
      console.warn("Unknown overlay block type:", overlay.type);
    } else {
      const variant = shell.variant || "modal"; // "modal" | "popover"
      const backdrop = shell.backdrop || (variant === "popover" ? "none" : "blur");

      const panelBaseStyle = {
        width: shell.width || "560px",
        maxWidth: shell.maxWidth || "92vw",
        height: shell.height || "90vh",
        maxHeight: shell.maxHeight || "100vh",
        placeSelf: shell.placeSelf || undefined,
        justifySelf: shell.justifySelf || undefined,
        alignSelf: shell.alignSelf || undefined,
        margin: shell.margin || undefined,
      };

      const popStyle =
        variant === "popover"
          ? computePopoverStyle({ overlay, shell, props })
          : null;
      const overlayBlockProps = overlay.type === "designStudioRuntime"
        ? {
          ...props,
          closeRequestRef: studioCloseRef,
          onClose: closeStudio,
          ...(readerStudio ? { verseName: rawPayload?.verse?.name || manifest?.identity?.name || payload.name || features.find(feature => feature.type === "readerArchive")?.props?.ui?.title || (showcasePhone ? "Showcase" : "Reader") } : {}),
          verseId: resolveDesignStudioRuntimeVerseId({
            currentVerseId: canonicalVerseId,
            launchVerseId: props.canonicalVerseId,
          }),
        }
        : { ...props, verseId: canonicalVerseId, ...(commandPage ? { phonePage: true, commandBackRef } : {}), ...(panelSheet ? { onPanelReturn: returnToPanel } : {}) };

      OverlayNode = (
        <div
          ref={overlayRootRef}
          data-field-reveal={readerOverlay ? "contained" : undefined}
          className={`v-overlay-root variant-${variant}${commandPage ? ' rd rd-command-page' : readerStudio ? ' rd rd-studio-page' : panelSheet ? ' rd rd-command-page rd-command-sheet' : readerDesign ? ' rd rd-design-page' : ''}`}
          data-phase={overlayPhase}
          data-region-policy={isChannelHubSurface ? "four_region_chat" : undefined}
          role={commandPage ? 'region' : 'dialog'}
          aria-modal={commandPage ? undefined : variant === "modal" ? "true" : "false"}
          aria-label={shell.ariaLabel || undefined}
          style={(readerOverlay || panelSheet) ? { ...designStyle, ...(channelPhone ? channelHubCommandStyle(recipeState?.presentation?.surfaces) : showcasePhone ? showcaseCommandStyle(recipeState?.presentation?.surfaces) : readerPresentationStyle(recipeState?.presentation?.surfaces)) } : isChannelHubSurface ? designStyle : undefined}
        >
          <div
            className={`v-overlay-backdrop backdrop-${backdrop}`}
            onPointerDown={() => dismissOverlayRef.current()}
          />
          <div
            ref={overlayPanelRef}
            // A sheet a phone panel page opened takes the panel's own host, the
            // whole screen, not the intent's bottom sheet.
            className={`v-overlay-panel ${panelSheet ? "v-overlay-panel--command-panel" : shell.className || ""}`.trim()}
            data-region-policy={isChannelHubSurface ? "four_region_chat" : undefined}
            tabIndex={-1}
            style={{
              ...panelBaseStyle,
              ...(popStyle || {}),
            }}
          >
            {import.meta.env.VITE_MOBILE_BUNDLED !== '1' && import.meta.env.VITE_RORA_DESKTOP !== '0' && desktopAesthetic && overlay.type === 'activity' ? (
              <Suspense fallback={<OverlayBlock {...overlayBlockProps} />}>
                <DesktopAestheticBlock type="activity" original={OverlayBlock} blockProps={overlayBlockProps} />
              </Suspense>
            ) : <OverlayBlock {...overlayBlockProps} />}
          </div>
        </div>
      );
    }
  }

  const layoutType = layout?.type || "grid";

  const channelHubPresentation = selectChannelHubPresentation({
    blockMode,
    recipeKey: manifest?.recipe?.key,
    presentationKey: recipeState?.presentationKey,
    presentationStatus: recipeStateStatus,
  });

  // P-4 — the launcher anchor follows the SAME server-projected layout the
  // presentation host mounts, resolved through the SAME fixed registry, so the
  // stamped attribute and the rendered root can never disagree. An absent
  // projection keeps the canonical anchor, which is what every existing Verse
  // gets. `CHANNEL_HUB_PRODUCTION_LAUNCHER_KEY` remains the floor for any state
  // in which no layout has been resolved yet.
  const channelHubLauncherKey = channelHubLauncherKeyForLayout(
    channelHubLayoutIdFromProjection(recipeState?.layoutKey),
  ) || CHANNEL_HUB_PRODUCTION_LAUNCHER_KEY;

  // Phase 4A-R7C — active recipe-backed Channel Hubs have one presentation.
  // Missing/malformed public authority renders honest typed truth and never
  // falls through to the protected pinned-legacy/predefined renderer below.
  if (channelHubPresentation.family === CHANNEL_HUB_PRESENTATION_FAMILY.UNAVAILABLE) {
    return (
      <>
        {OverlayNode}
        <ChannelHubPresentationUnavailable
          status={recipeStateStatus}
          diagnostic={channelHubPresentation.diagnostic}
          onRetry={refreshRecipeState}
        />
        {/* The global launcher is the ONLY way out of a self-verse (Back is
            sealed), so it must survive the honest-unavailable state too. */}
        {blockMode === "self_verse" && <SelfVerseCommandLauncher />}
      </>
    );
  }

  if (channelHubPresentation.family === CHANNEL_HUB_PRESENTATION_FAMILY.SWITCHBOARD) {
    return (
      <>
        {OverlayNode}
        <div
          className={[
            "verse-surface",
            isAestheticTablet ? "is-aesthetic-tablet" : "",
            verseSettings?.ui?.reduceMotion ? "reduce-motion" : "",
            verseSettings?.ui?.compactMode ? "compact-mode" : "",
          ].filter(Boolean).join(" ")}
          aria-hidden={overlayIsModal ? "true" : undefined}
          inert={overlayIsModal ? true : undefined}
          data-theme={verseSettings?.ui?.theme || "dark"}
          data-accent={verseSettings?.ui?.accent || "pink"}
          data-block-mode={blockMode}
          data-tone={compiledTheme.tone || undefined}
          data-archetype={compiledTheme.archetype || undefined}
          data-style-profile={compiledTheme.styleProfile || undefined}
          data-default-surface={compiledTheme.defaultSurface || undefined}
          data-region-policy={compiledTheme.regionPolicyShape || undefined}
          data-navigation-skin={compiledTheme.navigationSkin || undefined}
          data-member-rail-layout={compiledTheme.designTokens?.memberRailLayout || undefined}
          data-channel-hub-presentation="switchboard"
          /* P-4 — the ONE channel through which the globally injected Command
             launcher learns which Channel Hub chrome it is anchoring against.
             A `position: fixed` puck cannot inherit a custom property published
             by the layout root (they are siblings), so the layout's identity —
             not its variables — is what selfVerseCommandLauncher.css reads.
             A Verse with no stored layout stamps the canonical key, so the
             accepted puck geometry is byte-identical for every existing Verse.
             No launcher behaviour, ownership, eligibility or access logic is
             touched. */
          data-channel-hub-layout={channelHubLauncherKey}
          style={switchboardDesignStyle}
        >
          <SwitchboardRuntime payload={payload} />
          {/* Same shell-level launcher every other self-verse presentation
              gets. This early-return branch used to skip it, which is why the
              Switchboard grew its own in-recipe Command/Exit chrome. */}
          {blockMode === "self_verse" && <SelfVerseCommandLauncher />}
        </div>
      </>
    );
  }

  function renderLayout() {
    switch (layoutType) {
      case "stack":
        return <StackLayout regions={regionBuckets} layout={layout} />;
      case "panel":
        return <PanelLayout regions={regionBuckets} layout={layout} />;
      case "chat":
        return <ChatLayout regions={regionBuckets} layout={layout} />;
      case "chat_hub":
        return <ChatHubLayout regions={regionBuckets} layout={layout} />;
      case "freeform":
        return <FreeformLayout regions={regionBuckets} />;
      case "masonry":
        return < MasonryLayout regions={regionBuckets} layout={layout} />
      case "grid":
      default:
        return <GridLayout regions={regionBuckets} layout={layout} />;
    }
  }

  return (
    <>
     {OverlayNode}

     <div
       className={[
         "verse-surface",
         isAestheticTablet ? "is-aesthetic-tablet" : "",
         verseSettings?.ui?.reduceMotion ? "reduce-motion" : "",
         verseSettings?.ui?.compactMode ? "compact-mode" : "",
       ].filter(Boolean).join(" ")}
       aria-hidden={overlayIsModal ? "true" : undefined}
       inert={overlayIsModal ? true : undefined}
       data-theme={verseSettings?.ui?.theme || "dark"}
       data-accent={verseSettings?.ui?.accent || "pink"}
       data-block-mode={blockMode}
       data-tone={blockMode === "self_verse" ? (compiledTheme.tone || undefined) : undefined}
       data-archetype={blockMode === "self_verse" ? (compiledTheme.archetype || undefined) : undefined}
       data-style-profile={blockMode === "self_verse" ? (compiledTheme.styleProfile || undefined) : undefined}
       data-default-surface={blockMode === "self_verse" ? (compiledTheme.defaultSurface || undefined) : undefined}
       data-region-policy={blockMode === "self_verse" ? (compiledTheme.regionPolicyShape || undefined) : undefined}
       data-navigation-skin={blockMode === "self_verse" ? (compiledTheme.navigationSkin || undefined) : undefined}
       data-member-rail-layout={blockMode === "self_verse" ? (compiledTheme.designTokens?.memberRailLayout || undefined) : undefined}
       style={designStyle}
     >
        {renderLayout()}
        {/* FINAL UI REALIGNMENT — Global self-verse command launcher. A
            shell-level (not recipe-level) floating affordance that opens the
            existing role-aware Command Panel for every user-created verse.
            Replaces the old banner "Manage" button; never pushes layout. */}
        {blockMode === "self_verse" && <SelfVerseCommandLauncher />}
     </div>
    </>
  );
}
