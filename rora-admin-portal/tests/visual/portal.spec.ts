import { expect, test } from "@playwright/test";
import { mkdirSync } from "node:fs";
import {
  ACTIONS,
  TEST_PORTAL_TOKEN,
  buildSession,
  defaultDetail,
  defaultQueueItem,
  defaultReport,
  gotoPortal,
  installPortalMock,
} from "./helpers";

const EVIDENCE_DIR = "./test-results/recipe-era/self-verse-rebuild/phase-10/screenshots";
const PHASE11_EVIDENCE_DIR = "./test-results/recipe-era/self-verse-rebuild/phase-11/screenshots";

function evidencePath(name) {
  mkdirSync(EVIDENCE_DIR, { recursive: true });
  return `${EVIDENCE_DIR}/${name}`;
}

function phase11EvidencePath(name) {
  mkdirSync(PHASE11_EVIDENCE_DIR, { recursive: true });
  return `${PHASE11_EVIDENCE_DIR}/${name}`;
}

async function fillGate(page) {
  await page.getByLabel("Username").fill("mod_operator");
  await page.getByLabel("Password", { exact: true }).fill("Password123!Password");
  await page.getByLabel("TOTP Code").fill("123456");
}

// The sidebar shows one workspace at a time: pick its tab before looking for a link in it.
async function openWorkspace(page, label) {
  await page.getByRole("tab", { name: label }).click();
  await expect(page.getByRole("tab", { name: label })).toHaveAttribute("aria-selected", "true");
}

async function expectNoDocumentHorizontalOverflow(page) {
  const overflow = await page.evaluate(() => ({
    documentScrollWidth: document.documentElement.scrollWidth,
    bodyScrollWidth: document.body.scrollWidth,
    viewportWidth: window.innerWidth,
  }));
  expect(overflow.documentScrollWidth).toBeLessThanOrEqual(overflow.viewportWidth + 1);
  expect(overflow.bodyScrollWidth).toBeLessThanOrEqual(overflow.viewportWidth + 1);
}

test("gate locks after five failed login attempts", async ({ page }) => {
  await installPortalMock(page, { loginSucceeds: false });
  await gotoPortal(page, "/");

  for (let attempt = 0; attempt < 5; attempt += 1) {
    await fillGate(page);
    await page.getByRole("button", { name: "Enter" }).click();
  }

  await expect(page.getByText("Account temporarily locked.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Enter" })).toBeDisabled();
});

test("unauthenticated deep link redirects to the gate screen", async ({ page }) => {
  await installPortalMock(page, { session: null });
  await gotoPortal(page, "/dashboard");

  await expect(page.getByRole("heading", { name: "Privileged Access" })).toBeVisible();
  await expect(page.getByLabel("Username")).toBeVisible();
});

test("mod navigation is limited to operator tooling", async ({ page }) => {
  await installPortalMock(page, {
    session: buildSession("mod", ACTIONS.mod),
  });
  await gotoPortal(page, "/dashboard");

  await expect(page.getByRole("link", { name: "Dashboard" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Review Queue" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Reports" })).toBeVisible();
  await openWorkspace(page, "Platform");
  await expect(page.getByRole("link", { name: "Audit Log" })).toBeVisible();
  await openWorkspace(page, "Administration");
  await expect(page.getByRole("link", { name: "Staff Accounts" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Platform Policy" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Emergency Controls" })).toHaveCount(0);
});

test("admin navigation includes policy and account management but not emergency controls", async ({ page }) => {
  await installPortalMock(page, {
    session: buildSession("admin", ACTIONS.admin),
  });
  await gotoPortal(page, "/dashboard");

  await openWorkspace(page, "Platform");
  await expect(page.getByRole("link", { name: "Support Services" })).toBeVisible();
  await openWorkspace(page, "Administration");
  await expect(page.getByRole("link", { name: "Staff Accounts" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Platform Policy" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Emergency Controls" })).toHaveCount(0);
  await page.screenshot({
    path: evidencePath("phase10b-admin-dashboard-reference.png"),
    fullPage: true,
    animations: "disabled",
  });
  await page.screenshot({
    path: phase11EvidencePath("phase11b-admin-dashboard-reference.png"),
    fullPage: true,
    animations: "disabled",
  });
});

