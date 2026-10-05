import { test, expect } from "@playwright/test";
import { ACTIONS, buildSession, defaultDetail, gotoPortal, installPortalMock } from "./helpers";

test("stale post approval requires reviewing refreshed content before a new decision", async ({ page }) => {
  const firstVersion = "a".repeat(64);
  const nextVersion = "b".repeat(64);
  const sentVersions: string[] = [];
  let reads = 0;
  let approved = false;
  let edited = false;
  await installPortalMock(page, {
    session: buildSession("root", ACTIONS.root),
    customHandlers: [({ path, request }) => {
      if (path === "/queue/item/post/post-1" && request.method() === "GET") {
        reads++;
        const detail: any = structuredClone(defaultDetail);
        detail.reviewVersion = !edited ? firstVersion : nextVersion;
        detail.rawContent.text_payload = !edited ? "First reviewed text" : "Edited text requiring a fresh review";
        detail.rawContent.metadata_snapshot = { showcase: { title: !edited ? "Original title" : "Changed title" } };
        detail.modState.visibility_state = approved ? "visible" : "soft_hidden";
        detail.modState.decision_state = approved ? "clean" : "pending_review";
        return { body: detail };
      }
      if (path === "/actions/clear" && request.method() === "POST") {
        const body = request.postDataJSON();
        sentVersions.push(body.expectedReviewVersion);
        if (body.expectedReviewVersion !== nextVersion) { edited = true; return { status: 409, body: {
          code: "review_conflict", error: "Content or its moderation decision changed. Reload and review it before trying again.",
        } }; }
        approved = true;
        return { body: { updated: { visibility_state: "visible", decision_state: "clean" }, reviewVersion: nextVersion } };
      }
    }],
  });
  await gotoPortal(page, "/queue/item/post/post-1");
  await expect(page.getByText("First reviewed text", { exact: true })).toBeVisible();
  const initialReads = reads;
  await page.getByRole("button", { name: "Clear", exact: true }).click();
  await page.getByRole("button", { name: "Confirm", exact: true }).click();
  await expect(page.getByText("Content or its moderation decision changed. Reload and review it before trying again.", { exact: true })).toBeVisible();
  expect(approved).toBe(false);
  expect(sentVersions).toEqual([firstVersion]);
  expect(reads).toBe(initialReads); // Never silently acquire a fresh token and resubmit.
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await page.getByRole("button", { name: "Reload content", exact: true }).click();
  await expect(page.getByText("Edited text requiring a fresh review", { exact: true })).toBeVisible();
  await expect(page.getByText(/Changed title/)).toBeVisible();
  await page.getByRole("button", { name: "Clear", exact: true }).click();
  await page.getByRole("button", { name: "Confirm", exact: true }).click();
  await expect.poll(() => approved).toBe(true);
  expect(sentVersions).toEqual([firstVersion, nextVersion]);
});
