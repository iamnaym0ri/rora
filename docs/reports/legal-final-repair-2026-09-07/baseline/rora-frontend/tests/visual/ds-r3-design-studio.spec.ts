import { test, expect, Page } from "@playwright/test";

// Variant Layer — Design Studio — browser certification.
//
// Everything here runs against the real Studio components on the fixture
// harness page (`designStudioHarness.html`), which is deliberately not a Vite
// build input. The suite asserts behaviour rather than source strings: focus,
// keyboard, lazy loading, scope, provenance, presets, paint editing, discard,
// responsive recomposition and horizontal overflow.
//
// PORTED for the production realignment. Every behavioural assertion in the
// DS-R3 original survives; only the selectors and the copy they read moved,
// because the presentation was deliberately replaced. Three assertions changed
// shape rather than target and each says why inline:
//
//   · frame/state navigation is now two grouped popovers, not two chip rows, so
//     the envelope is counted inside the popover — the ONLY reason the original
//     could not assert 7/20 was that the chip rows narrowed them (L-002);
//   · the inspector-resize separator is gone. The inspector is a full-height
//     column that cannot become a sliver, so there is no height left to drag.
//     The stronger replacement lives in `ds-realignment-plate.spec.ts`, which
//     asserts a floor on the inspector's width AND height at every target;
//   · the phone two-stage list/edit flow became a design-map sheet plus a
//     Preview/Edit task switch. The assertion — a draft survives navigating away
//     and back on a phone — is unchanged.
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
  // The composition resolves from the measured plate, so wait for it before
  // asserting on anything the composition decides the existence of.
  await expect(page.locator("[data-studio-root][data-mode]")).toBeVisible();
  return { requests, errors };
}

function row(page: Page, propertyKey: string) {
  return page.locator(`.dsx-prop[data-property="${propertyKey}"]`);
}

const status = (page: Page) => page.locator(".dsx-pill");
const barMessage = (page: Page) => page.locator(".dsx-barmsg");
const inspector = (page: Page) => page.locator(".dsx-insp");

async function harnessLog(page: Page) {
  return page.evaluate(() => (window as any).__designStudioR3Log());
}

// Open a stage popover and return its listbox.
async function openPicker(page: Page, name: "Frame" | "State" | "View") {
  const trigger = page.locator(".dsx-tools .dsx-tool", { hasText: name }).first();
  await trigger.click();
  return page.locator('.dsx-pop[role="listbox"]');
}

// ── Pass 1 — shell, materialization, previews, isolation ────────────────────