test("admin support services page lists detail and patches policy", async ({ page }) => {
  const services = [
    {
      id: "content_delivery",
      label: "Content delivery",
      description: "Rora's content delivery path serves verse media to clients.",
      category: "platform_floor",
      implementationStatus: "active",
      serviceState: "enabled",
      mode: "auto",
      ownerInteraction: "locked",
      adminInteraction: "platform_control",
      roraAuthority: "required",
      permissionScopes: ["optimize_delivery", "monitor_health"],
      backingFile: "backend-logic/roraArch/mainController.js",
      currentLimitations: ["No tiered cache."],
      failureModes: ["Media may load slowly if delivery is degraded."],
      policy: { platformEnabled: true, note: null, updatedAt: null, updatedBy: null },
      verseCounts: {
        available: true,
        totalVerses: 12,
        totalSelfVerse: 8,
        totalPredefined: 4,
        attachedTotal: 12,
        attachedSelfVerse: 8,
        attachedPredefined: 4,
      },
    },
    {
      id: "recommendation_engine",
      label: "Recommendation engine",
      description: "Rora recommendation surfaces for eligible verses.",
      category: "growth",
      implementationStatus: "partial",
      serviceState: "disabled",
      mode: "requested",
      ownerInteraction: "request",
      adminInteraction: "observe",
      roraAuthority: "approve_required",
      permissionScopes: ["recommend"],
      backingFile: "backend-logic/roraArch/services/recommendationService.js",
      currentLimitations: ["Owner request only."],
      failureModes: ["Detached when request is absent."],
      policy: { platformEnabled: true, note: null, updatedAt: null, updatedBy: null },
      verseCounts: {
        available: true,
        totalVerses: 12,
        totalSelfVerse: 8,
        totalPredefined: 4,
        attachedTotal: 0,
        attachedSelfVerse: 0,
        attachedPredefined: 0,
      },
    },
  ];

  await installPortalMock(page, {
    session: buildSession("admin", ACTIONS.admin),
    customHandlers: [
      ({ path, request }) => {
        if (path === "/support-services" && request.method() === "GET") {
          return {
            body: {
              ok: true,
              counts: { total: 2, platformEnabled: 2, platformDisabled: 0 },
              services,
              countsSummary: { available: true, totalVerses: 12, totalSelfVerse: 8, totalPredefined: 4 },
              policyStore: { available: true, source: "durable_store", reason: null, cacheWarmed: true, cacheSize: 1 },
            },
          };
        }
        if (path === "/support-services/content_delivery" && request.method() === "GET") {
          return {
            body: {
              ok: true,
              service: services[0],
              policy: services[0].policy,
              policyStore: { available: true, source: "durable_store", reason: null, cacheWarmed: true, cacheSize: 1 },
              verseCounts: services[0].verseCounts,
            },
          };
        }
        if (path === "/support-services/content_delivery/policy" && request.method() === "PATCH") {
          services[0].policy = { platformEnabled: true, note: "route test", updatedAt: "2026-05-04T00:00:00.000Z", updatedBy: "admin" };
          return {
            body: {
              ok: true,
              service: services[0],
              policy: services[0].policy,
              policyStore: { available: true, source: "durable_store", reason: null, cacheWarmed: true, cacheSize: 1 },
            },
          };
        }
        return undefined;
      },
    ],
  });

  await gotoPortal(page, "/support-services");

  await expect(page.getByRole("heading", { name: "Support Services" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Content delivery" })).toBeVisible();
  await expect(page.getByText("Support policy overlays are persisted in the production database.")).toBeVisible();
  await expect(page.getByText("Durable store").first()).toBeVisible();
  await page.screenshot({
    path: phase11EvidencePath("phase11b-admin-support-services-list.png"),
    fullPage: true,
    animations: "disabled",
  });
  await expect(page.getByText("Updated by")).toBeVisible();
  await page.screenshot({
    path: phase11EvidencePath("phase11b-admin-support-service-detail.png"),
    fullPage: true,
    animations: "disabled",
  });
  await page.getByLabel("Admin note").fill("route test");
  await page.getByRole("button", { name: "Save policy" }).click();
  await expect(page.getByText("Policy updated for Content delivery.")).toBeVisible();
  await expect(page.locator(".support-detail-wide").filter({ hasText: "Policy note" }).getByText("route test")).toBeVisible();
  await page.screenshot({
    path: evidencePath("phase10b-admin-support-services.png"),
    fullPage: true,
    animations: "disabled",
  });
  await page.screenshot({
    path: phase11EvidencePath("phase11b-admin-support-policy-patch-success.png"),
    fullPage: true,
    animations: "disabled",
  });
});

test("admin sidebar shows Takedown requests and Held text under Today (#2797)", async ({ page }) => {
  await installPortalMock(page, {
    session: buildSession("admin", ACTIONS.admin),
  });
  await gotoPortal(page, "/dashboard");

  await expect(page.getByRole("tab", { name: "Today" })).toHaveAttribute("aria-selected", "true");
  const nav = page.locator("#portal-nav");
  const labels = await nav.getByRole("link").allTextContents();
  const at = (name) => labels.findIndex((label) => label.includes(name));
  for (const name of ["Takedown requests", "Held text"]) {
    await expect(nav.getByRole("link", { name })).toBeVisible();
    expect(at(name)).toBeGreaterThan(at("Reports"));
  }
  expect(at("Reports")).toBeGreaterThan(at("Review Queue"));
});

test("root navigation includes emergency controls", async ({ page }) => {
  await installPortalMock(page, {
    session: buildSession("root", ACTIONS.root),
  });
  await gotoPortal(page, "/dashboard");

  await openWorkspace(page, "Administration");
  await expect(page.getByRole("link", { name: "Emergency Controls" })).toBeVisible();
});

test("desktop layout keeps the permanent sidebar and hides the drawer toggle", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 820 });
  await installPortalMock(page, {
    session: buildSession("root", ACTIONS.root),
  });
  await gotoPortal(page, "/dashboard");

  await expect(page.getByRole("button", { name: "Open navigation drawer" })).toBeHidden();
  const sidebarBox = await page.locator(".portal-sidebar").boundingBox();
  const mainBox = await page.locator(".portal-main").boundingBox();
  expect(sidebarBox?.x).toBeLessThan(4);
  expect(sidebarBox?.width).toBeGreaterThan(200);
  expect(mainBox?.x).toBeGreaterThan(200);
});

