// On-media gate — light mode may never be less readable than dark, measured on
// the pixels a person actually sees.
//
// appearance-audit computes contrast from CSS: it walks up to the nearest
// OPAQUE background colour and skips anything classed as content (covers,
// wallpapers, avatars, heroes). That is the right tool for chrome on a flat
// page and blind to the failure that shipped with the first light theme — the
// HALF-FLIP: a block that kept its dark ground (a literal, a scrim, a photo)
// while the text on it followed the theme and turned dark too. A hero title at
// 1.04:1 over cover art passed the audit, because cover art is not a colour.
//
// So this one does not reason about CSS at all. It records every text leaf and
// icon with its computed colour, hides all glyphs, screenshots what is left —
// the real ground, pictures, blur and gradients included — and scores each
// glyph against the WORST tenth of the pixels behind it. Dark is measured the
// same way on the same DOM, and only a regression against dark fails: text the
// existing design already keeps faint is reported, not repainted.
import { expect, test, type Page } from "@playwright/test";
import { PNG } from "playwright-core/lib/utilsBundle";
import { mockAuthenticatedApi, stabilizeForScreenshot, waitForAppReady } from "./helpers";
import { installMediaMocks } from "./appearanceMediaMocks";

type Surface = { name: string; path: string; width: number; height: number };

const SURFACES: Surface[] = [
  { name: "verse-hub", path: "/main/verses", width: 1920, height: 950 },
  { name: "overview", path: "/main/overview", width: 1920, height: 950 },
  { name: "profile", path: "/profile/visual_user", width: 1920, height: 950 },
  { name: "messages", path: "/main/messages", width: 1920, height: 950 },
  { name: "feed", path: "/main/feed", width: 1920, height: 950 },
  { name: "profile-phone", path: "/profile/visual_user", width: 390, height: 844 },
  { name: "feed-phone", path: "/main/feed", width: 390, height: 844 },
];

type Finding = { el: string; parent: string; text: string; color: string; ground: string; worst: number; need: number };

const HIDE_GLYPHS = `
  *, *::before, *::after { color: transparent !important; -webkit-text-fill-color: transparent !important; text-shadow: none !important; caret-color: transparent !important; }
  svg, svg * { stroke: transparent !important; fill: transparent !important; }
  ::placeholder { color: transparent !important; }
`;

const lum = ([r, g, b]: number[]) => {
  const c = (v: number) => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * c(r) + 0.7152 * c(g) + 0.0722 * c(b);
};
const ratio = (x: number[], y: number[]) => {
  const [hi, lo] = lum(x) > lum(y) ? [lum(x), lum(y)] : [lum(y), lum(x)];
  return (hi + 0.05) / (lo + 0.05);
};

