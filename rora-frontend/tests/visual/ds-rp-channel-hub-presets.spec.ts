import { fileURLToPath } from "node:url";
import { test, expect, Page } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

// Variant Layer — Design Studio DS-RP — Channel Hub ten-preset visual
// certification.
//
// Everything here is fixture-only. The page under test is the accepted R3A
// Switchboard fixture harness (`switchboard-harness.html`), which is not a Vite
// build input and makes no network, auth, Supabase, Axios, realtime, or Command
// call. Presets reach it exactly the way the future Studio will resolve them:
//
//   named preset  ->  DS-R1 validated set operations  ->  resolved presentation
//                 ->  recipe-owned token projection   ->  CSS custom properties
//
// The projection and the binding stylesheet are the smallest pure recipe-owned
// preview wrappers. No production Switchboard component or CSS file is touched.

import {
  SWITCHBOARD_PRESETS,
  SWITCHBOARD_CANONICAL_BASE,
  resolveSwitchboardPresentation,
} from "../../src/designStudio/core/recipes/switchboard/switchboardPresetCatalog.mjs";
import {
  projectSwitchboardTokens,
  contrastRatio,
} from "../../src/designStudio/core/recipes/switchboard/switchboardTokenProjection.mjs";

// Paths are derived from this file, not the working directory, so the suite
// behaves identically however Playwright is invoked.
const SPEC_DIR = path.dirname(fileURLToPath(import.meta.url));
const EVIDENCE_DIR = path.resolve(
  SPEC_DIR,
  "../../test-results/recipe-era/self-verse-variant-layer/design-studio/ds-rp-channel-hub-preset-evidence",
);
fs.mkdirSync(EVIDENCE_DIR, { recursive: true });

const BINDING_CSS = fs.readFileSync(
  path.join(SPEC_DIR, "ds-rp-preset-binding.css"),
  "utf8",
);

// Every family used by the ten presets. index.html already loads all of them;
// the R3A fixture page only links a subset, so the evidence run adds the rest.
const FONT_HREF = "https://fonts.googleapis.com/css2"
  + "?family=Archivo:wght@400;500;600;700"
  + "&family=Cormorant+Garamond:wght@400;500;600;700"
  + "&family=IBM+Plex+Mono:wght@400;500;600"
  + "&family=IBM+Plex+Sans:wght@300;400;500;600;700"
  + "&family=Inter:wght@400;500;600;700"
  + "&family=Montserrat:wght@400;500;600;700"
  + "&family=Newsreader:wght@300;400;500;600"
  + "&family=Space+Grotesk:wght@400;500;600;700"
  + "&family=Spectral:wght@300;400;500;600"
  + "&display=swap";

type Row = { key: string; name: string; tokens: Record<string, string> };

const CANONICAL: Row = {
  key: "canonical-base",
  name: "Canonical base (reference — not a preset)",
  tokens: projectSwitchboardTokens(SWITCHBOARD_CANONICAL_BASE),
};

const PRESET_ROWS: Row[] = SWITCHBOARD_PRESETS.map((preset: any) => ({
  key: preset.presetKey.replace(/^switchboard\.preset\./, "").replace(/\.v1$/, ""),
  name: preset.presetKey,
  tokens: projectSwitchboardTokens(resolveSwitchboardPresentation(preset)),
}));

const ALL_ROWS: Row[] = [CANONICAL, ...PRESET_ROWS];

const VIEWPORTS: Record<string, { width: number; height: number }> = {
  desktop_1440: { width: 1440, height: 900 },
  desktop_1280: { width: 1280, height: 860 },
  tablet_1024: { width: 1024, height: 800 },
  tablet_768: { width: 768, height: 900 },
  phone_390: { width: 390, height: 780 },
  phone_320: { width: 320, height: 720 },
  // 200% zoom is a phone-equivalent CSS viewport at desktop device pixels.
  zoom_200: { width: 720, height: 820 },
};

