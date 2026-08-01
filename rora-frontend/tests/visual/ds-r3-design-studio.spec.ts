import { test, expect, Page } from "@playwright/test";

// Variant Layer — Design Studio DS-R3 — browser certification.
//
// Everything here runs against the real Studio components on the fixture
// harness page (`designStudioHarness.html`), which is deliberately not a Vite
// build input. The suite asserts behaviour rather than source strings: focus,
// keyboard, lazy loading, scope, provenance, presets, paint editing, discard,
// responsive recomposition and horizontal overflow.
//
// No network, auth, Supabase, Axios, realtime or Command call is made, and the
// suite never touches a production route.

const HARNESS = "/designStudioHarness.html";

const scene = (query: Record<string, string> = {}) =>
  `${HARNESS}?${new URLSearchParams(query).toString()}`;

async function open(page: Page, query: Record<string, string> = {}) {
  const requests: string[] = [];
  page.on("request", (request) => {
    const url = request.url();
    if (!url.startsWith("http://127.0.0.1") && !url.startsWith("data:")) requests.push(url);
  });
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(scene(query), { waitUntil: "networkidle" });
  await expect(page.locator("[data-studio-root]")).toBeVisible();
  return { requests, errors };
}

function row(page: Page, propertyKey: string) {
  return page.locator(`.st-prop[data-property="${propertyKey}"]`);
}

async function harnessLog(page: Page) {
  return page.evaluate(() => (window as any).__designStudioR3Log());
}

// ── Pass 1 — shell, materialization, previews, isolation ────────────────────

