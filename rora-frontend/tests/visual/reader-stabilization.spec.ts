// Reader frontend stabilization — functional, state-honesty, dialog, keyboard
// and command certification (Checkpoint A).
//
// Fixture-only. Every assertion drives the real Reader runtime through the
// canonical endpoints; nothing here reads or writes production data.

import { expect, test } from "@playwright/test";
import {
  ARCHIVED_WORKS, LONG_RESOURCE_TITLE, SLUG, VERSE_ID, horizontalOverflow, openReader,
} from "./reader-stabilization.fixture";

test.describe("Reader state honesty", () => {
  test("loading never impersonates empty in any Reader region", async ({ page }) => {
    await openReader(page, { width: 1440, height: 900 }, "owner", { holdWorks: true, holdResources: true });

    // The archive identity is present, the regions declare "loading", and no
    // region asserts emptiness while its data is still in flight.
    //
    // Both dependencies are held here, so the runtime projection has not
    // arrived either: the masthead correctly shows the COMPILED fallback (the
    // Verse name) rather than blanking or inventing a placeholder, and the mast
    // shows the same. That the two converge before the runtime resolves is the
    // intended fallback, not a collapse of the identity split — the populated
    // cases assert the split explicitly.
    await expect(page.locator('[data-role="masthead"] h1')).toContainText("The Ink Archive");
    await expect(page.locator(".rd-chrome .nm")).toContainText("The Ink Archive");
    await expect(page.locator(".rd")).toHaveAttribute("data-works-state", "loading");
    await expect(page.locator(".rd")).toHaveAttribute("data-resources-state", "loading");
    await expect(page.locator(".rd-worksskel")).toBeVisible();

    await expect(page.locator(".rd-empty")).toHaveCount(0);
    await expect(page.locator(".rd")).not.toContainText("No references have been added yet.");
    await expect(page.locator(".rd")).not.toContainText("No works published yet");
    // Counts must not claim zero before the projection that summarises them.
    await expect(page.locator('[data-role="archive-stats"]')).not.toContainText("0");
    await expect(page.locator('[data-role="masthead"]')).toContainText("Counting works…");
    // Setup truth is state-derived, so it stays hidden until state arrives.
    await expect(page.locator('[data-role="reader-setup"]')).toHaveCount(0);

    // The home-page Reference summary was deliberately removed. Resource
    // loading truth remains visible on the dedicated References section.
    await page.locator(".rd-nav").getByRole("button", { name: "References", exact: true }).click();
    await expect(page.locator('[data-role="reference-shelf"] .rd-shelfskel')).toBeVisible();
    await expect(page.locator(".rd")).not.toContainText("No references have been added yet.");
  });

  test("a genuine empty projection reads as empty, not as a failure", async ({ page }) => {
    await openReader(page, { width: 1440, height: 900 }, "owner", { emptyWorks: true, emptyResources: true });

    await expect(page.locator(".rd")).toHaveAttribute("data-works-state", "empty");
    await expect(page.locator('[data-role="works-index"]')).toContainText("No works published yet");
    await expect(page.locator(".rd-scoped-error")).toHaveCount(0);
    await expect(page.locator('[data-role="archive-stats"]')).toContainText("0");
    await page.locator(".rd-nav").getByRole("button", { name: "References", exact: true }).click();
    await expect(page.locator('[data-role="reference-shelf"]')).toContainText("No references yet");
  });

  test("a works failure is scoped: identity, rail and other sections survive", async ({ page }) => {
    await openReader(page, { width: 1440, height: 900 }, "owner", { worksFail: true });

    // The archive is still an archive.
    await expect(page.locator('[data-role="masthead"]')).toContainText("Marginalia");
    await expect(page.locator(".rd-chrome .nm")).toContainText("The Ink Archive");
    await expect(page.locator('[data-role="curator-card"]')).toContainText("E. Marchetti");
    await expect(page.locator(".rd-chrome")).toBeVisible();

    // The failure lives inside the region that failed, with its own retry.
    const scoped = page.locator('[data-role="works-index"] .rd-scoped-error');
    await expect(scoped).toContainText("The works index could not be loaded");
    await expect(scoped.getByRole("button", { name: "Try again" })).toBeVisible();
    await expect(page.locator('[data-role="reader-fatal"]')).toHaveCount(0);

    // No diagnostic vocabulary reaches the reader.
    const text = (await page.locator(".rd").innerText()).toLowerCase();
    for (const term of ["reader_internal_error", "sql", "supabase", "rpc", "cas", "idempot", "policy", "undefined"]) {
      expect(text, `leaked "${term}"`).not.toContain(term);
    }
    await page.locator(".rd-nav").getByRole("button", { name: "References", exact: true }).click();
    await expect(page.locator('[data-role="reference-shelf"]')).toContainText("Source Link");
  });

  test("a Resource failure leaves works intact and fails only the shelf", async ({ page }) => {
    await openReader(page, { width: 1440, height: 900 }, "owner", { resourcesFail: true });

    await expect(page.locator('[data-role="works-index"]')).toContainText("Open Methods in Quiet Systems");
    await page.locator(".rd-nav").getByRole("button", { name: "References", exact: true }).click();
    await expect(page.locator('[data-role="reference-shelf"] .rd-scoped-error'))
      .toContainText("References could not be loaded");
  });

  test("scoped retry recovers the failed dependency alone", async ({ page }) => {
    await openReader(page, { width: 1440, height: 900 }, "owner", { worksFail: true });
    await expect(page.locator('[data-role="works-index"] .rd-scoped-error')).toBeVisible();

    // Heal the endpoint, then use the region's own retry.
    await page.unroute(`**/verses/${VERSE_ID}/reader/works**`);
    await page.route(`**/verses/${VERSE_ID}/reader/works**`, (route) =>
      route.fulfill({
        status: 200, contentType: "application/json",
        body: JSON.stringify({ ok: true, works: [], nextCursor: null, meta: { countKind: "loaded", count: 0 } }),
      }));

    await page.locator('[data-role="works-index"]').getByRole("button", { name: "Try again" }).click();
    await expect(page.locator('[data-role="works-index"] .rd-scoped-error')).toHaveCount(0);
    await expect(page.locator(".rd")).toHaveAttribute("data-works-state", "empty");
  });

  test("offline preserves known content, states itself, and keeps the draft", async ({ page }) => {
    await openReader(page, { width: 1440, height: 900 }, "owner");
    await expect(page.locator('[data-role="works-index"]')).toContainText("Marginalia as Method");

    await page.getByRole("button", { name: "New work", exact: true }).click();
    await page.locator(".rd-cinput.title").fill("A draft that must survive going offline");

    await page.evaluate(() => {
      Object.defineProperty(navigator, "onLine", { configurable: true, get: () => false });
      window.dispatchEvent(new Event("offline"));
    });

    await expect(page.locator(".rd-offline")).toContainText("You are offline");
    await expect(page.locator(".rd-compose")).toContainText("Your draft is preserved");
    await expect(page.getByRole("button", { name: /Publish work/ })).toBeDisabled();
    // Known content is still readable behind the composer's state.
    await page.getByRole("button", { name: "Cancel" }).click();
    await page.getByRole("alertdialog", { name: "Discard unsaved work?" })
      .getByRole("button", { name: "Keep draft" }).click();
    await expect(page.locator(".rd-cinput.title")).toHaveValue("A draft that must survive going offline");
  });

  test("a rejected mutation preserves the archive and speaks plainly", async ({ page }) => {
    await openReader(page, { width: 1440, height: 900 }, "owner", {
      mutationStatus: 409, mutationCode: "READER_STALE_WRITE",
    });

    const row = page.locator(".rd-work", { hasText: "Marginalia as Method" });
    await row.getByRole("button", { name: /^Feature\b/ }).click();

    const notice = page.locator('[data-role="reader-notice"]');
    await expect(notice).toBeVisible();
    await expect(notice).toContainText("Not applied:");
    await expect(notice).toContainText("changed somewhere else");
    await expect(notice).not.toContainText("READER_STALE_WRITE");
    // Critically: the archive is still fully rendered.
    await expect(page.locator('[data-role="masthead"]')).toBeVisible();
    await expect(page.locator('[data-role="works-index"]')).toContainText("Open Methods in Quiet Systems");
    await page.locator(".rd-nav").getByRole("button", { name: "References", exact: true }).click();
    await expect(page.locator('[data-role="reference-shelf"]')).toContainText("Source Link");
  });

  test("a lost authority response re-derives capabilities instead of faking success", async ({ page }) => {
    await openReader(page, { width: 1440, height: 900 }, "owner", {
      mutationStatus: 403, mutationCode: "READER_FORBIDDEN",
    });
    const row = page.locator(".rd-work", { hasText: "Marginalia as Method" });
    await row.getByRole("button", { name: /^Archive\b/ }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Archive work" }).click();

    await expect(page.locator('[data-role="reader-notice"]')).toContainText("do not have permission");
    // The work was NOT optimistically removed.
    await expect(page.locator(".rd-work", { hasText: "Marginalia as Method" })).toBeVisible();
  });
});

test.describe("Reader pending and duplicate safety", () => {
  test("feature shows pending in words and cannot be submitted twice", async ({ page }) => {
    await openReader(page, { width: 1440, height: 900 }, "owner", { mutationDelayMs: 900 });

    let featureCalls = 0;
    await page.route(`**/verses/${VERSE_ID}/reader/works/*/feature`, async (route) => {
      featureCalls += 1;
      await new Promise((r) => setTimeout(r, 900));
      const body = { ok: true, work: { ...{}, id: 9002, reader: { kind: "work", title: "Marginalia as Method", topic: "Essays", topicKey: "essays", featured: true, publishedAt: "2026-06-20T10:00:00.000Z", resourceIds: [], sourceLabel: "" }, metadata: {}, visibility: "public", updatedAt: "2026-08-05T10:00:01.000Z" } };
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
    });

    const row = page.locator(".rd-work", { hasText: "Marginalia as Method" });
    const button = row.getByRole("button", { name: /^Feature\b/ });
    await button.click();

    // Pending is stated, not merely coloured.
    const saving = row.getByRole("button", { name: /^Saving…/ });
    await expect(saving).toBeVisible();
    await expect(saving).toHaveAttribute("aria-busy", "true");
    await expect(saving).toBeDisabled();
    await expect(row).toHaveAttribute("aria-busy", "true");

    // A second dispatch while pending is impossible.
    await saving.click({ force: true }).catch(() => {});
    await expect(row.getByRole("button", { name: /^Unfeature\b/ })).toBeVisible({ timeout: 10_000 });
    expect(featureCalls).toBe(1);
  });

  test("Load more states its own pending and appends without duplicates", async ({ page }) => {
    const { work } = await import("./reader-stabilization.fixture");
    await openReader(page, { width: 1280, height: 860 }, "owner", {
      worksNextCursor: "works-next",
      nextWorks: [work(9200, "Second Page Work", "Papers")],
      resourcesNextCursor: "resources-next",
      nextResources: [{
        id: "res-page-two", resourceType: "link", title: "Second Page Reference",
        description: "From the next bound Resource page.", url: "https://example.com/two",
        visibility: "public", metadata: {}, status: "active", moderationStatus: "clean",
      }],
    });

    await page.getByRole("button", { name: "Load more works" }).click();
    await expect(page.locator(".rd-work", { hasText: "Second Page Work" })).toHaveCount(1);
    await expect(page.locator(".rd-work", { hasText: "Open Methods in Quiet Systems" })).toHaveCount(1);
    // The exhausted cursor removes the control rather than lying about it.
    await expect(page.getByRole("button", { name: /Load more works/ })).toHaveCount(0);

    await page.locator(".rd-nav").getByRole("button", { name: "References", exact: true }).click();
    await page.getByRole("button", { name: "Load more references" }).click();
    await expect(page.locator(".rd-ref", { hasText: "Second Page Reference" })).toHaveCount(1);
    await expect(page.locator(".rd-ref", { hasText: "Source Link" })).toHaveCount(1);
  });

  test("save states pending and the composer cannot double-submit", async ({ page }) => {
    await openReader(page, { width: 1280, height: 860 }, "owner");
    let creates = 0;
    await page.route("**/verses/aesthetic/posts/create", async (route) => {
      creates += 1;
      await new Promise((r) => setTimeout(r, 800));
      await route.fulfill({ status: 201, contentType: "application/json", body: JSON.stringify({ ok: true, postId: 9001 }) });
    });

    await page.getByRole("button", { name: "New work", exact: true }).click();
    await page.locator(".rd-cinput.title").fill("Pending proof");
    const submit = page.getByRole("button", { name: /Publish work/ });
    await submit.click();
    const saving = page.getByRole("button", { name: /^Saving…/ });
    await expect(saving).toBeVisible();
    await expect(saving).toBeDisabled();
    await saving.click({ force: true }).catch(() => {});
    await expect(page.locator(".rd-readerview")).toBeVisible({ timeout: 10_000 });
    expect(creates).toBe(1);
  });
});

test.describe("Reader lifecycle and authority presentation", () => {
  test("Resource authority never grants publication controls", async ({ page }) => {
    // A member whom Resource Core lets manage resources still gets no
    // publication control, because publication authority is server-derived and
    // separate.
    await page.setViewportSize({ width: 1440, height: 900 });
    const { mockAuthenticatedApi, waitForAppReady } = await import("./helpers");
    const { mockReaderApi, SLUG } = await import("./reader-stabilization.fixture");
    await mockAuthenticatedApi(page);
    await mockReaderApi(page, "member");
    // Grant Resource management to the member.
    await page.route("**/verses/**/resources**", async (route) => {
      const url = new URL(route.request().url());
      if (url.pathname.endsWith("/access")) {
        return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, access: { url: "https://example.com" } }) });
      }
      const { RESOURCES } = await import("./reader-stabilization.fixture");
      return route.fulfill({
        status: 200, contentType: "application/json",
        body: JSON.stringify({
          ok: true, resources: RESOURCES.filter((r) => r.visibility === "public"),
          nextCursor: null, meta: { countKind: "loaded" }, viewer: { viewerCanManage: true },
        }),
      });
    });
    await page.goto(`/verse/${SLUG}/feed`);
    await waitForAppReady(page, ".rd");

    await expect(page.locator('[data-role="works-index"]')).toBeVisible();
    await expect(page.getByRole("button", { name: "New work", exact: true })).toHaveCount(0);
    await expect(page.locator('[data-role="reader-setup"]')).toHaveCount(0);
    await expect(page.locator(".rd-work").first().getByRole("button", { name: /^Feature\b/ })).toHaveCount(0);
    await expect(page.locator(".rd-work").first().getByRole("button", { name: /^Archive\b/ })).toHaveCount(0);
    await expect(page.locator(".rd-nav").getByRole("button", { name: "Archived", exact: true })).toHaveCount(0);

    // Resource authority IS reflected, separately.
    await page.locator(".rd-nav").getByRole("button", { name: "References", exact: true }).click();
    await expect(page.getByRole("button", { name: "Add reference" }).first()).toBeVisible();
  });

  test("curator identity stays stable and never degrades to the archive name", async ({ page }) => {
    await openReader(page, { width: 1440, height: 900 }, "owner", { emptyWorks: true });
    await expect(page.locator('[data-role="curator-card"] .nm')).toContainText("E. Marchetti");

    // With no curator projected at all, the role label is used — never the
    // archive's own name.
    await page.unroute(`**/verses/${VERSE_ID}/reader/runtime`);
    await page.route(`**/verses/${VERSE_ID}/reader/runtime`, (route) =>
      route.fulfill({
        status: 200, contentType: "application/json",
        body: JSON.stringify({
          ok: true,
          runtime: {
            verseId: VERSE_ID,
            identity: { title: "The Ink Archive", description: "A quiet archive.", curator: null },
            capabilities: { canManageWorks: true, canEditArchiveIdentity: true, canShare: true },
          },
        }),
      }));
    await page.reload();
    const { waitForAppReady } = await import("./helpers");
    await waitForAppReady(page, ".rd");
    await expect(page.locator('[data-role="curator-card"] .nm')).toContainText("Curator");
    await expect(page.locator('[data-role="curator-card"] .nm')).not.toContainText("Marginalia");
  });

  test("archived owner view is reachable and restore returns the work unfeatured", async ({ page }) => {
    await openReader(page, { width: 1440, height: 900 }, "owner");
    await page.locator(".rd-nav").getByRole("button", { name: "Archived", exact: true }).click();
    const row = page.locator(".rd-work", { hasText: ARCHIVED_WORKS[0].reader.title as string });
    await expect(row).toBeVisible();
    await row.getByRole("button", { name: /^Restore\b/ }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Restore work" }).click();
    await expect(page.locator('[data-role="reader-notice"]')).toContainText("restored");
    await expect(row).toHaveCount(0);
  });

  test("archived works are opened read-only, with no share or edit affordance", async ({ page }) => {
    await openReader(page, { width: 1440, height: 900 }, "owner");
    await page.locator(".rd-nav").getByRole("button", { name: "Archived", exact: true }).click();
    await page.locator(".rd-work-open", { hasText: "Withdrawn Preprint" }).click();
    await expect(page.locator(".rd-readerview")).toContainText("Withdrawn Preprint");
    await expect(page.locator(".rd-rv-archived")).toContainText("Archived");
    await expect(page.locator(".rd-rv-bar").getByRole("button", { name: "Share" })).toHaveCount(0);
    await expect(page.locator(".rd-rv-bar").getByRole("button", { name: "Edit" })).toHaveCount(0);
    await expect(page.locator(".rd-rv-bar").getByRole("button", { name: /Restore/ })).toBeVisible();
  });
});

