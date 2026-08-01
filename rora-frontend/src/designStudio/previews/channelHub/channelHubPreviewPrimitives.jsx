// Variant Layer — Design Studio DS-R5 — real Channel Hub preview specimens.
//
// The recipe's own preview primitives. They receive a safe, already-resolved
// preview view model — surface values filtered to the frame's presentation
// class, a frame key, a state key and deterministic public-safe sample content
// — and render a specimen from it.
//
// They import no transport, no auth, no Supabase or Axios client, no Command
// handler, no Config Core writer, no realtime channel, no account model, no
// Resource URL and no real member data. Structured paint reaches CSS only
// through the recipe-owned token projection, which is the single place a paint
// value is ever serialized.
//
// Responsive truth: a wide-only value is ABSENT from `surfaces` at a compact
// frame (the Studio filters by the contract's own applicability region), so
// every read here falls back to the recipe's fixed compact treatment. The
// specimen therefore cannot show an effect the real renderer would not produce.

import {
  CHANNEL_HUB_FONT_STACKS,
  deriveCardStateBeds,
  deriveChrome,
  paintToCss,
} from "../../../../../shared/designStudio/recipes/channelHub/channelHubTokenProjection.mjs";
import {
  CHANNEL_HUB_CANONICAL_BASE,
} from "../../../../../shared/designStudio/recipes/channelHub/channelHubPresetCatalog.mjs";

export const MONO = '"IBM Plex Mono", ui-monospace, monospace';
const COMPACT_FRAMES = new Set([
  "tablet_1024",
  "tablet_768",
  "phone_390",
  "phone_320",
  "zoom_200",
]);

export function isCompactFrame(frame) {
  return COMPACT_FRAMES.has(frame);
}

export function fontStack(key) {
  return CHANNEL_HUB_FONT_STACKS[key] || CHANNEL_HUB_FONT_STACKS.ibmPlexSans;
}

export function paint(value, fallback) {
  return value === undefined || value === null ? fallback : paintToCss(value);
}

/**
 * The one place a specimen reads the resolved model. Everything absent falls
 * back to the recipe's own accepted literal, which is exactly what the real
 * renderer does for an unbound Verse or an inapplicable class.
 */
export function readSurfaces(surfaces, frame) {
  const shell = surfaces?.verse_shell || {};
  const mast = surfaces?.domain_mast || {};
  const floor = surfaces?.floor || {};
  const node = surfaces?.channel_node || {};
  const stage = surfaces?.stage || {};
  const island = surfaces?.context_pane || {};
  const base = CHANNEL_HUB_CANONICAL_BASE;
  const compact = isCompactFrame(frame);

  const compactBed = shell.compactBackground || base.verse_shell.compactBackground;
  const hub = compact ? compactBed : paint(shell.hubBackground, paintToCss(base.verse_shell.hubBackground));
  const stageBed = compact
    ? compactBed
    : paint(stage.stageBackground, paintToCss(base.stage.stageBackground));
  const floorBed = compact
    ? paintToCss(base.floor.floorBackground)
    : paint(floor.floorBackground, paintToCss(base.floor.floorBackground));
  const cardPaint = node.cardBackground || base.channel_node.cardBackground;
  const cardBed = compact ? paintToCss(base.channel_node.cardBackground) : paintToCss(cardPaint);
  const cardStates = deriveCardStateBeds(compact ? base.channel_node.cardBackground : cardPaint);
  const islandBed = island.islandBackground || base.context_pane.islandBackground;

  const chrome = deriveChrome(compact ? [compactBed, islandBed] : [stageBed, hub, floorBed, cardBed, islandBed]);

  return {
    compact,
    hub,
    floorBed,
    stageBed,
    cardBed,
    cardStates,
    islandBed,
    chrome,
    uiFont: fontStack(shell.interfaceFontFamily || base.verse_shell.interfaceFontFamily),
    verseTitleFont: fontStack(mast.verseTitleFontFamily || base.domain_mast.verseTitleFontFamily),
    verseTitleColor: mast.verseTitleColor || base.domain_mast.verseTitleColor,
    channelTitleFont: fontStack(stage.channelTitleFontFamily || base.stage.channelTitleFontFamily),
    channelTitleColor: stage.channelTitleColor || base.stage.channelTitleColor,
    cardTitleFont: fontStack(
      compact
        ? base.channel_node.cardTitleFontFamily
        : (node.cardTitleFontFamily || base.channel_node.cardTitleFontFamily),
    ),
    cardTitleSize: compact
      ? base.channel_node.cardTitleSize
      : (node.cardTitleSize ?? base.channel_node.cardTitleSize),
    cardTitleColor: compact
      ? base.channel_node.cardTitleColor
      : (node.cardTitleColor || base.channel_node.cardTitleColor),
  };
}

