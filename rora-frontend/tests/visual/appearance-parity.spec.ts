// Structural parity — light is the same interface in a different colour.
//
// The other suites prove dark did not change and that light is readable. Both
// can pass while the two modes are quietly different interfaces: a divider that
// exists in one and not the other, a card that loses its shadow, a control that
// stops painting a background, an element that shifts because a border
// collapsed to zero.
//
// So this compares the same DOM in both modes and requires everything except
// colour to be identical:
//
//   geometry      every box in the same place, to the pixel
//   definition    a box that paints a background in one mode paints one in the
//                 other; same for borders and shadows
//   presence      nothing becomes invisible, and nothing appears
//
// Colour is explicitly NOT compared — that is the part that is meant to differ.

import { expect, test } from "@playwright/test";
import { mockAuthenticatedApi, stabilizeForScreenshot, waitForAppReady } from "./helpers";

const SURFACES = [
  { name: "verse-hub", path: "/main/verses", width: 1440, height: 900 },
  { name: "feed", path: "/main/feed", width: 1440, height: 900, posts: true },
  { name: "messages", path: "/main/messages", width: 1440, height: 900 },
  { name: "overview", path: "/main/overview", width: 1440, height: 900 },
  { name: "settings", path: "/settings", width: 1440, height: 900 },
  { name: "verse-hub-phone", path: "/main/verses", width: 390, height: 844 },
  { name: "feed-phone", path: "/main/feed", width: 390, height: 844, posts: true },
];

for (const surface of SURFACES) {
  test(`structural parity — ${surface.name}`, async ({ page }) => {
    await page.setViewportSize({ width: surface.width, height: surface.height });
    await mockAuthenticatedApi(page, surface.posts
      ? { useDefaultTabletFeed: true, usePinnedWorkbenchFixture: true }
      : {});
    await page.goto(surface.path);
    await waitForAppReady(page, ".main-shell-root, .main-settings-card");

    const snapshot = () => page.evaluate(() => {
      const alphaOf = (v: string) => {
        const m = String(v).match(/rgba?\([\d.]+,\s*[\d.]+,\s*[\d.]+(?:,\s*([\d.]+))?/);
        return m ? (m[1] === undefined ? 1 : Number(m[1])) : 0;
      };
      /* Identity has to survive a re-render. Keying by document order does not:
         the app polls and React re-renders between the two snapshots, so index
         N is a different element each time — which reported 103 of 111 elements
         "lost and gained" and every geometry comparison meaningless. A path
         from the root is stable as long as the structure is, which is exactly
         the thing being tested. */
      const pathOf = (el: Element) => {
        const parts: string[] = [];
        let node: Element | null = el;
        while (node && node !== document.documentElement) {
          const parent: Element | null = node.parentElement;
          if (!parent) break;
          const idx = Array.prototype.indexOf.call(parent.children, node);
          parts.unshift(`${node.tagName}[${idx}]`);
          node = parent;
        }
        return parts.join(">");
      };

      const rows: Record<string, string> = {};
      const all = Array.from(document.querySelectorAll("*"));
      all.forEach((el) => {
        // Icon internals are drawn from the same markup in both modes; their
        // sub-pixel geometry is renderer noise, not interface structure.
        if (el.closest("svg") && el.tagName.toLowerCase() !== "svg") return;
        const cs = getComputedStyle(el);
        const r = el.getBoundingClientRect();
        if (r.width < 2 || r.height < 2) return;
        const borderWidths = ["Top", "Right", "Bottom", "Left"]
          .map((s) => parseFloat((cs as any)[`border${s}Width`]) || 0);
        /* "Declared", not "perceptible". A 1.5% white wash on a near-black
           surface is clearly visible — the ground is almost zero, so it is a
           28% relative change — while the same alpha on white is nothing. An
           alpha cutoff therefore asks the wrong question here and answers it
           differently per mode. This suite tests STRUCTURE: does the element
           paint a background, draw a border, cast a shadow. Whether the result
           can be seen is the audit suite's job, and it has its own measure. */
        const hasBorder = borderWidths.some((w) => w > 0)
          && cs.borderTopStyle !== "none"
          && alphaOf(cs.borderTopColor) > 0.001;
        // getAttribute, not .className — on SVG that is an object, not a string.
        // `rora-theme-switching` is the controller's own two-frame marker for a
        // mode change. It is not part of any element's identity, and keying on
        // it made <html> read as one element lost and another gained whenever
        // the light snapshot landed inside those two frames.
        const cls = (el.getAttribute("class") || "").trim().split(/\s+/)
          .filter((name) => name !== "rora-theme-switching")[0] || "";
        const key = `${pathOf(el)}#${el.tagName}.${cls}`;
        // An element mid-animation is a moving target, not a theme difference:
        // main-support-rail__pulse measured 52px in one snapshot and 50px in the
        // other purely because the keyframe had advanced. Its paint flags still
        // count; its geometry does not.
        const animating = cs.animationName && cs.animationName !== "none";
        rows[key] = [
          ...(animating ? ["anim", "anim", "anim", "anim"]
            : [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)]),
          alphaOf(cs.backgroundColor) > 0.001 ? "bg" : "-",
          hasBorder ? "border" : "-",
          cs.boxShadow && cs.boxShadow !== "none" ? "shadow" : "-",
          cs.backgroundImage && cs.backgroundImage !== "none" ? "bgimg" : "-",
          cs.visibility, Number(cs.opacity) > 0.02 ? "shown" : "hidden",
          borderWidths.join("/"),
        ].join("|");
      });
      return rows;
    });

    await page.evaluate(() => (window as any).__roraTheme.dark());
    await stabilizeForScreenshot(page);
    const dark = await snapshot();

    await page.evaluate(() => (window as any).__roraTheme.light());
    await stabilizeForScreenshot(page);
    const light = await snapshot();

    const onlyInDark = Object.keys(dark).filter((k) => !(k in light));
    const onlyInLight = Object.keys(light).filter((k) => !(k in dark));
    const differs = Object.keys(dark)
      .filter((k) => k in light && dark[k] !== light[k])
      .map((k) => ({ el: k.split("#")[1], dark: dark[k], light: light[k] }));

    const measured = Object.keys(dark).length;
    console.log(`\n${surface.name}: ${measured} elements — ${differs.length} differ, ${onlyInDark.length} lost, ${onlyInLight.length} gained`);
    for (const d of differs.slice(0, 12)) {
      console.log(`   ${d.el}\n      dark  ${d.dark}\n      light ${d.light}`);
    }

    expect(measured).toBeGreaterThan(50);
    expect({ differs: differs.slice(0, 12), onlyInDark, onlyInLight })
      .toEqual({ differs: [], onlyInDark: [], onlyInLight: [] });
  });
}
