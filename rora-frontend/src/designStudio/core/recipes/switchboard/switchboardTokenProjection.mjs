// Variant Layer — Design Studio DS-RP — Switchboard preset token projection.
//
// RECIPE-OWNED, TEST/PREVIEW-ONLY. This is the deterministic translation from
// validated semantic presentation values to the CSS custom properties the real
// Switchboard already reads. It is the recipe's renderer-side knowledge, not
// contract data: no CSS string ever travels inside a Shape Contract, and this
// module never reads a contract field that was not validated by DS-R1 first.
//
// Two families of custom property are emitted:
//   1. existing `--sbw-*` tokens, consumed by the real production CSS as-is;
//   2. `--dsrp-*` binding tokens for the handful of places where production CSS
//      still hardcodes a literal (the mast gradient, the selected-node
//      gradient, the stage-mast gradient, and a few fixed colours). Those are
//      applied by a test-only preview binding stylesheet — production CSS is
//      never edited by DS-RP. The list of hardcoded literals is reported as a
//      real prerequisite finding for any future live Studio Apply path.

// Approved families only. Every one is already loaded by index.html; DS-RP
// installs, downloads, and self-hosts nothing.
const FONT_STACKS = Object.freeze({
  archivo: '"Archivo", system-ui, sans-serif',
  cormorantGaramond: '"Cormorant Garamond", Georgia, "Times New Roman", serif',
  ibmPlexMono: '"IBM Plex Mono", ui-monospace, "SFMono-Regular", Menlo, monospace',
  ibmPlexSans: '"IBM Plex Sans", system-ui, -apple-system, "Segoe UI", sans-serif',
  inter: '"Inter", system-ui, -apple-system, "Segoe UI", sans-serif',
  montserrat: '"Montserrat", system-ui, "Segoe UI", sans-serif',
  newsreader: '"Newsreader", Georgia, "Times New Roman", serif',
  spaceGrotesk: '"Space Grotesk", "Segoe UI", system-ui, sans-serif',
  spectral: '"Spectral", Georgia, "Times New Roman", serif',
});

// Bounded, capped shadows only. No animation, no filter, no gradient.
const ELEVATION_SHADOWS = Object.freeze({
  flat: "none",
  hairline: "0 1px 0 rgba(0, 0, 0, 0.28)",
  lifted: "0 10px 26px -14px rgba(0, 0, 0, 0.78)",
});

function channels(hex) {
  const value = String(hex).replace("#", "");
  return [0, 2, 4].map((index) => parseInt(value.slice(index, index + 2), 16));
}