async function openScene(page: Page, scene: string, viewport: keyof typeof VIEWPORTS) {
  await page.setViewportSize(VIEWPORTS[viewport]);
  await page.goto(`/switchboard-harness.html?scene=${scene}&vp=1440&chrome=0`);
  await page.waitForSelector(".sbw", { state: "attached" });
  await page.addStyleTag({ url: FONT_HREF }).catch(() => undefined);
  await page.addStyleTag({ content: BINDING_CSS });
  // The fixture viewer frames the shell at its own reference size; the evidence
  // run wants the shell to fill the real viewport under test.
  // Let the shell fill the real viewport under test and drop the fixture
  // viewer's own chrome, so every row is framed identically at full bleed.
  await page.addStyleTag({
    content: `.sbwh, .sbwh-stage, .sbwh-frame {
        width: 100% !important; max-width: none !important; min-width: 0 !important;
        height: 100vh !important; max-height: none !important;
        margin: 0 !important; padding: 0 !important; border: 0 !important;
        border-radius: 0 !important; box-shadow: none !important; overflow: hidden !important;
      }
      .sbwh { display: block !important; }
      .sbwh-stage { display: block !important; }
      .sbwh-watermark, .sbwh-bar, .sbwh-log, .sbwh-frame-meta { display: none !important; }
      html, body, #sbw-harness-root { margin: 0 !important; padding: 0 !important;
        height: 100% !important; overflow: hidden !important; }`,
  });
  await page.evaluate(() => document.fonts.ready).catch(() => undefined);
}

async function applyPreset(page: Page, row: Row) {
  await page.evaluate((tokens) => {
    document.querySelectorAll<HTMLElement>(".sbw").forEach((element) => {
      Object.entries(tokens).forEach(([name, value]) => {
        element.style.setProperty(name, value as string);
      });
    });
  }, row.tokens);
  await page.waitForTimeout(120);
}

const shot = (page: Page, name: string) =>
  page.screenshot({ path: path.join(EVIDENCE_DIR, `${name}.png`) });

async function horizontalOverflow(page: Page) {
  return page.evaluate(() => {
    const root = document.querySelector(".sbw") as HTMLElement | null;
    if (!root) return { root: 0, worst: 0, selector: "none" };
    let worst = 0;
    let selector = "none";
    root.querySelectorAll<HTMLElement>("*").forEach((element) => {
      const overflow = element.scrollWidth - element.clientWidth;
      if (overflow > worst && getComputedStyle(element).overflowX === "visible") {
        worst = overflow;
        selector = element.className?.toString().slice(0, 60) || element.tagName;
      }
    });
    return {
      root: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      worst,
      selector,
    };
  });
}