test.describe("iPad layout", () => {
  test.use({
    viewport: { width: 820, height: 1180 },
    hasTouch: true,
    isMobile: false,
  });

  test("uses an icon drawer without desktop sidebar interference", async ({ page }) => {
    await installPortalMock(page, {
      session: buildSession("root", ACTIONS.root),
    });
    await gotoPortal(page, "/dashboard");

    const drawerToggle = page.getByRole("button", { name: "Open navigation drawer" });
    await expect(drawerToggle).toBeVisible();
    await expect(drawerToggle.locator("svg")).toHaveCount(1);

    let sidebarBox = await page.locator(".portal-sidebar").boundingBox();
    let mainBox = await page.locator(".portal-main").boundingBox();
    expect(sidebarBox?.x).toBeLessThan(-250);
    expect(mainBox?.x).toBeLessThan(4);

    await drawerToggle.click();
    await expect(page.getByRole("button", { name: "Close navigation drawer" })).toBeVisible();
    await expect(page.locator(".portal-shell")).toHaveClass(/is-drawer-open/);
    await expect.poll(async () => {
      const box = await page.locator(".portal-sidebar").boundingBox();
      return Math.round(box?.x ?? -999);
    }).toBeGreaterThanOrEqual(0);
    sidebarBox = await page.locator(".portal-sidebar").boundingBox();
    expect(sidebarBox?.x).toBeGreaterThanOrEqual(0);
    expect(sidebarBox?.x).toBeLessThan(4);
    expect(sidebarBox?.width).toBeLessThanOrEqual(300);

    await openWorkspace(page, "Administration");
    await page.getByRole("link", { name: "Emergency Controls" }).click();
    await expect(page.locator(".portal-shell")).not.toHaveClass(/is-drawer-open/);
    await expect(page.getByRole("heading", { name: "Emergency Controls" })).toBeVisible();

    const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    const viewportWidth = await page.evaluate(() => window.innerWidth);
    expect(scrollWidth).toBeLessThanOrEqual(viewportWidth + 1);
  });
});

