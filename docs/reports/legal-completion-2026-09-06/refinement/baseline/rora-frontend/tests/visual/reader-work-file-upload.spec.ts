import { expect, test } from "@playwright/test";

import { openReader, VERSE_ID, work } from "./reader-stabilization.fixture";

const RESOURCE_ID = "f47ac10b-58cc-4372-a567-0e02b2c3d479";

test.describe("Reader work-file publishing", () => {
  test("a text file fills an empty Body without requiring a paste", async ({ page }) => {
    await openReader(page, { width: 1280, height: 860 }, "owner");
    await page.getByRole("button", { name: "New work", exact: true }).click();

    const prose = "The first paragraph arrived from a text file.\n\nThe second paragraph remains part of the Reader work.";
    await page.getByLabel(/Work file/).setInputFiles({
      name: "field-notes.txt",
      mimeType: "text/plain",
      buffer: Buffer.from(prose, "utf8"),
    });

    await expect(page.locator(".rd-cinput.title")).toHaveValue("field notes");
    await expect(page.locator(".rd-cinput.body")).toHaveValue(prose);
    await expect(page.locator(".rd-compose")).toContainText("Text imported into the Body");
    await expect(page.getByRole("button", { name: "Publish work" })).toBeEnabled();
  });

  test("a PDF uploads through Resource Core, is attached to the post, and is showcased as the work file", async ({ page }) => {
    await openReader(page, { width: 1280, height: 860 }, "owner");

    const calls: string[] = [];
    let uploadPayload = "";
    let postPayload = "";
    const createdWork = work(9300, "complete paper", "Papers", {
      excerpt: "",
      body: "",
      resourceIds: [RESOURCE_ID],
    });
    const createdResource = {
      id: RESOURCE_ID,
      resourceType: "pdf",
      title: "complete-paper.pdf",
      description: "Full work file for “complete paper”.",
      visibility: "public",
      status: "active",
      moderationStatus: "clean",
      storage: {
        accessMode: "public",
        mimeType: "application/pdf",
        originalFilename: "complete-paper.pdf",
        sizeBytes: 24,
      },
    };

    await page.route(`**/verses/${VERSE_ID}/resources`, async (route) => {
      if (route.request().method() !== "POST") return route.fallback();
      calls.push("resource-upload");
      uploadPayload = (await route.request().postDataBuffer())?.toString("latin1") || "";
      return route.fulfill({
        status: 201,
        contentType: "application/json",
        body: JSON.stringify({ ok: true, resource: createdResource, links: [] }),
      });
    });
    await page.route("**/verses/aesthetic/posts/create", async (route) => {
      calls.push("work-create");
      postPayload = (await route.request().postDataBuffer())?.toString("utf8") || "";
      return route.fulfill({
        status: 201,
        contentType: "application/json",
        body: JSON.stringify({ ok: true, postId: 9300 }),
      });
    });
    await page.route(`**/verses/${VERSE_ID}/reader/works/9300`, (route) => route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ ok: true, work: createdWork }),
    }));

    await page.getByRole("button", { name: "New work", exact: true }).click();
    await page.getByLabel(/Work file/).setInputFiles({
      name: "complete-paper.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from("%PDF-1.4\n% reader proof", "utf8"),
    });
    await expect(page.locator(".rd-cinput.title")).toHaveValue("complete paper");
    await page.getByRole("button", { name: "Publish work" }).click();

    await expect(page.locator('[data-role="reader-view"]')).toBeVisible();
    await expect(page.locator('[data-role="reader-view"]')).toContainText("This work was published as a file");
    await expect(page.getByRole("heading", { name: "Work file", exact: true })).toBeVisible();
    await expect(page.locator('[data-role="reader-view-resources"] .rd-ref')).toContainText("complete-paper.pdf");
    await expect(page.locator('[data-role="reader-view-resources"] .rd-ref')).toContainText("Open");

    expect(calls).toEqual(["resource-upload", "work-create"]);
    expect(uploadPayload).toContain('name="resource_type"');
    expect(uploadPayload).toContain("application/pdf");
    expect(uploadPayload).toContain("complete-paper.pdf");
    expect(postPayload).toContain(RESOURCE_ID);
  });
});
