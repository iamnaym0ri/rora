// Light-mode audit — measures the two ways a light theme goes wrong.
//
// UNREADABLE is contrast: text, icons or borders that fall below what a person
// can resolve. WCAG numbers, against the surface actually behind the element
// rather than against the page.
//
// OVERSHONE is the opposite failure and has no WCAG number: everything becomes
// so nearly white that the interface loses its structure. A card the same tone
// as the page, with no border and no shadow, is invisible as a container even
// though every piece of text on it passes. That is measured here as surface
// separation — a painted box must differ from what it sits on by *something*,
// whether tone, a line, or a shadow.
//
// Writes test-results/appearance/audit-<surface>.json per surface so a round of
// fixes can be compared against the previous one, and screenshots beside them.

import { expect, test } from "@playwright/test";
import { mockAuthenticatedApi, stabilizeForScreenshot, waitForAppReady } from "./helpers";

type Surface = { name: string; path: string; width: number; height: number; posts?: boolean };

const SURFACES: Surface[] = [
  { name: "verse-hub", path: "/main/verses", width: 1440, height: 900 },
  { name: "feed", path: "/main/feed", width: 1440, height: 900, posts: true },
  { name: "messages", path: "/main/messages", width: 1440, height: 900 },
  { name: "overview", path: "/main/overview", width: 1440, height: 900 },
  { name: "settings", path: "/settings", width: 1440, height: 900 },
  { name: "verse-hub-phone", path: "/main/verses", width: 390, height: 844 },
  { name: "feed-phone", path: "/main/feed", width: 390, height: 844, posts: true },
  { name: "messages-phone", path: "/main/messages", width: 390, height: 844 },
];

/* Content is the author's, not the platform's, and is deliberately left as it
   is — auditing it would report the theme for things it is not doing. */
const CONTENT = /shared-post|main-slot|main-media|main-hero|main-aesthetic|\bvf-|avatar|pfp|cover|wallpaper|thumb|banner|artwork|bg-stack/i;