test("queue quarantine and remove confirmations require a reason code", async ({ page }) => {
  await installPortalMock(page, {
    session: buildSession("admin", ACTIONS.admin),
    queuePending: [structuredClone(defaultQueueItem)],
  });
  await gotoPortal(page, "/queue");

  await page.getByRole("button", { name: "Quarantine" }).click();
  await expect(page.getByText("This will quarantine this content platform-wide.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Confirm" })).toBeDisabled();

  await page.getByLabel("Spam").check();
  await expect(page.getByRole("button", { name: "Confirm" })).toBeEnabled();
  await page.getByRole("button", { name: "Cancel" }).click();

  await page.getByRole("button", { name: "Remove" }).click();
  await expect(page.getByText("This will remove this content platform-wide.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Confirm" })).toBeDisabled();

  await page.getByLabel("Spam").check();
  await expect(page.getByRole("button", { name: "Confirm" })).toBeEnabled();
});

test("flagged posts require detail review before clear", async ({ page }) => {
  let batchWrites = 0;
  await installPortalMock(page, {
    session: buildSession("mod", ACTIONS.mod),
    queuePending: [],
    queueFlagged: [structuredClone({ ...defaultQueueItem, decision_state: "flagged" })],
    customHandlers: [({ path, request }) => {
      if (path === "/actions/batch" && request.method() === "POST") batchWrites++;
    }],
  });
  await gotoPortal(page, "/queue");
  await page.getByRole("button", { name: "Flagged", exact: true }).click();

  await expect(page.getByRole("button", { name: "Bulk clear flagged" })).toBeVisible();
  await page.getByRole("button", { name: "Bulk clear flagged" }).click();

  await expect(page.getByText("Select rows in the list to act on them together.")).toBeVisible();
  await page.getByLabel("Select post post-1").check();
  const batchBar = page.getByRole("complementary", { name: "Batch actions" });
  await expect(batchBar.getByRole("button", { name: "Clear" })).toBeVisible();

  await batchBar.getByRole("button", { name: "Clear" }).click();
  await expect(batchBar.getByText(/This will clear 1 subject platform-wide/)).toBeVisible();
  await page.getByRole("button", { name: "Confirm on 1" }).click();

  await expect(page.getByText("Open each post's detail and review its current content before clearing it.")).toBeVisible();
  expect(batchWrites).toBe(0);
  await batchBar.getByRole("button", { name: "Exit select", exact: true }).click();
  await page.getByRole("button", { name: "Review", exact: true }).click();
  await page.getByRole("button", { name: "Review the full subject", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/p/${TEST_PORTAL_TOKEN}/queue/item/post/post-1`));
});

test("reports row opens content detail with linked report context", async ({ page }) => {
  await installPortalMock(page, {
    session: buildSession("mod", ACTIONS.mod),
    reports: [structuredClone(defaultReport)],
    detailByKey: {
      "post:post-1": structuredClone(defaultDetail),
    },
  });
  await gotoPortal(page, "/reports");

  await page.getByText("post-1").click();
  await expect(page).toHaveURL(new RegExp(`/p/${TEST_PORTAL_TOKEN}/queue/item/post/post-1`));
  await expect(page.getByText("Linked report context")).toBeVisible();
  await expect(page.getByText(defaultReport.details)).toBeVisible();
});

test("review queue image preview stays contained without page-level x overflow", async ({ page }) => {
  await page.setViewportSize({ width: 820, height: 1180 });
  const wideImage = `data:image/svg+xml,${encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="2400" height="900"><rect width="2400" height="900" fill="black"/><rect x="48" y="48" width="2304" height="804" fill="white" opacity="0.12"/></svg>',
  )}`;
  const longToken = "image-preview-overflow-check-".repeat(32);
  const detail = structuredClone(defaultDetail);
  detail.rawContent.text_payload = `Media review ${longToken}`;
  detail.rawContent.media_payload = [{ type: "image/svg+xml", url: wideImage }];
  detail.rawContent.metadata_snapshot = {
    ...detail.rawContent.metadata_snapshot,
    source_url: `https://media.example.test/${longToken}`,
  };

  await installPortalMock(page, {
    session: buildSession("mod", ACTIONS.mod),
    detailByKey: {
      "post:post-1": detail,
    },
  });
  await gotoPortal(page, "/queue/item/post/post-1");

  await expect(page.getByRole("heading", { name: "Raw content" })).toBeVisible();
  await expectNoDocumentHorizontalOverflow(page);

  await page.locator(".media-grid__button").first().click();
  await expect(page.getByRole("dialog", { name: "Image preview" })).toBeVisible();
  await expect(page.locator(".media-lightbox__image")).toBeVisible();
  await expectNoDocumentHorizontalOverflow(page);

  const lightbox = await page.locator(".media-lightbox").evaluate((element) => ({
    scrollWidth: element.scrollWidth,
    clientWidth: element.clientWidth,
  }));
  expect(lightbox.scrollWidth).toBeLessThanOrEqual(lightbox.clientWidth + 1);
});