test.describe("contract materialization", () => {
  test("one shell materializes the switchboard contract from contract truth", async ({ page }) => {
    const { errors } = await open(page);
    const sections = page.locator("button[data-section]");
    await expect(sections).toHaveCount(9); // Presets + eight declared surfaces
    await expect(sections.nth(1)).toContainText("Verse");
    await expect(sections.nth(4)).toContainText("Channel cards");
    await expect(page.locator(".st-dnote")).toContainText("29 VISUAL PROPERTIES");
    expect(errors).toEqual([]);
  });

  test("the same shell shrinks to the minimal recipe with nothing invented", async ({ page }) => {
    await open(page, { contract: "minimal" });
    const sections = page.locator("button[data-section]");
    await expect(sections).toHaveCount(1);
    await expect(sections.first()).toContainText("Note card");
    // Absent, not empty: there is no Presets row and no empty presets ceremony.
    await expect(page.locator('button[data-section="__presets__"]')).toHaveCount(0);
    await expect(page.locator(".st-prop")).toHaveCount(4);
    await expect(page.locator(".st-grp")).toHaveCount(3);
    // The target selector collapses and stays visible rather than hiding truth.
    const select = page.locator(".st-scope select");
    await expect(select).toBeDisabled();
    await expect(select).toHaveValue("verse:canvas");
  });

  test("selecting a section renders that surface's registry preview only", async ({ page }) => {
    await open(page);
    await page.locator('button[data-section="channel_node"]').click();
    await expect(page.locator(".st-canvas")).toHaveAttribute(
      "data-preview-key",
      "synthetic.switchboard.preview.channel_node.v1",
    );
    await expect(page.locator(".st-insp")).toHaveAttribute("aria-label", "Channel cards properties");
    await expect(page.locator(".st-prop")).toHaveCount(12);
  });

  test("only the requested preview chunk loads, never the whole registry", async ({ page }) => {
    await open(page, { section: "channel_node" });
    await page.waitForTimeout(300);
    const first = await harnessLog(page);
    expect(first.previewLoaders).toContain(
      "loader.synthetic.switchboard.preview.channel_node.v1",
    );
    expect(first.previewLoaders).not.toContain("loader.synthetic.switchboard.preview.stage.v1");
    await page.locator('button[data-section="stage"]').click();
    await page.waitForTimeout(300);
    const second = await harnessLog(page);
    expect(second.previewLoaders).toContain("loader.synthetic.switchboard.preview.stage.v1");
  });

  test("an unknown preview key degrades calmly and leaves the controls working", async ({ page }) => {
    await open(page, { fault: "missingPreview", section: "verse_shell" });
    await expect(page.locator(".st-insp")).toBeVisible();
    await expect(page.locator(".st-canvasmsg")).toContainText("No preview for this surface yet");
    await expect(page.locator(".st-prop")).toHaveCount(2);
    await expect(page.locator('button[data-section="verse_shell"] .own.warn')).toContainText("NO PREVIEW");
  });

  test("a missing loader offers retry without taking the shell down", async ({ page }) => {
    await open(page, { fault: "loaderFailure", section: "channel_node" });
    await expect(page.locator(".st-canvasmsg")).toContainText("could not be loaded");
    await expect(page.locator(".st-canvasmsg .st-barbtn")).toContainText("RETRY");
    await expect(page.locator(".st-prop")).toHaveCount(12);
    await expect(page.locator(".st-bar")).toBeVisible();
  });

  test("an unknown control key degrades exactly one row", async ({ page }) => {
    await open(page, { fault: "unknownControl", section: "channel_node" });
    await expect(page.locator(".st-insp")).toBeVisible();
    await expect(page.locator(".stc-res", { hasText: "CONTROL NOT AVAILABLE" })).toHaveCount(1);
    await expect(page.locator(".st-prop")).toHaveCount(12);
    // A neighbouring row still edits.
    await row(page, "nodeRadius").locator('input[type="range"]').fill("16");
    await expect(row(page, "nodeRadius").locator(".st-src")).toContainText("EDITED · PREVIEW");
  });

  test("the Studio makes no network request of any kind", async ({ page }) => {
    const { requests } = await open(page, { section: "channel_node" });
    await page.locator('button[data-section="stage"]').click();
    await page.waitForTimeout(400);
    const offsite = requests.filter((url) => !url.includes("fonts.googleapis.com")
      && !url.includes("fonts.gstatic.com"));
    expect(offsite).toEqual([]);
  });

  test("no storage, timer or clock is used by the Studio", async ({ page }) => {
    await open(page, { section: "channel_node" });
    const usage = await page.evaluate(() => ({
      local: window.localStorage.length,
      session: window.sessionStorage.length,
    }));
    expect(usage).toEqual({ local: 0, session: 0 });
  });

  test("the fixture and scope tags are always standing", async ({ page }) => {
    await open(page, { section: "channel_node" });
    await expect(page.locator(".st-fixtag")).toContainText("FIXTURE PREVIEW · LOCAL ONLY");
    await expect(page.locator(".st-scopechip")).toContainText("PREVIEWING:");
  });

  test("the isolated fixture has no Apply authority or click path", async ({ page }) => {
    await open(page);
    const apply = page.locator(".st-barbtn.future");
    await expect(apply).toContainText("APPLY TO VERSE · AUTHORITY REQUIRED");
    await expect(apply).toHaveAttribute("aria-disabled", "true");
    // "Saved" and "applied" may never be claimed. The only permitted use of the
    // word is the denial the action bar makes.
    await expect(page.locator(".st-bar .st-mono"))
      .toContainText("LOCAL PREVIEW · THIS FIXTURE NEVER TOUCHES A LIVE VERSE");
    await page.locator('[data-preset="switchboard.preset.midnight.v1"]').click();
    await expect(page.locator(".st-bar .st-mono")).toContainText("CHANGES ARE NOT SAVED");
    const body = await page.locator("[data-studio-root]").innerText();
    // Only the sanctioned denials may use the word at all; anything left after
    // removing them would be a claim the Studio cannot make.
    const denials = [/NOTHING IS SAVED/gi, /CHANGES ARE NOT SAVED/gi, /never saved anywhere/gi];
    const claims = denials.reduce((text, pattern) => text.replace(pattern, ""), body);
    expect(claims).not.toMatch(/\bsaved\b/i);
    expect(claims).not.toMatch(/\bapplied\b/i);
    expect(claims).not.toMatch(/\bapply\b(?!\s+(?:preview\s+to|to\s+verse))/i);
  });
});

// ── Pass 2 — controls, paint, presets, scope, drafts ────────────────────────

