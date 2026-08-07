import { expect, test, type Page, type Route } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

import { mockAuthenticatedApi, waitForAppReady } from "./helpers";
import { mockChannelHubApi, VERSE_FIXTURE } from "./channelHubPhase7Mock";
import { CHANNEL_HUB_DESIGN_STUDIO_BINDING } from "../../src/main/utils/channelHubDesignAuthority.js";
import { createEmptyPresentationOverrides } from "../../src/designStudio/core/logic/presentationOverridesSchema.mjs";
import { makeChannelHubContractSnapshot } from "../../src/designStudio/core/recipes/channelHub/channelHubShapeContract.mjs";

const LIVE_VERSE_ID = 151;
const ROUTE_SLUG = "chatc";

function descriptor(overrides: Record<string, unknown> = {}) {
  return {
    status: "available",
    owner: "design_studio",
    intent: { type: "OPEN_DESIGN_STUDIO", verseId: LIVE_VERSE_ID },
    binding: { ...CHANNEL_HUB_DESIGN_STUDIO_BINDING },
    ...overrides,
  };
}

function json(route: Route, body: unknown) {
  return route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify(body),
  });
}

async function prepareBoundHub(
  page: Page,
  {
    viewport = { width: 1440, height: 900 },
    studioDescriptor = descriptor(),
    targetRequests = [],
  }: {
    viewport?: { width: number; height: number };
    studioDescriptor?: ReturnType<typeof descriptor>;
    targetRequests?: string[];
  } = {},
) {
  await page.setViewportSize(viewport);
  await mockAuthenticatedApi(page);
  await mockChannelHubApi(page, { role: "owner" });

  // This is the production failure shape: the compiled route payload retains
  // its slug, while the shell's canonical authority coordinate is numeric.
  await page.route("**/verses/resolve/**", (route) => json(route, { verseId: LIVE_VERSE_ID }));
  await page.route("**/verses/enter/**", (route) => json(route, {
    verse: {
      ...VERSE_FIXTURE,
      id: ROUTE_SLUG,
      slug: ROUTE_SLUG,
      owner_user_id: 9001,
    },
    manifest: VERSE_FIXTURE.manifest,
    subAcc: {
      id: 9001,
      user_id: 9001,
      versetype: "self_verse",
      username: "visual_user",
      membership: { role: "owner" },
      profiledata: { username: "visual_user", name: "Visual User" },
    },
  }));
  await page.route(`**/verses/${LIVE_VERSE_ID}/rooms`, (route) => json(route, { rooms: VERSE_FIXTURE.rooms }));
  await page.route(`**/verses/${LIVE_VERSE_ID}/members`, (route) => json(route, {
    members: [
      { id: 9001, subaccount_id: 9001, role: "owner", display_name: "Visual User", avatar_url: "" },
      { id: 9002, subaccount_id: 9002, role: "member", display_name: "Guest User", avatar_url: "" },
    ],
    owner_user_id: 9001,
  }));
  await page.route(`**/verses/${LIVE_VERSE_ID}/channels/*/read`, (route) => json(route, { ok: true, read: {} }));
  await page.route(`**/verses/${LIVE_VERSE_ID}/recipeState`, (route) => json(route, {
    recipe_state: {
      reads: [],
      latest_message_at: [],
      setup_tasks: [],
      pins: [],
      dismissed_suggestions: [],
      access_requests: [],
      presentationKey: "channel_hub_switchboard_v2",
      design_studio: studioDescriptor,
    },
  }));

  const contract = makeChannelHubContractSnapshot();
  const bootstrapRequests: string[] = [];
  await page.route(`**/verses/${LIVE_VERSE_ID}/design-studio/bootstrap`, (route) => {
    bootstrapRequests.push(route.request().url());
    return json(route, {
      version: "design_studio_bootstrap_v1",
      status: "available",
      verseId: LIVE_VERSE_ID,
      recipeInstanceId: "fixture-instance-151",
      configRevision: 2,
      binding: { ...CHANNEL_HUB_DESIGN_STUDIO_BINDING },
      contract,
      overrideDocument: createEmptyPresentationOverrides(contract),
      command: descriptor(),
      registryCompatibility: {
        controlRegistryVersion: "1",
        previewRegistryVersion: "1",
      },
      targetAuthority: {
        version: "presentation_target_authority_v1",
        pageLimit: 50,
      },
      resourceAuthority: {
        controlKey: "resource.image.v1",
        descriptor: "stable_resource_id_only",
        listPath: `/verses/${LIVE_VERSE_ID}/resources`,
      },
    });
  });
  await page.route(`**/verses/${LIVE_VERSE_ID}/design-studio/targets**`, (route) => {
    targetRequests.push(route.request().url());
    return json(route, {
      version: "presentation_target_page_v1",
      items: [],
      nextCursor: null,
    });
  });

  await page.goto(`/verse/${ROUTE_SLUG}/messages`);
  await waitForAppReady(page, '[data-region-policy="four_region_chat"]');
  return bootstrapRequests;
}

