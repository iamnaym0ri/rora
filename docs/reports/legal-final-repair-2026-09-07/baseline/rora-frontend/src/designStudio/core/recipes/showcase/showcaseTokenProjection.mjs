// Showcase recipe-owned translation from resolved semantic values to a fixed
// renderer token vocabulary. Contracts never carry CSS, selectors, stacks or
// module paths; this static catalog is the only place a font key becomes CSS.

export const SHOWCASE_FONT_STACKS = Object.freeze({
  archivo: '"Archivo", system-ui, sans-serif',
  cormorantGaramond: '"Cormorant Garamond", "Times New Roman", Georgia, serif',
  ibmPlexSans: '"IBM Plex Sans", system-ui, -apple-system, "Segoe UI", sans-serif',
  inter: '"Inter", system-ui, -apple-system, "Segoe UI", sans-serif',
  montserrat: '"Montserrat", system-ui, "Segoe UI", sans-serif',
  newsreader: '"Newsreader", Georgia, "Times New Roman", serif',
  spaceGrotesk: '"Space Grotesk", "Segoe UI", system-ui, sans-serif',
  spectral: '"Spectral", Georgia, "Times New Roman", serif',
});

export const SHOWCASE_UI_FONT_KEYS = Object.freeze([
  "archivo", "ibmPlexSans", "inter", "montserrat", "spaceGrotesk",
]);

export const SHOWCASE_HEADING_FONT_KEYS = Object.freeze([
  "archivo", "cormorantGaramond", "ibmPlexSans", "inter", "montserrat",
  "newsreader", "spaceGrotesk", "spectral",
]);

const HEX6 = /^#[0-9A-Fa-f]{6}$/;

function channels(hex) {
  const value = String(hex).replace("#", "");
  return [0, 2, 4].map((index) => parseInt(value.slice(index, index + 2), 16));
}

function toHex(rgb) {
  return `#${rgb.map((value) => Math.max(0, Math.min(255, Math.round(value)))
    .toString(16).padStart(2, "0")).join("").toUpperCase()}`;
}

function mixColor(base, toward, amount) {
  const from = channels(base);
  const to = channels(toward);
  return toHex(from.map((value, index) => value + ((to[index] - value) * amount)));
}