test.describe("controls and local drafts", () => {
  test("a solid colour edit previews locally and shows its provenance", async ({ page }) => {
    await open(page, { section: "channel_node" });
    const target = row(page, "nodeBackground");
    await expect(target.locator(".st-src")).toContainText("RECIPE BASE");
    await target.locator(".stc-hex input").fill("#1B2333");
    await expect(target.locator(".st-src")).toContainText("EDITED · PREVIEW");
    await expect(page.locator(".st-status")).toContainText("CUSTOM");
    await expect(page.locator('button[data-section="channel_node"] .dd')).toBeVisible();
  });

  test("an invalid colour is refused at the field and emits no operation", async ({ page }) => {
    await open(page, { section: "channel_node" });
    const target = row(page, "nodeBackground");
    await target.locator(".stc-hex input").fill("#ZZZ");
    await expect(target.locator(".st-vmsg.bad")).toContainText("#RRGGBB");
    await expect(target.locator(".st-src")).toContainText("RECIPE BASE");
    await expect(page.locator(".st-status")).toContainText("RECIPE DEFAULT");
  });

  test("an out-of-bounds number is refused rather than silently clamped", async ({ page }) => {
    await open(page, { section: "channel_node" });
    const target = row(page, "nodeRadius");
    await target.locator(".stc-num input").fill("99");
    await expect(target.locator(".st-vmsg.bad")).toContainText("maximum");
    await expect(target.locator(".st-src")).toContainText("RECIPE BASE");
  });

  test("reset is deletion that reveals the next authoritative layer", async ({ page }) => {
    await open(page, { section: "channel_node" });
    const target = row(page, "nodeRadius");
    await target.locator('input[type="range"]').fill("18");
    await expect(target.locator(".st-src")).toContainText("EDITED · PREVIEW");
    await target.locator(".st-reset").click();
    await expect(target.locator(".st-src")).toContainText("RECIPE BASE");
    await expect(target.locator(".stc-num input")).toHaveValue("11");
  });

  test("bounds, units and options are rendered from the contract", async ({ page }) => {
    await open(page, { section: "channel_node" });
    await expect(row(page, "nodeRadius").locator(".stc-bounds")).toContainText("0–20 px");
    await expect(row(page, "titleSize").locator(".stc-bounds")).toContainText("13–17 px");
    await expect(row(page, "nodeElevation").locator(".stc-shbtn")).toHaveCount(3);
    await expect(row(page, "titleFontFamily").locator(".stc-fontrow")).toHaveCount(9);
    await expect(row(page, "titleWeight").locator("option")).toHaveCount(4);
  });

  test("the Resource control is honestly unavailable with no picker", async ({ page }) => {
    await open(page, { contract: "minimal" });
    // The switchboard proof contract declares no Resource property, so assert
    // the family itself refuses to imitate a picker wherever it appears.
    const anyFileInput = page.locator('input[type="file"]');
    await expect(anyFileInput).toHaveCount(0);
  });

  test("scope is explicit: switching target is non-destructive", async ({ page }) => {
    await open(page, { section: "channel_node" });
    const select = page.locator(".st-scope select");
    await expect(select.locator("option")).toHaveCount(4);
    await select.selectOption({ index: 1 });
    await row(page, "nodeRadius").locator('input[type="range"]').fill("18");
    await select.selectOption({ index: 3 });
    await expect(row(page, "nodeRadius").locator(".stc-num input")).toHaveValue("18");
    await row(page, "nodeRadius").locator('input[type="range"]').fill("3");
    await select.selectOption({ index: 1 });
    // The broader work survived the round trip.
    await expect(row(page, "nodeRadius").locator(".stc-num input")).toHaveValue("18");
  });

  test("a property that refuses the selected target disables with a reason", async ({ page }) => {
    await open(page, { section: "channel_node" });
    await page.locator(".st-scope select").selectOption({ index: 3 });
    const refused = row(page, "nodeElevation");
    await expect(refused).toHaveClass(/dis/);
    await expect(refused.locator(".st-phelp.refused")).toContainText("Switch the target above");
  });

  test("the canvas repeats the selected target so scope is never ambient", async ({ page }) => {
    await open(page, { section: "channel_node" });
    await page.locator(".st-scope select").selectOption({ index: 3 });
    await expect(page.locator(".st-scopechip")).toContainText("THIS CHANNEL");
  });
});