test("admin panel headers keep readable eyebrow and subtitle spacing", async ({ page }) => {
  await installPortalMock(page, {
    session: buildSession("root", ACTIONS.root),
  });
  await gotoPortal(page, "/dashboard");
  await expect(page.locator(".panel-header").first()).toBeVisible();

  const gaps = await page.locator(".panel-header").evaluateAll((headers) =>
    headers
      .map((header) => {
        const eyebrow = header.querySelector(".eyebrow");
        const title = header.querySelector("h1, h2");
        if (!eyebrow || !title) return null;
        const eyebrowBox = eyebrow.getBoundingClientRect();
        const titleBox = title.getBoundingClientRect();
        return Math.round(titleBox.top - eyebrowBox.bottom);
      })
      .filter((gap): gap is number => gap !== null),
  );

  expect(gaps.length).toBeGreaterThan(0);
  for (const gap of gaps) {
    expect(gap).toBeGreaterThanOrEqual(4);
  }

  await gotoPortal(page, "/system");
  const subtitleGap = await page.locator(".emergency-panel__header h2 + p").first().evaluate((paragraph) => {
    const title = paragraph.previousElementSibling;
    if (!title) return -1;
    const titleBox = title.getBoundingClientRect();
    const paragraphBox = paragraph.getBoundingClientRect();
    return Math.round(paragraphBox.top - titleBox.bottom);
  });
  expect(subtitleGap).toBeGreaterThanOrEqual(4);
});

test("system controls use password-only confirmation while emergency keeps TOTP", async ({ page }) => {
  let signupRequestBody: Record<string, any> | null = null;

  await installPortalMock(page, {
    session: buildSession("root", ACTIONS.root),
    customHandlers: [
      ({ path, request }) => {
        if (path === "/system-settings/signup-mode" && request.method() === "GET") {
          return { body: { mode: "waitlist_only", override: "waitlist_only", envFallback: null } };
        }
        if (path === "/system-settings/waitlist-url" && request.method() === "GET") {
          return { body: { url: "https://join.rorasocial.com", override: "https://join.rorasocial.com", envFallback: null } };
        }
        if (path === "/system-settings/backer-claim-mode" && request.method() === "GET") {
          return { body: { mode: "codes_only", override: "codes_only", envFallback: null, allowedModes: ["codes_only", "hybrid", "shared_key"] } };
        }
        if (path === "/system-settings/email-sender-mode" && request.method() === "GET") {
          return {
            body: {
              mode: "log",
              override: "log",
              envFallback: null,
              allowedModes: ["log", "resend"],
              mailHealth: { hasResendKey: true, hasFromAddress: true, fromAddress: "hello@rorasocial.com" },
            },
          };
        }
        if (path === "/system-settings/signup-mode" && request.method() === "POST") {
          const body = JSON.parse(request.postData() || "{}");
          signupRequestBody = body;
          return { body: { mode: body.mode, override: body.mode, runId: 1 } };
        }
      },
    ],
  });

  await gotoPortal(page, "/system");
  await page.getByRole("button", { name: "Set mode: Public" }).click();

  await expect(page.getByText("Re-enter your password to confirm this platform-wide change.")).toBeVisible();
  await expect(page.getByLabel("TOTP Code")).toHaveCount(0);

  await page.getByLabel("Reason").fill("capacity update");
  await page.getByLabel("Type SET SIGNUP MODE").fill("SET SIGNUP MODE");
  await page.getByLabel("Password", { exact: true }).fill("Password123!Password");
  await page.getByRole("button", { name: "Confirm change" }).click();

  await expect(page.getByText("Signup mode set to Public.")).toBeVisible();
  expect(signupRequestBody).toMatchObject({
    mode: "public",
    password: "Password123!Password",
    reason: "capacity update",
    typedAck: "SET SIGNUP MODE",
  });
  expect(signupRequestBody?.stepUpToken).toBeUndefined();
  expect(signupRequestBody?.totpCode).toBeUndefined();

  await gotoPortal(page, "/emergency");
  await page.getByRole("button", { name: "Revoke all sessions" }).click();
  await expect(page.getByLabel("TOTP Code")).toBeVisible();
});

