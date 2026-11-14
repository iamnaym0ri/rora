/**
 * Release 2.2.18 (owner item 5, optional): saved posts show today's likes, comments and shares. GET /rora/main/saved
 * now overlays the post's current counters (rora_posts like_count / comment_count / share_count, the joined feed's
 * numbers) on the save-time snapshot's packet, the one the app reads (mediaSnapshot.packet.payload.stats).
 * REAL: savedContentService.withLiveSavedStats and the wiring (source). Run: npx vitest run tests/release2218SavedStats.test.mjs
 */
import fs from "node:fs";
import { describe, expect, test } from "vitest";

process.env.SUPABASE_URL ||= "http://127.0.0.1:9";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "x";
const { withLiveSavedStats } = await import("../roraArch/services/savedContentService.js");

describe("saved post counts", () => {
  test("the snapshot packet's stats become the post's current counts; everything else is kept", () => {
    const snapshot = { packet: { payload: { stats: { likeCount: 1, commentCount: 0, shareCount: 0, viewCount: 9 }, text: "t" }, content: { contentId: "5" } }, kind: "image" };
    expect(withLiveSavedStats(snapshot, { likeCount: 12, commentCount: 3, shareCount: 2 })).toEqual({
      packet: { payload: { stats: { likeCount: 12, commentCount: 3, shareCount: 2, viewCount: 9 }, text: "t" }, content: { contentId: "5" } }, kind: "image" });
  });
  test("no packet, no live counts, or not an object: unchanged", () => {
    expect(withLiveSavedStats({ url: "x" }, { likeCount: 1 })).toEqual({ url: "x" });
    expect(withLiveSavedStats({ packet: { payload: {} } }, null)).toEqual({ packet: { payload: {} } });
    expect(withLiveSavedStats(null, { likeCount: 1 })).toBeNull();
    expect(withLiveSavedStats([1], { likeCount: 1 })).toEqual([1]);
  });
  test("wiring (source): every visible saved post carries its live counts into the mapped row", () => {
    const src = fs.readFileSync(new URL("../roraArch/services/savedContentService.js", import.meta.url), "utf8");
    expect(src).toMatch(/visible\.push\(post \? \{ \.\.\.saved, live_stats: liveStatsOf\(post\) \} : saved\);/);
    expect(src).toMatch(/mediaSnapshot: withLiveSavedStats\(projectSavedMediaSnapshot\(row\.media_snapshot\), row\.live_stats\),/);
  });
});
