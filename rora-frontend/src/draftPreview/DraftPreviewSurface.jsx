// The `.verse-surface` a live Verse renders inside, reproduced for a preview.
//
// Same class, same data attributes and the same `--rora-*` token stamping as
// `Verse.jsx`, built from the draft's own compiled theme coordinates, so every
// recipe stylesheet keyed on the shell (`[data-region-policy]`,
// `[data-block-mode="self_verse"]`, `:has(.rd)`, `:has(.sw)`) applies exactly as
// it does on the real Verse. Stack recipes (Reader, Showcase) get the
// `.layout-stack` the shell's StackLayout renders; Channel Hub mounts directly,
// on the Switchboard's neutral canvas, as `Verse.jsx` does.

import { useMemo } from "react";

// Mirrors Verse.jsx SWITCHBOARD_NEUTRAL_SURFACES.
const SWITCHBOARD_NEUTRAL_SURFACES = Object.freeze({
  "--rora-bg-base": "#09090a",
  "--rora-bg-rail": "#0e0e0f",
  "--rora-bg-stage": "#101011",
  "--rora-bg-elevated": "#181819",
  "--sbw-runtime-bg": "#0c0c0d",
});

// Mirrors Verse.jsx designStyle: token key -> CSS custom property.
const TOKEN_PROPERTIES = Object.freeze({
  accent: "--rora-accent",
  accentSoft: "--rora-accent-soft",
  accentStrong: "--rora-accent-strong",
  bgBase: "--rora-bg-base",
  bgRail: "--rora-bg-rail",
  bgStage: "--rora-bg-stage",
  bgElevated: "--rora-bg-elevated",
  textBase: "--rora-text-base",
  fontDisplay: "--rora-font-display",
  fontBody: "--rora-font-body",
  densityRow: "--rora-density-row",
  densityRowTouch: "--rora-density-row-touch",
  railBorder: "--rora-rail-border",
  railShadow: "--rora-rail-shadow",
  channelRowRadius: "--rora-channel-row-radius",
  channelRowPad: "--rora-channel-row-pad",
  memberRowGap: "--rora-member-row-gap",
});

export default function DraftPreviewSurface({ surface = {}, variant = "stack", children }) {
  const style = useMemo(() => {
    const next = {};
    if (surface?.accentColor) next["--verse-accent"] = surface.accentColor;
    const tokens = surface?.designTokens || {};
    for (const [key, property] of Object.entries(TOKEN_PROPERTIES)) {
      if (typeof tokens[key] === "string" && tokens[key]) next[property] = tokens[key];
    }
    if (variant === "switchboard") {
      Object.assign(next, SWITCHBOARD_NEUTRAL_SURFACES);
      next["--sbw-runtime-accent"] = tokens.accent || surface?.accentColor || "#f07a4b";
    }
    return next;
  }, [surface, variant]);

  return (
    <div
      className="verse-surface dp-surface"
      data-theme="dark"
      data-accent="pink"
      data-block-mode="self_verse"
      data-tone={surface?.tone || undefined}
      data-archetype={surface?.archetype || undefined}
      data-style-profile={surface?.styleProfile || undefined}
      data-default-surface={surface?.defaultSurface || undefined}
      data-region-policy={surface?.regionPolicyShape || undefined}
      data-navigation-skin={surface?.navigationSkin || undefined}
      data-member-rail-layout={surface?.designTokens?.memberRailLayout || undefined}
      data-channel-hub-presentation={variant === "switchboard" ? "switchboard" : undefined}
      style={style}
    >
      {variant === "switchboard"
        ? <div className="dp-chub-frame">{children}</div>
        : <div className="layout-stack" style={{ "--maxW": "100%", "--pad": "0px", "--gap": "0px" }}>{children}</div>}
    </div>
  );
}