async function measure(page: Page, viewportWidth: number): Promise<Record<string, Finding>> {
  const items = await page.evaluate(() => {
    const label = (el: Element) => `${el.tagName.toLowerCase()}.${String((el as any).className?.baseVal ?? (el as any).className).trim().split(/\s+/).slice(0, 3).join(".")}`;
    const out: any[] = [];
    for (const el of Array.from(document.querySelectorAll("body *"))) {
      const cs = getComputedStyle(el);
      if (cs.visibility === "hidden" || cs.display === "none") continue;
      let opacity = 1;
      for (let n: Element | null = el; n; n = n.parentElement) opacity *= Number(getComputedStyle(n).opacity);
      if (opacity < 0.2) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 4 || r.height < 4 || r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth) continue;
      const cx = Math.min(innerWidth - 1, Math.max(0, r.left + r.width / 2));
      const cy = Math.min(innerHeight - 1, Math.max(0, r.top + r.height / 2));
      const top = document.elementFromPoint(cx, cy);
      if (top && top !== el && !el.contains(top) && !top.contains(el)) continue; // covered by something else
      const text = Array.from(el.childNodes).filter((n) => n.nodeType === 3).map((n) => n.textContent || "").join("").trim();
      const icon = el.tagName.toLowerCase() === "svg";
      if (!text && !icon) continue;
      const fill = (cs as any).webkitTextFillColor;
      out.push({
        el: label(el), parent: label(el.parentElement || el), text: text.slice(0, 28), icon, opacity,
        color: icon ? cs.color : (fill && fill !== cs.color ? fill : cs.color),
        size: parseFloat(cs.fontSize) || 16, bold: Number(cs.fontWeight) >= 700,
        box: [r.left, r.top, r.width, r.height],
      });
    }
    return out;
  });

  const tag = await page.addStyleTag({ content: HIDE_GLYPHS });
  await page.waitForTimeout(120);
  const png = PNG.sync.read(await page.screenshot({ animations: "disabled" }));
  await tag.evaluate((node) => (node as HTMLElement).remove());
  const scale = png.width / viewportWidth;

  const found: Record<string, Finding> = {};
  for (const it of items) {
    const m = String(it.color).match(/rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?/);
    if (!m) continue;
    const ink = [+m[1], +m[2], +m[3]];
    const alpha = (m[4] === undefined ? 1 : +m[4]) * it.opacity;
    if (alpha < 0.05) continue;
    const [x, y, w, h] = it.box;
    const ratios: number[] = [];
    const sum = [0, 0, 0];
    // Sampled over the middle of the box, where the glyphs are. The outer rim
    // of a small pill is rounded corner — page, not badge — and scoring white
    // text against the page beyond its own badge reports a fault nobody sees.
    for (let gy = 0; gy < 6; gy += 1) for (let gx = 0; gx < 12; gx += 1) {
      const px = Math.round((x + w * (0.14 + (0.72 * (gx + 0.5)) / 12)) * scale);
      const py = Math.round((y + h * (0.2 + (0.6 * (gy + 0.5)) / 6)) * scale);
      if (px < 0 || py < 0 || px >= png.width || py >= png.height) continue;
      const i = (py * png.width + px) * 4;
      const ground = [png.data[i], png.data[i + 1], png.data[i + 2]];
      ratios.push(ratio(ink.map((v, k) => v * alpha + ground[k] * (1 - alpha)), ground));
      ground.forEach((v, k) => { sum[k] += v; });
    }
    if (!ratios.length) continue;
    ratios.sort((p, q) => p - q);
    // A label over a picture is only as readable as its hardest stretch.
    const worst = ratios[Math.floor(ratios.length * 0.1)];
    const large = it.icon || it.size >= 24 || (it.bold && it.size >= 18.5);
    const need = large ? 3 : 4.5;
    if (worst >= need) continue;
    const key = `${it.el}|${it.parent}`;
    const row = { el: it.el, parent: it.parent, text: it.text, color: it.color, ground: `rgb(${sum.map((v) => Math.round(v / ratios.length)).join(",")})`, worst: +worst.toFixed(2), need };
    if (!found[key] || row.worst < found[key].worst) found[key] = row;
  }
  return found;
}

for (const surface of SURFACES) {
  test(`on-media parity — ${surface.name}`, async ({ page }) => {
    await page.setViewportSize({ width: surface.width, height: surface.height });
    await mockAuthenticatedApi(page, { useDefaultTabletFeed: true, useDefaultTabletMessages: true, usePinnedWorkbenchFixture: true });
    await installMediaMocks(page);
    await page.goto(surface.path);
    await waitForAppReady(page, ".main-shell-root");
    await page.waitForTimeout(1200); // wallpaper cross-fade + covers decoding

    await page.evaluate(() => (window as any).__roraTheme.dark());
    await stabilizeForScreenshot(page);
    const inDark = await measure(page, surface.width);

    await page.evaluate(() => (window as any).__roraTheme.light());
    await stabilizeForScreenshot(page);
    const inLight = await measure(page, surface.width);

    const regressions = Object.entries(inLight)
      .filter(([key, row]) => {
        const before = inDark[key];
        // New in light, or measurably worse than the same element in dark.
        return !before || row.worst < before.worst * 0.95;
      })
      .map(([key, row]) => ({ ...row, dark: inDark[key]?.worst ?? "readable" }));

    const shared = Object.keys(inLight).filter((key) => inDark[key]).length;
    console.log(`\n${surface.name}: ${regressions.length} regressions, ${shared} faint in both modes (existing design)`);
    for (const row of regressions.slice(0, 12)) console.log("   REGRESSION " + JSON.stringify(row));

    expect(regressions, `${surface.name}: light is less readable than dark here`).toEqual([]);
  });
}
