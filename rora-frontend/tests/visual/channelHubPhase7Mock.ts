// PHASE 7 — Shared Channel Hub route mock for the mobile (phone) specs.
//
// Reuses the existing channel-hub.fixture.json (a real compiled
// `four_region_chat` payload) and mirrors the route handlers proven in
// channel-hub.spec.ts. This is a plain `.ts` module (not `*.spec.ts`) so
// Playwright does not collect it as a test file. No backend or shared-helper
// changes — desktop/tablet fixtures stay untouched.

import { Page, Route } from "@playwright/test";
import * as path from "node:path";
import * as fs from "node:fs";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const FIXTURE_PATH = path.resolve(__dirname, "channel-hub.fixture.json");

export const VERSE_FIXTURE = JSON.parse(fs.readFileSync(FIXTURE_PATH, "utf8")) as {
  id: number;
  slug: string;
  manifest: Record<string, unknown>;
  rooms: Array<{
    id: number;
    name: string;
    channels: Array<{ id: number; slug: string; name: string; kind: string; write_policy: string }>;
  }>;
  routes: Record<string, unknown>;
};

function buildMessage(opts: { id: string; channelId: number; content: string; isOwner?: boolean }) {
  return {
    id: opts.id,
    channel_id: opts.channelId,
    senderSubAccId: opts.isOwner ? 9001 : 9002,
    sender_subaccount_id: opts.isOwner ? 9001 : 9002,
    userHandle: opts.isOwner ? "visual_user" : "guest_user",
    content: opts.content,
    createdAt: "2026-05-09T18:00:00.000Z",
    sender: {
      id: opts.isOwner ? 9001 : 9002,
      profiledata: {
        username: opts.isOwner ? "visual_user" : "guest_user",
        name: opts.isOwner ? "Visual User" : "Guest User",
        pfp: "",
      },
    },
  };
}

const MESSAGES_BY_CHANNEL: Record<number, ReturnType<typeof buildMessage>[]> = {
  2000: [buildMessage({ id: "m-2000-1", channelId: 2000, content: "Welcome to the verse — start here.", isOwner: true })],
  2001: [buildMessage({ id: "m-2001-1", channelId: 2001, content: "First announcement.", isOwner: true })],
  2010: [
    buildMessage({ id: "m-2010-1", channelId: 2010, content: "hey everyone 👋", isOwner: false }),
    buildMessage({ id: "m-2010-2", channelId: 2010, content: "welcome aboard", isOwner: true }),
  ],
};

type Role = "owner" | "member";

export async function mockChannelHubApi(
  page: Page,
  opts: { role?: Role; emptyMessages?: boolean } = {},
) {
  const role: Role = opts.role || "owner";
  const subAccId = role === "owner" ? 9001 : 9002;

  await page.route("**/verses/resolve/**", (route: Route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ verseId: VERSE_FIXTURE.id }) }),
  );

  await page.route("**/verses/enter/**", (route: Route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        verse: VERSE_FIXTURE,
        manifest: VERSE_FIXTURE.manifest,
        subAcc: {
          id: subAccId,
          versetype: "self_verse",
          username: role === "owner" ? "visual_user" : "guest_user",
          membership: { role },
          profiledata: { username: role === "owner" ? "visual_user" : "guest_user", name: role === "owner" ? "Visual User" : "Guest User" },
        },
      }),
    }),
  );

  await page.route(`**/verses/${VERSE_FIXTURE.id}/rooms`, (route: Route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ rooms: VERSE_FIXTURE.rooms }) }),
  );

  await page.route("**/verses/chat/messages**", (route: Route) => {
    const channelId = Number(new URL(route.request().url()).searchParams.get("channel_id") || 0);
    const messages = opts.emptyMessages ? [] : (channelId && MESSAGES_BY_CHANNEL[channelId]) || [];
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ messages }) });
  });

  await page.route("**/verses/chat/send", (route: Route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ message: buildMessage({ id: "m-new", channelId: 2010, content: "ok", isOwner: true }) }) }),
  );

  await page.route((url) => url.pathname.endsWith("/verses/settings"), (route: Route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ settings: {} }) }),
  );
  await page.route("**/verses/chat/presence/**", (route: Route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: "{}" }),
  );
  await page.route(`**/verses/${VERSE_FIXTURE.id}/recipeState`, (route: Route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        recipe_state: { reads: [], latest_message_at: [], setup_tasks: [], pins: [], dismissed_suggestions: [], access_requests: [] },
      }),
    }),
  );
  await page.route(`**/verses/${VERSE_FIXTURE.id}/members`, (route: Route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        members: [
          { id: 9001, subaccount_id: 9001, role: "owner", display_name: "Visual User", avatar_url: "" },
          { id: 9002, subaccount_id: 9002, role: "member", display_name: "Guest User", avatar_url: "" },
        ],
        owner_user_id: 9001,
      }),
    }),
  );
  await page.route(`**/verses/${VERSE_FIXTURE.id}/channels/*/read`, (route: Route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, read: {} }) }),
  );
}

export async function gotoChannelHub(page: Page) {
  await page.goto(`/verse/${VERSE_FIXTURE.slug}/messages`);
  await page.waitForSelector('[data-region-policy="four_region_chat"]', { timeout: 30000 });
}