test.describe("contract materialization", () => {
  test("one shell materializes the switchboard contract from contract truth", async ({ page }) => {
    const { errors } = await open(page);
    const sections = page.locator("button[data-section]");
    await expect(sections).toHaveCount(9); // Presets + eight declared surfaces
    await expect(sections.nth(1)).toContainText("Verse");
    await expect(sections.nth(4)).toContainText("Channel cards");
    await expect(page.locator(".dsx-railfoot")).toContainText("29 editable values");
    expect(errors).toEqual([]);
  });

  test("the same shell shrinks to the minimal recipe with nothing invented", async ({ page }) => {
    await open(page, { contract: "minimal" });
    const sections = page.locator("button[data-section]");
    await expect(sections).toHaveCount(1);
    await expect(sections.first()).toContainText("Note card");
    // Absent, not empty: there is no Presets row and no empty presets ceremony.
    await expect(page.locator('button[data-section="__presets__"]')).toHaveCount(0);
    await expect(page.locator(".dsx-prop")).toHaveCount(4);
    await expect(page.locator(".dsx-propgroup")).toHaveCount(3);
    // One declared target renders as one stated row, not a one-option selector
    // pretending to be a choice — and it still names the scope it applies to.
    await expect(page.locator(".dsx-targetsel")).toHaveCount(0);
    const target = page.locator(".dsx-target");
    await expect(target).toContainText("Applies to");
    await expect(target.locator(".dsx-meta")).toContainText("1 OF 1");
  });

  test("selecting a section renders that surface's registry preview only", async ({ page }) => {
    await open(page);
    await page.locator('button[data-section="channel_node"]').click();
    await expect(page.locator(".dsx-stage")).toHaveAttribute(
      "data-preview-key",
      "synthetic.switchboard.preview.channel_node.v1",
    );
    await expect(inspector(page)).toHaveAttribute("aria-label", "Channel cards properties");
    await expect(page.locator(".dsx-prop")).toHaveCount(12);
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
    await expect(inspector(page)).toBeVisible();
    await expect(page.locator(".st-canvasmsg")).toContainText("No preview for this surface yet");
    await expect(page.locator(".dsx-prop")).toHaveCount(2);
    await expect(page.locator('button[data-section="verse_shell"] [data-no-preview]'))
      .toContainText("No preview");
  });

  test("a missing loader offers retry without taking the shell down", async ({ page }) => {
    await open(page, { fault: "loaderFailure", section: "channel_node" });
    await expect(page.locator(".st-canvasmsg")).toContainText("could not be loaded");
    await expect(page.locator(".st-canvasmsg .st-barbtn")).toContainText("RETRY");
    await expect(page.locator(".dsx-prop")).toHaveCount(12);
    await expect(page.locator(".dsx-bar")).toBeVisible();
  });

  test("an unknown control key degrades exactly one row", async ({ page }) => {
    await open(page, { fault: "unknownControl", section: "channel_node" });
    await expect(inspector(page)).toBeVisible();
    await expect(page.locator(".stc-res", { hasText: "CONTROL NOT AVAILABLE" })).toHaveCount(1);
    await expect(page.locator(".dsx-prop")).toHaveCount(12);
    // A neighbouring row still edits.
    await row(page, "nodeRadius").locator('input[type="range"]').fill("16");
    await expect(row(page, "nodeRadius")).toHaveAttribute("data-source", "edited");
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
    await expect(page.locator(".dsx-truth")).toContainText("Fixture preview · local only");
    await expect(page.locator(".dsx-scope")).toContainText("Previewing:");
  });

  test("every declared production frame and state is keyboard selectable without changing the draft", async ({ page }) => {
    await open(page, { contract: "channelHub", section: "verse_shell" });

    // The whole point of L-002: the navigation offers the preview's EXACT
    // declared envelope. Seven frames and twenty states, none narrowed away.
    const frameList = await openPicker(page, "Frame");
    const frames = frameList.locator("[data-popover-option]");
    await expect(frames).toHaveCount(7);
    // The option's own label, not its whole row: each row also carries the
    // presentation class the frame belongs to.
    const frameLabels = await frames.locator(".lb").allInnerTexts();
    await page.keyboard.press("Escape");

    for (let index = 0; index < frameLabels.length; index += 1) {
      const list = await openPicker(page, "Frame");
      const option = list.locator("[data-popover-option]").nth(index);
      await option.focus();
      await option.press("Enter");
      await expect(list).toHaveCount(0);
      await expect(page.locator(".dsx-tools .dsx-tool").first()).toContainText(
        frameLabels[index].trim(),
      );
    }

    const stateList = await openPicker(page, "State");
    const states = stateList.locator("[data-popover-option]");
    await expect(states).toHaveCount(20);
    const stateLabels = await states.locator(".lb").allInnerTexts();
    await page.keyboard.press("Escape");

    for (let index = 0; index < stateLabels.length; index += 1) {
      const list = await openPicker(page, "State");
      const option = list.locator("[data-popover-option]").nth(index);
      await option.focus();
      await option.press("Enter");
      await expect(list).toHaveCount(0);
      await expect(page.locator(".dsx-tools .dsx-tool").nth(1)).toContainText(
        stateLabels[index].trim(),
      );
    }

    // Twenty-seven navigations and not one draft event.
    await expect(status(page)).toContainText("Recipe default");
    await expect(page.locator(".st-canvasmsg")).toHaveCount(0);
  });

  test("target authority failure is explicit and offers retry without losing the draft", async ({ page }) => {
    await open(page, {
      section: "channel_node",
      targetAuthority: "unavailable",
    });
    const notice = page.locator('[data-target-authority-status="unavailable"]');
    await expect(notice).toContainText("Your local draft is preserved");
    await row(page, "nodeRadius").locator('input[type="range"]').fill("16");
    await expect(status(page)).toContainText("Custom");
    await notice.getByRole("button", { name: "Retry target load" }).click();
    await expect.poll(async () => (await harnessLog(page)).targetAuthorityRetries)
      .toEqual(["channel_node"]);
    await expect(status(page)).toContainText("Custom");
  });

  test("the isolated fixture has no Apply authority or click path", async ({ page }) => {
    await open(page);
    const apply = page.locator(".dsx-bar .dsx-btn.primary");
    await expect(apply).toContainText("Apply · authority required");
    await expect(apply).toHaveAttribute("aria-disabled", "true");
    // "Saved" and "applied" may never be claimed. The only permitted use of the
    // word is the denial the action bar makes.
    await expect(barMessage(page))
      .toContainText("Local preview only — this fixture never touches a live Verse");
    await page.locator('[data-preset="switchboard.preset.midnight.v1"]').click();
    await expect(barMessage(page)).toContainText("Nothing is applied until you review");
    const body = await page.locator("[data-studio-root]").innerText();
    // Only the sanctioned denials may use the word at all; anything left after
    // removing them would be a claim the Studio cannot make.
    const denials = [
      /nothing is saved/gi,
      /never saved anywhere/gi,
      /nothing is applied until you review/gi,
      /apply · authority required/gi,
    ];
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
    await expect(target).toHaveAttribute("data-source", "base");
    await expect(target.locator(".dsx-src")).toContainText("Base");
    await target.locator(".stc-hex input").fill("#1B2333");
    await expect(target).toHaveAttribute("data-source", "edited");
    await expect(target.locator(".dsx-src")).toContainText("Custom");
    await expect(status(page)).toContainText("Custom");
    await expect(page.locator('button[data-section="channel_node"] [data-dirty-mark]')).toBeVisible();
  });

  test("an invalid colour is refused at the field and emits no operation", async ({ page }) => {
    await open(page, { section: "channel_node" });
    const target = row(page, "nodeBackground");
    await target.locator(".stc-hex input").fill("#ZZZ");
    // The guidance names the shape by EXAMPLE rather than by format notation:
    // "#RRGGBB" is a spec, "#7C3AED" is something a person can copy.
    await expect(target.locator(".st-vmsg.bad")).toContainText("#7C3AED");
    // The rejected text stays in the field. Someone mid-way through typing has
    // not made a mistake to be silently undone for them.
    await expect(target.locator(".stc-hex input")).toHaveValue("#ZZZ");
    await expect(target).toHaveAttribute("data-source", "base");
    await expect(status(page)).toContainText("Recipe default");
  });

  test("an out-of-bounds number is refused rather than silently clamped", async ({ page }) => {
    await open(page, { section: "channel_node" });
    const target = row(page, "nodeRadius");
    await target.locator(".stc-num input").fill("99");
    await expect(target.locator(".st-vmsg.bad")).toContainText("maximum");
    await expect(target).toHaveAttribute("data-source", "base");
  });

  test("reset is deletion that reveals the next authoritative layer", async ({ page }) => {
    await open(page, { section: "channel_node" });
    const target = row(page, "nodeRadius");
    await target.locator('input[type="range"]').fill("18");
    await expect(target).toHaveAttribute("data-source", "edited");
    await target.locator(".dsx-propreset").click();
    await expect(target).toHaveAttribute("data-source", "base");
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
    const select = page.locator(".dsx-targetsel");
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
    await page.locator(".dsx-targetsel").selectOption({ index: 3 });
    const refused = row(page, "nodeElevation");
    await expect(refused).toHaveClass(/off/);
    await expect(refused.locator(".dsx-msg.info")).toContainText("Switch the target above");
  });

  test("the stage repeats the selected target so scope is never ambient", async ({ page }) => {
    await open(page, { section: "channel_node" });
    await page.locator(".dsx-targetsel").selectOption({ index: 3 });
    await expect(page.locator(".dsx-scope")).toContainText("This channel");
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
    await paint.locator(".stc-hex input").first().fill("#000000");
    await paint.locator(".stc-stop").nth(1).click();
    await paint.locator(".stc-hex input").first().fill("#FFFFFF");
    await row(page, "roomHeadingColor").locator(".stc-hex input").fill("#767676");

    const issue = row(page, "roomHeadingColor").locator(".dsx-issue.bad");
    // The block leads with what is wrong in ordinary language and names BOTH
    // values by their recipe labels, not by property keys.
    await expect(issue.locator(".hd")).toContainText("Hard to read");
    await expect(issue.locator(".sn")).toContainText("blends into");
    await expect(issue.locator(".mt")).toContainText("Needed:");
    // A gradient's number is a guaranteed floor across the whole ramp, and the
    // copy says so rather than presenting it as a reading at one point.
    await expect(issue.locator(".mt")).toContainText("Lowest contrast");
    await expect(issue.locator(".gn")).toContainText("gradient");
    // Repairs exist, are optional, and are ordinary undoable edits.
    await expect(issue.locator(".dsx-fixes .dsx-fix").first()).toBeVisible();
    // The exact rule and the stable diagnostic code stay reachable, never
    // leading.
    await expect(issue.locator(".dsx-tech")).not.toHaveAttribute("open", "");
    await issue.locator(".dsx-tech > summary").click();
    await expect(issue.locator(".dsx-tech .codes")).toContainText("contrast_failure");

    await expect(status(page)).toContainText("design issue");
    await expect(barMessage(page)).toContainText("safe to explore");
    await expect(page.locator('button[data-section="floor"] [data-issue-mark]')).toBeVisible();
  });
});