async function expectNoHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(() => ({
    document: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    studio: (() => {
      const root = document.querySelector("[data-studio-root]") as HTMLElement | null;
      return root ? root.scrollWidth - root.clientWidth : 0;
    })(),
  }));
  expect(overflow.document).toBeLessThanOrEqual(2);
  expect(overflow.studio).toBeLessThanOrEqual(2);
}

async function launchStudioFromCommandPanel(page: Page) {
  const input = page.locator('[data-role="command-panel-input"]').first();
  await expect(input).toBeVisible();
  await input.fill("Design Studio");
  await expect(page.locator('[data-command-id="design:studio"]')).toHaveCount(1);
  await expect(page.locator('[data-command-id="design:customize"]')).toHaveCount(0);
  await expect(page.locator('[data-command-id="design:reset"]')).toHaveCount(0);
  await page.locator('[data-command-id="design:studio"]').click();
  await expect(page.locator("[data-studio-root]")).toBeVisible();
}

test.describe("Channel Hub exact Design Studio authority", () => {
  test("desktop owner has one authority and slug route Bootstraps numeric Verse 151 exactly once", async ({ page }) => {
    const targetRequests: string[] = [];
    const bootstrapRequests = await prepareBoundHub(page, { targetRequests });

    await expect(page.locator('[data-role="design-button"]')).toHaveCount(0);
    const launcher = page.locator('[data-role="verse-command-launcher"]');
    await expect(launcher).toBeVisible();
    await launcher.click();
    await launchStudioFromCommandPanel(page);

    await expect.poll(() => bootstrapRequests.length).toBe(1);
    expect(new URL(bootstrapRequests[0]).pathname).toBe(`/verses/${LIVE_VERSE_ID}/design-studio/bootstrap`);
    await expect(page.getByRole("heading", { name: "Design Studio", exact: true })).toBeVisible();
    await expect(page.getByText("The server did not authorize this Design Studio session.")).toHaveCount(0);
    // The plate that PRODUCTION renders — real overlay host, real `verse.css`,
    // real shell literal. The fixture harness restates those host rules, so this
    // is the assertion that catches the two drifting apart.
    const plate = await page.locator(".v-overlay-panel--design-studio").boundingBox();
    expect(plate).not.toBeNull();
    // 1440 × 900 → min(min(0.92·1440, 1380), 1440−48) × min(min(0.88·900, 920), 900−48)
    expect(Math.abs(plate!.width - 1324.8), `plate width ${plate!.width}`).toBeLessThanOrEqual(1);
    expect(Math.abs(plate!.height - 792), `plate height ${plate!.height}`).toBeLessThanOrEqual(1);
    await expect(page.locator("[data-studio-root]")).toHaveAttribute("data-mode", "wide");

    await page.locator('button[data-section="verse_shell"]').click();
    // The frozen contract declares Verse scope for every coordinate and no
    // narrower target, so the inspector states one target rather than offering
    // a one-option selector that pretends to be a choice.
    await expect(page.locator(".dsx-targetsel")).toHaveCount(0);
    const targetRow = page.locator(".dsx-target");
    await expect(targetRow).toContainText("Entire Verse");
    await expect(targetRow.locator(".dsx-meta")).toContainText("1 OF 1");
    expect(targetRequests).toEqual([]);

    for (let index = 0; index < 18; index += 1) {
      await page.keyboard.press("Tab");
      const inside = await page.evaluate(() => {
        const root = document.querySelector("[data-studio-root]");
        return !!root && root.contains(document.activeElement);
      });
      expect(inside, `focus escaped the Studio after ${index + 1} tabs`).toBe(true);
    }
    await expectNoHorizontalOverflow(page);

    const axe = await new AxeBuilder({ page }).analyze();
    const serious = axe.violations.filter((violation) =>
      violation.impact === "serious" || violation.impact === "critical");
    expect(serious, JSON.stringify(serious, null, 2)).toEqual([]);

    await page.getByRole("button", { name: "Close Design Studio" }).click();
    await expect(page.locator("[data-studio-root]")).toHaveCount(0);
    await expect(launcher).toBeFocused();
  });

  test("phone drawer retires legacy Design and launches the same Studio authority", async ({ page }) => {
    const bootstrapRequests = await prepareBoundHub(page, {
      viewport: { width: 390, height: 844 },
    });

    // The accepted Switchboard presentation owns no duplicate drawer trigger,
    // but a drawer may already be materialized from phone history when the
    // binding arrives. Rehydrate that real shared overlay and prove its stale
    // legacy utility is retired while Command remains the launch path.
    await page.evaluate(() => {
      const drawerState = {
        overlayOverride: {
          type: "verseDrawer",
          shell: { variant: "modal" },
          props: {},
        },
      };
      window.history.pushState(
        { ...(window.history.state || {}), usr: drawerState },
        "",
        window.location.href,
      );
      window.dispatchEvent(new PopStateEvent("popstate", { state: window.history.state }));
    });
    const drawer = page.locator('[data-role="verse-drawer"]').first();
    await expect(drawer).toBeVisible();
    await expect(drawer.locator('[data-role="drawer-design"]')).toHaveCount(0);
    await drawer.locator('[data-role="drawer-command"]').click();
    await launchStudioFromCommandPanel(page);

    // The composition follows the PLATE, and a phone plate is a flow plate.
    await expect(page.locator('[data-studio-root][data-mode="flow"]')).toBeVisible();
    await expect.poll(() => bootstrapRequests.length).toBe(1);
    expect(new URL(bootstrapRequests[0]).pathname).toBe(`/verses/${LIVE_VERSE_ID}/design-studio/bootstrap`);
    await expectNoHorizontalOverflow(page);
  });

  test("wrong binding hash fails closed and never requests Bootstrap", async ({ page }) => {
    const invalid = descriptor({
      binding: {
        ...CHANNEL_HUB_DESIGN_STUDIO_BINDING,
        contractHash: `sha256:${"0".repeat(64)}`,
      },
    });
    const bootstrapRequests = await prepareBoundHub(page, { studioDescriptor: invalid });

    await page.keyboard.press("Control+K");
    const input = page.locator('[data-role="command-panel-input"]').first();
    await input.fill("design");
    await expect(page.locator('[data-command-id="design:studio"]')).toHaveCount(0);
    await expect(page.locator('[data-command-id="design:customize"]')).toHaveCount(1);
    await expect(page.locator('[data-command-id="design:reset"]')).toHaveCount(1);
    expect(bootstrapRequests).toEqual([]);
  });

  test("an already-materialized stale legacy sheet is rejected after exact eligibility", async ({ page }) => {
    const bootstrapRequests = await prepareBoundHub(page);

    await page.evaluate(() => {
      const staleState = {
        overlayOverride: {
          type: "actionSheet",
          shell: { variant: "modal" },
          props: { sheet: "designCustomize", payload: { stale: true } },
        },
      };
      window.history.pushState(
        { ...(window.history.state || {}), usr: staleState },
        "",
        window.location.href,
      );
      window.dispatchEvent(new PopStateEvent("popstate", { state: window.history.state }));
    });

    await expect(page.locator('[data-role="action-sheet"][data-sheet="designCustomize"]')).toHaveCount(0);
    await expect(page.locator('[data-role="design-button"]')).toHaveCount(0);
    expect(bootstrapRequests).toEqual([]);
  });

  test("accepted Apply reloads the same deep Verse route exactly once", async ({ page }) => {
    await prepareBoundHub(page);
    let applyRequests = 0;
    await page.route(`**/verses/${LIVE_VERSE_ID}/design-studio/dry-run`, (route) => json(route, {
      status: "ready",
      dryRun: true,
      blocking: false,
      operationCount: 1,
      affectedSurfaces: ["context_pane"],
      affectedTargets: ["verse"],
      diagnostics: [],
    }));
    await page.route(`**/verses/${LIVE_VERSE_ID}/design-studio/apply`, (route) => {
      applyRequests += 1;
      return json(route, {
        status: "accepted",
        replayed: false,
        configRevision: 3,
        overrideDocument: createEmptyPresentationOverrides(makeChannelHubContractSnapshot()),
      });
    });

    const routeBefore = page.url();
    await page.locator('[data-role="verse-command-launcher"]').click();
    await launchStudioFromCommandPanel(page);
    await page.locator('button[data-section="context_pane"]').click();
    await page.locator('.dsx-prop[data-property="islandBackground"] .stc-hex input')
      .fill("#1E1E24");
    await page.locator(".dsx-bar .dsx-btn.primary").click();

    let documentReloads = 0;
    page.on("request", (request) => {
      if (
        request.isNavigationRequest()
        && request.resourceType() === "document"
        && request.frame() === page.mainFrame()
      ) documentReloads += 1;
    });
    await Promise.all([
      page.waitForEvent("framenavigated", (frame) => frame === page.mainFrame()),
      page.getByRole("button", { name: "Confirm and apply" }).click(),
    ]);
    await waitForAppReady(page, '[data-region-policy="four_region_chat"]');

    expect(page.url()).toBe(routeBefore);
    expect(applyRequests).toBe(1);
    // React Router can emit several main-frame navigation lifecycle events
    // while the reloaded shell reconstructs its history state. One top-level
    // document request is the browser-level proof that `location.reload()` was
    // invoked once.
    expect(documentReloads).toBe(1);
    await expect(page.locator("[data-studio-root]")).toHaveCount(0);
  });
});
