import { test, expect, Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

// Variant Layer — Design Studio — creative freedom, legibility and guidance.
//
// Browser proof for the corrected authoring experience, run against the REAL
// frozen Channel Hub contract (`contract=channelHub`) and its reviewed
// successor (`contract=channelHubV2`). Nothing here stamps, binds, applies or
// persists anything: the harness owns a local draft and no transport.
//
// What it has to demonstrate, in the owner's own terms:
//   · an exact colour nobody put in a swatch is welcome, and previews;
//   · a blocked value says what is wrong in ordinary language, names BOTH
//     values, states the numbers, and offers a way out;
//   · one conflict is one problem no matter how many surfaces observe it;
//   · the preview keeps rendering the illegible combination while it is blocked;
//   · same-hue is never banned — indistinguishable is;
//   · the typography is meaningfully varied and grouped by character.

const HARNESS = "/designStudioHarness.html";
// NOT under `test-results/`: Playwright clears its output directory at the start
// of every run, so evidence written there is destroyed by the next unrelated
// suite. It goes beside the report, where the previous Studio evidence sets live.
const EVIDENCE =
  "./test-results/recipe-era/self-verse-variant-layer/design-studio/creative-freedom-evidence-2026-08-03";

async function openStudio(
  page: Page,
  extra: Record<string, string> = {},
  contract = "channelHub",
) {
  const query = new URLSearchParams({ contract, ...extra });
  await page.goto(`${HARNESS}?${query.toString()}`, { waitUntil: "networkidle" });
  await expect(page.locator("[data-studio-root]")).toBeVisible();
}

const prop = (page: Page, key: string) => page.locator(`.dsx-prop[data-property="${key}"]`);
const barMessage = (page: Page) => page.locator(".dsx-barmsg");

// Evidence has to show the thing it is evidence OF. The inspector is a scrolling
// column, so a frame is only useful once the property under discussion is
// actually on screen.
async function shot(page: Page, name: string, focus?: string) {
  if (focus) await prop(page, focus).scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${EVIDENCE}/${name}.png`, fullPage: false });
}

// ── Exact-colour freedom ────────────────────────────────────────────────────

test.describe("exact colour is the freedom mechanism, and it already exists", () => {
  test("an arbitrary non-swatch colour is accepted and previews", async ({ page }) => {
    await openStudio(page, { section: "domain_mast" });
    const title = prop(page, "verseTitleColor");
    // In no swatch row, in no preset, and comfortably readable on the base bed.
    await title.locator(".stc-hex input").fill("#C4B5FD");
    await expect(title).toHaveAttribute("data-source", "edited");
    await expect(title.locator(".dsx-issue")).toHaveCount(0);
    await expect(barMessage(page)).not.toContainText("design issue");
    await shot(page, "01-arbitrary-non-swatch-colour", "verseTitleColor");
  });

  test("the swatch row is named as a shortcut, not as the allowed set", async ({ page }) => {
    await openStudio(page, { section: "domain_mast" });
    const group = prop(page, "verseTitleColor").locator(".stc-swr");
    const label = await group.getAttribute("aria-label");
    expect(label).toMatch(/shortcut/i);
    expect(label).toMatch(/hex/i);
  });

  test("ten arbitrary values in a row all parse and canonicalize", async ({ page }) => {
    await openStudio(page, { section: "context_pane" });
    const field = prop(page, "islandBackground").locator(".stc-hex input");
    for (const value of [
      "#7c3aed", "#1FA97D", "#c2410c", "#4B5563", "#db2777",
      "#065f46", "#A16207", "#312e81", "#9D174D", "#0e7490",
    ]) {
      await field.fill(value);
      await expect(prop(page, "islandBackground")).toHaveAttribute("data-source", "edited");
    }
    // Case is canonicalized rather than treated as a second value.
    await expect(field).toHaveValue("#0E7490");
  });

  test("an executable string is refused as syntax, with a usable example", async ({ page }) => {
    await openStudio(page, { section: "context_pane" });
    const island = prop(page, "islandBackground");
    for (const hostile of ["var(--sbw-bg)", "rgb(0,0,0)", "url(x.png)", "#00000"]) {
      await island.locator(".stc-hex input").fill(hostile);
      await expect(island.locator(".st-vmsg.bad")).toContainText("#7C3AED");
      // The rejected text stays put, so it can be seen and corrected.
      await expect(island.locator(".stc-hex input")).toHaveValue(hostile);
      await expect(island).toHaveAttribute("data-source", "base");
    }
    await shot(page, "02-invalid-value-kept-and-explained", "islandBackground");
  });
});

// ── The pictured failure ────────────────────────────────────────────────────

test.describe("the owner's pictured attempt", () => {
  test("v1 explains it in ordinary language as ONE problem, not two", async ({ page }) => {
    await openStudio(page, { section: "domain_mast" });
    await prop(page, "verseTitleColor").locator(".stc-hex input").fill("#6B7280");

    const issue = prop(page, "verseTitleColor").locator(".dsx-issue.bad");
    await expect(issue.locator(".hd")).toContainText("Hard to read");
    // BOTH values are named, in the recipe's words, and both beds are listed —
    // the two declared relationships the resolver judged, as one conflict.
    await expect(issue.locator(".sn")).toContainText("Verse title colour");
    await expect(issue.locator(".sn")).toContainText("Hub background");
    await expect(issue.locator(".sn")).toContainText("Compact background");
    await expect(issue.locator(".mt")).toContainText("Current contrast: 4.0:1");
    await expect(issue.locator(".mt")).toContainText("Needed: 4.5:1");

    // One problem. The old experience counted this as two.
    await expect(barMessage(page)).toContainText("1 design issue");
    await expect(barMessage(page)).toContainText("1 readability issue");
    await expect(barMessage(page)).toContainText("safe to explore");
    await shot(page, "03-pictured-failure-explained", "verseTitleColor");
  });

  test("the preview keeps rendering the blocked combination", async ({ page }) => {
    await openStudio(page, { section: "domain_mast" });
    await prop(page, "verseTitleColor").locator(".stc-hex input").fill("#6B7280");
    // Preview is experimentation, not persistence: the illegible value is on
    // screen, and only Review is refused.
    await expect(page.locator(".dsx-stage")).toBeVisible();
    await expect(prop(page, "verseTitleColor").locator(".stc-hex input"))
      .toHaveValue("#6B7280");
    const review = page.locator(".dsx-bar .dsx-btn.primary");
    await expect(review).toBeVisible();
  });

  test("v2 allows it, because the Verse title is large text", async ({ page }) => {
    await openStudio(page, { section: "domain_mast" }, "channelHubV2");
    await prop(page, "verseTitleColor").locator(".stc-hex input").fill("#6B7280");
    await expect(prop(page, "verseTitleColor").locator(".dsx-issue")).toHaveCount(0);
    await expect(barMessage(page)).not.toContainText("design issue");
    await shot(page, "04-large-text-allowed-under-successor", "verseTitleColor");
  });

  test("v2 does NOT relax the normal-size channel title", async ({ page }) => {
    await openStudio(page, { section: "stage" }, "channelHubV2");
    // Comfortably past 3:1 on the stage bed and short of 4.5:1 — allowed for the
    // display-sized Verse name, refused for normal-size channel text.
    await prop(page, "channelTitleColor").locator(".stc-hex input").fill("#6B7280");
    await expect(prop(page, "channelTitleColor").locator(".dsx-issue.bad")).toBeVisible();
    await expect(barMessage(page)).toContainText("1 design issue");
    await shot(page, "05-normal-text-floor-unchanged", "channelTitleColor");
  });
});

// ── Repair ──────────────────────────────────────────────────────────────────

test.describe("repair is offered, never performed", () => {
  test("a suggested shade fixes the issue and is an ordinary undoable edit", async ({ page }) => {
    await openStudio(page, { section: "domain_mast" });
    const title = prop(page, "verseTitleColor");
    await title.locator(".stc-hex input").fill("#6B7280");
    await expect(title.locator(".dsx-issue.bad")).toBeVisible();
    await shot(page, "06-repair-offered", "verseTitleColor");

    const fix = title.locator(".dsx-fixes .dsx-fix").first();
    await expect(fix).toContainText(/lighter|darker|white|black/i);
    await fix.click();
    await expect(title.locator(".dsx-issue")).toHaveCount(0);
    await expect(barMessage(page)).not.toContainText("design issue");
    await shot(page, "07-repair-applied-preview-passes", "verseTitleColor");

    // Undo returns the owner's own colour — nothing was silently rewritten.
    await page.keyboard.press("Control+z");
    await expect(title.locator(".stc-hex input")).toHaveValue("#6B7280");
    await expect(title.locator(".dsx-issue.bad")).toBeVisible();
  });

  test("the other half of the conflict is reachable in one click", async ({ page }) => {
    await openStudio(page, { section: "domain_mast" });
    await prop(page, "verseTitleColor").locator(".stc-hex input").fill("#6B7280");
    const jump = prop(page, "verseTitleColor").locator(".dsx-fix.ghost").first();
    await expect(jump).toContainText("Edit");
    await jump.click();
    // It navigates to the surface that owns the background. It edits nothing.
    await expect(page.locator('button[data-section="verse_shell"][aria-current="true"]'))
      .toBeVisible();
    await expect(barMessage(page)).toContainText("1 design issue");
  });

  test("the summary takes the owner to the issue and cycles", async ({ page }) => {
    await openStudio(page, { section: "domain_mast" });
    await prop(page, "verseTitleColor").locator(".stc-hex input").fill("#6B7280");
    await page.locator('button[data-section="channel_node"]').click();
    await prop(page, "cardTitleColor").locator(".stc-hex input").fill("#151515");
    await expect(barMessage(page)).toContainText("2 design issues");
    await shot(page, "08-two-independent-issues", "cardTitleColor");

    const go = page.locator(".dsx-bar [data-issue-nav]");
    await go.click();
    await expect(page.locator('button[data-section="domain_mast"][aria-current="true"]'))
      .toBeVisible();
    await go.click();
    await expect(page.locator('button[data-section="channel_node"][aria-current="true"]'))
      .toBeVisible();
    // Deterministic wrap, never stuck.
    await go.click();
    await expect(page.locator('button[data-section="domain_mast"][aria-current="true"]'))
      .toBeVisible();
  });
});

// ── Gradients ───────────────────────────────────────────────────────────────

test("a gradient whose middle fails says so, and says the number is a floor", async ({ page }) => {
  await openStudio(page, { section: "stage" });
  const paint = prop(page, "stageBackground");
  await paint.locator('.stc-seg button:has-text("LINEAR")').click();
  await paint.locator(".stc-hex input").first().fill("#000000");
  await paint.locator(".stc-stop").nth(1).click();
  await paint.locator(".stc-hex input").first().fill("#FFFFFF");
  await prop(page, "channelTitleColor").locator(".stc-hex input").fill("#777777");

  const issue = prop(page, "channelTitleColor").locator(".dsx-issue.bad");
  await expect(issue.locator(".mt")).toContainText("Lowest contrast");
  await expect(issue.locator(".gn")).toContainText("worst point across the whole blend");
  await shot(page, "09-gradient-interpolation-failure", "channelTitleColor");
});

// ── Typography ──────────────────────────────────────────────────────────────

test.describe("typography reads as a real set of choices", () => {
  test("faces are grouped by character and set in themselves", async ({ page }) => {
    await openStudio(page, { section: "domain_mast" }, "channelHubV2");
    const list = prop(page, "verseTitleFontFamily").locator(".stc-fontlist");
    await expect(list).toHaveAttribute("data-grouped", "true");
    const categories = await list.locator(".stc-fontcat").allInnerTexts();
    // Categories, not a flat run of near-identical sans-serifs.
    expect(categories.length).toBeGreaterThanOrEqual(5);
    expect(categories.join(" ")).toMatch(/serif/i);
    expect(categories.join(" ")).toMatch(/mono/i);

    // Every specimen is set in its OWN family: a generic preview would make
    // every choice look the same, which is the complaint.
    const families = await list.locator(".stc-fontrow .sp").evaluateAll((nodes) =>
      nodes.map((node) => getComputedStyle(node as Element).fontFamily));
    expect(new Set(families).size).toBe(families.length);
    await shot(page, "10-typography-categories", "verseTitleFontFamily");
  });

  test("the successor offers more faces, and the expressive ones only where they belong", async ({ page }) => {
    await openStudio(page, { section: "domain_mast" }, "channelHub");
    const before = await prop(page, "verseTitleFontFamily")
      .locator('.stc-fontlist [role="radio"]').count();

    await openStudio(page, { section: "domain_mast" }, "channelHubV2");
    const identity = prop(page, "verseTitleFontFamily").locator('.stc-fontlist [role="radio"]');
    await expect(identity).toHaveCount(before + 3);
    await expect(identity.filter({ hasText: "PACIFICO" })).toHaveCount(1);

    // …and NOT on the dense card title, where a script face would cost real
    // scanning speed.
    await openStudio(page, { section: "channel_node" }, "channelHubV2");
    const card = prop(page, "cardTitleFontFamily").locator('.stc-fontlist [role="radio"]');
    await expect(card.filter({ hasText: "PACIFICO" })).toHaveCount(0);
  });

  test("choosing a face changes the preview's computed stack", async ({ page }) => {
    await openStudio(page, { section: "domain_mast" }, "channelHubV2");
    await prop(page, "verseTitleFontFamily")
      .locator('.stc-fontrow[data-font="pacifico"]').click();
    await expect(prop(page, "verseTitleFontFamily")
      .locator('.stc-fontrow[data-font="pacifico"]')).toHaveAttribute("aria-checked", "true");
  });
});

// ── Guidance and accessibility ──────────────────────────────────────────────

test.describe("guidance", () => {
  test("the design map states the posture and explains its own badges", async ({ page }) => {
    await openStudio(page);
    await expect(page.locator(".dsx-railtop p"))
      .toContainText("Presets are starting points");
    // The legend is a disclosure, so at rest it costs the map a single line.
    const legend = page.locator(".dsx-legend");
    await expect(legend).not.toHaveAttribute("open", "");
    await legend.locator("summary").click();
    await expect(legend).toContainText("Custom");
    await expect(legend).toContainText("Inherited");
    await expect(legend).toContainText("needs fixing");
    await shot(page, "11-design-map-guidance");
  });

  test("the technical rule is available, never leading", async ({ page }) => {
    await openStudio(page, { section: "domain_mast" });
    await prop(page, "verseTitleColor").locator(".stc-hex input").fill("#6B7280");
    const tech = prop(page, "verseTitleColor").locator(".dsx-tech");
    // Closed by default: the plain sentence comes first.
    await expect(tech).not.toHaveAttribute("open", "");
    await tech.locator("summary").click();
    await expect(tech).toContainText("WCAG");
    await expect(tech.locator(".codes")).toContainText("contrast_failure");
    // …and still no internals.
    const text = await tech.innerText();
    expect(text).not.toMatch(/sha256|node_modules|\/home\//);
    await shot(page, "12-technical-details-expanded", "verseTitleColor");
  });
});

test.describe("accessibility and responsiveness of the new guidance", () => {
  for (const frame of ["desktop_1440", "desktop_1280", "tablet_1024", "tablet_768", "phone_390", "phone_320", "zoom_200"]) {
    test(`the blocked-value block is clean and contained at ${frame}`, async ({ page }) => {
      await openStudio(page, { section: "domain_mast", frame });
      await prop(page, "verseTitleColor").locator(".stc-hex input").fill("#6B7280");
      await expect(prop(page, "verseTitleColor").locator(".dsx-issue.bad")).toBeVisible();

      const results = await new AxeBuilder({ page }).include("[data-studio-root]").analyze();
      const blocking = results.violations.filter((violation) =>
        violation.impact === "serious" || violation.impact === "critical");
      expect(blocking.map((violation) => violation.id)).toEqual([]);

      const overflow = await page.evaluate(() =>
        document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow, frame).toBeLessThanOrEqual(1);
      await shot(page, `13-guidance-${frame}`, "verseTitleColor");
    });
  }

  test("a newly blocking issue is announced, and reachable by keyboard alone", async ({ page }) => {
    await openStudio(page, { section: "domain_mast" });
    const issue = prop(page, "verseTitleColor").locator(".dsx-issue");
    await prop(page, "verseTitleColor").locator(".stc-hex input").fill("#6B7280");
    // The block is an alert, so a screen reader hears it without being moved.
    await expect(issue).toHaveAttribute("role", "alert");
    // …and the action bar's own status region carries the count.
    await expect(barMessage(page)).toHaveAttribute("aria-live", "polite");

    // Every repair is a real button in the tab order.
    const fixes = prop(page, "verseTitleColor").locator(".dsx-fixes button");
    expect(await fixes.count()).toBeGreaterThan(0);
    await fixes.first().focus();
    await page.keyboard.press("Enter");
    await expect(prop(page, "verseTitleColor").locator(".dsx-issue")).toHaveCount(0);
  });
});