function luminance(hex) {
  const values = channels(hex).map((value) => {
    const channel = value / 255;
    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return (0.2126 * values[0]) + (0.7152 * values[1]) + (0.0722 * values[2]);
}

export function showcaseContrastRatio(foreground, background) {
  const values = [luminance(foreground), luminance(background)].sort((a, b) => b - a);
  return (values[0] + 0.05) / (values[1] + 0.05);
}

function requireHex(value, role) {
  if (!HEX6.test(String(value || ""))) {
    throw new Error(`Showcase presentation: choose a six-digit hexadecimal colour for ${role}.`);
  }
  return String(value).toUpperCase();
}

function requireFont(key, role) {
  const stack = SHOWCASE_FONT_STACKS[key];
  if (!stack) throw new Error(`Showcase presentation: choose an approved font for ${role}.`);
  return stack;
}

function accessibleTone(background, amount, minimum = 4.5) {
  const light = luminance(background) >= 0.18;
  const pole = light ? "#000000" : "#FFFFFF";
  for (let step = 0; step <= 40; step += 1) {
    const candidate = mixColor(background, pole, Math.min(1, amount + (step * 0.01)));
    if (showcaseContrastRatio(candidate, background) >= minimum) return candidate;
  }
  return pole;
}

function deriveSurface(background, { selected = 0.82 } = {}) {
  const light = luminance(background) >= 0.18;
  const pole = light ? "#000000" : "#FFFFFF";
  const ink = accessibleTone(background, 0.94, 7);
  const dim = accessibleTone(background, 0.68);
  const faint = accessibleTone(background, 0.56);
  const lineColor = light ? "24, 22, 18" : "255, 255, 255";
  return Object.freeze({
    ink,
    dim,
    faint,
    line: `rgba(${lineColor}, 0.12)`,
    lineStrong: `rgba(${lineColor}, 0.22)`,
    panel: mixColor(background, pole, 0.035),
    elevated: mixColor(background, pole, 0.07),
    selected: mixColor(background, pole, selected),
  });
}

/** Complete projection for a bound Showcase; malformed input fails atomically. */
export function projectShowcaseTokens(presentation, base) {
  const read = (surfaceKey, propertyKey) => {
    const value = presentation?.[surfaceKey]?.[propertyKey];
    return value === undefined ? base?.[surfaceKey]?.[propertyKey] : value;
  };
  const railBackground = requireHex(read("home_rail", "railBackground"), "the Home Rail");
  const sectionBackground = requireHex(read("rail_sections", "sectionBackground"), "rail sections");
  const sectionTitleColor = requireHex(read("rail_sections", "sectionTitleColor"), "rail section titles");
  const wallBackground = requireHex(read("wall_canvas", "wallBackground"), "the wall");
  const verseTitleColor = requireHex(read("verse_identity", "verseTitleColor"), "the Verse title");
  const worksTitleColor = requireHex(read("works_heading", "worksTitleColor"), "the Works heading");
  const featuringTitleColor = requireHex(read("featuring_heading", "featuringTitleColor"), "the Featuring heading");

  const pairs = [
    [sectionTitleColor, sectionBackground, "This destination title blends into its card. Choose a lighter or darker title colour."],
    [verseTitleColor, wallBackground, "The Verse title blends into the wall. Choose a lighter or darker title colour."],
    [worksTitleColor, wallBackground, "The Works heading blends into the wall. Choose a lighter or darker title colour."],
    [featuringTitleColor, wallBackground, "The Featuring heading blends into the wall. Choose a lighter or darker title colour."],
  ];
  for (const [foreground, background, message] of pairs) {
    if (showcaseContrastRatio(foreground, background) < 4.5) throw new Error(message);
  }

  const rail = deriveSurface(railBackground);
  const section = deriveSurface(sectionBackground);
  const wall = deriveSurface(wallBackground);
  const same = (surfaceKey, propertyKey, value) =>
    JSON.stringify(base?.[surfaceKey]?.[propertyKey]) === JSON.stringify(value);
  const interfaceFont = read("showcase_shell", "interfaceFontFamily");
  const sectionTitleFont = read("rail_sections", "sectionTitleFontFamily");
  const worksTitleFont = read("works_heading", "worksTitleFontFamily");
  const interfaceMoved = !same("showcase_shell", "interfaceFontFamily", interfaceFont);
  const sectionTitleFontMoved = !same("rail_sections", "sectionTitleFontFamily", sectionTitleFont);
  const sectionTitleColorMoved = !same("rail_sections", "sectionTitleColor", sectionTitleColor);
  const worksTitleFontMoved = !same("works_heading", "worksTitleFontFamily", worksTitleFont);
  const worksTitleColorMoved = !same("works_heading", "worksTitleColor", worksTitleColor);

  return {
    "--swz-interface-font": requireFont(interfaceFont, "the interface"),
    "--swz-rail-bg": railBackground,
    "--swz-rail-title-font": requireFont(read("home_rail", "railTitleFontFamily"), "the Home Rail title"),
    "--swz-section-bg": sectionBackground,
    "--swz-section-title-font": requireFont(sectionTitleFont, "rail section titles"),
    "--swz-section-title-color": sectionTitleColor,
    "--swz-wall-bg": wallBackground,
    "--swz-verse-title-font": requireFont(read("verse_identity", "verseTitleFontFamily"), "the Verse title"),
    "--swz-verse-title-color": verseTitleColor,
    "--swz-works-title-font": requireFont(worksTitleFont, "the Works heading"),
    "--swz-works-title-color": worksTitleColor,
    "--swz-featuring-title-font": requireFont(read("featuring_heading", "featuringTitleFontFamily"), "the Featuring heading"),
    "--swz-featuring-title-color": featuringTitleColor,
    ...(interfaceMoved ? {
      "--swz-interface-nav-font": requireFont(interfaceFont, "the interface"),
    } : {}),
    ...(!same("home_rail", "railBackground", railBackground) ? {
      "--swz-rail-ink": rail.ink,
      "--swz-rail-dim": rail.dim,
      "--swz-rail-faint": rail.faint,
      "--swz-rail-line": rail.line,
      "--swz-rail-line-strong": rail.lineStrong,
      "--swz-compact-rail-bg": railBackground,
    } : {}),
    ...(!same("rail_sections", "sectionBackground", sectionBackground) ? {
      "--swz-section-dim": section.dim,
      "--swz-section-faint": section.faint,
      "--swz-section-line": section.line,
      "--swz-section-line-strong": section.lineStrong,
      "--swz-section-elevated": section.elevated,
      "--swz-section-selected": section.selected,
      "--swz-section-artist-bg": sectionBackground,
      "--swz-compact-section-bg": sectionBackground,
    } : {}),
    ...(sectionTitleFontMoved ? {
      "--swz-compact-section-title-font": requireFont(sectionTitleFont, "rail section titles"),
    } : {}),
    ...(sectionTitleColorMoved ? {
      "--swz-compact-section-title-color": sectionTitleColor,
    } : {}),
    ...(worksTitleFontMoved ? {
      "--swz-works-destination-font": requireFont(worksTitleFont, "the Works heading"),
    } : {}),
    ...(worksTitleColorMoved ? {
      "--swz-works-destination-color": worksTitleColor,
    } : {}),
    ...(!same("wall_canvas", "wallBackground", wallBackground) ? {
      "--swz-wall-ink": wall.ink,
      "--swz-wall-dim": wall.dim,
      "--swz-wall-faint": wall.faint,
      "--swz-wall-line": wall.line,
      "--swz-wall-line-strong": wall.lineStrong,
      "--swz-wall-panel": wall.panel,
      "--swz-wall-elevated": wall.elevated,
    } : {}),
  };
}