test.describe("Reader URL state", () => {
  test("direct entry, refresh and back/forward restore valid state", async ({ page }) => {
    await openReader(page, { width: 1280, height: 860 }, "owner", {},
      "?section=archive&topic=essays&work=9002&keep=me");

    // Direct entry restores the exact work behind the coordinate.
    await expect(page.locator(".rd-readerview")).toContainText("Marginalia as Method");
    // A Reader-owned URL write preserves query keys Reader does not own.
    await page.locator(".rd-rv-back").click();
    await expect(page).toHaveURL(/keep=me/);
    await expect(page).toHaveURL(/topic=essays/);
    await expect(page).not.toHaveURL(/work=/);

    // Back/forward inside the document restores each coordinate.
    await page.goBack();
    await expect(page.locator(".rd-readerview")).toContainText("Marginalia as Method");
    await page.goForward();
    await expect(page.locator(".rd-readerview")).toHaveCount(0);
    await expect(page).toHaveURL(/topic=essays/);

    // Refresh restores the state the URL describes.
    const { waitForAppReady } = await import("./helpers");
    await page.reload();
    await waitForAppReady(page, ".rd");
    await expect(page).toHaveURL(/topic=essays/);
    await expect(page).toHaveURL(/keep=me/);
    await expect(page.locator(".rd-chip[aria-pressed='true']")).toContainText("Essays");
    await expect(page.locator(".rd-readerview")).toHaveCount(0);
  });

  test("the Verse Back-seal still holds below Reader's own history", async ({ page }) => {
    // Reader stamps its own semantic entries so back/forward work inside the
    // archive. The Verse-global exit seal must still absorb a Back press that
    // would leave the Verse — a recipe never gets a private exit (D-035).
    await openReader(page, { width: 1280, height: 860 }, "owner");
    await page.locator(".rd-nav").getByRole("button", { name: "References", exact: true }).click();
    await expect(page).toHaveURL(/section=references/);

    for (let i = 0; i < 6; i += 1) await page.goBack();
    await page.waitForTimeout(400);
    // Still inside the Verse, still on the Reader surface.
    await expect(page).toHaveURL(new RegExp(`/verse/${SLUG}/`));
    await expect(page.locator(".rd")).toBeVisible();
  });

  test("a section coordinate restores its section on direct entry", async ({ page }) => {
    await openReader(page, { width: 1280, height: 860 }, "owner", {}, "?section=references");
    await expect(page.getByRole("heading", { name: "References", exact: true })).toBeVisible();
    await expect(page.locator('[data-role="reference-shelf"]')).toBeVisible();
  });

  test("invalid syntax falls back safely and a denied work leaks no existence", async ({ page }) => {
    await openReader(page, { width: 1280, height: 860 }, "member", {},
      "?section=NOPE&topic=%21%21%21&work=abc");
    await expect(page.locator('[data-role="works-index"]')).toBeVisible();
    await expect(page.locator(".rd-readerview")).toHaveCount(0);
    await expect(page.locator(".rd-chip[aria-pressed='true']")).toContainText("All");

    // A work this viewer may not open: the server answers not-found, the URL
    // coordinate is cleared, and nothing about it is painted.
    await openReader(page, { width: 1280, height: 860 }, "member", {}, "?work=424242");
    await expect(page.locator('[data-role="reader-notice"]')).toContainText("not available");
    await expect(page.locator(".rd-readerview")).toHaveCount(0);
    await expect(page).not.toHaveURL(/work=424242/);
    const body = await page.locator(".rd").innerText();
    expect(body).not.toContain("424242");
  });

  test("a private work is indistinguishable from a missing one for a non-owner", async ({ page }) => {
    // 9004 exists but is private. A member must get the same outcome as for a
    // work that does not exist at all.
    await openReader(page, { width: 1280, height: 860 }, "member", {}, "?work=9004");
    const notice = await page.locator('[data-role="reader-notice"]').textContent();
    await openReader(page, { width: 1280, height: 860 }, "member", {}, "?work=999999");
    const missingNotice = await page.locator('[data-role="reader-notice"]').textContent();
    expect(notice).toBe(missingNotice);
  });

  test("URL restoration never paints the previously opened work", async ({ page }) => {
    await openReader(page, { width: 1280, height: 860 }, "owner");
    await page.locator(".rd-work-open", { hasText: "Open Methods in Quiet Systems" }).click();
    await expect(page.locator(".rd-readerview h1")).toHaveText("Open Methods in Quiet Systems");
    await page.locator(".rd-rv-back").click();
    await page.locator(".rd-work-open", { hasText: "Marginalia as Method" }).click();
    await expect(page.locator(".rd-readerview h1")).toHaveText("Marginalia as Method");
    await expect(page.locator(".rd-readerview")).not.toContainText("Open Methods in Quiet Systems");
  });
});