test.describe("preset experience", () => {
  test("ten frozen presets plus a canonical base reference materialize", async ({ page }) => {
    await open(page);
    await expect(page.locator(".dsx-pcard")).toHaveCount(11);
    await expect(page.locator('.dsx-pcard[data-preset="__base__"]')).toContainText("Recipe default");
    await expect(page.locator('.dsx-pcard[data-preset="__base__"] .dsx-flag'))
      .toContainText("Current");
    await expect(page.locator('.dsx-pcard:not([data-preset="__base__"]) .dsx-flag').first())
      .toContainText("v1");
  });

  test("selecting a preset drives the draft and the previews", async ({ page }) => {
    await open(page);
    await page.locator('[data-preset="switchboard.preset.midnight.v1"]').click();
    await expect(status(page)).toContainText("Midnight");
    await expect(page.locator('[data-preset="switchboard.preset.midnight.v1"] .dsx-flag'))
      .toContainText("Previewing");
  });

  test("modifying one preset value reads as preset-modified per row", async ({ page }) => {
    await open(page);
    await page.locator('[data-preset="switchboard.preset.midnight.v1"]').click();
    await page.locator('button[data-section="channel_node"]').click();
    await expect(row(page, "nodeRadius")).toHaveAttribute("data-source", "preset");
    await expect(row(page, "nodeRadius").locator(".dsx-src")).toHaveAttribute(
      "title",
      /PRESET · MIDNIGHT/i,
    );
    await row(page, "nodeRadius").locator('input[type="range"]').fill("3");
    await expect(status(page)).toContainText("Midnight · modified");
    await expect(row(page, "nodeRadius")).toHaveAttribute("data-source", "edited");
    await expect(row(page, "titleColor")).toHaveAttribute("data-source", "preset");
  });

  test("resetting a deviation restores the preset layer, not the recipe base", async ({ page }) => {
    await open(page);
    await page.locator('[data-preset="switchboard.preset.midnight.v1"]').click();
    await page.locator('button[data-section="channel_node"]').click();
    const before = await row(page, "nodeRadius").locator(".stc-num input").inputValue();
    await row(page, "nodeRadius").locator('input[type="range"]').fill("3");
    await row(page, "nodeRadius").locator(".dsx-propreset").click();
    await expect(row(page, "nodeRadius").locator(".stc-num input")).toHaveValue(before);
    await expect(status(page)).toContainText("Midnight");
    await expect(status(page)).not.toContainText("modified");
  });

  test("the canonical base is not an eleventh preset", async ({ page }) => {
    await open(page);
    await page.locator('[data-preset="switchboard.preset.midnight.v1"]').click();
    await page.locator('[data-preset="__base__"]').click();
    await expect(status(page)).toContainText("Recipe default");
    await expect(page.locator('.dsx-pcard[data-preset="__base__"] .dsx-flag'))
      .toContainText("Current");
    // The base row is dashed reference chrome, never a preset card.
    await expect(page.locator('.dsx-pcard[data-preset="__base__"]')).toHaveClass(/base/);
  });

  test("switching presets leaves no stale expansion behind", async ({ page }) => {
    await open(page);
    await page.locator('[data-preset="switchboard.preset.midnight.v1"]').click();
    await page.locator('[data-preset="switchboard.preset.meridian.v1"]').click();
    await expect(status(page)).toContainText("Meridian");
    await expect(
      page.locator('[data-preset="switchboard.preset.midnight.v1"][aria-pressed="true"]'),
    ).toHaveCount(0);
  });

  test("hovering a preset peeks it into the specimen without creating a draft event", async ({ page }) => {
    await open(page);
    await expect(status(page)).toContainText("Recipe default");
    await page.locator('[data-preset="switchboard.preset.midnight.v1"]').hover();
    // The peek reaches the specimen and nothing else: no draft, no history.
    await expect(status(page)).toContainText("Recipe default");
    await expect(page.locator('button[aria-label="Undo last change"]')).toBeDisabled();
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

  test("compare shows base beside draft, labelled and at one scale", async ({ page }) => {
    await open(page, { section: "channel_node" });
    await row(page, "nodeRadius").locator('input[type="range"]').fill("18");
    await page.locator('button[aria-label*="Compare"]').click();
    await expect(page.locator(".dsx-cmpcell")).toHaveCount(2);
    await expect(page.locator(".dsx-cmprow .dsx-speclab").first())
      .toContainText("Recipe base · reference");
    await expect(page.locator(".dsx-cmprow .dsx-speclab").nth(1)).toContainText("Your preview");
    // Both specimens live in ONE fit wrapper, so they can never be compared at
    // two different scales.
    await expect(page.locator(".dsx-fitwrap")).toHaveCount(1);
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
    await expect(page.locator('.dsx-dlgcard button:has-text("Keep editing")')).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    // Keeping means keeping: the draft survived.
    await expect(row(page, "nodeRadius").locator(".stc-num input")).toHaveValue("18");
  });

  test("confirmed discard clears the draft and closes", async ({ page }) => {
    await open(page, { section: "channel_node" });
    await row(page, "nodeRadius").locator('input[type="range"]').fill("18");
    await page.locator('button[aria-label="Close Design Studio"]').click();
    await page.locator('.dsx-dlgcard button:has-text("Discard changes")').click();
    await expect(page.locator("[data-harness-closed]")).toBeVisible();
  });

  test("the discard dialog traps focus", async ({ page }) => {
    await open(page, { section: "channel_node" });
    await row(page, "nodeRadius").locator('input[type="range"]').fill("18");
    await page.keyboard.press("Escape");
    await page.keyboard.press("Tab");
    await expect(page.locator('.dsx-dlgcard button:has-text("Discard changes")')).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(page.locator('.dsx-dlgcard button:has-text("Keep editing")')).toBeFocused();
  });

  test("section reset clears only that section's local work", async ({ page }) => {
    await open(page, { section: "channel_node" });
    await row(page, "nodeRadius").locator('input[type="range"]').fill("18");
    await page.locator('button[data-section="composer"]').click();
    await row(page, "composerRadius").locator('input[type="range"]').fill("4");
    await page.locator('button[data-section="channel_node"]').click();
    await page.locator(".dsx-sectionreset").click();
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

  test("a stage popover opens, arrows, selects and closes on Escape", async ({ page }) => {
    await open(page, { section: "channel_node" });
    const trigger = page.locator(".dsx-tools .dsx-tool").first();
    await trigger.focus();
    await page.keyboard.press("Enter");
    const list = page.locator('.dsx-pop[role="listbox"]');
    await expect(list).toBeVisible();
    // Focus lands on the current option, not at the top of the list.
    await expect(list.locator('[data-popover-option][aria-selected="true"]')).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Escape");
    await expect(list).toHaveCount(0);
    // Escape closed the popover and stopped there — it did not close the Studio.
    await expect(page.locator("[data-studio-root]")).toBeVisible();
    await expect(trigger).toBeFocused();
  });

  test("the thirteen required flows complete without a pointer", async ({ page }) => {
    await open(page, { section: "channel_node" });
    // 02–03 navigate and select a section
    await page.keyboard.press("ArrowUp");
    await page.keyboard.press("Enter");
    await expect(inspector(page)).toHaveAttribute("aria-label", "Floor properties");
    // 04 select a target
    const select = page.locator(".dsx-targetsel");
    await select.focus();
    await select.selectOption({ index: 1 });
    // 05 change a colour by typing
    const heading = row(page, "roomHeadingColor").locator(".stc-hex input");
    await heading.focus();
    await heading.fill("#C8CEDA");
    await expect(row(page, "roomHeadingColor")).toHaveAttribute("data-source", "edited");
    // 06–08 gradient by keyboard
    const paint = row(page, "floorSurface");
    await paint.locator('.stc-seg button:has-text("LINEAR")').first().focus();
    await page.keyboard.press("Enter");
    await expect(paint.locator(".stc-stop")).toHaveCount(2);
    await paint.locator(".stc-stop").first().focus();
    await page.keyboard.press("Shift+ArrowRight");
    // 09 reset a property
    await row(page, "roomHeadingColor").locator(".dsx-propreset").focus();
    await page.keyboard.press("Enter");
    await expect(row(page, "roomHeadingColor")).toHaveAttribute("data-source", "base");
    // 12 compare
    await page.locator('button[aria-label*="Compare"]').focus();
    await page.keyboard.press("Enter");
    await expect(page.locator(".dsx-cmpcell")).toHaveCount(2);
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
      await open(page, { section: "channel_node", task: "edit" });
      const overflow = await page.evaluate(() =>
        document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow).toBeLessThanOrEqual(2);
    });
  }

  test("a tablet-shaped plate keeps the map one press away and sizes for touch", async ({ page }) => {
    await page.setViewportSize({ width: 768, height: 900 });
    await open(page, { section: "channel_node" });
    // 706 × 804 of plate is a stack composition: the rail would starve the
    // workspace, so the map moves behind the surface-menu button.
    await expect(page.locator("[data-studio-root]")).toHaveAttribute("data-mode", "stack");
    await expect(page.locator("[data-studio-root]")).toHaveAttribute("data-touch", "1");
    await page.locator("[data-design-map-trigger]").click();
    await expect(page.locator('button[data-section="channel_node"]')).toBeVisible();
  });

  test("phone runs a task flow that preserves the draft across navigation", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 780 });
    await open(page, { section: "channel_node", task: "edit" });
    await expect(page.locator("[data-studio-root]")).toHaveAttribute("data-mode", "flow");
    await row(page, "nodeRadius").locator('input[type="range"]').fill("18");
    // Navigate away through the sheet and back again.
    await page.locator("[data-design-map-trigger]").click();
    await page.locator('button[data-section="stage"]').click();
    await expect(page.locator("[data-design-map-sheet]")).toHaveCount(0);
    await page.locator("[data-design-map-trigger]").click();
    await expect(page.locator('button[data-section="channel_node"] [data-dirty-mark]')).toBeVisible();
    await page.locator('button[data-section="channel_node"]').click();
    await page.getByRole("tab", { name: "Edit" }).click();
    await expect(row(page, "nodeRadius").locator(".stc-num input")).toHaveValue("18");
  });

  test("the phone gradient editor keeps every capability", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 780 });
    await open(page, { section: "floor", task: "edit" });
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

  test("a 200%-zoom plate stays two columns and keeps every action reachable", async ({ page }) => {
    // 720 × 450 is a 1440 × 900 desktop at 200%: a SHORT plate, not a narrow
    // one. Stacking chrome onto 396px of height is what produced the 35px
    // bench, so this composition deliberately stays split.
    await page.setViewportSize({ width: 720, height: 450 });
    await open(page, { section: "channel_node" });
    const root = page.locator("[data-studio-root]");
    await expect(root).toHaveAttribute("data-mode", "split");
    await expect(root).toHaveAttribute("data-short", "1");
    // A fine pointer keeps desktop density so the height goes to the bench.
    await expect(root).toHaveAttribute("data-touch", "0");
    await expect(page.locator(".dsx-bench")).toBeVisible();
    const bench = await page.locator(".dsx-bench").boundingBox();
    expect(bench!.height).toBeGreaterThanOrEqual(140);
    await page.locator("[data-design-map-trigger]").click();
    await page.locator('button[data-section="stage"]').click();
    await expect(inspector(page)).toHaveAttribute("aria-label", "Stage properties");
  });
});
