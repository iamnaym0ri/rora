import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test, type Page } from "@playwright/test";
import { mockAuthenticatedApi } from "./helpers";

/**
 * Browser verification for the self-Verse inbox realignment.
 *
 * The backend is already covered by a live pg proof (every event type written
 * to the real database and read back). What NO backend test can reach is the
 * rendering and wiring layer — and that is precisely where this feature was
 * broken before: `MainInboxItem` rendered a hardcoded Accept/**Reject** pair
 * for every actionable row, so declining a Verse invite posted an action the
 * server refuses and came back 400. That bug was live, and no amount of
 * server-side testing would ever have seen it.
 *
 * The fixtures in `inbox-self-verse.fixture.json` are NOT hand-written. They
 * are real `inbox_events` rows, produced by running the actual emitters
 * against the live database, captured, and then deleted. So the shapes the
 * component is asked to render are the shapes the API genuinely returns —
 * a hand-authored fixture can drift from the server; this one cannot without
 * someone regenerating it.
 */

// Read rather than import: this spec runs as ESM, where a bare JSON import
// needs an import attribute and `require` is undefined. `channel-hub.spec.ts`
// resolves its fixture the same way.
const FIXTURE = JSON.parse(
  readFileSync(
    path.resolve(path.dirname(fileURLToPath(import.meta.url)), "inbox-self-verse.fixture.json"),
    "utf8"
  )
) as Array<Record<string, unknown>>;
const UNREAD = FIXTURE.filter((row) => ["unread", "actionable"].includes(String(row.status))).length;

function eventsFor(filter: string) {
  if (filter === "all") return FIXTURE;
  if (filter === "unread") {
    return FIXTURE.filter((row) => ["unread", "actionable"].includes(String(row.status)));
  }
  return FIXTURE.filter((row) => String(row.bucket) === filter);
}

/** Records every inbox action POST so a test can assert what the UI actually sent. */
type ActionLog = Array<{ eventId: unknown; action: unknown }>;

async function mockInbox(page: Page, log: ActionLog) {
  // Registered AFTER mockAuthenticatedApi so it takes precedence: Playwright
  // runs the most recently added matching handler first.
  await page.route("**/rora/main/inbox**", async (route) => {
    const url = new URL(route.request().url());
    const json = (body: unknown) =>
      route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });

    // These fixtures are legacy event rows: answer as a server without inbox v2
    // (404), which the client meets by reading the legacy routes (inboxApi.js).
    if (url.pathname.includes("/inbox/v2")) {
      return route.fulfill({ status: 404, contentType: "application/json", body: JSON.stringify({ error: "Not found" }) });
    }

    if (url.pathname.endsWith("/inbox/unread-count")) return json({ count: UNREAD });

    if (route.request().method() === "POST") {
      if (url.pathname.endsWith("/inbox/action")) {
        const body = route.request().postDataJSON() || {};
        log.push({ eventId: body.eventId, action: body.action });
        return json({ resolved: true, action: body.action });
      }
      return json({ ok: true });
    }

    const filter = url.searchParams.get("filter") || "all";
    return json({ events: eventsFor(filter), hasMore: false, nextCursor: null });
  });

  await page.route("**/rora/main/messages/unread-summary**", async (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ direct: 9, lookInto: 7, total: 16 }),
    })
  );
}

async function openInbox(page: Page) {
  await page.goto("/main/feed");
  await page.waitForSelector(".main-shell-root", { timeout: 30_000 });
  const mailButton = page.locator(".main-mail-btn, .main-mobile-inbox-btn").first();
  await mailButton.waitFor({ state: "visible", timeout: 20_000 });
  await mailButton.click();
  await page.waitForSelector(".main-inbox-row", { timeout: 20_000 });
}

function rowFor(page: Page, messageFragment: string) {
  return page.locator(".main-inbox-row").filter({ hasText: messageFragment }).first();
}

