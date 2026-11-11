// Aesthetic Verse desktop/tablet harness mock (2026-10-09 refinement).
//
// Reuses the Phase 7 phone API mock for every data endpoint (feed, explore,
// discovery, tracker, boards, DMs, rooms, settings, posts) and overrides ONLY
// the verse entry payload with the exact compiled payload the production
// `verses` row serves for `aesthetics` (three routes: feed / messages /
// settings; profile, explore, boards, tracker, post focus, activity and the
// composer are region/overlay overrides driven by intents in verseNav.jsx).
//
// Plain `.ts` so Playwright does not collect it as a test.

import { Page } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { mockAestheticPhonePhase7, Phase7MockOptions, SELF_ID, image } from "./aestheticPhonePhase7Mock";

const compiledPayload = JSON.parse(
  fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "aesthetic-large-screen.fixture.json"), "utf8"),
) as { routes: Record<string, unknown> };

export const LARGE_SCREEN_VERSE_ID = 501;

export type LargeScreenMockOptions = Phase7MockOptions & {
  /** Drop every route except the listed ones (defaults to all three). */
  routes?: Array<"feed" | "messages" | "settings">;
  /** Current predefined entry can return only the compiled identity fields. */
  omitIdentityAliases?: boolean;
  /** Current settings recovery requires the authenticated account coordinate. */
  accountId?: number;
};

export const DESKTOP_ROOT = ".rora-verse-runtime:not(.is-phone) .verse-surface";
export const TABLET_ROOT = ".rora-verse-runtime:not(.is-phone) .verse-surface.is-aesthetic-tablet";
export const PHONE_ROOT = '.rora-verse-runtime.is-phone[data-archetype="aesthetic"]';

export async function mockAestheticLargeScreen(page: Page, options: LargeScreenMockOptions = {}) {
  const phase7 = await mockAestheticPhonePhase7(page, options);

  const routes: Record<string, unknown> = {};
  const wanted = options.routes || ["feed", "messages", "settings"];
  for (const key of wanted) {
    const route = (compiledPayload as { routes: Record<string, unknown> }).routes[key];
    if (route) routes[key] = { ...(route as Record<string, unknown>), id: LARGE_SCREEN_VERSE_ID };
  }

  // Registered AFTER the Phase 7 mock so Playwright consults it first.
  await page.route("**/verses/enter/**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        verse: {
          id: LARGE_SCREEN_VERSE_ID,
          ...(options.omitIdentityAliases ? {} : { key: "aesthetics", template_key: "aesthetics" }),
          name: "Aesthetics Verse",
          routes,
          rooms: [
            { id: 1, key: "main", name: "main", description: "General discussion", pinned: true, unread: 1, presence: { active: 4 }, visibility: "public" },
            { id: 2, key: "softgirl", name: "softgirl", unread: 0, presence: { active: 2 }, visibility: "public" },
            { id: 3, key: "y2k", name: "y2k", unread: 0, presence: { active: 3 }, visibility: "public" },
          ],
        },
        subAcc: {
          id: SELF_ID,
          ...(options.accountId ? { user_id: options.accountId } : {}),
          versetype: "aesthetics",
          username: "visual_user",
          profiledata: {
            username: "visual_user",
            name: "Visual User",
            bio: "curates texture",
            pfp: image("AV"),
            banner: image("BAN"),
          },
          acc_settings: { followers_count: 12, following_count: 8 },
        },
      }),
    });
  });

  return phase7;
}

export function captureName(prefix: string, width: number, height: number) {
  return `${prefix}-${width}x${height}.png`;
}