test("policy activation surfaces step_up_required and succeeds on retry", async ({ page }) => {
  await installPortalMock(page, {
    session: buildSession("root", ACTIONS.root),
    customHandlers: [
      ({ path, state }) => {
        if (path === "/policy/2/activate") {
          state.activateAttempts = Number(state.activateAttempts || 0) + 1;
          if (state.activateAttempts === 1) {
            return {
              status: 403,
              body: { error: "Step-up required", code: "step_up_required" },
            };
          }
        }
      },
    ],
  });
  await gotoPortal(page, "/policy");

  await page.getByRole("button", { name: "Activate" }).click();
  await page.getByLabel("Reason").fill("visual policy activation");
  await page.getByLabel("Type ACTIVATE POLICY").fill("ACTIVATE POLICY");
  await page.getByLabel("Password", { exact: true }).fill("Password123!Password");
  await page.getByLabel("TOTP Code").fill("123456");
  await page.getByRole("button", { name: "Verify and activate" }).click();

  await expect(page.getByText("Step-up required")).toBeVisible();

  await page.getByLabel("Reason").fill("visual policy activation");
  await page.getByLabel("Type ACTIVATE POLICY").fill("ACTIVATE POLICY");
  await page.getByLabel("Password", { exact: true }).fill("Password123!Password");
  await page.getByLabel("TOTP Code").fill("123456");
  await page.getByRole("button", { name: "Verify and activate" }).click();

  await expect(page.getByText("Policy version 1.1.0 activated.")).toBeVisible();
});

test("emergency overlay locks after three failed step-up attempts", async ({ page }) => {
  await installPortalMock(page, {
    session: buildSession("root", ACTIONS.root),
    stepUpResponses: [
      { status: 401, body: { error: "Step-up verification failed" } },
      { status: 401, body: { error: "Step-up verification failed" } },
      { status: 401, body: { error: "Step-up verification failed" } },
    ],
  });
  await gotoPortal(page, "/emergency");

  await page.getByRole("button", { name: "Revoke all sessions" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();

  for (let attempt = 0; attempt < 3; attempt += 1) {
    await page.getByLabel("Reason *").fill("visual session revocation");
    await page.getByLabel("Typed acknowledgement").fill("REVOKE SESSIONS");
    await page.getByLabel("Password", { exact: true }).fill("Password123!Password");
    await page.getByLabel("TOTP Code").fill("123456");
    await page.getByLabel("I understand this will revoke all privileged sessions except my own.").check();
    await page.getByRole("button", { name: "Confirm and execute" }).click();
  }

  await expect(page.getByText("Too many failed attempts. This action is locked for this session.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Confirm and execute" })).toBeDisabled();
});

test("503 responses show a maintenance banner without dropping the session", async ({ page }) => {
  await installPortalMock(page, {
    session: buildSession("mod", ACTIONS.mod),
    customHandlers: [
      ({ path }) => {
        if (path === "/queue/pending") {
          return {
            status: 503,
            body: { message: "Platform writes are temporarily disabled." },
          };
        }
      },
    ],
  });
  await gotoPortal(page, "/queue");

  await expect(page.getByText("Platform maintenance state active.")).toBeVisible();
  await expect(page.getByText("Platform writes are temporarily disabled.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Logout" })).toBeVisible();
});