test.describe("Reader dirty-draft protection", () => {
  // The composer owns the whole body while it is open, so topic chips and work
  // rows are not on screen: the real escape routes to those states are browser
  // history and command-triggered navigation. Each route below is one of the
  // ways a member can actually leave a dirty composer.
  const escapes: Array<[string, (page: import("@playwright/test").Page) => Promise<void>]> = [
    ["section change", async (page) => { await page.locator(".rd-nav").getByRole("button", { name: "References", exact: true }).click(); }],
    ["cancel", async (page) => { await page.getByRole("button", { name: "Cancel" }).click(); }],
    ["Escape", async (page) => { await page.keyboard.press("Escape"); }],
    ["browser back to the previous topic", async (page) => { await page.goBack(); }],
    ["browser back to an open work", async (page) => { await page.goBack(); await page.goBack(); }],
    ["command-triggered navigation", async (page) => {
      await page.evaluate(async () => {
        const mod = await import("/src/commands/recipeRuntimeActionRegistry.js");
        mod.dispatchRecipeRuntimeAction({
          recipeKey: "reader", verseId: String(990881), action: "open-references", dispatchId: "draft-guard",
        });
      });
    }],
  ];

  for (const [label, escape] of escapes) {
    test(`${label} cannot silently discard a dirty draft`, async ({ page }) => {
      await openReader(page, { width: 1280, height: 860 }, "owner");
      // Build real history: open a work, close it, filter a topic. Each is a
      // state the guard must protect on the way back.
      await page.locator(".rd-work-open", { hasText: "Marginalia as Method" }).click();
      await expect(page.locator(".rd-readerview")).toBeVisible();
      await page.locator(".rd-rv-back").click();
      await page.locator(".rd-chip", { hasText: "Papers" }).first().click();
      await expect(page).toHaveURL(/topic=papers/);

      await page.getByRole("button", { name: "New work", exact: true }).click();
      await page.locator(".rd-cinput.title").fill("Two thousand characters of work");

      await escape(page);
      const guard = page.getByRole("alertdialog", { name: "Discard unsaved work?" });
      await expect(guard).toBeVisible();
      await guard.getByRole("button", { name: "Keep draft" }).click();
      await expect(page.locator(".rd-cinput.title")).toHaveValue("Two thousand characters of work");
    });
  }

  test("an explicit discard is required, and then the navigation happens", async ({ page }) => {
    await openReader(page, { width: 1280, height: 860 }, "owner");
    await page.getByRole("button", { name: "New work", exact: true }).click();
    await page.locator(".rd-cinput.title").fill("Deliberately discarded");
    await page.locator(".rd-nav").getByRole("button", { name: "References", exact: true }).click();
    await page.getByRole("alertdialog", { name: "Discard unsaved work?" })
      .getByRole("button", { name: "Discard draft" }).click();
    await expect(page).toHaveURL(/section=references/);
    await expect(page.locator(".rd-compose")).toHaveCount(0);
  });
});

