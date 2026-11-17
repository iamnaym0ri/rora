import { expect, test, type Page } from "@playwright/test";

// Release 2.2.19, iMac item 19: Verse Settings on a phone (390 x 844, WebKit). The real pages; the fixture answers
// every request and records them (tests/fixtures/imac-2219-vs.jsx). IMAC_2219_SHOTS=<folder> saves the screenshots.
const SHOTS = process.env.IMAC_2219_SHOTS || "";
const shot = async (page: Page, name: string, fullPage = false) => {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage });
};
const open = async (page: Page, params = "") => {
  await page.goto(`/tests/fixtures/imac-2219-vs.html${params ? `?${params}` : ""}`);
  await expect(page.locator(".main-verse-root-shell, .main-settings-shell").first()).toBeVisible();
};
const calls = (page: Page) => page.evaluate(() => (window as unknown as { fixtureCalls: Array<{ method: string; url: string }> }).fixtureCalls
  .map((call) => `${call.method} ${call.url}`));
const section = (page: Page, label: string) => page.locator(".main-verse-root-rail-btn", { hasText: label }).click();
const back = (page: Page) => page.getByRole("button", { name: /^Back to/ }).click();

test("the list opens without reading anything, and each section reads only its own data", async ({ page }) => {
  await open(page);
  await expect(page.locator(".main-verse-root-rail-btn")).toHaveText([
    "Data & Learning", "Recommendations", "Default & Favourites", "Join Manager", "Your Verses", "Owner Notifications", "Rora Support Access",
  ]);
  expect(await calls(page)).toEqual([]);
  await shot(page, "01-phone-verse-settings-list");

  await section(page, "Data & Learning");
  await expect(page.getByRole("switch", { name: "Allow Personalization" })).toBeVisible();
  expect(await calls(page)).toEqual(["get /rora/main/verses/settings-root"]);
  await shot(page, "02-data-and-learning");

  await back(page);
  await section(page, "Join Manager");
  await expect(page.locator("#joined-verse-action-select")).toBeVisible();
  const reads = await calls(page);
  expect(reads).not.toContain("get /rora/main/cockpit");
  expect(reads).toEqual(expect.arrayContaining(["get /rora/main/verses/joined-list", "get /verses/mine", "get /verses/archived"]));
  expect(reads.filter((entry) => entry === "get /rora/main/verses/metadata")).toHaveLength(1);
});

test("a section that fails shows its own error with Retry; the others still load", async ({ page }) => {
  await open(page, "fail=owned");
  await section(page, "Your Verses");
  const card = page.locator('[data-verse-settings-section="verse-lifecycle"]');
  // A 5xx read is worded by the app's own service notice (axios.jsx), in the section, with its Retry.
  await expect(card.getByRole("alert")).toContainText(/temporarily unavailable|down in this fixture/);
  await expect(card.getByRole("button", { name: "Retry" })).toBeVisible();
  await shot(page, "03-your-verses-error-in-place");

  await back(page);
  await section(page, "Data & Learning");
  await expect(page.getByRole("switch", { name: "Allow Taste Learning" })).toBeVisible();

  await back(page);
  await section(page, "Your Verses");
  await page.evaluate(() => (window as unknown as { fixtureHeal: () => void }).fixtureHeal());
  await card.getByRole("button", { name: "Retry" }).click();
  await expect(card.locator("#owned-verse-action-select")).toBeVisible();
});

test("Data & Learning: Taste and Co-occurrence look and act disabled while Personalization is off", async ({ page }) => {
  await open(page, "personalization=0");
  await section(page, "Data & Learning");
  for (const name of ["Allow Taste Learning", "Allow Co-occurrence Learning"]) {
    const toggle = page.getByRole("switch", { name });
    await expect(toggle).toBeDisabled();
    expect(Number(await toggle.evaluate((node) => getComputedStyle(node).opacity))).toBeLessThan(0.6);
  }
  await expect(page.getByRole("switch", { name: "Allow Personalization" })).toBeEnabled();
  await shot(page, "04-data-dependencies-disabled");

  await back(page);
  await section(page, "Recommendations");
  await expect(page.getByText("Needs Allow Personalization in Data & Learning.").first()).toBeVisible();
  await expect(page.getByRole("switch", { name: "Use Taste Signal" })).toBeDisabled();
  await expect(page.getByRole("switch", { name: "Use Momentum Signal" })).toBeEnabled();
});

test("an account under 18 sees its limited switches dimmed, with the reason", async ({ page }) => {
  await open(page, "minor=1");
  await section(page, "Data & Learning");
  await expect(page.getByText("Limited on accounts under 18.").first()).toBeVisible();
  const toggle = page.getByRole("switch", { name: "Allow Personalization" });
  await expect(toggle).toBeDisabled();
  expect(Number(await toggle.evaluate((node) => getComputedStyle(node).opacity))).toBeLessThan(0.6);
  await shot(page, "05-minor-limits-disabled");
});

