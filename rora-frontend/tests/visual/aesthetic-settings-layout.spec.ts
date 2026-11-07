import { expect, test } from "@playwright/test";
import { mockAuthenticatedApi, stabilizeForScreenshot } from "./helpers";

const SETTINGS_ROOT = "[data-testid='verse-settings']";

test("Aesthetic Verse settings rows remain separated from labels and controls", async ({ page }, testInfo) => {
  const diagnostics: string[] = [];
  page.on("pageerror", (error) => diagnostics.push(`pageerror:${error.message}`));
  page.on("console", (message) => {
    if (message.type() === "error" || message.type() === "warning") {
      diagnostics.push(`${message.type()}:${message.text()}`);
    }
  });
  await page.setViewportSize({ width: 1905, height: 863 });
  await mockAuthenticatedApi(page);
  await page.route("**/verses/enter/501**", async (route) => {
    const settingsPayload = {
      id: 501,
      layout: { type: "grid", gap: "12px", padding: "16px", leftWidth: "320px" },
      regions: { left: true, center: true },
      features: [
        {
          type: "navbar",
          region: "left",
          props: {
            ui: {
              mode: "vertical",
              title: "User Settings",
              subtitle: "Configure your verse experience",
              activeFrom: "settings.section",
              verticalItems: [
                { id: "controls", kind: "header", label: "Controls" },
                { id: "general", label: "General", intent: "OPEN_VERSE_SETTINGS_SECTION", payload: { section: "general" } },
                { id: "profile", label: "Profile", intent: "OPEN_VERSE_SETTINGS_SECTION", payload: { section: "profile" } },
              ],
            },
          },
        },
        { type: "settings", region: "center", props: {} },
      ],
    };
    const feedPayload = {
      id: 502,
      layout: { type: "grid", gap: "12px", padding: "16px", leftWidth: "320px" },
      regions: { topbar: true, left: true, center: true },
      features: [
        {
          type: "navbar",
          region: "topbar",
          props: {
            ui: {
              mode: "horizontal",
              title: "Aesthetics Verse",
              titlePlacement: "left",
              userSearch: { enabled: true },
            },
          },
        },
        {
          type: "aestheticDiscovery",
          region: "left",
          props: { ui: { variant: "rail", columns: 1, discoveryLimit: 16 } },
        },
      ],
    };

    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        verse: {
          id: 501,
          key: "aesthetics",
          routes: { feed: feedPayload, settings: settingsPayload },
        },
        subAcc: {
          id: 9001,
          user_id: 1001,
          versetype: "aesthetics",
          username: "visual_user",
        },
      }),
    });
  });
  await page.route("**/verses/aesthetic/discovery**", async (route) => {
    const representativeImage = "data:image/svg+xml;charset=UTF-8,%3Csvg%20xmlns='http://www.w3.org/2000/svg'%20viewBox='0%200%20120%20120'%3E%3Crect%20width='120'%20height='120'%20fill='%23331b28'/%3E%3Ccircle%20cx='60'%20cy='60'%20r='38'%20fill='%23e6bfd5'/%3E%3C/svg%3E";
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        discovery: [
          { id: "dark_academia", label: "Dark Academia", image_url: representativeImage },
          { id: "gilded_grunge", label: "Gilded Grunge", representativeImageUrl: representativeImage },
        ],
      }),
    });
  });
  // Match the API endpoint, never Vite's /src/verses/settings modules.
  await page.route((url) => url.pathname.endsWith("/verses/settings"), async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        ok: true,
        settings: {
          ui: { theme: "dark", accent: "pink", reduceMotion: false, compactMode: false },
          privacy: { accountPrivate: false },
          profile: { username: "visual_user", displayName: "Visual User", bio: "Aesthetic studies." },
        },
        declaration: {
          version: 1,
          verseType: "aesthetics",
          sections: [
            {
              id: "general",
              label: "General",
              groups: [
                {
                  title: "Appearance",
                  description: "Choose the base theme and accent color used throughout Aesthetic Verse.",
                  fields: [
                    { path: "ui.theme", kind: "select", label: "Theme", desc: "Base color mode for the verse.", defaultValue: "dark", options: [{ value: "dark", label: "Dark" }, { value: "light", label: "Light" }] },
                    { path: "ui.accent", kind: "select", label: "Accent color", desc: "Highlight color across the verse.", defaultValue: "pink", options: [{ value: "pink", label: "Pink" }] },
                  ],
                },
                {
                  title: "Motion & layout",
                  description: "Tune animation and spacing together without changing the Verse's visual theme.",
                  fields: [
                    { path: "ui.reduceMotion", kind: "toggle", label: "Reduce motion", desc: "Cuts down animations and transitions.", defaultValue: false },
                    { path: "ui.compactMode", kind: "toggle", label: "Compact mode", desc: "Denser spacing across the Verse UI.", defaultValue: false },
                  ],
                },
                {
                  title: "Account visibility",
                  description: "Control who can see the identity and activity attached to this Verse profile.",
                  fields: [
                    { path: "privacy.accountPrivate", kind: "toggle", label: "Private account", desc: "Only mutuals can see your posts.", defaultValue: false },
                  ],
                },
              ],
            },
            {
              id: "profile",
              label: "Profile",
              groups: [
                {
                  title: "Your identity in this Verse",
                  description: "Edit the profile people see when you post and interact inside this Verse.",
                  fields: [
                    { path: "profile", kind: "profile", label: "Verse profile", desc: "The profile people see inside this Verse.", defaultValue: null },
                  ],
                },
              ],
            },
          ],
        },
      }),
    });
  });
  await page.goto("/verse/aesthetics/settings");
  await page.waitForLoadState("domcontentloaded");
  try {
    await expect(page.locator(SETTINGS_ROOT)).toBeVisible({ timeout: 12_000 });
  } catch (error) {
    const html = await page.locator("body").innerHTML();
    throw new Error(`${String(error)}\nDiagnostics: ${diagnostics.join(" | ")}\nBody: ${html.slice(0, 4000)}`);
  }
  await stabilizeForScreenshot(page);

  const settingsIdentity = page.locator(".v-navbar-vertical.is-settings-navigation .v-nav-vertHeader");
  await expect(settingsIdentity).toBeVisible();
  const settingsIdentityGeometry = await settingsIdentity.evaluate((header) => {
    const headerRect = header.getBoundingClientRect();
    const title = header.querySelector(".v-nav-vertTitle");
    const subtitle = header.querySelector(".v-nav-vertSubtitle");
    const titleRect = title?.getBoundingClientRect();
    const subtitleRect = subtitle?.getBoundingClientRect();
    const centerDelta = (rect?: DOMRect) => rect
      ? Math.abs((rect.left + (rect.width / 2)) - (headerRect.left + (headerRect.width / 2)))
      : Number.POSITIVE_INFINITY;
    return {
      subtitleCenterDelta: centerDelta(subtitleRect),
      subtitleTextAlign: subtitle ? window.getComputedStyle(subtitle).textAlign : "",
      titleCenterDelta: centerDelta(titleRect),
      titleTextAlign: title ? window.getComputedStyle(title).textAlign : "",
    };
  });
  expect(settingsIdentityGeometry.titleTextAlign).toBe("center");
  expect(settingsIdentityGeometry.subtitleTextAlign).toBe("center");
  expect(settingsIdentityGeometry.titleCenterDelta).toBeLessThanOrEqual(1);
  expect(settingsIdentityGeometry.subtitleCenterDelta).toBeLessThanOrEqual(1);

  const fields = page.locator(`${SETTINGS_ROOT} .vs-field`);
  await expect(fields).toHaveCount(5);

  const metrics = await page.locator(SETTINGS_ROOT).evaluate((root) => {
    const rectOf = (node: Element) => {
      const rect = node.getBoundingClientRect();
      return {
        bottom: rect.bottom,
        height: rect.height,
        left: rect.left,
        right: rect.right,
        top: rect.top,
        width: rect.width,
      };
    };
    const overlaps = (a: ReturnType<typeof rectOf>, b: ReturnType<typeof rectOf>) => (
      a.left < b.right - 0.5
      && a.right > b.left + 0.5
      && a.top < b.bottom - 0.5
      && a.bottom > b.top + 0.5
    );

    const rows = Array.from(root.querySelectorAll(".vs-field")).map((field, index) => {
      const rect = rectOf(field);
      const contents = Array.from(field.querySelectorAll(
        ".vs-field-label, .vs-field-desc, .vs-select, .vs-input, input[type='checkbox']",
      )).map((node) => ({ className: node.className, rect: rectOf(node) }));
      const style = window.getComputedStyle(field);

      return {
        contents,
        display: style.display,
        height: rect.height,
        index,
        rect,
      };
    });

    const rowOverlaps: Array<[number, number]> = [];
    rows.forEach((row, index) => {
      rows.slice(index + 1).forEach((other) => {
        if (overlaps(row.rect, other.rect)) rowOverlaps.push([row.index, other.index]);
      });
    });

    const escapedContents = rows.flatMap((row) => row.contents
      .filter(({ rect }) => (
        rect.top < row.rect.top - 0.5
        || rect.bottom > row.rect.bottom + 0.5
        || rect.left < row.rect.left - 0.5
        || rect.right > row.rect.right + 0.5
      ))
      .map(({ className }) => ({ className, row: row.index })));

    const groups = Array.from(root.querySelectorAll(".vs-group")).map(rectOf);
    const groupOverlaps: Array<[number, number]> = [];
    groups.forEach((group, index) => {
      groups.slice(index + 1).forEach((other, offset) => {
        if (overlaps(group, other)) groupOverlaps.push([index, index + offset + 1]);
      });
    });

    return {
      escapedContents,
      groupOverlaps,
      rowDisplays: rows.map((row) => row.display),
      rowHeights: rows.map((row) => row.height),
      rowOverlaps,
    };
  });

  expect(metrics.rowDisplays).toEqual(Array(5).fill("flex"));
  expect(Math.min(...metrics.rowHeights)).toBeGreaterThanOrEqual(72);
  expect(metrics.rowOverlaps).toEqual([]);
  expect(metrics.groupOverlaps).toEqual([]);
  expect(metrics.escapedContents).toEqual([]);
  await expect(page.locator(`${SETTINGS_ROOT} .vs-group-description`)).toHaveCount(3);

  await testInfo.attach("aesthetic-settings-general-separated-1905x863", {
    body: await page.screenshot(),
    contentType: "image/png",
  });

  await page.getByRole("button", { name: "Profile", exact: true }).click();
  await expect(page.locator(`${SETTINGS_ROOT} .vs-profEdit`)).toBeVisible();
  await expect(page.locator(`${SETTINGS_ROOT} .vs-profEdit-form`)).toBeVisible();
  await expect(page.locator(`${SETTINGS_ROOT} .vs-profEdit-previewWrap`)).toBeVisible();
  await expect(page.locator(`${SETTINGS_ROOT} .vs-group-description`)).toHaveCount(1);

  const profileGeometry = await page.locator(`${SETTINGS_ROOT} .vs-profEdit`).evaluate((editor) => {
    const editorRect = editor.getBoundingClientRect();
    const gridRect = editor.querySelector(".vs-profEdit-grid")?.getBoundingClientRect();
    const formRect = editor.querySelector(".vs-profEdit-form")?.getBoundingClientRect();
    const previewRect = editor.querySelector(".vs-profEdit-previewWrap")?.getBoundingClientRect();
    return {
      documentClientHeight: document.documentElement.clientHeight,
      documentScrollHeight: document.documentElement.scrollHeight,
      documentScrollY: window.scrollY,
      editorHeight: editorRect.height,
      gridHeight: gridRect?.height || 0,
      formHeight: formRect?.height || 0,
      previewHeight: previewRect?.height || 0,
      columnsOverlap: Boolean(formRect && previewRect && (
        formRect.left < previewRect.right
        && formRect.right > previewRect.left
        && formRect.top < previewRect.bottom
        && formRect.bottom > previewRect.top
      )),
    };
  });

  expect(profileGeometry.editorHeight).toBeGreaterThan(300);
  expect(profileGeometry.gridHeight).toBeGreaterThan(450);
  expect(profileGeometry.formHeight).toBeGreaterThan(450);
  expect(profileGeometry.previewHeight).toBeGreaterThan(300);
  expect(profileGeometry.columnsOverlap).toBe(false);
  expect(profileGeometry.documentScrollY).toBe(0);
  expect(profileGeometry.documentScrollHeight).toBeLessThanOrEqual(profileGeometry.documentClientHeight);

  await testInfo.attach("aesthetic-settings-profile-editor-1905x863", {
    body: await page.screenshot(),
    contentType: "image/png",
  });

  await page.goto("/verse/aesthetics/feed");
  const unifiedSearch = page.getByPlaceholder("search @users or aesthetics");
  await expect(unifiedSearch).toBeVisible({ timeout: 12_000 });
  const searchGeometry = await unifiedSearch.evaluate((node) => {
    const style = window.getComputedStyle(node);
    const placeholderStyle = window.getComputedStyle(node, "::placeholder");
    return {
      borderRadius: Number.parseFloat(style.borderTopLeftRadius),
      placeholderTextAlign: placeholderStyle.textAlign,
      width: node.getBoundingClientRect().width,
    };
  });
  expect(searchGeometry.width).toBeGreaterThanOrEqual(700);
  expect(searchGeometry.borderRadius).toBeGreaterThanOrEqual(20);
  expect(searchGeometry.placeholderTextAlign).toBe("center");

  const discoveryImage = page.locator(".aest-disc__card", { hasText: "Dark Academia" }).locator(".aest-disc__thumb img");
  await expect(discoveryImage).toBeVisible();
  expect(await discoveryImage.evaluate((node: HTMLImageElement) => node.naturalWidth)).toBeGreaterThan(0);
  const representativeImage = page.locator(".aest-disc__card", { hasText: "Gilded Grunge" }).locator(".aest-disc__thumb img");
  await expect(representativeImage).toBeVisible();
  expect(await representativeImage.evaluate((node: HTMLImageElement) => node.naturalWidth)).toBeGreaterThan(0);

  await page.setViewportSize({ width: 820, height: 1180 });
  await page.goto("/verse/aesthetics/settings");
  await expect(page.locator(`${SETTINGS_ROOT}.is-aesthetic-tablet-settings`)).toBeVisible({ timeout: 12_000 });
  await expect(page.locator(".vs-drawer-triggerOverlay")).toBeVisible();

  const tabletGeometry = await page.locator(SETTINGS_ROOT).evaluate((root) => {
    const rootRect = root.getBoundingClientRect();
    const groups = Array.from(root.querySelectorAll(".vs-group"));
    const fields = Array.from(root.querySelectorAll(".vs-field"));
    const rectsOverlap = (left: DOMRect, right: DOMRect) => (
      left.left < right.right - 0.5
      && left.right > right.left + 0.5
      && left.top < right.bottom - 0.5
      && left.bottom > right.top + 0.5
    );
    return {
      documentOverflowsX: document.documentElement.scrollWidth > document.documentElement.clientWidth,
      escapedFields: fields.filter((field) => {
        const rect = field.getBoundingClientRect();
        return rect.left < rootRect.left - 0.5 || rect.right > rootRect.right + 0.5;
      }).length,
      groupOverlaps: groups.flatMap((group, index) => groups.slice(index + 1)
        .filter((other) => rectsOverlap(group.getBoundingClientRect(), other.getBoundingClientRect()))).length,
      rootEscapesViewport: rootRect.left < -0.5 || rootRect.right > window.innerWidth + 0.5,
      rootStartsNearTop: rootRect.top <= 20,
    };
  });
  expect(tabletGeometry).toEqual({
    documentOverflowsX: false,
    escapedFields: 0,
    groupOverlaps: 0,
    rootEscapesViewport: false,
    rootStartsNearTop: true,
  });

  await page.locator(".vs-drawer-triggerOverlay").click();
  const tabletDrawer = page.locator(".vs-drawer-shell.is-open");
  await expect(tabletDrawer).toBeVisible();
  await expect(tabletDrawer.locator(".vs-nav-item")).toHaveCount(2);
  await expect.poll(async () => tabletDrawer.evaluate((drawer) => {
    const drawerRect = drawer.getBoundingClientRect();
    const settingsRect = drawer.closest("[data-testid='verse-settings']")?.getBoundingClientRect();
    return Math.abs(drawerRect.left - (settingsRect?.left || 0));
  })).toBeLessThanOrEqual(1);
  await testInfo.attach("aesthetic-settings-tablet-820x1180", {
    body: await page.screenshot(),
    contentType: "image/png",
  });

  await tabletDrawer.getByRole("button", { name: "Profile", exact: true }).click();
  const tabletProfile = page.locator(`${SETTINGS_ROOT} .vs-profEdit`);
  await expect(tabletProfile).toBeVisible();
  const tabletProfileGeometry = await tabletProfile.evaluate((editor) => {
    const editorRect = editor.getBoundingClientRect();
    const formRect = editor.querySelector(".vs-profEdit-form")?.getBoundingClientRect();
    const previewRect = editor.querySelector(".vs-profEdit-previewWrap")?.getBoundingClientRect();
    return {
      columnsOverlap: Boolean(formRect && previewRect && (
        formRect.left < previewRect.right
        && formRect.right > previewRect.left
        && formRect.top < previewRect.bottom
        && formRect.bottom > previewRect.top
      )),
      editorEscapesHorizontally: editorRect.left < -0.5 || editorRect.right > window.innerWidth + 0.5,
      previewBelowForm: Boolean(formRect && previewRect && previewRect.top >= formRect.bottom - 0.5),
    };
  });
  expect(tabletProfileGeometry).toEqual({
    columnsOverlap: false,
    editorEscapesHorizontally: false,
    previewBelowForm: true,
  });
  await testInfo.attach("aesthetic-settings-profile-tablet-820x1180", {
    body: await page.screenshot(),
    contentType: "image/png",
  });

  await page.goto("/verse/aesthetics/feed");
  const tabletSearch = page.getByPlaceholder("search @users or aesthetics");
  await expect(tabletSearch).toBeVisible({ timeout: 12_000 });
  const tabletSearchGeometry = await tabletSearch.evaluate((node) => {
    const rect = node.getBoundingClientRect();
    const placeholderStyle = window.getComputedStyle(node, "::placeholder");
    return {
      insideViewport: rect.left >= 0 && rect.right <= window.innerWidth,
      placeholderTextAlign: placeholderStyle.textAlign,
      width: rect.width,
    };
  });
  expect(tabletSearchGeometry.insideViewport).toBe(true);
  expect(tabletSearchGeometry.placeholderTextAlign).toBe("center");
  expect(tabletSearchGeometry.width).toBeGreaterThanOrEqual(280);
  await tabletSearch.focus();
  const tabletSearchDrop = page.locator(".v-nav-searchDrop");
  await expect(tabletSearchDrop).toBeVisible();
  expect(await tabletSearchDrop.evaluate((node) => {
    const rect = node.getBoundingClientRect();
    return rect.left >= 0 && rect.right <= window.innerWidth;
  })).toBe(true);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/verse/aesthetics/settings");
  const phoneSettings = page.locator("[data-role='phone-settings']");
  await expect(phoneSettings).toBeVisible({ timeout: 12_000 });
  await expect(phoneSettings.locator("[data-role='settings-identity']")).toBeVisible();
  await expect(phoneSettings.locator(".av-phone-settings-row")).toHaveCount(3);

  const phoneGeometry = await phoneSettings.evaluate((root) => {
    const rootRect = root.getBoundingClientRect();
    const rows = Array.from(root.querySelectorAll(".av-phone-settings-row"));
    const rowRects = rows.map((row) => row.getBoundingClientRect());
    return {
      documentOverflowsX: document.documentElement.scrollWidth > document.documentElement.clientWidth,
      escapedRows: rowRects.filter((rect) => (
        rect.left < rootRect.left - 0.5 || rect.right > rootRect.right + 0.5
      )).length,
      overlappingRows: rowRects.filter((rect, index) => (
        rowRects.slice(index + 1).some((other) => rect.bottom > other.top + 0.5 && rect.top < other.bottom - 0.5)
      )).length,
      rootEscapesViewport: rootRect.left < -0.5 || rootRect.right > window.innerWidth + 0.5,
    };
  });
  expect(phoneGeometry).toEqual({
    documentOverflowsX: false,
    escapedRows: 0,
    overlappingRows: 0,
    rootEscapesViewport: false,
  });
  await testInfo.attach("aesthetic-settings-phone-390x844", {
    body: await page.screenshot(),
    contentType: "image/png",
  });
});
