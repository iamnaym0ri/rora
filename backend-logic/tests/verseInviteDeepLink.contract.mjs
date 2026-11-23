#!/usr/bin/env node
// Verse invites — the deep-link contract.
//
//   node tests/verseInviteDeepLink.contract.mjs
//
// WHAT THIS EXISTS TO CATCH. The invite flow broke in a way no unit test could
// see, because every individual piece worked: the endpoint minted a token, the
// route resolved it, the login page honoured `?next=`. What was missing was the
// JOIN between them — `/join/:token` stashed the token in a sessionStorage key
// (`rora:invite-return-token`) that no code has ever read, so every logged-out
// recipient authenticated successfully and landed on the feed with the Verse
// they were invited to nowhere in sight.
//
// The assertions below are therefore mostly about WIRING, and they are written
// against the real sources rather than a mock, because a mock of the deep link
// is exactly the thing that was already passing.
//
// Pure. No network, no DB, no browser.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const FRONTEND = resolve(HERE, "../../rora-frontend/src");
const read = (relative) => readFileSync(resolve(FRONTEND, relative), "utf8");

/**
 * The same source with comments stripped.
 *
 * Needed because several assertions below are "this pattern must NOT appear",
 * and the comments explaining WHY it must not appear quote the pattern. Without
 * this the file's own explanation fails the check it explains.
 */