test.describe("DS-RP — Channel Hub ten-preset visual certification", () => {
  test("1440 full Switchboard overview for the base and all ten presets", async ({ page }) => {
    for (const row of ALL_ROWS) {
      await openScene(page, "SB-CORE-OWNER-NORMAL-1440", "desktop_1440");
      await applyPreset(page, row);
      await shot(page, `01-overview-1440-${row.key}`);
      const overflow = await horizontalOverflow(page);
      expect(overflow.root, `${row.key} overflows horizontally at 1440`).toBeLessThanOrEqual(1);
    }
  });

  test("Floor and channel-node specimen for the base and all ten presets", async ({ page }) => {
    for (const row of ALL_ROWS) {
      await openScene(page, "SB-CORE-MEMBER-BUSY-UNREAD-1440", "desktop_1440");
      await applyPreset(page, row);
      const wall = page.locator(".sbw-wall").first();
      await expect(wall).toBeVisible();
      await wall.screenshot({ path: path.join(EVIDENCE_DIR, `02-floor-specimen-${row.key}.png`) });
    }
  });

  test("phone composition at 390 for the base and all ten presets", async ({ page }) => {
    for (const row of ALL_ROWS) {
      await openScene(page, "SB-CORE-OWNER-NORMAL-1440", "phone_390");
      await applyPreset(page, row);
      await shot(page, `03-phone-390-${row.key}`);
      const overflow = await horizontalOverflow(page);
      expect(overflow.root, `${row.key} overflows horizontally at 390`).toBeLessThanOrEqual(1);
    }
  });

  test("state and accessibility specimen for the base and all ten presets", async ({ page }) => {
    for (const row of ALL_ROWS) {
      // Unread + selected + keyboard focus in one frame.
      await openScene(page, "SB-CORE-MEMBER-BUSY-UNREAD-1440", "desktop_1440");
      await applyPreset(page, row);
      const node = page.locator(".sbw-node").nth(1);
      await node.focus().catch(() => undefined);
      await page.waitForTimeout(80);
      await shot(page, `04-states-focus-${row.key}`);

      // Posting disabled — the composer must still read as an honest truth.
      await openScene(page, "SB-POLICY-POSTING-DISABLED-READONLY", "desktop_1440");
      await applyPreset(page, row);
      await shot(page, `05-posting-disabled-${row.key}`);

      // Typed error state.
      await openScene(page, "SB-NET-RECOVERABLE-ERROR", "desktop_1440");
      await applyPreset(page, row);
      await shot(page, `06-error-${row.key}`);
    }
  });

  test("every preset is overflow-safe at every required viewport", async ({ page }) => {
    // 11 rows x 7 viewports is 77 full page loads; the default per-test budget
    // is not enough for the sweep.
    test.setTimeout(900_000);
    const failures: string[] = [];
    for (const row of ALL_ROWS) {
      for (const viewport of Object.keys(VIEWPORTS)) {
        await openScene(page, "SB-CORE-BURST-DENSE-1440", viewport as keyof typeof VIEWPORTS);
        await applyPreset(page, row);
        const overflow = await horizontalOverflow(page);
        if (overflow.root > 1) {
          failures.push(`${row.key} @ ${viewport}: root overflow ${overflow.root}px`);
        }
      }
    }
    expect(failures, failures.join("\n")).toEqual([]);
  });

  test("full viewport sweep evidence for a representative dark and light preset", async ({ page }) => {
    const representatives = ALL_ROWS.filter((row) =>
      row.key === "midnight" || row.key === "porcelain");
    expect(representatives).toHaveLength(2);
    for (const row of representatives) {
      for (const viewport of Object.keys(VIEWPORTS)) {
        await openScene(page, "SB-CORE-OWNER-NORMAL-1440", viewport as keyof typeof VIEWPORTS);
        await applyPreset(page, row);
        await shot(page, `07-sweep-${row.key}-${viewport}`);
      }
    }
  });

  test("context surfaces render under a preset", async ({ page }) => {
    for (const [scene, label] of [
      ["SB-CTX-PEOPLE", "people"],
      ["SB-CTX-MATERIAL", "material"],
      ["SB-CTX-REFERENCE", "reference"],
    ] as const) {
      for (const row of [CANONICAL, PRESET_ROWS[0], PRESET_ROWS[2]]) {
        await openScene(page, scene, "desktop_1440");
        await applyPreset(page, row);
        await shot(page, `08-context-${label}-${row.key}`);
      }
    }
  });

  test("loading and empty states remain coherent under a preset", async ({ page }) => {
    for (const [scene, label] of [
      ["SB-NET-INITIAL-LOADING", "loading"],
      ["SB-CORE-FIRST-ENTRY-OWNER-EMPTY", "empty"],
      ["SB-NET-STALE", "stale"],
    ] as const) {
      for (const row of [CANONICAL, PRESET_ROWS[0], PRESET_ROWS[2]]) {
        await openScene(page, scene, "desktop_1440");
        await applyPreset(page, row);
        await shot(page, `09-${label}-${row.key}`);
      }
    }
  });

  test("keyboard focus stays visible in every preset", async ({ page }) => {
    const weak: string[] = [];
    for (const row of ALL_ROWS) {
      await openScene(page, "SB-CORE-OWNER-NORMAL-1440", "desktop_1440");
      await applyPreset(page, row);
      // Keyboard focus, not programmatic focus, so `:focus-visible` really
      // applies — this is the state a keyboard user actually sees.
      await page.keyboard.press("Tab");
      await page.keyboard.press("Tab");
      const shadow = await page.evaluate(() => {
        const active = document.activeElement as HTMLElement | null;
        if (!active || !active.closest(".sbw")) return null;
        return getComputedStyle(active).boxShadow;
      });
      if (!shadow || shadow === "none") weak.push(row.key);
    }
    expect(weak, `presets without a visible focus ring: ${weak.join(", ")}`).toEqual([]);
  });

  test("reduced motion is respected under a preset", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await openScene(page, "SB-NET-INITIAL-LOADING", "desktop_1440");
    await applyPreset(page, PRESET_ROWS[0]);
    const durations = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>(".sbw *")]
        .slice(0, 400)
        .map((element) => getComputedStyle(element).transitionDuration)
        .filter((duration) => duration && duration !== "0s"));
    for (const duration of durations) {
      expect(parseFloat(duration)).toBeLessThan(0.01);
    }
    await shot(page, "10-reduced-motion-midnight");
    await page.emulateMedia({ reducedMotion: null });
  });

  test("rendered colours match the projected preset tokens", async ({ page }) => {
    const toRgb = (hex: string) => {
      const value = hex.replace("#", "");
      const [r, g, b] = [0, 2, 4].map((index) => parseInt(value.slice(index, index + 2), 16));
      return `rgb(${r}, ${g}, ${b})`;
    };
    for (const row of PRESET_ROWS) {
      await openScene(page, "SB-CORE-OWNER-NORMAL-1440", "desktop_1440");
      await applyPreset(page, row);
      const measured = await page.evaluate(() => {
        const shell = document.querySelector<HTMLElement>(".sbw-shell");
        const wall = document.querySelector<HTMLElement>(".sbw-wall");
        const node = document.querySelector<HTMLElement>(".sbw-node-name");
        return {
          shell: shell ? getComputedStyle(shell).backgroundColor : null,
          wall: wall ? getComputedStyle(wall).backgroundColor : null,
          titleFont: node ? getComputedStyle(node).fontFamily : null,
        };
      });
      expect(measured.shell, `${row.key} shell`).toBe(toRgb(row.tokens["--sbw-bg"]));
      expect(measured.wall, `${row.key} floor`).toBe(toRgb(row.tokens["--sbw-wall"]));
      // Computed styles drop the quotes the stack declares.
      const normalize = (value: string) => value.replace(/["']/g, "");
      expect(normalize(measured.titleFont ?? ""), `${row.key} title font`)
        .toBe(normalize(row.tokens["--dsrp-node-title-font"]));
    }
  });

  test("measured contrast in the browser matches the certified ratios", async ({ page }) => {
    for (const row of PRESET_ROWS) {
      await openScene(page, "SB-CORE-MEMBER-BUSY-UNREAD-1440", "desktop_1440");
      await applyPreset(page, row);
      const measured = await page.evaluate(() => {
        const name = document.querySelector<HTMLElement>(".sbw-node-name");
        const card = document.querySelector<HTMLElement>(".sbw-node");
        if (!name || !card) return null;
        return {
          title: getComputedStyle(name).color,
          card: getComputedStyle(card).backgroundColor,
        };
      });
      expect(measured).not.toBeNull();
      const parse = (value: string) => {
        const [r, g, b] = value.match(/\d+/g)!.map(Number);
        return `#${[r, g, b].map((c) => c.toString(16).padStart(2, "0")).join("")}`.toUpperCase();
      };
      const ratio = contrastRatio(parse(measured!.title), parse(measured!.card));
      expect(ratio, `${row.key} rendered channel-title contrast`).toBeGreaterThanOrEqual(4.5);
    }
  });

  // The R3A fixture harness has no profile overlay, so the approved profile
  // coordinates are certified with a bounded specimen driven ONLY by the
  // projected tokens and the synthetic profile fixture content. It renders no
  // real profile field, viewer rule, badge, or authority.
  test("profile-card specimen for representative dark and light presets", async ({ page }) => {
    const rows = ALL_ROWS.filter((row) =>
      ["canonical-base", "midnight", "kiosk", "porcelain", "terrace", "vellum"]
        .includes(row.key));
    expect(rows).toHaveLength(6);
    for (const row of rows) {
      await openScene(page, "SB-CORE-OWNER-NORMAL-1440", "desktop_1440");
      await applyPreset(page, row);
      await page.evaluate((tokens) => {
        const host = document.createElement("div");
        host.id = "dsrp-profile-specimen";
        Object.entries(tokens).forEach(([name, value]) => {
          host.style.setProperty(name, value as string);
        });
        host.setAttribute("style", `${host.getAttribute("style") || ""};
          position: fixed; inset: 0; display: grid; place-items: center;
          background: var(--dsrp-shell-bg); z-index: 9999;`);
        host.innerHTML = `
          <div style="width: 320px; padding: 20px;
              background: var(--dsrp-profile-bg);
              border: 1px solid var(--sbw-line-strong);
              border-radius: var(--dsrp-profile-radius);
              box-shadow: var(--dsrp-node-shadow);
              font-family: var(--sbw-font-identity);">
            <div style="width: 56px; height: 56px; border-radius: 999px;
                background: var(--sbw-elevated);
                border: 1px solid var(--sbw-line-strong); margin-bottom: 12px;"></div>
            <div style="color: var(--sbw-text); font-size: 16px; font-weight: 600;">
              Fixture Member</div>
            <div style="color: var(--sbw-text-dim); font-size: 13px; margin-top: 4px;">
              A bounded synthetic profile.</div>
            <div style="color: var(--sbw-text-mute); font-size: 11px; margin-top: 12px;
                font-family: var(--sbw-font-mono); letter-spacing: 0.08em;">
              FIXTURE_ONLY — PROFILE SPECIMEN</div>
          </div>`;
        document.body.appendChild(host);
      }, row.tokens);
      await page.waitForTimeout(80);
      await shot(page, `11-profile-specimen-${row.key}`);

      // The card must belong to its preset, not stay canonically dark on light.
      const measured = await page.evaluate(() => {
        const card = document.querySelector<HTMLElement>("#dsrp-profile-specimen > div");
        return card ? getComputedStyle(card).backgroundColor : null;
      });
      const toRgb = (hex: string) => {
        const value = hex.replace("#", "");
        const [r, g, b] = [0, 2, 4].map((i) => parseInt(value.slice(i, i + 2), 16));
        return `rgb(${r}, ${g}, ${b})`;
      };
      expect(measured, `${row.key} profile card surface`)
        .toBe(toRgb(row.tokens["--dsrp-profile-bg"]));
    }
  });

  test("the evidence catalog is complete", async () => {
    const files = fs.readdirSync(EVIDENCE_DIR).filter((name) => name.endsWith(".png"));
    for (const row of ALL_ROWS) {
      for (const prefix of ["01-overview-1440", "02-floor-specimen", "03-phone-390", "04-states-focus"]) {
        expect(files, `${prefix}-${row.key}.png missing`).toContain(`${prefix}-${row.key}.png`);
      }
    }
    fs.writeFileSync(
      path.join(EVIDENCE_DIR, "INDEX.md"),
      `# DS-RP Channel Hub preset evidence\n\n`
      + `Fixture-only captures of the real R3A Switchboard components under each\n`
      + `candidate preset. Identical synthetic content, target, and viewport across\n`
      + `every row, so differences are styling only.\n\n`
      + files.sort().map((name) => `- ${name}`).join("\n")
      + "\n",
    );
    expect(files.length).toBeGreaterThanOrEqual(44);
  });
});
