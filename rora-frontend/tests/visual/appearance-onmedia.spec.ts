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

/* THE GLASS CANVAS — where the shell has a wallpaper, the theme switch must not
 * move a pixel.
 *
 * Rora's chrome is blurred glass, and glass needs something behind it; here
 * that is the wallpaper. Thin dark glass over a dimmed photograph has no light
 * translation that keeps the blur visible (the first attempt was near-opaque
 * white slabs), so those pages are deliberately left exactly as dark renders
 * them. This is the assertion that "exactly" means exactly: same DOM, flipped
 * at runtime, compared pixel for pixel. A surface WITHOUT a wallpaper is checked
 * alongside to prove the comparison can tell the difference. */
const CANVAS: Array<Surface & { wallpaper: boolean }> = [
  { name: "verse-hub", path: "/main/verses", width: 1920, height: 950, wallpaper: true },
  { name: "profile", path: "/profile/visual_user", width: 1920, height: 950, wallpaper: true },
  { name: "profile-phone", path: "/profile/visual_user", width: 390, height: 844, wallpaper: true },
  { name: "messages", path: "/main/messages", width: 1920, height: 950, wallpaper: false },
];

for (const surface of CANVAS) {
  test(`glass canvas — ${surface.name} ${surface.wallpaper ? "is untouched by the theme" : "does follow the theme"}`, async ({ page }) => {
    await page.setViewportSize({ width: surface.width, height: surface.height });
    await mockAuthenticatedApi(page, { useDefaultTabletFeed: true, useDefaultTabletMessages: true, usePinnedWorkbenchFixture: true });
    await installMediaMocks(page);
    // The built-in Verse wallpapers are animated GIFs, which no screenshot
    // option can freeze: two captures a second apart differ by ~4% on their
    // own. A still stands in, so what is compared is the theme and nothing else.
    // (Only the image fetch: under Vite `x.gif?import` is the JS module that
    // hands the app its URL, and replacing THAT stops the app from booting.)
    await page.route(
      (url) => /\.gif$/i.test(url.pathname) && !url.searchParams.has("import"),
      (route) => route.fulfill({ path: "src/assets/grunge.jpg", contentType: "image/jpeg" }),
    );
    await page.goto(surface.path);
    await waitForAppReady(page, ".main-shell-root");
    await page.waitForTimeout(1200);

    await expect(page.locator(".main-shell-root.has-shell-background")).toHaveCount(surface.wallpaper ? 1 : 0);

    const shoot = async (mode: "dark" | "light") => {
      await page.evaluate((m) => (window as any).__roraTheme[m](), mode);
      await expect(page.locator("html")).toHaveAttribute("data-rora-theme", mode);
      await stabilizeForScreenshot(page);
      await page.waitForTimeout(250);
      return PNG.sync.read(await page.screenshot({ animations: "disabled", path: `test-results/appearance/canvas-${surface.name}-${mode}.png` }));
    };
    const dark = await shoot("dark");
    const light = await shoot("light");

    let moved = 0;
    for (let i = 0; i < dark.data.length; i += 4) {
      const delta = Math.abs(dark.data[i] - light.data[i]) + Math.abs(dark.data[i + 1] - light.data[i + 1]) + Math.abs(dark.data[i + 2] - light.data[i + 2]);
      if (delta > 24) moved += 1;
    }
    const share = moved / (dark.width * dark.height);
    console.log(`\n${surface.name}: ${(share * 100).toFixed(3)}% of pixels differ between dark and light`);

    if (surface.wallpaper) expect(share, "the theme switch repainted a wallpaper page").toBeLessThan(0.001);
    else expect(share, "a page without a wallpaper should turn light").toBeGreaterThan(0.5);
  });
}

test("glass canvas — the scope follows the wallpaper as you navigate", async ({ page }) => {
  // The dark scope hangs off `.has-shell-background`, so it has to come and go
  // with the wallpaper, not stick from whichever section loaded first.
  await page.setViewportSize({ width: 1920, height: 950 });
  await page.addInitScript(() => { try { window.localStorage.setItem("rora.theme", "light"); } catch { /* ignore */ } });
  await mockAuthenticatedApi(page, { useDefaultTabletFeed: true, useDefaultTabletMessages: true, usePinnedWorkbenchFixture: true });
  await installMediaMocks(page);

  const pageBase = () => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--rora-page-base").trim().toLowerCase());

  await page.goto("/main/verses");
  await waitForAppReady(page, ".main-shell-root");
  await expect(page.locator(".main-shell-root.has-shell-background")).toHaveCount(1);
  await expect(page.locator("html")).toHaveAttribute("data-rora-theme", "light");
  expect(await pageBase()).toBe("#000000"); // wallpaper up: dark tokens, light attribute

  await page.locator(".main-bottom-dock-inner .main-dock-btn").first().click(); // Feed: no wallpaper
  await expect(page.locator(".main-shell-root.has-shell-background")).toHaveCount(0);
  expect(await pageBase()).toBe("#eff1f5");

  await page.locator(".main-bottom-dock-inner .main-dock-btn.is-verse").click(); // and back
  await expect(page.locator(".main-shell-root.has-shell-background")).toHaveCount(1);
  expect(await pageBase()).toBe("#000000");
});