test("Recommendations: one switch for each pair, a single border on the note, and the phone Save bar", async ({ page }) => {
  await open(page);
  await section(page, "Recommendations");
  const note = page.locator('[data-verse-settings-section="recommendations"] .main-verse-settings-note');
  await expect(note).toBeVisible();
  expect(await note.evaluate((node) => getComputedStyle(node).borderTopWidth)).toBe("0px");
  await expect(page.getByRole("switch")).toHaveCount(6);
  await shot(page, "06-recommendations");

  await page.getByRole("switch", { name: "Enable Recommendations" }).click();
  const bar = page.locator(".main-settings-footer");
  await expect(bar).toContainText("1 section changed");
  const geometry = await bar.evaluate((node) => {
    const rect = node.getBoundingClientRect();
    return { left: rect.left, right: rect.right, bottom: rect.bottom, radius: getComputedStyle(node).borderTopLeftRadius, vw: innerWidth, vh: innerHeight };
  });
  expect(geometry.left).toBeGreaterThanOrEqual(14);
  expect(geometry.right).toBeLessThanOrEqual(geometry.vw - 14);
  expect(geometry.bottom).toBeLessThanOrEqual(geometry.vh);
  expect(geometry.radius).toBe("18px");
  // The last row scrolls clear of the bar.
  const scroller = page.locator(".main-verse-root-content-scroller");
  await scroller.evaluate((node) => { node.scrollTop = node.scrollHeight; });
  const last = page.getByRole("switch", { name: "Use Momentum Signal" });
  const lastBottom = await last.evaluate((node) => node.getBoundingClientRect().bottom);
  const barTop = await bar.evaluate((node) => node.getBoundingClientRect().top);
  expect(lastBottom).toBeLessThan(barTop);
  await shot(page, "07-save-bar-phone");

  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(bar).toHaveCount(0);
  const saved = await page.evaluate(() => (window as unknown as { fixtureMainPatches?: unknown[] }).fixtureMainPatches);
  expect(saved).toEqual([{ section: "intelligence", updates: { recommendVerses: false } }]);
  expect(await calls(page)).toContain("patch /rora/main/verses/settings-root");
});

test("Back goes one level, keeps unsaved switches, and asks before leaving the page", async ({ page }) => {
  await open(page);
  await section(page, "Data & Learning");
  await page.getByRole("switch", { name: "Allow Taste Learning" }).click();
  await back(page);
  await expect(page.locator(".main-verse-root-rail-btn").first()).toBeVisible();
  await expect(page.locator(".main-settings-footer")).toContainText("1 section changed");
  await back(page);
  const dialog = page.getByRole("alertdialog", { name: "Save your changes?" });
  await expect(dialog).toBeVisible();
  await shot(page, "08-unsaved-changes-dialog");
  await dialog.getByRole("button", { name: "Keep editing" }).click();
  await expect(dialog).toHaveCount(0);
  await section(page, "Data & Learning");
  await expect(page.getByRole("switch", { name: "Allow Taste Learning" })).toHaveAttribute("aria-checked", "false");
  await back(page);
  await back(page);
  await page.getByRole("button", { name: "Discard changes" }).last().click();
  await expect(page.locator('[data-fixture="left"]')).toBeVisible();
});