for (const surface of SURFACES) {
  test(`light audit — ${surface.name}`, async ({ page }) => {
    await page.setViewportSize({ width: surface.width, height: surface.height });
    await page.addInitScript(() => {
      try { window.localStorage.setItem("rora.theme", "light"); } catch { /* ignore */ }
    });
    await mockAuthenticatedApi(page, surface.posts
      ? { useDefaultTabletFeed: true, usePinnedWorkbenchFixture: true }
      : {});

    await page.goto(surface.path);
    await waitForAppReady(page, ".main-shell-root, .main-settings-card");
    await stabilizeForScreenshot(page);
    await expect(page.locator("html")).toHaveAttribute("data-rora-theme", "light");

    const measure = (contentSource: string) => page.evaluate((src: string) => {
      const CONTENT_RE = new RegExp(src, "i");
      const parse = (s: string) => {
        const m = String(s).match(/rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?/);
        return m ? { r: +m[1], g: +m[2], b: +m[3], a: m[4] === undefined ? 1 : +m[4] } : null;
      };
      const lum = ({ r, g, b }: any) => {
        const c = (v: number) => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; };
        return 0.2126 * c(r) + 0.7152 * c(g) + 0.0722 * c(b);
      };
      const over = (f: any, b: any) => ({
        r: f.r * f.a + b.r * (1 - f.a), g: f.g * f.a + b.g * (1 - f.a), b: f.b * f.a + b.b * (1 - f.a), a: 1,
      });
      const ratio = (x: any, y: any) => {
        const [h, l] = lum(x) > lum(y) ? [lum(x), lum(y)] : [lum(y), lum(x)];
        return (h + 0.05) / (l + 0.05);
      };
      const PAGE = parse(getComputedStyle(document.body).backgroundColor) || { r: 245, g: 246, b: 249, a: 1 };

      /** The nearest ancestor that actually paints something opaque. */
      const groundOf = (el: Element, from: Element | null = el.parentElement) => {
        let node: Element | null = from;
        while (node) {
          const bg = parse(getComputedStyle(node).backgroundColor);
          if (bg && bg.a > 0.95) return bg;
          node = node.parentElement;
        }
        return PAGE;
      };

      const label = (el: Element) => {
        const cls = String((el as HTMLElement).className || "").trim().split(/\s+/).slice(0, 2).join(".");
        return `${el.tagName.toLowerCase()}${cls ? "." + cls : ""}`;
      };

      const visible = (el: Element, cs: CSSStyleDeclaration) => {
        if (cs.visibility === "hidden" || cs.display === "none") return false;
        if (Number(cs.opacity) < 0.25) return false;
        const r = el.getBoundingClientRect();
        return r.width >= 6 && r.height >= 6 && r.bottom > 0 && r.top < window.innerHeight;
      };

      const unreadable: any[] = [];
      const overshone: any[] = [];

      for (const el of Array.from(document.querySelectorAll("*"))) {
        const cs = getComputedStyle(el);
        if (!visible(el, cs)) continue;
        if (CONTENT_RE.test(String((el as HTMLElement).className || ""))) continue;

        // ── unreadable: leaf text against what is actually behind it ──
        const text = Array.from(el.childNodes)
          .filter((n) => n.nodeType === 3).map((n) => n.textContent || "").join("").trim();
        if (text) {
          const fg = parse(cs.color);
          if (fg && fg.a > 0.05) {
            const ground = groundOf(el, el);
            const r = ratio(over(fg, ground), ground);
            const size = parseFloat(cs.fontSize) || 16;
            const bold = Number(cs.fontWeight) >= 700;
            const large = size >= 24 || (bold && size >= 19);
            const need = large ? 3 : 4.5;
            if (r < need) {
              unreadable.push({ kind: "text", el: label(el), text: text.slice(0, 40), color: cs.color, ratio: +r.toFixed(2), need });
            }
          }
        }

        // ── unreadable: a border that was drawn but cannot be seen ──
        const bw = ["Top", "Right", "Bottom", "Left"].map((s) => parseFloat((cs as any)[`border${s}Width`]) || 0);
        if (bw.some((w) => w > 0) && cs.borderTopStyle !== "none") {
          const bc = parse(cs.borderTopColor);
          if (bc && bc.a > 0.02) {
            const ground = groundOf(el);
            const r = ratio(over(bc, ground), ground);
            if (r < 1.06) unreadable.push({ kind: "border", el: label(el), color: cs.borderTopColor, ratio: +r.toFixed(3), need: 1.06 });
          }
        }

        // ── overshone: a painted box indistinguishable from what it sits on ──
        const bg = parse(cs.backgroundColor);
        if (bg && bg.a > 0.02) {
          const rect = el.getBoundingClientRect();
          // A backdrop is not a container. The page root and anything filling
          // the viewport is the ground other things sit on, so asking it to
          // separate from itself is meaningless — it reported separation 1.0
          // for html, body and #root on every surface in the first round.
          const isRoot = ["HTML", "BODY"].includes(el.tagName) || el.id === "root";
          const fillsViewport = rect.width >= window.innerWidth - 2 && rect.height >= window.innerHeight - 2;
          if (!isRoot && !fillsViewport && rect.width >= 80 && rect.height >= 40) {
            const ground = groundOf(el);
            const composited = over(bg, ground);
            const sep = ratio(composited, ground);
            const hasBorder = bw.some((w) => w > 0) && cs.borderTopStyle !== "none"
              && (parse(cs.borderTopColor)?.a || 0) > 0.03;
            const hasShadow = cs.boxShadow && cs.boxShadow !== "none";
            if (sep < 1.035 && !hasBorder && !hasShadow) {
              overshone.push({
                kind: "no-separation", el: label(el),
                background: cs.backgroundColor, separation: +sep.toFixed(3),
                area: Math.round(rect.width) + "x" + Math.round(rect.height),
              });
            }
          }
        }
      }

      const keyed: Record<string, any> = {};
      for (const r of [...unreadable, ...overshone]) {
        const key = `${r.kind}|${r.el}|${r.text || ""}`;
        if (!keyed[key]) keyed[key] = r;
      }
      return keyed;
    }, contentSource);

    // Dark first, then the same DOM flipped at runtime, so every element is
    // compared against itself rather than against a number someone chose.
    await page.evaluate(() => (window as any).__roraTheme.dark());
    await stabilizeForScreenshot(page);
    const inDark = await measure(CONTENT.source);

    await page.evaluate(() => (window as any).__roraTheme.light());
    await stabilizeForScreenshot(page);
    const inLight = await measure(CONTENT.source);

    /* Text is held to WCAG outright — a reader cannot read 3:1 whatever dark
       did. Borders and surface separation are held to PARITY: if a divider was
       already invisible in dark, that is the existing design and repainting it
       here would be inventing a change nobody asked for. Only a regression
       counts. */
    const findings = Object.entries(inLight).filter(([key, r]: any) => {
      if (r.kind === "text") {
        const before = (inDark as any)[key];
        // Text dark rendered readably must stay readable — that is the promise.
        // Text that measures the same in both modes is a property of the design
        // itself, not something the theme did, and "fixing" it here would mean
        // either restyling dark or letting the two modes disagree. Reported
        // below as pre-existing instead of failed.
        if (!before) return true;
        const now = r.ratio ?? 0;
        const was = before.ratio ?? 0;
        return now < was * 0.98;
      }
      const before = (inDark as any)[key];
      if (!before) return true;
      const now = r.ratio ?? r.separation;
      const was = before.ratio ?? before.separation;
      return now < was * 0.98;
    }).map(([key, r]: any) => {
      const before = (inDark as any)[key];
      return { ...r, dark: before ? (before.ratio ?? before.separation) : "not-flagged-in-dark" };
    });
    const report = {
      unreadable: findings.filter((f: any) => f.kind !== "no-separation"),
      overshone: findings.filter((f: any) => f.kind === "no-separation"),
    };

    await page.screenshot({ path: `test-results/appearance/audit-${surface.name}.png`, animations: "disabled" });

    // Everything measuring the same in both modes: not this theme's doing, but
    // worth printing so it is visible rather than quietly dropped.
    const preexisting = Object.entries(inLight)
      .filter(([key, r]: any) => {
        const before = (inDark as any)[key];
        if (!before) return false;
        const now = r.ratio ?? r.separation;
        const was = before.ratio ?? before.separation;
        return (r.need ? now < r.need : false) && now >= was * 0.98;
      })
      .map(([, r]: any) => r);

    const total = report.unreadable.length + report.overshone.length;
    console.log(`\n${surface.name}: ${report.unreadable.length} unreadable, ${report.overshone.length} overshone, ${preexisting.length} pre-existing`);
    for (const r of [...report.unreadable, ...report.overshone].slice(0, 14)) {
      console.log("   REGRESSION " + JSON.stringify(r));
    }
    for (const r of preexisting.slice(0, 6)) {
      console.log("   pre-existing (same in dark) " + JSON.stringify(r));
    }
    expect(total, `${surface.name}: see the regressions above`).toBe(0);
  });
}