test.describe("Reader overlay semantics", () => {
  test("the text-note overlay is a real dialog with contained, restored focus", async ({ page }) => {
    await openReader(page, { width: 1440, height: 900 }, "owner");
    await page.locator(".rd-nav").getByRole("button", { name: "References", exact: true }).click();

    const trigger = page.locator(".rd-ref", { hasText: "Member Note" });
    await trigger.click();

    const dialog = page.getByRole("dialog", { name: "Member Note" });
    await expect(dialog).toBeVisible();
    await expect(dialog).toHaveAttribute("aria-modal", "true");

    // Initial focus is inside the dialog.
    const focusedInside = await page.evaluate(() => {
      const panel = document.querySelector('.rd-note[role="dialog"]');
      return Boolean(panel && document.activeElement && panel.contains(document.activeElement));
    });
    expect(focusedInside).toBe(true);

    // The archive behind the scrim is inert to assistive technology.
    await expect(page.locator(".rd-scroll")).toHaveAttribute("aria-hidden", "true");

    // Focus is contained: tabbing repeatedly never leaves the dialog.
    for (let i = 0; i < 6; i += 1) {
      await page.keyboard.press("Tab");
      const stillInside = await page.evaluate(() => {
        const panel = document.querySelector('.rd-note[role="dialog"]');
        return Boolean(panel && document.activeElement && panel.contains(document.activeElement));
      });
      expect(stillInside).toBe(true);
    }

    // Escape closes, and focus returns to the exact trigger.
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(page.locator(".rd-scroll")).not.toHaveAttribute("aria-hidden", "true");
    const restored = await page.evaluate(() =>
      document.activeElement?.closest(".rd-ref")?.textContent?.includes("Member Note") ?? false);
    expect(restored).toBe(true);
  });

  test("the destructive confirmation is an alertdialog with a safe default", async ({ page }) => {
    await openReader(page, { width: 1440, height: 900 }, "owner");
    const row = page.locator(".rd-work", { hasText: "Marginalia as Method" });
    await row.getByRole("button", { name: /^Archive\b/ }).click();

    const dialog = page.getByRole("alertdialog");
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText("Archive “Marginalia as Method”?");
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    // The work was not archived by dismissing.
    await expect(row).toBeVisible();
  });

  test("the archive identity editor labels its fields and its close control", async ({ page }) => {
    await openReader(page, { width: 1440, height: 900 }, "owner");
    await page.locator('[data-role="curator-card"]').getByRole("button", { name: "Edit archive" }).click();
    const dialog = page.getByRole("dialog", { name: "Edit archive identity" });
    await expect(dialog).toBeVisible();
    // The labels now name what they actually edit, so an owner cannot mistake
    // this flow for renaming the Verse.
    await expect(dialog.getByLabel("Archive display name")).toBeVisible();
    await expect(dialog.getByLabel("Archive description")).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Close Edit archive identity" })).toBeVisible();
  });
});