test.describe("inbox — self-Verse events", () => {
  test.beforeEach(async ({ page }) => {
    await mockAuthenticatedApi(page);
  });

  test("STATE 1 — action buttons come from the event type, not a hardcoded pair", async ({ page }) => {
    const log: ActionLog = [];
    await mockInbox(page, log);
    await openInbox(page);

    // A Verse invite offers Decline. The old build rendered "Reject" here and
    // the resulting POST was refused by the server with a 400.
    const invite = rowFor(page, "invited you to join");
    await expect(invite.getByRole("button", { name: "Accept", exact: true })).toBeVisible();
    await expect(invite.getByRole("button", { name: "Decline", exact: true })).toBeVisible();
    await expect(invite.getByRole("button", { name: "Reject", exact: true })).toHaveCount(0);

    // A join request offers Approve/Decline — neither word appeared anywhere
    // in the old build.
    const joinRequest = rowFor(page, "asked to join");
    await expect(joinRequest.getByRole("button", { name: "Approve", exact: true })).toBeVisible();
    await expect(joinRequest.getByRole("button", { name: "Decline", exact: true })).toBeVisible();

    // A friend request keeps Accept/Reject.
    const friend = rowFor(page, "sent you a friend request");
    await expect(friend.getByRole("button", { name: "Accept", exact: true })).toBeVisible();
    await expect(friend.getByRole("button", { name: "Reject", exact: true })).toBeVisible();

    // Non-actionable rows offer no decision at all.
    const like = rowFor(page, "liked Atrium Studio");
    await expect(like.getByRole("button", { name: "Accept", exact: true })).toHaveCount(0);
    await expect(like.getByRole("button", { name: "Approve", exact: true })).toHaveCount(0);
  });

  test("STATE 2 — the button sends the action the server accepts", async ({ page }) => {
    const log: ActionLog = [];
    await mockInbox(page, log);
    await openInbox(page);

    await rowFor(page, "invited you to join").getByRole("button", { name: "Decline", exact: true }).click();
    await expect.poll(() => log.length).toBeGreaterThan(0);
    // The whole point: the wire value, not the label.
    expect(log.at(-1)?.action).toBe("decline");

    await rowFor(page, "asked to join").getByRole("button", { name: "Approve", exact: true }).click();
    await expect.poll(() => log.length).toBeGreaterThan(1);
    expect(log.at(-1)?.action).toBe("approve");
  });

  test("STATE 3 — Messages dock badge renders the unread total", async ({ page }) => {
    await mockInbox(page, []);
    await page.goto("/main/feed");
    await page.waitForSelector(".main-shell-root", { timeout: 30_000 });

    const badge = page.locator(".main-dock-badge");
    await expect(badge).toHaveText("16", { timeout: 20_000 }); // 9 DM + 7 Look Into

    // The badge must sit on the Messages button, not float loose. `.main-dock-btn`
    // was `position: static`, which would have anchored it to the page instead.
    // The button's name carries the count: VoiceOver used to read "Messages".
    const messagesButton = page.locator('.main-dock-btn[aria-label="Messages, 16 unread"]');
    await expect(messagesButton.locator(".main-dock-badge")).toHaveCount(1);
    await expect(messagesButton).toHaveCSS("position", "relative");

    // It must not swallow the tap meant for the button underneath.
    await expect(badge).toHaveCSS("pointer-events", "none");
  });

  test("STATE 4 — self-Verse events file under the right filter tabs", async ({ page }) => {
    await mockInbox(page, []);
    await openInbox(page);

    // The filter chips carry role="tab", not role="button" — asking for a
    // button here matches nothing and the test hangs to its timeout rather
    // than failing with a useful message.
    const tab = (name: string) => page.getByRole("tab", { name, exact: true }).first();

    await tab("Content").click();
    await expect(rowFor(page, "liked Atrium Studio")).toBeVisible();
    await expect(rowFor(page, "commented on Atrium Studio")).toBeVisible();
    await expect(rowFor(page, "sent you a friend request")).toHaveCount(0);

    await tab("Requests").click();
    await expect(rowFor(page, "asked to join")).toBeVisible();
    await expect(rowFor(page, "invited you to join")).toBeVisible();
    await expect(rowFor(page, "liked Atrium Studio")).toHaveCount(0);

    await tab("Mentions").click();
    await expect(rowFor(page, "mentioned you")).toBeVisible();
  });

  test("STATE 5 — a join request shows the requester's note exactly once", async ({ page }) => {
    await mockInbox(page, []);
    await openInbox(page);

    const note = "I make ambient records, would love in.";
    const row = rowFor(page, "asked to join");

    // `toHaveCount(1)`, not `toBeVisible()`. The note rides in BOTH
    // `action_payload.requestMessage` and `body_preview`, and the first build
    // of this card rendered both — printing the same sentence twice. A
    // visibility assertion passes happily on a duplicate; a count does not.
    await expect(row.getByText(note)).toHaveCount(1);
    await expect(row.getByText(note)).toBeVisible();
  });

  test("STATE 6 — every event renders a real label, never the Bell fallback", async ({ page }) => {
    await mockInbox(page, []);
    await openInbox(page);

    // A type missing from the frontend registry silently degrades to
    // "Activity". Every self-Verse event must carry its own name.
    for (const [fragment, label] of [
      ["liked Atrium Studio", "Like"],
      ["commented on Atrium Studio", "Comment"],
      ["mentioned you", "Mention"],
      ["joined Atrium Studio", "New member"],
      ["asked to join", "Join request"],
      ["invited you to join", "Verse invite"],
    ] as const) {
      await expect(
        rowFor(page, fragment).locator(".main-inbox-row-meta"),
        `${fragment} should be labelled "${label}"`
      ).toContainText(label);
    }
    await expect(page.locator(".main-inbox-row-meta").getByText("Activity", { exact: true })).toHaveCount(0);
  });
});