// ── Deterministic, public-safe specimen content ─────────────────────────────
// Clearly sample content, never a real member, message, Resource or identity.
export const CHANNEL_HUB_SPECIMEN = Object.freeze({
  marker: "CH_DS_R5_SPECIMEN__",
  verseName: "Sample Verse",
  rooms: Object.freeze([
    Object.freeze({
      name: "SAMPLE ROOM",
      channels: Object.freeze([
        Object.freeze({ name: "sample-channel", topic: "Sample topic line", unread: 3 }),
        Object.freeze({ name: "second-sample", topic: "Another sample topic", unread: 0 }),
        Object.freeze({ name: "locked-sample", topic: "Sample restricted channel", unread: 0, locked: true }),
      ]),
    }),
  ]),
  messages: Object.freeze([
    Object.freeze({ author: "Sample Member", body: "This is deterministic sample content." }),
    Object.freeze({ author: "Second Sample", body: "It contains no real member data." }),
  ]),
  profile: Object.freeze({
    display_name: "Sample Member",
    avatar: "SM",
    bio: "Sample biography line for the profile specimen.",
  }),
});

// ── Specimens ───────────────────────────────────────────────────────────────

export function SpecimenFrame({ label, background, children, minHeight = 132 }) {
  return (
    <div
      style={{
        background,
        border: "1px solid rgba(127,127,127,0.28)",
        borderRadius: 10,
        overflow: "hidden",
        minHeight,
        display: "flex",
        flexDirection: "column",
      }}
      data-specimen={label}
    >
      {children}
    </div>
  );
}

export function ChMast({ view }) {
  return (
    <SpecimenFrame label="domain_mast" background={view.hub} minHeight={96}>
      <div style={{ padding: "14px 16px", display: "flex", flexDirection: "column", gap: 6 }}>
        <div
          style={{
            fontFamily: view.verseTitleFont,
            color: view.verseTitleColor,
            fontSize: view.compact ? 26 : 40,
            lineHeight: 1.04,
            letterSpacing: "-0.025em",
          }}
        >
          {CHANNEL_HUB_SPECIMEN.verseName}
        </div>
        <ChIsland view={view} />
      </div>
    </SpecimenFrame>
  );
}

export function ChIsland({ view }) {
  return (
    <div
      style={{
        background: view.islandBed,
        border: `1px solid ${view.chrome.line}`,
        borderRadius: 12,
        padding: "10px 11px",
        display: "flex",
        gap: 7,
        fontFamily: view.uiFont,
      }}
      data-specimen="context_island"
    >
      {["People", "Material", "Reference"].map((label) => (
        <span
          key={label}
          style={{
            flex: "1 1 0",
            textAlign: "center",
            borderRadius: 8,
            border: `1px solid ${view.chrome.line}`,
            background: view.chrome.panel,
            color: view.chrome.textDim,
            fontSize: 11.5,
            padding: "7px 6px",
          }}
        >
          {label}
        </span>
      ))}
    </div>
  );
}

export function ChCard({ view, channel, selected = false }) {
  return (
    <div
      style={{
        background: selected ? view.cardStates.selected : view.cardBed,
        border: `1px solid ${selected ? view.chrome.accent : view.chrome.line}`,
        borderRadius: 11,
        padding: "10px 11px 9px",
        display: "flex",
        flexDirection: "column",
        gap: 6,
        fontFamily: view.uiFont,
        opacity: channel.locked ? 0.85 : 1,
      }}
      data-specimen="channel_node"
    >
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <span
          style={{
            flex: "1 1 auto",
            fontFamily: view.cardTitleFont,
            fontSize: view.cardTitleSize,
            fontWeight: 600,
            color: view.cardTitleColor,
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
          }}
        >
          {channel.name}
        </span>
        {channel.unread > 0 && (
          <span
            style={{
              fontFamily: MONO,
              fontSize: 10,
              fontWeight: 700,
              color: view.chrome.accent,
            }}
          >
            {channel.unread}
          </span>
        )}
      </div>
      <span style={{ fontSize: 11.5, color: view.chrome.textMute }}>{channel.topic}</span>
    </div>
  );
}

export function ChFloor({ view }) {
  const room = CHANNEL_HUB_SPECIMEN.rooms[0];
  return (
    <SpecimenFrame label="floor" background={view.floorBed} minHeight={168}>
      <div style={{ padding: "10px 8px 14px", display: "flex", flexDirection: "column", gap: 6 }}>
        <span
          style={{
            fontFamily: MONO,
            fontSize: 10.5,
            letterSpacing: "0.12em",
            color: view.chrome.textDim,
            padding: "6px 6px 2px",
          }}
        >
          {room.name}
        </span>
        {room.channels.map((channel, index) => (
          <ChCard key={channel.name} view={view} channel={channel} selected={index === 0} />
        ))}
      </div>
    </SpecimenFrame>
  );
}