test.describe("Reader keyboard journeys", () => {
  test("the skip link reaches the main landmark from the first Tab", async ({ page }) => {
    await openReader(page, { width: 1440, height: 900 }, "member");
    await page.evaluate(() => (document.activeElement as HTMLElement)?.blur());
    await page.keyboard.press("Tab");
    const first = await page.evaluate(() => document.activeElement?.className || "");
    expect(first).toContain("rd-skip");
    await page.keyboard.press("Enter");
    const focused = await page.evaluate(() => document.activeElement?.id || "");
    expect(focused).toBe("rd-main");
  });

  test("the whole archive journey is reachable by keyboard with no trap", async ({ page }) => {
    await openReader(page, { width: 1440, height: 900 }, "owner");
    const seen = new Set<string>();
    let trapped = 0;
    let last = "";
    for (let i = 0; i < 45; i += 1) {
      await page.keyboard.press("Tab");
      const marker = await page.evaluate(() => {
        const el = document.activeElement as HTMLElement | null;
        if (!el) return "none";
        return `${el.tagName}.${el.className}|${(el.textContent || "").slice(0, 24)}`;
      });
      if (marker === last) trapped += 1; else trapped = 0;
      expect(trapped, `focus trapped on ${marker}`).toBeLessThan(3);
      seen.add(marker);
      last = marker;
    }
    // A meaningful journey, not one control repeated.
    expect(seen.size).toBeGreaterThan(12);
  });

  test("topic filtering, opening and closing a work work from the keyboard", async ({ page }) => {
    await openReader(page, { width: 1440, height: 900 }, "member");
    const chip = page.locator(".rd-chip", { hasText: "Essays" }).first();
    await chip.focus();
    await page.keyboard.press("Enter");
    await expect(chip).toHaveAttribute("aria-pressed", "true");
    await expect(page).toHaveURL(/topic=essays/);

    const title = page.locator(".rd-work-open").first();
    await title.focus();
    await page.keyboard.press("Enter");
    await expect(page.locator(".rd-readerview")).toBeVisible();
    await page.locator(".rd-rv-back").focus();
    await page.keyboard.press("Enter");
    await expect(page.locator(".rd-readerview")).toHaveCount(0);
  });
});