test("Join Manager: Verse names only, no Leave on a Verse you own, no cockpit for a non-backer", async ({ page }) => {
  await open(page);
  await section(page, "Join Manager");
  const select = page.locator("#joined-verse-action-select");
  await expect(select).toBeVisible();
  const options = await select.locator("option").allTextContents();
  // Hub order (favourites and the default first); the names are each Verse's own.
  expect([...options].sort()).toEqual(["Aesthetic Verse", "Gallery of Light", "Late Radio", "Night Shelf", "Weekend Finds and Small Discoveries Worth Keeping"]);
  expect(options.join(" ")).not.toContain("—");
  await expect(page.getByRole("button", { name: "Leave" })).toBeVisible();
  await expect(page.getByText("Loading badge")).toHaveCount(0);

  await select.selectOption({ label: "Night Shelf" });
  await expect(page.getByRole("button", { name: "Leave" })).toHaveCount(0);
  await expect(page.getByText("You own this Verse, so you can't leave it.")).toBeVisible();
  await shot(page, "09-join-manager-owned-verse");

  await select.selectOption({ label: "Late Radio" });
  await expect(page.getByRole("button", { name: "Leave" })).toBeVisible();
  expect(await calls(page)).not.toContain("get /rora/main/cockpit");
  const fontSize = await select.evaluate((node) => getComputedStyle(node).fontSize);
  expect(fontSize).toBe("16px");
  expect(await page.getByRole("button", { name: "Leave" }).evaluate((node) => Math.round(node.getBoundingClientRect().height))).toBeGreaterThanOrEqual(44);
  await shot(page, "10-join-manager");

  await page.getByRole("button", { name: "Leave" }).click();
  const modal = page.getByRole("dialog", { name: "Leave Verse" });
  await expect(modal).toBeVisible();
  await expect(modal.locator(".main-verse-settings-modal-subtitle")).toHaveText("Late Radio");
  await shot(page, "11-leave-modal");
  await page.setViewportSize({ width: 320, height: 480 });
  const fit = await modal.evaluate((node) => ({ height: node.getBoundingClientRect().height, scroll: node.scrollHeight, client: node.clientHeight, vh: innerHeight, overflow: getComputedStyle(node).overflowY }));
  expect(fit.height).toBeLessThanOrEqual(fit.vh);
  expect(fit.overflow).toBe("auto");
  expect(fit.scroll).toBeGreaterThan(fit.client);
  await shot(page, "12-leave-modal-320x480-scrolls");
  await modal.getByRole("button", { name: "Cancel" }).click();
  await expect(modal).toHaveCount(0);
});

test("Join Manager reads the cockpit for a backer, and only once Join Manager opens", async ({ page }) => {
  await open(page, "backer=1");
  await section(page, "Data & Learning");
  await expect(page.getByRole("switch", { name: "Allow Personalization" })).toBeVisible();
  expect(await calls(page)).not.toContain("get /rora/main/cockpit");
  await back(page);
  await section(page, "Join Manager");
  await expect(page.getByRole("button", { name: /Show Backer Badge in Aesthetic Verse/ })).toBeVisible();
  expect((await calls(page)).filter((entry) => entry === "get /rora/main/cockpit")).toHaveLength(1);
});

test("Your Verses: spaced panel, the comments control is a Rora switch, and a refused Archive says why", async ({ page }) => {
  await open(page);
  await section(page, "Your Verses");
  const card = page.locator('[data-verse-settings-section="verse-lifecycle"]');
  await expect(card.locator("#owned-verse-action-select")).toBeVisible();
  const comments = page.getByRole("switch", { name: "Comments: members only" });
  await expect(comments).toBeVisible();
  await expect(card.locator('input[type="checkbox"]')).toHaveCount(0);
  const textarea = card.locator("textarea");
  expect(await textarea.evaluate((node) => getComputedStyle(node).fontSize)).toBe("16px");
  // Note, picker and controls are spaced apart, not boxes stacked edge to edge.
  const gap = await card.evaluate((node) => {
    const note = node.querySelector(".main-verse-settings-note")!.getBoundingClientRect();
    const workspace = node.querySelector(".main-verse-settings-choice-workspace")!.getBoundingClientRect();
    return workspace.top - note.bottom;
  });
  expect(gap).toBeGreaterThanOrEqual(12);
  await shot(page, "13-your-verses", true);

  await card.getByRole("button", { name: "Archive" }).click();
  await card.getByRole("button", { name: "Confirm archive" }).click();
  await expect(page.getByText("Take support access back before archiving this Verse.")).toBeVisible();
});

test("Your Verses and Support Access say so when you own no Verse", async ({ page }) => {
  await open(page, "owns=0");
  await section(page, "Rora Support Access");
  const support = page.locator('[data-verse-settings-section="support-access"]');
  await expect(support).toContainText("You don't own a Verse yet. Support access is for Verses you create");
  await shot(page, "14-support-access-owns-none");
  await back(page);
  await section(page, "Your Verses");
  await expect(page.locator('[data-verse-settings-section="verse-lifecycle"]')).toContainText("You don't own a Verse yet. Verses you create appear here.");
  await shot(page, "15-your-verses-owns-none");
  await back(page);
  await section(page, "Owner Notifications");
  await expect(page.getByText("You don't run a Verse yet")).toBeVisible();
  await expect(page.getByRole("switch", { name: "New Members" })).toBeVisible();
  await back(page);
  await section(page, "Join Manager");
  await expect(page.locator("#joined-verse-action-select option")).toHaveText(["Aesthetic Verse"]);
  await expect(page.getByRole("button", { name: "Leave" })).toBeVisible();
});