function rgba(hex, alpha) {
  const [r, g, b] = channels(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function clampRadius(value, delta) {
  return `${Math.max(0, value + delta)}px`;
}

// Relative luminance / contrast, used by the accessibility assertions so the
// certification numbers come from the same source as the projection.
export function relativeLuminance(hex) {
  const [r, g, b] = channels(hex).map((channel) => {
    const srgb = channel / 255;
    return srgb <= 0.03928 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(foreground, background) {
  const [lighter, darker] = [relativeLuminance(foreground), relativeLuminance(background)]
    .sort((a, b) => b - a);
  return (lighter + 0.05) / (darker + 0.05);
}

// ── Paint ───────────────────────────────────────────────────────────────────
// Structured paint values are serialized to CSS ONLY here, by repository-owned
// code. A contract never stores or supplies a CSS string; it stores a bounded
// discriminated object, and this function is the single place that renders it.

export function paintColors(paint) {
  if (!paint || typeof paint !== "object") return [];
  if (paint.mode === "solid") return [paint.color];
  return Array.isArray(paint.stops) ? paint.stops.map((stop) => stop.color) : [];
}

// The single representative colour for places that need one (the focus ring,
// hairline derivations). For a gradient this is its first stop.
export function paintBaseColor(paint) {
  return paintColors(paint)[0] ?? "#000000";
}

function stopList(stops) {
  return stops.map((stop) => `${stop.color} ${+(stop.position * 100).toFixed(4)}%`).join(", ");
}

export function paintToCss(paint) {
  if (!paint || typeof paint !== "object") return "transparent";
  if (paint.mode === "solid") return paint.color;
  if (paint.mode === "linear_gradient") {
    return `linear-gradient(${paint.angle}deg, ${stopList(paint.stops)})`;
  }
  const x = +(paint.focalPoint.x * 100).toFixed(4);
  const y = +(paint.focalPoint.y * 100).toFixed(4);
  return `radial-gradient(${paint.shape} at ${x}% ${y}%, ${stopList(paint.stops)})`;
}

// Gradient contrast is NOT computed here. Judging a gradient by its declared
// stops is unsound, and the single authority for the conservative
// whole-field bound is `paintContrastLowerBound` in the Shape Contract value
// schema, which the resolver also uses. A second implementation here would be
// a drift risk, so there isn't one.

/**
 * Projects a resolved `{ surfaceKey: { propertyKey: value } }` map into CSS
 * custom properties. Pure and deterministic: identical input always yields a
 * byte-identical, key-sorted result.
 */
export function projectSwitchboardTokens(resolved) {
  const shell = resolved.verse_shell;
  const mast = resolved.domain_mast;
  const floor = resolved.floor;
  const node = resolved.channel_node;
  const stage = resolved.stage;
  const composer = resolved.composer;
  const context = resolved.context_pane;
  const profile = resolved.profile_card;

  // A paint may be a gradient, but several `--sbw-*` tokens are consumed in
  // places that require a single colour (the focus ring, skeleton beds). Those
  // keep the paint's representative colour; the paint itself travels in a
  // `--dsrp-*` token applied to the one element that paints the background.
  const shellColor = paintBaseColor(shell.shellBackground);
  const floorColor = paintBaseColor(floor.floorSurface);
  const stageColor = paintBaseColor(stage.stageSurface);

  const tokens = {
    // ── Tokens the real Switchboard CSS already consumes ──────────────────
    "--sbw-bg": shellColor,
    "--sbw-sunken": shell.shellSunkenSurface,
    "--sbw-wall": floorColor,
    "--sbw-stage": stageColor,
    "--sbw-panel": composer.composerSurface,
    "--sbw-elevated": node.nodeBackground,
    "--sbw-line": floor.floorHairline,
    "--sbw-line-soft": floor.floorHairline,
    "--sbw-line-strong": node.nodeBorderColor,
    "--sbw-text": node.titleColor,
    "--sbw-text-dim": floor.roomHeadingColor,
    "--sbw-text-mute": node.topicColor,
    "--sbw-text-faint": node.topicColor,
    "--sbw-ember": node.unreadAccent,
    "--sbw-ember-dim": node.nodeSelectedEdge,
    "--sbw-ember-wash": rgba(node.unreadAccent, 0.12),
    "--sbw-font-identity": FONT_STACKS[mast.mastIdentityFontFamily],
    "--sbw-r-xs": clampRadius(node.nodeRadius, -6),
    "--sbw-r-sm": clampRadius(node.nodeRadius, -3),
    "--sbw-r-md": clampRadius(node.nodeRadius, 0),
    "--sbw-r-lg": clampRadius(node.nodeRadius, 3),
    // Mirrors the production focus formula so the ring stays a two-tone ring
    // against whatever shell the preset chose.
    "--sbw-focus": `0 0 0 2px ${shellColor}, 0 0 0 4px ${node.unreadAccent}`,

    // ── Structured paint, serialized here and nowhere else ────────────────
    "--dsrp-shell-bg": paintToCss(shell.shellBackground),
    "--dsrp-floor-bg": paintToCss(floor.floorSurface),
    "--dsrp-stage-bg": paintToCss(stage.stageSurface),

    // ── Binding tokens for currently hardcoded production literals ────────
    "--dsrp-mast-bg": paintToCss(mast.mastSurface),
    "--dsrp-mast-title": mast.mastIdentityColor,
    "--dsrp-room-heading": floor.roomHeadingColor,
    "--dsrp-node-bg": node.nodeBackground,
    "--dsrp-node-border": node.nodeBorderColor,
    "--dsrp-node-shadow": ELEVATION_SHADOWS[node.nodeElevation],
    "--dsrp-node-selected-bg": paintToCss(node.nodeSelectedSurface),
    "--dsrp-node-selected-edge": node.nodeSelectedEdge,
    "--dsrp-node-title-color": node.titleColor,
    "--dsrp-node-title-font": FONT_STACKS[node.titleFontFamily],
    "--dsrp-node-title-size": `${node.titleSize}px`,
    "--dsrp-node-title-weight": String(node.titleWeight),
    "--dsrp-node-topic-color": node.topicColor,
    "--dsrp-stage-mast-bg": paintToCss(stage.stageMastSurface),
    "--dsrp-msg-author": stage.messageAuthorColor,
    "--dsrp-msg-body": stage.messageBodyColor,
    "--dsrp-composer-bg": composer.composerSurface,
    "--dsrp-composer-radius": `${composer.composerRadius}px`,
    "--dsrp-context-bg": context.contextSurface,
    "--dsrp-profile-bg": profile.profileCardSurface,
    "--dsrp-profile-radius": `${profile.profileCardRadius}px`,
  };

  const sorted = {};
  for (const key of Object.keys(tokens).sort()) sorted[key] = tokens[key];
  return Object.freeze(sorted);
}

export function tokensToCssText(tokens) {
  return Object.entries(tokens).map(([key, value]) => `${key}: ${value};`).join(" ");
}

export const SWITCHBOARD_FONT_STACKS = FONT_STACKS;
export const SWITCHBOARD_ELEVATION_SHADOWS = ELEVATION_SHADOWS;