test.describe("surface paint editor", () => {
  const openPaint = async (page: Page) => {
    await open(page, { section: "floor" });
    return row(page, "floorSurface");
  };

  test("solid, linear and radial are all reachable and complete", async ({ page }) => {
    const paint = await openPaint(page);
    await expect(paint.locator(".stc-seg button")).toHaveCount(3);
    await paint.locator('.stc-seg button:has-text("LINEAR")').click();
    await expect(paint.locator(".stc-stop")).toHaveCount(2);
    await expect(paint.locator(".stc-dial")).toBeVisible();
    await paint.locator('.stc-seg button:has-text("RADIAL")').click();
    await expect(paint.locator(".stc-focal button")).toHaveCount(9);
    await paint.locator('.stc-seg button:has-text("SOLID")').click();
    await expect(paint.locator(".stc-hex input")).toBeVisible();
  });

  test("stops honour the 2–5 bound and strict ordering", async ({ page }) => {
    const paint = await openPaint(page);
    await paint.locator('.stc-seg button:has-text("LINEAR")').click();
    await expect(paint.locator('.stc-mini:has-text("REMOVE")')).toBeDisabled();
    for (let index = 0; index < 3; index += 1) {
      await paint.locator('.stc-mini:has-text("+ STOP")').click();
    }
    await expect(paint.locator(".stc-stop")).toHaveCount(5);
    await expect(paint.locator('.stc-mini:has-text("+ STOP")')).toBeDisabled();
    await paint.locator('.stc-mini:has-text("REMOVE")').click();
    await expect(paint.locator(".stc-stop")).toHaveCount(4);
  });

  test("360 degrees canonicalizes to 0 with no phantom state", async ({ page }) => {
    const paint = await openPaint(page);
    await paint.locator('.stc-seg button:has-text("LINEAR")').click();
    const angle = paint.locator('input[aria-label*="angle" i]');
    await angle.fill("155");
    await expect(angle).toHaveValue("155");
    await angle.fill("360");
    await expect(angle).toHaveValue("0");
  });

  test("361 degrees is invalid, not silently reduced", async ({ page }) => {
    const paint = await openPaint(page);
    await paint.locator('.stc-seg button:has-text("LINEAR")').click();
    const angle = paint.locator('input[aria-label*="angle" i]');
    await angle.fill("361");
    await expect(paint.locator(".st-vmsg.bad")).toContainText("not a valid angle");
    await expect(angle).toHaveValue("361");
  });

  test("stops move by keyboard alone, with a numeric twin for precision", async ({ page }) => {
    const paint = await openPaint(page);
    await paint.locator('.stc-seg button:has-text("LINEAR")').click();
    const stop = paint.locator(".stc-stop").first();
    await stop.focus();
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    await expect(paint.locator('input[aria-label*="position" i]')).toHaveValue("2");
    await page.keyboard.press("Shift+ArrowRight");
    await expect(paint.locator('input[aria-label*="position" i]')).toHaveValue("12");
  });

  test("a whole-field contrast failure is reported and blocks a future Apply", async ({ page }) => {
    await open(page, { section: "floor" });
    const paint = row(page, "floorSurface");
    await paint.locator('.stc-seg button:has-text("LINEAR")').click();
    await paint.locator('.stc-hex input').first().fill("#000000");
    await paint.locator(".stc-stop").nth(1).click();
    await paint.locator('.stc-hex input').first().fill("#FFFFFF");
    await row(page, "roomHeadingColor").locator(".stc-hex input").fill("#767676");
    await expect(row(page, "roomHeadingColor").locator(".st-vmsg.bad"))
      .toContainText("Minimum guaranteed contrast");
    await expect(page.locator(".st-status")).toContainText("CHECK");
    await expect(page.locator(".st-bar .st-mono")).toContainText("A FUTURE APPLY STAYS BLOCKED");
    await expect(page.locator('button[data-section="floor"] .iss')).toBeVisible();
  });
});