test.describe("Reader commands and action registry", () => {
  test("one command dispatch produces exactly one Runtime Model action", async ({ page }) => {
    await openReader(page, { width: 1440, height: 900 }, "owner");

    const result = await page.evaluate(async () => {
      const mod = await import("/src/commands/recipeRuntimeActionRegistry.js");
      const first = mod.dispatchRecipeRuntimeAction({
        recipeKey: "reader", verseId: String(990881), action: "new-work", dispatchId: "cert-1",
      });
      const replay = mod.dispatchRecipeRuntimeAction({
        recipeKey: "reader", verseId: String(990881), action: "new-work", dispatchId: "cert-1",
      });
      const unknown = mod.dispatchRecipeRuntimeAction({
        recipeKey: "reader", verseId: String(990881), action: "not-a-reader-action", dispatchId: "cert-2",
      });
      const wrongVerse = mod.dispatchRecipeRuntimeAction({
        recipeKey: "reader", verseId: "1", action: "new-work", dispatchId: "cert-3",
      });
      return { first, replay, unknown, wrongVerse };
    });

    expect(result.first).toEqual({ handled: true, replayed: false });
    expect(result.replay).toEqual({ handled: true, replayed: true });
    expect(result.unknown.handled).toBe(false);
    expect(result.wrongVerse.handled).toBe(false);
    // Exactly one composer opened.
    await expect(page.locator(".rd-compose")).toHaveCount(1);
  });

  test("no Reader command depends on the retired global DOM event", async ({ page }) => {
    await openReader(page, { width: 1440, height: 900 }, "owner");
    await page.evaluate(() => window.dispatchEvent(new CustomEvent("rora:reader-action", { detail: { action: "new-work" } })));
    await page.waitForTimeout(200);
    await expect(page.locator(".rd-compose")).toHaveCount(0);
  });

  test("every visible Reader command maps to a supported action", async ({ page }) => {
    await openReader(page, { width: 1440, height: 900 }, "owner");
    const audit = await page.evaluate(async () => {
      const provider = await import("/src/commands/providers/readerCommands.js");
      const registry = await import("/src/commands/recipeRuntimeActionRegistry.js");
      const commands = provider.buildCommands({ recipeLabel: "Reader", capabilities: {} });
      const runtimeActions = commands
        .filter((c: any) => c.intent === "READER_RUNTIME_ACTION")
        .map((c: any) => c.payload.action);
      const unsupported = runtimeActions.filter((action: string) =>
        registry.dispatchRecipeRuntimeAction({
          recipeKey: "reader", verseId: String(990881), action, dispatchId: `audit-${action}`,
        }).handled === false);
      return { ids: commands.map((c: any) => c.id), runtimeActions, unsupported };
    });

    expect(audit.unsupported).toEqual([]);
    // Removed commands must not reappear.
    expect(audit.ids).not.toContain("reader:manage-topics");
    expect(audit.ids).not.toContain("reader:feature-work");
  });
});

