/**
 * Lightweight Confidence Checks
 *
 * Validates that the new contracts and routes have the expected shapes.
 * Split into two tiers:
 *   - Pure contract checks (no DB, always runnable)
 *   - Wiring checks (require env vars, skip gracefully if missing)
 *
 * Run with: node backend-logic/roraArch/contracts/__checks__.js
 */

let passed = 0;
let failed = 0;
let skipped = 0;

function check(label, fn) {
  try {
    fn();
    console.log(`  ✓ ${label}`);
    passed++;
  } catch (err) {
    console.log(`  ✗ ${label}: ${err.message}`);
    failed++;
  }
}

function skip(label, reason) {
  console.log(`  ○ ${label} (skipped: ${reason})`);
  skipped++;
}

function assert(condition, msg) {
  if (!condition) throw new Error(msg || "assertion failed");
}

async function run() {
  console.log("\n=== Rora Main Prep Pass — Confidence Checks ===\n");

  // ─── Pure Contract Checks (no DB needed) ──────────────────────────

  console.log("1. Content Packet Contract");

  const contentPacket = await import("./contentPacket.js");

  check("PACKET_TYPES has required keys", () => {
    assert(contentPacket.PACKET_TYPES.POST === "post");
    assert(contentPacket.PACKET_TYPES.MEDIA === "media");
    assert(contentPacket.PACKET_TYPES.BOARD_ITEM === "board_item");
    assert(contentPacket.PACKET_TYPES.ACTIVITY === "activity");
  });

  check("RENDER_VARIANTS has required keys", () => {
    assert(contentPacket.RENDER_VARIANTS.COMPACT === "compact");
    assert(contentPacket.RENDER_VARIANTS.STANDARD === "standard");
    assert(contentPacket.RENDER_VARIANTS.EXPANDED === "expanded");
    assert(contentPacket.RENDER_VARIANTS.WIDGET === "widget");
    assert(contentPacket.RENDER_VARIANTS.HERO === "hero");
  });

  check("buildContentPacket includes meta.cursor", () => {
    const pkt = contentPacket.buildContentPacket({
      verseKey: "test", verseName: "Test", contentId: "1", contentType: "test_post",
      createdAt: "2025-01-01T00:00:00Z",
    });
    assert(pkt.meta.cursor === "2025-01-01T00:00:00Z", "cursor should equal createdAt");
  });

  check("buildContentPacket includes meta.isSaved", () => {
    const pkt = contentPacket.buildContentPacket({
      verseKey: "test", verseName: "Test", contentId: "1", contentType: "test_post",
      isSaved: true,
    });
    assert(pkt.meta.isSaved === true);
  });

  check("buildContentPacket includes meta.authorUserId", () => {
    const pkt = contentPacket.buildContentPacket({
      verseKey: "test", verseName: "Test", contentId: "1", contentType: "test_post",
      authorUserId: 42,
    });
    assert(pkt.meta.authorUserId === 42);
  });

  check("buildContentPacket attaches renderHints", () => {
    const pkt = contentPacket.buildContentPacket({
      verseKey: "test", verseName: "Test", contentId: "1", contentType: "test_post",
      renderHints: { rendererId: "TestCard", useVerseFontClass: true, useVerseAccent: false, showVerseAttribution: true },
    });
    assert(pkt.renderHints?.rendererId === "TestCard");
  });

  check("buildContentPacket save action shape", () => {
    const pkt = contentPacket.buildContentPacket({
      verseKey: "test", verseName: "Test", contentId: "1", contentType: "test_post",
      actions: [{ key: "save", label: "Save", icon: "Bookmark", active: false, endpoint: "/rora/main/saved/toggle" }],
    });
    const saveAction = pkt.payload.actions.find((a) => a.key === "save");
    assert(saveAction, "save action should exist");
    assert(saveAction.endpoint === "/rora/main/saved/toggle");
  });

  check("buildContentPacket nav target shape", () => {
    const pkt = contentPacket.buildContentPacket({
      verseKey: "aesthetics", verseName: "Aesthetic Verse", contentId: "99", contentType: "aesthetics_post",
      nav: { verseKey: "aesthetics", surface: "post_detail", params: { postId: 99, verseId: "v1" } },
    });
    assert(pkt.nav.verseKey === "aesthetics");
    assert(pkt.nav.surface === "post_detail");
    assert(pkt.nav.params.postId === 99);
  });

  check("validatePacket catches missing fields", () => {
    const r = contentPacket.validatePacket({});
    assert(!r.valid);
    assert(r.errors.length > 0);
  });

  check("validatePacket passes valid packet", () => {
    const pkt = contentPacket.buildContentPacket({
      verseKey: "aesthetics", verseName: "Aesthetic Verse", contentId: "123", contentType: "aesthetics_post",
    });
    const r = contentPacket.validatePacket(pkt);
    assert(r.valid, `expected valid, errors: ${r.errors.join(", ")}`);
  });

  // --- 2. Renderer Registry ---
  console.log("\n2. Renderer Registry");

  const renderer = await import("./rendererRegistry.js");

  check("resolveRenderer returns fallback for unknown verse", () => {
    const r = renderer.resolveRenderer("unknown_verse", "post", "standard");
    assert(r, "should resolve");
    assert(r.rendererId, "should have rendererId");
  });

  check("resolveRenderer returns AestheticPostCard for aesthetics/post/standard", () => {
    const r = renderer.resolveRenderer("aesthetics", "post", "standard");
    assert(r?.rendererId === "AestheticPostCard", `got ${r?.rendererId}`);
  });

  check("resolveRenderer returns GenericMediaCard for unknown/media/standard", () => {
    const r = renderer.resolveRenderer("unknown", "media", "standard");
    assert(r?.rendererId === "GenericMediaCard", `got ${r?.rendererId}`);
  });

  check("listRenderers returns registered entries", () => {
    const list = renderer.listRenderers();
    assert(Array.isArray(list));
    assert(list.length > 5, `expected >5 entries, got ${list.length}`);
  });

  // --- 3. State Panel Registry ---
  console.log("\n3. State Panel Registry");

  const panels = await import("./statePanelRegistry.js");

  check("getPanelsForVerse returns panels for aesthetics", () => {
    const p = panels.getPanelsForVerse("aesthetics");
    assert(p.length === 5, `expected 5, got ${p.length}`);
    assert(p[0].panelKey === "feed");
  });

  check("getRegisteredVerseKeys returns known verses", () => {
    const keys = panels.getRegisteredVerseKeys();
    assert(keys.includes("aesthetics"));
    assert(keys.includes("anime"));
    assert(keys.includes("tech"));
    assert(keys.includes("car"));
  });

  check("getBadgeablePanels returns message/activity panels", () => {
    const bp = panels.getBadgeablePanels();
    assert(bp.length > 0);
    const msgPanels = bp.filter((b) => b.panel.panelKey === "messages");
    assert(msgPanels.length === 4, `expected 4 message badge panels, got ${msgPanels.length}`);
  });

  // --- 4. Profile Privacy ---
  console.log("\n4. Profile Privacy");

  const privacy = await import("./profilePrivacy.js");

  check("getViewerRelation returns self for same user", () => {
    assert(privacy.getViewerRelation(1, 1, []) === "self");
  });

  check("getViewerRelation returns friend for friend", () => {
    assert(privacy.getViewerRelation(2, 1, [2]) === "friend");
  });

  check("getViewerRelation returns outsider for stranger", () => {
    assert(privacy.getViewerRelation(3, 1, [2]) === "outsider");
  });

  check("isFieldVisible respects public/friends/self rules", () => {
    assert(privacy.isFieldVisible("banner_visibility", "outsider", { banner_visibility: "public" }) === true);
    assert(privacy.isFieldVisible("saved_content_visibility", "outsider", { saved_content_visibility: "friends" }) === false);
    assert(privacy.isFieldVisible("saved_content_visibility", "friend", { saved_content_visibility: "friends" }) === true);
    assert(privacy.isFieldVisible("friends_activity_visibility", "friend", { friends_activity_visibility: "self" }) === false);
    assert(privacy.isFieldVisible("friends_activity_visibility", "self", { friends_activity_visibility: "self" }) === true);
  });

  // --- 5. Look Into Contract ---
  console.log("\n5. Look Into Contract");

  const lookInto = await import("./lookIntoContract.js");

  check("buildLookIntoSummary produces correct shape", () => {
    const s = lookInto.buildLookIntoSummary({
      verseKey: "aesthetics", verseName: "Aesthetic Verse", subaccountId: 1,
      unreadCount: 3, lastMessage: { senderName: "Alice", body: "Hello", sentAt: "2025-01-01T00:00:00Z" },
    });
    assert(s.verseKey === "aesthetics");
    assert(s.unreadCount === 3);
    assert(s.hasUnread === true);
    assert(s.lastMessage.senderName === "Alice");
    assert(s.navTarget.surface === "messaging");
  });

  check("sortLookIntoSummaries prioritizes unread", () => {
    const sorted = lookInto.sortLookIntoSummaries([
      lookInto.buildLookIntoSummary({ verseKey: "a", verseName: "A", subaccountId: 1, unreadCount: 0 }),
      lookInto.buildLookIntoSummary({ verseKey: "b", verseName: "B", subaccountId: 2, unreadCount: 5 }),
    ]);
    assert(sorted[0].verseKey === "b");
  });

  // ─── Wiring Checks (require DB) ──────────────────────────────────

  console.log("\n6. Wiring Checks (require env)");

  const hasEnv = !!process.env.SUPABASE_URL;

  if (hasEnv) {
    const savedSvc = await import("../services/savedContentService.js");
    check("savedContentService has toggleSave, getSavedContent, checkSaved, checkSavedBatch", () => {
      assert(typeof savedSvc.toggleSave === "function");
      assert(typeof savedSvc.getSavedContent === "function");
      assert(typeof savedSvc.checkSaved === "function");
      assert(typeof savedSvc.checkSavedBatch === "function");
    });

    const fcSvc = await import("../services/friendsCornerService.js");
    check("friendsCornerService has getFriendsCorner, getFriendPosts, markFriendSeen", () => {
      assert(typeof fcSvc.getFriendsCorner === "function");
      assert(typeof fcSvc.getFriendPosts === "function");
      assert(typeof fcSvc.markFriendSeen === "function");
    });

    const vmr = await import("./verseMetadataRegistry.js");
    check("verseMetadataRegistry has getBrowseStats, getAllBrowseStats", () => {
      assert(typeof vmr.getBrowseStats === "function");
      assert(typeof vmr.getAllBrowseStats === "function");
    });
  } else {
    skip("Service wiring checks", "SUPABASE_URL not set");
  }

  // --- Summary ---
  console.log(`\n=== Results: ${passed} passed, ${failed} failed, ${skipped} skipped ===\n`);
  if (failed > 0) process.exit(1);
}

run().catch((err) => {
  console.error("Check runner failed:", err);
  process.exit(1);
});