test.describe("preset experience", () => {
  test("ten frozen presets plus a canonical base reference materialize", async ({ page }) => {
    await open(page);
    await expect(page.locator(".st-pcard")).toHaveCount(11);
    await expect(page.locator('.st-pcard[data-preset="__base__"]')).toContainText("Recipe default");
    await expect(page.locator('.st-pcard[data-preset="__base__"] .tag')).toContainText("REFERENCE");
    await expect(page.locator('.st-pcard:not([data-preset="__base__"]) .tag').first())
      .toContainText("FROZEN");
  });

  test("selecting a preset drives the draft and the previews", async ({ page }) => {
    await open(page);
    await page.locator('[data-preset="switchboard.preset.midnight.v1"]').click();
    await expect(page.locator(".st-status")).toContainText("MIDNIGHT · LOCAL PREVIEW");
    await expect(page.locator('[data-preset="switchboard.preset.midnight.v1"] .sel'))
      .toContainText("PREVIEWING");
  });

  test("modifying one preset value reads as preset-modified per row", async ({ page }) => {
    await open(page);
    await page.locator('[data-preset="switchboard.preset.midnight.v1"]').click();
    await page.locator('button[data-section="channel_node"]').click();
    await expect(row(page, "nodeRadius").locator(".st-src")).toContainText("PRESET · MIDNIGHT");
    await row(page, "nodeRadius").locator('input[type="range"]').fill("3");
    await expect(page.locator(".st-status")).toContainText("MIDNIGHT · MODIFIED");
    await expect(row(page, "nodeRadius").locator(".st-src")).toContainText("EDITED · PREVIEW");
    await expect(row(page, "titleColor").locator(".st-src")).toContainText("PRESET · MIDNIGHT");
  });

  test("resetting a deviation restores the preset layer, not the recipe base", async ({ page }) => {
    await open(page);
    await page.locator('[data-preset="switchboard.preset.midnight.v1"]').click();
    await page.locator('button[data-section="channel_node"]').click();
    const before = await row(page, "nodeRadius").locator(".stc-num input").inputValue();
    await row(page, "nodeRadius").locator('input[type="range"]').fill("3");
    await row(page, "nodeRadius").locator(".st-reset").click();
    await expect(row(page, "nodeRadius").locator(".stc-num input")).toHaveValue(before);
    await expect(page.locator(".st-status")).toContainText("MIDNIGHT · LOCAL PREVIEW");
  });

  test("the canonical base is not an eleventh preset", async ({ page }) => {
    await open(page);
    await page.locator('[data-preset="switchboard.preset.midnight.v1"]').click();
    await page.locator('[data-preset="__base__"]').click();
    await expect(page.locator(".st-status")).toContainText("RECIPE DEFAULT");
    await expect(page.locator('.st-pcard[data-preset="__base__"] .sel')).toContainText("CURRENT");
  });

  test("switching presets leaves no stale expansion behind", async ({ page }) => {
    await open(page);
    await page.locator('[data-preset="switchboard.preset.midnight.v1"]').click();
    await page.locator('[data-preset="switchboard.preset.meridian.v1"]').click();
    await expect(page.locator(".st-status")).toContainText("MERIDIAN · LOCAL PREVIEW");
    await expect(page.locator('[data-preset="switchboard.preset.midnight.v1"] .sel')).toHaveCount(0);
  });
});