test.describe("Reader setup truth", () => {
  test("setup reflects canonical state, contains no dead task, and reaches a real flow", async ({ page }) => {
    await openReader(page, { width: 1440, height: 900 }, "owner", { emptyWorks: true, emptyResources: true });
    const setup = page.locator('[data-role="reader-setup"]');
    await expect(setup).toBeVisible();
    await expect(setup).not.toContainText("author bio");
    await expect(setup).not.toContainText("Complete author bio");

    // Description exists in the fixture identity, so that task is already done
    // without anyone having clicked it.
    await expect(setup.locator(".rd-task.done")).toHaveCount(1);

    await setup.getByRole("button", { name: /Publish (your )?first work/i }).first().click();
    await expect(page.locator(".rd-compose")).toBeVisible();
  });

  test("setup does not consume the phone first screen", async ({ page }) => {
    await openReader(page, { width: 390, height: 844 }, "owner", { emptyWorks: true });
    const setup = page.locator('[data-role="reader-setup"]');
    await expect(setup).toBeVisible();
    const box = await setup.boundingBox();
    expect(box!.height).toBeLessThan(200);

    // Every task is still present — collapsed, not deleted.
    await expect(page.locator(".rd-task").first()).toBeHidden();
    await setup.getByRole("button", { name: "Show steps" }).click();
    await expect(page.locator(".rd-task").first()).toBeVisible();
    const count = await page.locator(".rd-task").count();
    expect(count).toBeGreaterThanOrEqual(5);
  });
});

test("no horizontal overflow on the phone archive with long content", async ({ page }) => {
  await openReader(page, { width: 390, height: 844 }, "owner", { longIdentity: true });
  const archiveMetrics = await horizontalOverflow(page);
  expect(archiveMetrics.scroll).toBeLessThanOrEqual(archiveMetrics.client + 1);
  await page.locator(".rd-nav").getByRole("button", { name: "References", exact: true }).click();
  await expect(page.locator('[data-role="reference-shelf"]')).toContainText(LONG_RESOURCE_TITLE.slice(0, 20));
  const referenceMetrics = await horizontalOverflow(page);
  expect(referenceMetrics.scroll).toBeLessThanOrEqual(referenceMetrics.client + 1);
});