function code(source) {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .split("\n")
    .map((line) => line.replace(/(^|[^:'"`])\/\/.*$/, "$1"))
    .join("\n");
}

let passed = 0;
const failures = [];
const pending = [];
function check(label, fn) {
  try {
    const result = fn();
    // One assertion needs a dynamic import. Collecting the promise keeps every
    // other check synchronous rather than making the whole file async.
    if (result && typeof result.then === "function") {
      pending.push(result.then(
        () => { passed += 1; },
        (error) => { failures.push(`${label} — ${error.message}`); },
      ));
      return;
    }
    passed += 1;
  } catch (error) { failures.push(`${label} — ${error.message}`); }
}

const invitePage = read("pages/InviteAcceptPage.jsx");
const previewPage = read("pages/VersePreviewPage.jsx");
const deepLink = read("main/utils/inviteDeepLink.js");
const shareSheet = read("main/components/ShareSheetModal.jsx");
const verseNav = read("verseNav.jsx");
const registry = read("commands/commandHandlerRegistry.js");

// ── The hole that was there ────────────────────────────────────────────────

check("the write-only sessionStorage key is gone from every source", () => {
  for (const [name, source] of [["invite page", invitePage], ["preview page", previewPage]]) {
    assert.ok(
      !source.includes("rora:invite-return-token"),
      `${name} still writes a key nothing reads`,
    );
  }
});

check("a logged-out arrival is sent to login WITH the return path", () => {
  assert.ok(
    invitePage.includes("inviteLoginHref(token)"),
    "the invite page does not carry the token into the login round trip",
  );
  assert.ok(
    !/navigate\("\/login"\)/.test(code(invitePage)),
    "a bare navigate('/login') drops the destination",
  );
});

check("a logged-out arrival is also offered signup, carrying the same return path", () => {
  assert.ok(
    invitePage.includes("inviteRegisterHref(token)"),
    "someone with no Rora account has no path forward from the invite card",
  );
});

check("the preview page carries its own path through auth", () => {
  assert.ok(
    !/navigate\("\/login"\)/.test(code(previewPage)),
    "the preview page still drops its destination on the way to login",
  );
  assert.ok(
    previewPage.includes('withNextQuery("/login", getCurrentClientPath())'),
    "the preview page does not use the canonical next contract",
  );
});

// ── Where the deep link resolves ───────────────────────────────────────────

check("an authenticated arrival resolves onto the Verse preview page", () => {
  assert.ok(
    invitePage.includes("versePreviewInvitePath(verse.slug, token)"),
    "the invite route does not hand off to the preview page",
  );
  assert.ok(
    invitePage.includes("{ replace: true }"),
    "the resolver stays in history, so Back re-enters a route that immediately forwards again",
  );
});

check("a private Verse is deliberately NOT forwarded", () => {
  assert.ok(
    deepLink.includes("inviteResolvesToPreview"),
    "no predicate guards the forward",
  );
  assert.ok(
    invitePage.includes("inviteResolvesToPreview(verse)"),
    "the invite page forwards unconditionally",
  );
  // 2.2.19z triage (#2661): the preview route's early 404 for `private` went on 1 Sep (f77e4440b). The rule now
  // lives in the access contract (versePreviewAccess) and the catalog card (MAIN-B5 C5-3.04.2, owner round 3:
  // "every Verse can be previewed"; owner 19 Nov: an invite-only Verse's pictures are shown to non-members where it
  // is listed). Keeping the forward conservative is a client (phone-frozen) decision; what is pinned here is what a
  // non-member of an invite-only or private Verse can get from the route: never the full preview.
  const service = readFileSync(resolve(HERE, "../verseArch/verseService.js"), "utf8");
  assert.ok(service.includes("const access = await versePreviewAccess({ verse, userId: req.user?.id, invite,"),
    "getVersePreview no longer asks the access contract; re-check what a private Verse discloses");
});

check("a non-member of an invite-only or private Verse never gets the full preview; a valid invite gets the name only", async () => {
  const { versePreviewAccess, invitationPreview } = await import("../verseArch/contracts/versePreviewAccess.js");
  const stranger = async () => false;
  const future = new Date(Date.now() + 86_400_000).toISOString();
  for (const visibility of ["invite_only", "private"]) {
    const verse = { verse_id: 9, owner_user_id: 2, status: "active", visibility, slug: "v", compiled_payload: { name: "N" } };
    assert.equal(await versePreviewAccess({ verse, userId: 3, invite: null, membership: stranger }), "denied", `${visibility}: no invite`);
    assert.equal(await versePreviewAccess({ verse, userId: null, invite: null, membership: stranger }), "denied", `${visibility}: signed out`);
    const invite = { verse_id: 9, expires_at: future, revoked_at: null, max_uses: null, use_count: 0, recipient_user_id: null };
    assert.equal(await versePreviewAccess({ verse, userId: 3, invite, membership: stranger }), "invitation");
    assert.equal(await versePreviewAccess({ verse, userId: 3, invite: { ...invite, verse_id: 10 }, membership: stranger }), "denied",
      "an invite for another Verse admits nothing");
    const card = invitationPreview(verse, 3);
    assert.deepEqual(Object.keys(card).sort(), ["showcase", "verse", "viewer"]);
    assert.deepEqual(Object.keys(card.showcase), ["title"], "the invitation card is the name only");
  }
  // Denied, signed in: the catalog card is the Verse's own card (C5-2.05) with no content, members or stats.
  const { catalogVersePreview } = await import("../roraArch/services/verseCatalogPreview.js");
  const card = { slug: "v", name: "N", visibility: "invite_only", heroImageUrl: "/media/x", identity: null, author: null };
  const preview = await catalogVersePreview({ verse_id: 9, status: "active", visibility: "invite_only" }, 3,
    { cards: async () => new Map([[9, card]]), standing: async () => ({ joinState: "none" }) });
  assert.deepEqual(preview.showcase.stats, []);
  assert.equal(preview.viewer.cta, "invite_required");
  for (const key of ["members", "rooms", "posts", "feed", "content", "memberCount"]) assert.equal(key in preview, false, key);
  assert.equal(await catalogVersePreview({ verse_id: 9, status: "active" }, null, { cards: async () => new Map([[9, card]]) }), null,
    "signed out: nothing");
});

check("the preview page can act on an invite token", () => {
  assert.ok(previewPage.includes('searchParams.get("invite")'), "the preview page ignores ?invite=");
  assert.ok(
    previewPage.includes('ctaKind === "accept_invite"'),
    "an invited visitor still meets the invite_required dead end",
  );
  assert.ok(
    previewPage.includes("/verses/join/"),
    "the preview page does not use the invite endpoint to join",
  );
});

// ── The link itself ────────────────────────────────────────────────────────

check("an invite link is absolute, or falls back to the request origin", async () => {
  const { absoluteLink, linkOriginForRequest } = await import("../shareArch/publicOrigin.js");
  const ENV = ["PUBLIC_SHARE_BASE_URL", "PUBLIC_SITE_URL", "FRONTEND_ORIGIN", "FRONTEND_URL"];
  const saved = Object.fromEntries(ENV.map((key) => [key, process.env[key]]));
  const build = (env, req) => {
    for (const key of ENV) delete process.env[key];
    Object.assign(process.env, env);
    return absoluteLink(linkOriginForRequest(req), "/join/tok");
  };
  try {
    // The whole chain, not just FRONTEND_URL. An environment that sets only
    // PUBLIC_SITE_URL used to get absolute share links and a relative invite.
    assert.equal(build({ PUBLIC_SITE_URL: "https://rorasocial.com" }), "https://rorasocial.com/join/tok");
    assert.equal(build({ FRONTEND_URL: "https://rorasocial.com/" }), "https://rorasocial.com/join/tok");
    assert.equal(
      build({ PUBLIC_SHARE_BASE_URL: "https://a.example", FRONTEND_URL: "https://b.example" }),
      "https://a.example/join/tok",
      "the chain order changed",
    );
    // Nothing configured: the request's own origin, so the link is still
    // something a human can paste.
    assert.equal(build({}, { headers: { origin: "http://localhost:5173" } }), "http://localhost:5173/join/tok");
    // ...but only a real http(s) origin. A hostile Origin header must not end
    // up inside a link Rora hands out.
    assert.equal(build({}, { headers: { origin: "javascript:alert(1)" } }), "/join/tok");
    assert.equal(build({}, { headers: { origin: "not a url" } }), "/join/tok");
  } finally {
    for (const key of ENV) {
      if (saved[key] === undefined) delete process.env[key];
      else process.env[key] = saved[key];
    }
  }
});

check("the origin chain is written once, not once per caller", () => {
  const service = readFileSync(resolve(HERE, "../verseArch/verseService.js"), "utf8");
  assert.ok(
    !service.includes('process.env.FRONTEND_URL || ""'),
    "the invite endpoint still reads FRONTEND_URL directly instead of the shared resolver",
  );
  for (const relative of ["../shareArch/shareService.js", "../shareArch/shareController.js"]) {
    const source = readFileSync(resolve(HERE, relative), "utf8");
    assert.ok(
      source.includes('from "./publicOrigin.js"'),
      `${relative} carries its own copy of the origin chain`,
    );
  }
});

// ── The internal send ──────────────────────────────────────────────────────

check("the share sheet accepts a pre-resolved canonical link", () => {
  assert.ok(
    shareSheet.includes("target.canonicalUrl"),
    "the sheet always asks /api/share/* — which has no verse-invite type and would 404",
  );
});

check("a verse invite is sent through the invite endpoint, not the feed share", () => {
  assert.ok(
    shareSheet.includes('internalShare.mode === "verse-invite"'),
    "the sheet has no invite transport",
  );
  assert.ok(
    shareSheet.includes("/invites`"),
    "the invite transport does not reach the invite endpoint",
  );
  assert.ok(
    shareSheet.includes("recipient_user_id"),
    "the invite is not directed at anyone, so no inbox event is emitted",
  );
});

check("an invite gets its own preview, never the post fallthrough", () => {
  // The generic panel's preview chain ends in a POST card — avatar, @handle,
  // likes/comments/shares. An invite rendered through it claimed an author it
  // has none of and engagement counts that mean nothing about a link.
  assert.ok(
    shareSheet.includes("isVerseInviteShare"),
    "the sheet has no invite case, so an invite renders as a post",
  );
  assert.ok(
    shareSheet.includes("main-share-sheet-invite-preview"),
    "there is no invite preview card",
  );
  assert.ok(
    shareSheet.includes("invitePreview?.memberCount != null"),
    "the member count does not distinguish an unloaded count from zero",
  );
});

check("the invite link is VISIBLE, not only copyable", () => {
  // Elsewhere this lane is copy-button-only and that is right: a post's
  // canonical `/s/...` URL is opaque. An invite is the whole payload, people
  // want to see which Verse it points at, and a clipboard write can be refused.
  assert.ok(
    shareSheet.includes('data-role="share-invite-link"'),
    "the invite link is never shown, so a blocked clipboard leaves no fallback",
  );
});

check("both lanes are titled for an invite rather than for content", () => {
  assert.ok(shareSheet.includes('"Invite outside Rora"'), "the external lane keeps content copy");
  assert.ok(shareSheet.includes('"Invite someone on Rora"'), "the internal lane keeps content copy");
});

check("the send reports honestly when no inbox event was emitted", () => {
  assert.ok(
    shareSheet.includes("inbox_emitted === true"),
    "the sheet says 'sent' without checking whether anything was sent",
  );
});

// ── The command that opens it ──────────────────────────────────────────────

check("SHARE_VERSE_INVITE is registered as panel-executable", () => {
  assert.ok(registry.includes("SHARE_VERSE_INVITE: handler("), "the intent is unregistered");
  assert.ok(
    /SHARE_VERSE_INVITE: handler\(DESTINATION_SHAPE\.SHEET\)/.test(registry),
    "the shape is not SHEET — DIRECT_API would keep the panel open under the share sheet",
  );
});

check("the arm awaits the mint and reports a refusal instead of opening an empty sheet", () => {
  const arm = verseNav.slice(verseNav.indexOf('case "SHARE_VERSE_INVITE"'));
  const body = arm.slice(0, arm.indexOf("\n        case "));
  assert.ok(body.includes("await axios.post"), "the mint is not awaited");
  assert.ok(body.includes("COMMAND_REASON.PERMISSION_DENIED"), "a non-owner is not refused");
  assert.ok(body.includes("COMMAND_REASON.BACKEND_REJECTED"), "a rejected mint is not reported");
  assert.ok(
    body.includes("invite?.invite_url"),
    "the arm does not use the server's canonical invite url",
  );
  assert.ok(
    !code(body).includes("window.location.origin"),
    "CANONICAL_INVITE_URL: the link must not be rebuilt from the browser origin",
  );
});

check("the three recipes with invites all offer the send, from one definition", () => {
  const shared = read("commands/providers/inviteCommands.js");
  assert.ok(shared.includes('id:       "comms:invite-people"'), "the shared row is missing");
  for (const provider of ["channelHubCommands.js", "hearthCommands.js", "openHoursCommands.js"]) {
    const source = read(`commands/providers/${provider}`);
    assert.ok(
      source.includes("buildInvitePeopleCommand({"),
      `${provider} does not offer the send`,
    );
    assert.ok(
      !source.includes('"comms:invite-people"'),
      `${provider} transcribes the row instead of referencing the shared one`,
    );
  }
});

// ── Report ─────────────────────────────────────────────────────────────────

await Promise.all(pending);

if (failures.length > 0) {
  for (const failure of failures) process.stderr.write(`✗ ${failure}\n`);
  process.stderr.write(`\nVerse invite deep-link contract — ${passed} passed, ${failures.length} FAILED\n`);
  process.exitCode = 1;
} else {
  process.stdout.write(`Verse invite deep-link contract — ${passed}/${passed} passed\n`);
}