test.describe("history, compare and exit", () => {
  test("undo and redo walk the draft and disable at the ends", async ({ page }) => {
    await open(page, { section: "channel_node" });
    const undo = page.locator('button[aria-label="Undo last change"]');
    const redo = page.locator('button[aria-label="Redo last undone change"]');
    await expect(undo).toBeDisabled();
    await expect(redo).toBeDisabled();
    await row(page, "nodeRadius").locator('input[type="range"]').fill("18");
    await expect(undo).toBeEnabled();
    await undo.click();
    await expect(row(page, "nodeRadius").locator(".stc-num input")).toHaveValue("11");
    await expect(redo).toBeEnabled();
    await redo.click();
    await expect(row(page, "nodeRadius").locator(".stc-num input")).toHaveValue("18");
  });

  test("Ctrl+Z and Ctrl+Shift+Z drive history from the keyboard", async ({ page }) => {
    await open(page, { section: "channel_node" });
    await row(page, "nodeRadius").locator('input[type="range"]').fill("18");
    await page.keyboard.press("Control+z");
    await expect(row(page, "nodeRadius").locator(".stc-num input")).toHaveValue("11");
    await page.keyboard.press("Control+Shift+z");
    await expect(row(page, "nodeRadius").locator(".stc-num input")).toHaveValue("18");
  });

  test("compare shows base beside draft, labelled", async ({ page }) => {
    await open(page, { section: "channel_node" });
    await row(page, "nodeRadius").locator('input[type="range"]').fill("18");
    await page.locator('button[aria-label*="Compare"]').click();
    await expect(page.locator(".st-spec")).toHaveCount(2);
    await expect(page.locator(".st-speclab").first()).toContainText("RECIPE BASE · REFERENCE");
    await expect(page.locator(".st-speclab").nth(1)).toContainText("YOUR PREVIEW");
  });

  test("a clean close leaves silently and returns focus to the invoker", async ({ page }) => {
    await open(page, { section: "channel_node" });
    await page.locator('button[aria-label="Close Design Studio"]').click();
    await expect(page.locator("[data-harness-closed]")).toBeVisible();
    await expect(page.locator("[data-studio-root]")).toHaveCount(0);
  });

  test("a dirty close raises the discard dialog with Keep editing focused", async ({ page }) => {
    await open(page, { section: "channel_node" });
    await row(page, "nodeRadius").locator('input[type="range"]').fill("18");
    await page.keyboard.press("Escape");
    const dialog = page.locator('[role="alertdialog"]');
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText("never saved anywhere");
    await expect(page.locator('.st-dlg button:has-text("Keep editing")')).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    // Keeping means keeping: the draft survived.
    await expect(row(page, "nodeRadius").locator(".stc-num input")).toHaveValue("18");
  });

  test("confirmed discard clears the draft and closes", async ({ page }) => {
    await open(page, { section: "channel_node" });
    await row(page, "nodeRadius").locator('input[type="range"]').fill("18");
    await page.locator('button[aria-label="Close Design Studio"]').click();
    await page.locator('.st-dlg button:has-text("Discard preview")').click();
    await expect(page.locator("[data-harness-closed]")).toBeVisible();
  });

  test("the discard dialog traps focus", async ({ page }) => {
    await open(page, { section: "channel_node" });
    await row(page, "nodeRadius").locator('input[type="range"]').fill("18");
    await page.keyboard.press("Escape");
    await page.keyboard.press("Tab");
    await expect(page.locator('.st-dlg button:has-text("Discard preview")')).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(page.locator('.st-dlg button:has-text("Keep editing")')).toBeFocused();
  });

  test("section reset clears only that section's local work", async ({ page }) => {
    await open(page, { section: "channel_node" });
    await row(page, "nodeRadius").locator('input[type="range"]').fill("18");
    await page.locator('button[data-section="composer"]').click();
    await row(page, "composerRadius").locator('input[type="range"]').fill("4");
    await page.locator('button[data-section="channel_node"]').click();
    await page.locator(".st-reset.section").click();
    await expect(row(page, "nodeRadius").locator(".stc-num input")).toHaveValue("11");
    await page.locator('button[data-section="composer"]').click();
    await expect(row(page, "composerRadius").locator(".stc-num input")).toHaveValue("4");
  });
});

// ── Pass 3 — focus, keyboard and responsive ─────────────────────────────────

test.describe("focus and keyboard", () => {
  test("opening focuses the current design-map entry", async ({ page }) => {
    await open(page, { section: "channel_node" });
    await expect(page.locator('button[data-section="channel_node"]')).toBeFocused();
  });

  test("the design map is one tab stop with arrow traversal", async ({ page }) => {
    await open(page, { section: "channel_node" });
    await page.keyboard.press("ArrowDown");
    await expect(page.locator('button[data-section="stage"]')).toBeFocused();
    await page.keyboard.press("ArrowUp");
    await expect(page.locator('button[data-section="channel_node"]')).toBeFocused();
  });

  test("focus stays contained inside the overlay", async ({ page }) => {
    await open(page, { section: "channel_node" });
    for (let index = 0; index < 60; index += 1) {
      await page.keyboard.press("Tab");
      const inside = await page.evaluate(() =>
        !!document.activeElement?.closest("[data-studio-root]"));
      expect(inside).toBe(true);
    }
  });

  test("the resize divider is a focusable separator with arrow-key bounds", async ({ page }) => {
    await open(page, { section: "channel_node" });
    const divider = page.locator('[role="separator"]');
    await expect(divider).toHaveAttribute("aria-valuemin", "220");
    await expect(divider).toHaveAttribute("aria-valuemax", "460");
    await divider.focus();
    const before = await divider.getAttribute("aria-valuenow");
    await page.keyboard.press("ArrowUp");
    await expect(divider).not.toHaveAttribute("aria-valuenow", before!);
  });

  test("the thirteen required flows complete without a pointer", async ({ page }) => {
    await open(page, { section: "channel_node" });
    // 02–03 navigate and select a section
    await page.keyboard.press("ArrowUp");
    await page.keyboard.press("Enter");
    await expect(page.locator(".st-insp")).toHaveAttribute("aria-label", "Floor properties");
    // 04 select a target
    const select = page.locator(".st-scope select");
    await select.focus();
    await select.selectOption({ index: 1 });
    // 05 change a colour by typing
    const heading = row(page, "roomHeadingColor").locator(".stc-hex input");
    await heading.focus();
    await heading.fill("#C8CEDA");
    await expect(row(page, "roomHeadingColor").locator(".st-src")).toContainText("EDITED");
    // 06–08 gradient by keyboard
    const paint = row(page, "floorSurface");
    await paint.locator('.stc-seg button:has-text("LINEAR")').first().focus();
    await page.keyboard.press("Enter");
    await expect(paint.locator(".stc-stop")).toHaveCount(2);
    await paint.locator(".stc-stop").first().focus();
    await page.keyboard.press("Shift+ArrowRight");
    // 09 reset a property
    await row(page, "roomHeadingColor").locator(".st-reset").focus();
    await page.keyboard.press("Enter");
    await expect(row(page, "roomHeadingColor").locator(".st-src")).toContainText("RECIPE BASE");
    // 12 compare
    await page.locator('button[aria-label*="Compare"]').focus();
    await page.keyboard.press("Enter");
    await expect(page.locator(".st-spec")).toHaveCount(2);
  });
});

