// SELF-VERSE REBUILD — Phase 1 Boundary Banner (refreshed in Phase 10B)
// Owner: shared core
// Policy: Pure block renderer for both predefined and self-verse runs.
//   `payload.id` is now the numeric `verse_id` for published self-verses
//   (see compiler.cjs::compileVersePayload PHASE-10B marker). For
//   pre-publish previews, `payload.previewMode === true` and `payload.id`
//   falls back to the slug. Predefined verses keep their existing
//   string-id contract — the renderer accepts both shapes.
// See: docs/self-verse-rebuild/phase-1/PHASE_1_OWNERSHIP_MAP.md
//      docs/self-verse-rebuild/phase-10/PHASE_10B_CLAUDE_REPAIR_PLAN.md

import { useMemo } from "react";
import blockPayload from "./blocks/blockPayload.js";
import BlockShell from "./blocks/blockShell.jsx";
import { useVerse, useVerseManifest, useVerseBlockMode } from "./verseContext.js";
import { GridLayout, ChatLayout, ChatHubLayout, PanelLayout, FreeformLayout, StackLayout, MasonryLayout } from "./layout.jsx";
import "./verse-channel-hub.css";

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

function resolveBlockShell(feature, blockMode, shellOverride = null) {
  const type = feature?.type;
  const source = shellOverride || feature?.props?.ui || {};
  let chrome = source.chrome || "card";
  let pad = source.pad || "md";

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
  const { routeState, emitIntent, verseSettings, isAestheticTablet } = useVerse();
  const manifest = useVerseManifest();
  const blockMode = useVerseBlockMode();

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
    return {
      accentColor,
      tone,
      archetype: runtime.archetype || null,
      styleProfile: runtime.styleProfile || null,
      defaultSurface: runtime.defaultSurface || null,
      regionPolicy,
      regionPolicyShape: regionPolicy ? regionPolicy.shape || null : null,
    };
  }, [features, manifest?.runtime, payload.tone]);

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
        <Block
          verseId={payload.id}
          {...feature.props}
        />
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
        <Block verseId={payload.id} {...props} />
      </BlockShell>
    ];
  });

  // ---- GENERIC OVERLAY OVERRIDE (data-driven) ----

  function clamp(n, min, max) {
    return Math.max(min, Math.min(max, n));
  }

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

    const fallback = { x: window.innerWidth - 60, y: 16, w: 32, h: 32 };
    const r = pickAnchorRect(overlay, shell, props) || fallback;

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
    if (top + h > window.innerHeight - EDGE) {
      top = r.y - h - offset;
    }

    // apply nudges (this is where “slight move” happens)
    left += nudgeX;
    top += nudgeY;

    // clamp within viewport
    left = clamp(left, EDGE, window.innerWidth - w - EDGE);
    top = clamp(top, EDGE, window.innerHeight - h - EDGE);

    return {
      position: "fixed",
      left: `${left}px`,
      top: `${top}px`,
    };                    
  }

  const overlay = routeState?.overlayOverride || null;

  let OverlayNode = null;

  if (overlay?.type) {
    const OverlayBlock = blockPayload?.[overlay.type];

    if (!OverlayBlock) {
      console.warn("Unknown overlay block type:", overlay.type);
    } else {
      const shell = overlay.shell || {};
      const props = overlay.props || {};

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

      OverlayNode = (
        <div
          className={`v-overlay-root variant-${variant}`}
          role="dialog"
          aria-modal={variant === "modal" ? "true" : "false"}
        >
          <div
            className={`v-overlay-backdrop backdrop-${backdrop}`}
            onMouseDown={() => emitIntent({ type: "CLOSE_OVERLAY", from: "OverlayRoot" })}
          />
          <div
            className={`v-overlay-panel ${shell.className || ""}`.trim()}
            style={{
              ...panelBaseStyle,
              ...(popStyle || {}),
            }}
          >
            <OverlayBlock verseId={payload.id} {...props} />
          </div>
        </div>
      );
    }
  }

  const layoutType = layout?.type || "grid";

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
       data-theme={verseSettings?.ui?.theme || "dark"}
       data-accent={verseSettings?.ui?.accent || "pink"}
       data-block-mode={blockMode}
       data-tone={blockMode === "self_verse" ? (compiledTheme.tone || undefined) : undefined}
       data-archetype={blockMode === "self_verse" ? (compiledTheme.archetype || undefined) : undefined}
       data-style-profile={blockMode === "self_verse" ? (compiledTheme.styleProfile || undefined) : undefined}
       data-default-surface={blockMode === "self_verse" ? (compiledTheme.defaultSurface || undefined) : undefined}
       data-region-policy={blockMode === "self_verse" ? (compiledTheme.regionPolicyShape || undefined) : undefined}
       style={blockMode === "self_verse" && compiledTheme.accentColor
         ? { "--verse-accent": compiledTheme.accentColor }
         : undefined}
     >
        {renderLayout()}
     </div>
    </>
  );
}