export function ChStage({ view, state }) {
  const empty = state === "empty";
  return (
    <SpecimenFrame label="stage" background={view.stageBed} minHeight={168}>
      <div
        style={{
          padding: "12px 16px",
          borderBottom: `1px solid ${view.chrome.line}`,
          fontFamily: view.channelTitleFont,
          color: view.channelTitleColor,
          fontSize: 18,
          fontWeight: 600,
        }}
      >
        sample-channel
      </div>
      <div style={{ padding: "12px 16px", display: "flex", flexDirection: "column", gap: 10, flex: "1 1 auto" }}>
        {empty ? (
          <span style={{ fontFamily: view.uiFont, fontSize: 13, color: view.chrome.textMute }}>
            No sample messages yet.
          </span>
        ) : CHANNEL_HUB_SPECIMEN.messages.map((message) => (
          <div key={message.author} style={{ display: "flex", flexDirection: "column", gap: 2 }}>
            <span
              style={{
                fontFamily: view.uiFont,
                fontSize: 13,
                fontWeight: 600,
                color: view.chrome.text,
              }}
            >
              {message.author}
            </span>
            {/* The message BODY keeps the immutable canonical message face. */}
            <span
              style={{
                fontFamily: CHANNEL_HUB_FONT_STACKS.ibmPlexSans,
                fontSize: 13.5,
                lineHeight: 1.55,
                color: view.chrome.textDim,
              }}
            >
              {message.body}
            </span>
          </div>
        ))}
      </div>
      <ChComposer view={view} state={state} />
    </SpecimenFrame>
  );
}

export function ChComposer({ view, state }) {
  const disabled = state === "postingDisabled";
  return (
    <div
      style={{
        padding: "10px 16px 12px",
        borderTop: `1px solid ${view.chrome.line}`,
        background: view.stageBed,
      }}
      data-specimen="composer"
    >
      <div
        style={{
          borderRadius: 11,
          border: `1px solid ${view.chrome.line}`,
          background: disabled ? view.chrome.sunken : view.chrome.panel,
          color: disabled ? view.chrome.textFaint : view.chrome.textDim,
          fontFamily: view.uiFont,
          fontSize: 13.5,
          padding: "9px 12px",
        }}
      >
        {disabled ? "Posting is disabled in this sample channel." : "Message sample-channel…"}
      </div>
    </div>
  );
}

export function ChShell({ view, state }) {
  return (
    <SpecimenFrame label="verse_shell" background={view.hub} minHeight={120}>
      <div style={{ padding: 12, display: "flex", flexDirection: "column", gap: 10 }}>
        <span
          style={{
            fontFamily: view.verseTitleFont,
            color: view.verseTitleColor,
            fontSize: view.compact ? 22 : 32,
            lineHeight: 1.04,
          }}
        >
          {CHANNEL_HUB_SPECIMEN.verseName}
        </span>
        <span style={{ fontFamily: view.uiFont, fontSize: 12, color: view.chrome.textMute }}>
          {state === "unsupported"
            ? "This frame is not part of the recipe’s declared preview set."
            : "Sample shell surface behind the recipe composition."}
        </span>
      </div>
    </SpecimenFrame>
  );
}

export function ChProfile({ view, state }) {
  if (state === "profileUnavailable") {
    return (
      <SpecimenFrame label="profile_overlay" background={view.islandBed} minHeight={120}>
        <div style={{ padding: 16, fontFamily: view.uiFont, fontSize: 12.5, color: view.chrome.textMute }}>
          This sample profile is unavailable.
        </div>
      </SpecimenFrame>
    );
  }
  const profile = CHANNEL_HUB_SPECIMEN.profile;
  return (
    <SpecimenFrame label="profile_overlay" background={view.islandBed} minHeight={140}>
      <div style={{ padding: 16, display: "flex", gap: 12, fontFamily: view.uiFont }}>
        <span
          style={{
            width: 40,
            height: 40,
            borderRadius: 99,
            display: "grid",
            placeItems: "center",
            border: `1px solid ${view.chrome.lineStrong}`,
            color: view.chrome.textDim,
            fontFamily: MONO,
            fontSize: 13,
            flex: "0 0 auto",
          }}
        >
          {profile.avatar}
        </span>
        <div style={{ display: "flex", flexDirection: "column", gap: 4, minWidth: 0 }}>
          <span style={{ fontSize: 14, fontWeight: 600, color: view.chrome.text }}>
            {profile.display_name}
          </span>
          <span style={{ fontSize: 12, color: view.chrome.textMute }}>{profile.bio}</span>
          {state === "profileEdit" && (
            <span style={{ fontSize: 11, color: view.chrome.textFaint }}>
              Sample edit mode — self only.
            </span>
          )}
        </div>
      </div>
    </SpecimenFrame>
  );
}

export function ChComposition({ view, state }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      <ChMast view={view} />
      <div
        style={{
          display: view.compact ? "block" : "grid",
          gridTemplateColumns: view.compact ? undefined : "minmax(0, 210px) minmax(0, 1fr)",
          gap: 8,
        }}
      >
        {/* Compact renders the Floor and the Stage sequentially — the same
            recomposition the real recipe performs — so a compact specimen can
            never imply a desktop two-column composition. */}
        <ChFloor view={view} />
        <ChStage view={view} state={state} />
      </div>
    </div>
  );
}
