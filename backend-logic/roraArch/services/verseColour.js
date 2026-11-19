// Release 2.2.19k (owner brief S1.5, B4/C8): the Verse's own colour in each Joined-feed packet, so a card follows the
// Verse's light or dark native colour live.
//
// The value is the Verse's root background as its applied design resolves it (Design Studio runtime presentation):
//   Showcase     wall_canvas.wallBackground
//   Reader       reader_shell.readerBackground
//   Channel Hub  verse_shell.hubBackground
// else the compiled tokens (runtime.designTokens.bgBase, runtime.themeTokens.bgBase). A paint (`{mode, color}` or a
// gradient with stops) reduces to its first colour. scheme = dark when the relative luminance is below 0.4.
// Null for a Verse that names none (predefined Verses keep their template look).
import { logger } from "../../shared/logger.js";

const ROOTS = Object.freeze([
  ["wall_canvas", "wallBackground"],
  ["reader_shell", "readerBackground"],
  ["verse_shell", "hubBackground"],
]);
const TTL_MS = 60_000;
const cache = new Map();

const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;
const isObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);

/** The first plain hex colour in a paint value (string, {color}, {stops:[{color}]}), normalised to #rrggbb. */
export function paintColour(value) {
  if (typeof value === "string") {
    const s = value.trim();
    if (HEX.test(s)) {
      return s.length === 4 ? `#${s[1]}${s[1]}${s[2]}${s[2]}${s[3]}${s[3]}`.toLowerCase() : s.toLowerCase();
    }
    const m = /#(?:[0-9a-f]{6}|[0-9a-f]{3})\b/i.exec(s);
    return m ? paintColour(m[0]) : null;
  }
  if (!isObject(value)) return null;
  for (const key of ["color", "colour", "value", "from"]) {
    const c = paintColour(value[key]);
    if (c) return c;
  }
  const stops = Array.isArray(value.stops) ? value.stops : Array.isArray(value.colors) ? value.colors : [];
  for (const stop of stops) {
    const c = paintColour(isObject(stop) ? stop.color ?? stop.colour ?? stop.value : stop);
    if (c) return c;
  }
  return null;
}

/** WCAG relative luminance of #rrggbb. */
export function relativeLuminance(hex) {
  const n = parseInt(hex.slice(1), 16);
  const channel = (v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255);
}

export function colourFrom(value, source) {
  const hex = paintColour(value);
  if (!hex) return null;
  return { scheme: relativeLuminance(hex) < 0.4 ? "dark" : "light", value: hex, source };
}

/** The colour from an already-resolved runtime presentation and the Verse row's compiled tokens. */
export function verseColourFromParts({ presentation = null, verse = null } = {}) {
  const surfaces = isObject(presentation?.surfaces) ? presentation.surfaces : {};
  for (const [surfaceKey, propertyKey] of ROOTS) {
    const c = colourFrom(surfaces[surfaceKey]?.[propertyKey], `${surfaceKey}.${propertyKey}`);
    if (c) return c;
  }
  if (verse?.is_predefined === true) return null;
  const runtime = verse?.compiled_payload?.manifest?.runtime || null;
  return colourFrom(runtime?.designTokens?.bgBase, "designTokens.bgBase")
    || colourFrom(runtime?.themeTokens?.bgBase, "themeTokens.bgBase");
}

/** Colours for many Verse rows (predefined rows get null). Cached per Verse for a minute; never throws. */
export async function verseColoursFor(verseRows, deps = {}) {
  // Loaded on first use: the Design Studio service pulls the media/resource stack, which a feed read must not import
  // eagerly (and which unit tests of unrelated paths never configure).
  const service = deps.designStudioService
    || (await import("../../verseArch/designStudio/designStudioService.js")).designStudioService;
  const now = Date.now();
  const out = new Map();
  await Promise.all((verseRows || []).filter(Boolean).map(async (verse) => {
    const id = Number(verse.verse_id);
    if (!Number.isSafeInteger(id) || id <= 0) return;
    if (verse.is_predefined === true) { out.set(id, null); return; }
    const hit = cache.get(id);
    if (hit && hit.expires > now) { out.set(id, hit.value); return; }
    let presentation = null;
    try { presentation = await service.runtimePresentation({ verseId: id }); }
    catch (err) { logger.warn({ err: { message: err?.message }, verseId: id, where: "verseColour" }, "Verse presentation unavailable"); }
    const value = verseColourFromParts({ presentation, verse });
    cache.set(id, { value, expires: now + TTL_MS });
    out.set(id, value);
  }));
  return out;
}

/** Forget a Verse's cached colour (its design changed). */
export function forgetVerseColour(verseId) {
  cache.delete(Number(verseId));
}