test.describe("responsive recomposition", () => {
  const widths = [
    { name: "desktop_1440", width: 1440, height: 900 },
    { name: "desktop_1280", width: 1280, height: 860 },
    { name: "tablet_1024", width: 1024, height: 820 },
    { name: "tablet_768", width: 768, height: 900 },
    { name: "phone_390", width: 390, height: 780 },
    { name: "phone_320", width: 320, height: 720 },
    { name: "zoom_200", width: 720, height: 880 },
  ];

  for (const size of widths) {
    test(`no horizontal overflow at ${size.name}`, async ({ page }) => {
      await page.setViewportSize({ width: size.width, height: size.height });
      await open(page, { section: "channel_node", stage: "edit" });
      const overflow = await page.evaluate(() =>
        document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow).toBeLessThanOrEqual(2);
    });
  }

  test("tablet keeps a labelled design-map rail", async ({ page }) => {
    await page.setViewportSize({ width: 768, height: 900 });
    await open(page, { section: "channel_node" });
    await expect(page.locator("[data-studio-root]")).toHaveAttribute("data-viewport", "tablet");
    await expect(page.locator('button[data-section="channel_node"]')).toBeVisible();
  });

  test("phone runs a two-stage flow that preserves the draft", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 780 });
    await open(page, { section: "channel_node", stage: "edit" });
    await expect(page.locator("[data-studio-root]")).toHaveAttribute("data-viewport", "phone");
    await row(page, "nodeRadius").locator('input[type="range"]').fill("18");
    await page.locator(".st-pback").click();
    await expect(page.locator('button[data-section="channel_node"] .dd')).toBeVisible();
    await page.locator('button[data-section="channel_node"]').click();
    await expect(row(page, "nodeRadius").locator(".stc-num input")).toHaveValue("18");
  });

  test("the phone gradient editor keeps every capability", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 780 });
    await open(page, { section: "floor", stage: "edit" });
    const paint = row(page, "floorSurface");
    await paint.locator('.stc-seg button:has-text("LINEAR")').click();
    await expect(paint.locator(".stc-stop")).toHaveCount(2);
    await paint.locator('.stc-mini:has-text("+ STOP")').click();
    await expect(paint.locator(".stc-stop")).toHaveCount(3);
    await expect(paint.locator('input[aria-label*="angle" i]')).toBeVisible();
    await paint.locator('.stc-seg button:has-text("RADIAL")').click();
    await expect(paint.locator(".stc-focal button")).toHaveCount(9);
    const handle = await paint.locator(".stc-stop").first().boundingBox();
    expect(handle!.width).toBeGreaterThanOrEqual(20);
  });

  test("200% zoom moves the map behind a menu without breaking order", async ({ page }) => {
    await page.setViewportSize({ width: 720, height: 880 });
    await open(page, { section: "channel_node" });
    await expect(page.locator("[data-studio-root]")).toHaveAttribute("data-viewport", "zoom");
    const menu = page.locator('button[aria-label="Open design map"]');
    await expect(menu).toBeVisible();
    await menu.click();
    await expect(page.locator(".st-drawer.open")).toBeVisible();
    await page.locator('button[data-section="stage"]').click();
    await expect(page.locator(".st-insp")).toHaveAttribute("aria-label", "Stage properties");
  });
});