test("Support Access: Rora controls, side padding, and a failed take-back says so in a toast", async ({ page }) => {
  await open(page, "revoke=fail");
  await section(page, "Rora Support Access");
  const support = page.locator('[data-verse-settings-section="support-access"]');
  await expect(support.locator(".verse-support-request")).toBeVisible();
  await expect(support.locator("select").first()).toHaveClass(/main-verse-settings-select/);
  expect(await support.locator('input[type="checkbox"]').first().evaluate((node) => getComputedStyle(node).appearance)).toBe("none");
  const inset = await support.evaluate((node) => {
    const body = node.querySelector(".main-verse-root-card-body")!.getBoundingClientRect();
    const lead = node.querySelector(".verse-support-request")!.getBoundingClientRect();
    return lead.left - body.left;
  });
  expect(inset).toBeGreaterThanOrEqual(12);
  await support.getByRole("button", { name: "Take access back" }).click();
  // Release 2.2.19h: the failure is a 5-second error toast (this fixture mounts react-hot-toast's <Toaster>, role="status").
  await expect(page.locator('.rora-app-notice.is-error, .rora-confirmation-pill.is-error, .rora-app-notice-line.is-error, [role="status"]').filter({ hasText: "Access was not taken back. The grant could not be ended just now.", visible: true }).first()).toBeVisible();
  await expect(support.getByRole("alert")).toHaveCount(0);
  await shot(page, "16-support-access", true);
});

test("Default & Favourites: the moved Main fields, no Quick Switch on a phone", async ({ page }) => {
  await open(page);
  await section(page, "Default & Favourites");
  const card = page.locator('[data-verse-settings-section="shortcuts"]');
  await expect(card).toContainText("Default Verse");
  await expect(card).toContainText("Favourite Verses");
  await expect(card).not.toContainText("Quick Switch");
  await expect(card.locator(".main-settings-chip")).toContainText(["Gallery of Light"]);
  await shot(page, "17-default-and-favourites");
});

test("Main Settings: Blocked Users sits after Privacy; the Verse-only sections are gone", async ({ page }) => {
  await open(page, "route=/settings");
  const rail = page.locator(".main-settings-rail-btn");
  await expect(rail.first()).toBeVisible();
  const labels = (await rail.allTextContents()).map((text) => text.trim());
  expect(labels.slice(0, 4)).toEqual(["Account", "Appearance", "Privacy", "Blocked Users"]);
  expect(labels).not.toContain("Verses");
  expect(labels).not.toContain("Platform Intelligence");
  await shot(page, "18-main-settings-list");

  await rail.filter({ hasText: "Blocked Users" }).click();
  const card = page.locator('[data-settings-section="blockedUsers"]');
  await expect(card).toContainText("An Example Person With A Rather Long Display Name That Has To Wrap");
  await expect(card).not.toContainText("ID:");
  const input = card.getByPlaceholder("Exact username");
  await expect(input).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const rowFits = await card.locator(".main-settings-blocked-row").first().evaluate((node) => {
    const button = node.querySelector("button")!.getBoundingClientRect();
    return button.right <= node.getBoundingClientRect().right && node.scrollWidth <= node.clientWidth;
  });
  expect(rowFits).toBe(true);
  await input.fill("no_such_person");
  await expect(card.getByText("No one has that exact username.")).toBeVisible();
  await shot(page, "19-main-settings-blocked-users", true);

  await back(page);
  await rail.filter({ hasText: "Notifications" }).click();
  const notifications = page.locator('[data-settings-section="notifications"]');
  await expect(notifications).toContainText("Friend Requests");
  await expect(notifications).not.toContainText("New Members");
  await expect(notifications).not.toContainText("Join Requests");
});

test("Owner Notifications save through the Main settings endpoint, under the same section as before", async ({ page }) => {
  await open(page);
  await section(page, "Owner Notifications");
  await page.getByRole("switch", { name: "Join Requests" }).click();
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.locator(".main-settings-footer")).toHaveCount(0);
  const saved = await page.evaluate(() => (window as unknown as { fixtureMainPatches?: unknown[] }).fixtureMainPatches);
  expect(saved).toEqual([{ section: "notifications", updates: { verseJoinRequests: true } }]);
  await shot(page, "20-owner-notifications");
});

test("wider than a phone: every section on one page, each loaded on its own, and Quick Switch is offered", async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 900 });
  await open(page, "fail=joined");
  await expect(page.locator('[data-verse-settings-section="data"]').getByRole("switch", { name: "Allow Personalization" })).toBeVisible();
  await expect(page.locator('[data-verse-settings-section="shortcuts"]')).toContainText("Quick Switch Pinned Verses");
  await expect(page.locator('[data-verse-settings-section="joined-manager"]').getByRole("button", { name: "Retry" })).toBeVisible();
  await expect(page.locator('[data-verse-settings-section="verse-lifecycle"] #owned-verse-action-select')).toBeVisible();
  await shot(page, "21-desktop-one-section-failed");
});
