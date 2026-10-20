/**
 * Inbox event vocabulary contract (no DB).
 *
 * The inbox's facts used to be spelled in four places — a bucket map in the
 * model, a setting map in the service, a registry in the frontend, and two
 * CHECK constraints in Postgres — and all four had drifted:
 *
 *   - `verse_invite_received` and `moderation_notice` were in NO constraint,
 *     so every insert raised 23514 into a fire-and-forget `.catch()`
 *   - `content_shared` was in one constraint and not the other, and both must
 *     pass, so it was rejected too
 *   - the frontend rendered a hardcoded Accept/Reject for every actionable
 *     row, so declining a Verse invite posted an action the server refuses
 *
 * This test fails on any of those shapes returning.
 *
 * Run: node tests/inboxEventVocabulary.contract.mjs
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  INBOX_EVENT_TYPES,
  INBOX_EVENT_TYPE_LIST,
  INBOX_BUCKETS,
  NOTIFICATION_CATEGORIES,
  RETIRED_EVENT_TYPES,
  bucketForEvent,
  settingForEvent,
  actionsForEvent,
  isActionableEvent,
  isKnownEventType,
} from "../roraArch/contracts/inboxEventVocabulary.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, "..", "..");
const read = (rel) => fs.readFileSync(path.join(repoRoot, rel), "utf8");

const results = [];
function check(name, fn) {
  try {
    fn();
    results.push({ name, ok: true });
  } catch (err) {
    results.push({ name, ok: false, message: err.message });
  }
}

// ── 1. The vocabulary itself is well formed ─────────────────────────

check("every event declares a valid bucket", () => {
  for (const [type, definition] of Object.entries(INBOX_EVENT_TYPES)) {
    assert.ok(
      INBOX_BUCKETS.includes(definition.bucket),
      `${type} has bucket '${definition.bucket}', not one of ${INBOX_BUCKETS.join("/")}`
    );
  }
});

check("every gated event names a real notification category", () => {
  for (const [type, definition] of Object.entries(INBOX_EVENT_TYPES)) {
    if (definition.setting == null) continue;
    assert.ok(
      NOTIFICATION_CATEGORIES.includes(definition.setting),
      `${type} is gated by '${definition.setting}', which is not a settings key`
    );
  }
});

check("actionable events declare a non-empty, deduped action list", () => {
  for (const [type, definition] of Object.entries(INBOX_EVENT_TYPES)) {
    if (definition.actionable !== true) {
      assert.equal(definition.actions, undefined, `${type} is not actionable but declares actions`);
      continue;
    }
    assert.ok(Array.isArray(definition.actions) && definition.actions.length > 0,
      `${type} is actionable with no actions`);
    assert.equal(new Set(definition.actions).size, definition.actions.length,
      `${type} repeats an action`);
    for (const action of definition.actions) {
      assert.ok(definition.actionLabels?.[action], `${type} action '${action}' has no label`);
    }
  }
});

check("a Verse invite offers decline, never reject", () => {
  assert.deepEqual(actionsForEvent("verse_invite_received"), ["accept", "decline"]);
  assert.ok(!actionsForEvent("verse_invite_received").includes("reject"));
});

check("a join request offers approve/decline", () => {
  assert.deepEqual(actionsForEvent("verse_join_requested"), ["approve", "decline"]);
});

check("unknown event types are rejected, not silently bucketed", () => {
  assert.equal(isKnownEventType("verse_post_yelled_at"), false);
  assert.equal(isActionableEvent("verse_post_yelled_at"), false);
  // A read of an unknown type still answers safely rather than throwing.
  assert.equal(bucketForEvent("verse_post_yelled_at"), "social");
  assert.equal(settingForEvent("verse_post_yelled_at"), null);
});

check("platform and moderation notices are ungated", () => {
  assert.equal(settingForEvent("platform_notice"), null);
  assert.equal(settingForEvent("moderation_notice"), null);
});

// ── 2. The self-Verse events exist and file where the user expects ──

check("Verse post engagement files under Content", () => {
  for (const type of ["verse_post_liked", "verse_post_commented", "verse_post_reply"]) {
    assert.ok(isKnownEventType(type), `${type} missing from the vocabulary`);
    assert.equal(bucketForEvent(type), "content", `${type} should file under Content`);
    assert.equal(settingForEvent(type), "versePostEngagement");
  }
});

check("every event's setting is a declared notification category", () => {
  // The categories were widened from four to eight on 2026-08-26. A `setting`
  // that is not in NOTIFICATION_CATEGORIES silently makes the event ungated,
  // because `isNotificationEnabled` reads a key that will never be present.
  const declared = new Set(NOTIFICATION_CATEGORIES);
  for (const type of INBOX_EVENT_TYPE_LIST) {
    const setting = settingForEvent(type);
    if (setting === null) continue;
    assert.ok(
      declared.has(setting),
      `${type} is gated by '${setting}', which is not a declared notification category`,
    );
  }
});

check("the widened categories cover the concerns that used to share a switch", () => {
  // Before the repair a Verse owner could not separate "someone liked my post"
  // from "someone is asking to join" — both sat under one `verseActivity`
  // toggle — and muting friend requests also silenced Verse invites.
  assert.notEqual(settingForEvent("verse_join_requested"), settingForEvent("verse_post_liked"));
  assert.notEqual(settingForEvent("verse_invite_received"), settingForEvent("friend_request_received"));
  assert.notEqual(settingForEvent("content_shared"), settingForEvent("directMessages"));
  assert.equal(settingForEvent("verse_member_joined"), "verseMembership");
});

check("asks file under Requests, outcomes under Social", () => {
  for (const type of ["friend_request_received", "verse_invite_received", "verse_join_requested"]) {
    assert.equal(bucketForEvent(type), "requests", `${type} should file under Requests`);
    assert.equal(isActionableEvent(type), true, `${type} should be actionable`);
  }
  for (const type of ["verse_member_joined", "verse_invite_accepted", "verse_join_declined"]) {
    assert.equal(bucketForEvent(type), "social", `${type} should file under Social`);
    assert.equal(isActionableEvent(type), false, `${type} should not be actionable`);
  }
});

check("mentions file under Mentions and are gated by the mentions setting", () => {
  assert.equal(bucketForEvent("mention"), "mentions");
  assert.equal(settingForEvent("mention"), "mentions");
});

check("accepting a join request tells the requester once; a decline tells them nothing", () => {
  // MAIN-B5 C5-3.04 (owner answers B1, B2): Accept makes the requester a
  // member at once and sends one `verse_join_accepted`; there is still no
  // `verse_join_approved`, and the decline notice is retired (silent).
  assert.equal(isKnownEventType("verse_join_approved"), false);
  assert.equal(bucketForEvent("verse_join_accepted"), "social");
  assert.equal(isActionableEvent("verse_join_accepted"), false);
  assert.equal(INBOX_EVENT_TYPES.verse_join_declined.retired, true);
  assert.deepEqual(actionsForEvent("verse_join_requested"), ["approve", "decline"]);
  assert.deepEqual(INBOX_EVENT_TYPES.verse_join_requested.actionLabels, { approve: "Accept", decline: "Decline" });
});

// ── 3. The legacy post/tweet surface is retired, not deleted ────────

check("legacy post/tweet events and the silent decline are marked retired but still renderable", () => {
  assert.deepEqual(
    [...RETIRED_EVENT_TYPES].sort(),
    ["post_commented", "post_liked", "tweet_liked", "tweet_replied", "verse_join_declined"]
  );
  for (const type of RETIRED_EVENT_TYPES) {
    assert.ok(isKnownEventType(type), `${type} must stay renderable for existing rows`);
  }
});

// ── 4. The model derives from the vocabulary ────────────────────────

check("inboxModel no longer carries its own bucket map", () => {
  const model = read("backend-logic/roraArch/models/inboxModel.js");
  assert.ok(!/const EVENT_BUCKET_MAP\s*=/.test(model),
    "inboxModel still declares EVENT_BUCKET_MAP; buckets must come from the vocabulary");
  assert.ok(model.includes("bucketForEvent"), "inboxModel must import bucketForEvent");
});

check("inboxService no longer carries its own setting map", () => {
  const service = read("backend-logic/roraArch/services/inboxService.js");
  assert.ok(!/const EVENT_TO_SETTING\s*=/.test(service),
    "inboxService still declares EVENT_TO_SETTING; categories must come from the vocabulary");
  assert.ok(service.includes("settingForEvent"), "inboxService must import settingForEvent");
});

check("createInboxEvent refuses an unknown event type before the DB sees it", () => {
  const model = read("backend-logic/roraArch/models/inboxModel.js");
  assert.ok(model.includes("isKnownEventType(eventType)"),
    "createInboxEvent must guard the event type locally, or a CHECK violation vanishes into a .catch()");
});

// ── 5. The SQL migration matches the vocabulary exactly ─────────────

check("the LATEST migration's CHECK lists exactly the vocabulary", () => {
  // `inbox_events.event_type` is CHECK-constrained, and adding a type to the
  // vocabulary without adding it there makes every insert fail with 23514 into
  // a fire-and-forget catch — which is exactly how three event types were
  // silently dead before the 2026-08-25 realignment.
  //
  // Reads the NEWEST migration that redefines the constraint rather than a
  // fixed filename: each new one supersedes the last, and pinning the old file
  // would make this check pass while the live constraint said something else.
  const sqlDir = path.join(repoRoot, "backend-logic/scripts/sql");
  const defining = fs.readdirSync(sqlDir)
    .filter((name) => name.endsWith(".sql"))
    .filter((name) => /add constraint inbox_events_valid_event_type/i
      .test(fs.readFileSync(path.join(sqlDir, name), "utf8")))
    .sort();

  assert.ok(defining.length > 0, "no migration defines inbox_events_valid_event_type");
  const latest = defining[defining.length - 1];
  let inSql = [];
  for (const name of defining) {
    const sql = fs.readFileSync(path.join(sqlDir, name), "utf8");
    if (sql.includes('pg_get_expr(conbin, conrelid)')) {
      // Phase 6 extends the catalog expression so Track A additions survive.
      // The disposable PostgreSQL proof executes this against every vocabulary
      // value; this check also keeps the source declaration in sync.
      const additions = [...sql.matchAll(/or event_type = ''([a-z_]+)''/g)].map(match => match[1]);
      assert.ok(additions.length, `${name}: unrecognized additive vocabulary migration`);
      inSql.push(...additions);
      continue;
    }
    const start = sql.toLowerCase().indexOf("add constraint inbox_events_valid_event_type");
    const block = sql.slice(start, sql.indexOf("]));", start));
    inSql = [...block.matchAll(/'([a-z_]+)'/g)].map(match => match[1])
      .filter(value => value !== "inbox_events_valid_event_type" && value !== "text");
  }

  assert.deepEqual(
    [...new Set(inSql)].sort(),
    [...INBOX_EVENT_TYPE_LIST].sort(),
    `${latest} and the vocabulary disagree`,
  );
});

check("the migration drops BOTH historical event_type constraints", () => {
  const sql = read("backend-logic/scripts/sql/2026-08-25_inbox_self_verse_realignment.sql");
  // Two overlapping CHECKs is what silently narrowed the vocabulary to their
  // intersection. Dropping only one leaves the trap in place.
  assert.ok(sql.includes("drop constraint if exists inbox_events_event_type_check"));
  assert.ok(sql.includes("drop constraint if exists inbox_events_valid_event_type"));
});

check("the migration's bucket CHECK lists exactly the buckets", () => {
  const sql = read("backend-logic/scripts/sql/2026-08-25_inbox_self_verse_realignment.sql");
  const block = sql.slice(
    sql.indexOf("add constraint inbox_events_valid_bucket"),
    sql.indexOf("Request-to-join for invite-only")
  );
  const inSql = [...block.matchAll(/'([a-z_]+)'/g)].map((m) => m[1]);
  assert.deepEqual([...inSql].sort(), [...INBOX_BUCKETS].sort());
});

// ── 6. The frontend registry mirrors the backend vocabulary ─────────

const registrySource = read("rora-frontend/src/main/inbox/inboxEventRegistry.js");

function parseFrontendRegistry() {
  const start = registrySource.indexOf("const EVENT_REGISTRY = {");
  const end = registrySource.indexOf("const FALLBACK_EVENT_META");
  const block = registrySource.slice(start, end);
  const entries = {};
  // Each top-level key is `  name: {` or `  name:          {` at two-space indent.
  const keyRe = /^ {2}([a-z_]+):\s*\{/gm;
  let match;
  const positions = [];
  while ((match = keyRe.exec(block)) !== null) {
    positions.push({ key: match[1], at: match.index });
  }
  for (let i = 0; i < positions.length; i += 1) {
    const body = block.slice(positions[i].at, positions[i + 1]?.at ?? block.length);
    entries[positions[i].key] = {
      bucket: body.match(/bucket:\s*"([a-z_]+)"/)?.[1] || null,
      actionable: /actionable:\s*true/.test(body),
      actions: body.match(/actions:\s*\[([^\]]*)\]/)?.[1]
        ?.split(",").map((v) => v.trim().replace(/"/g, "")).filter(Boolean) || [],
      retired: /retired:\s*true/.test(body),
    };
  }
  return entries;
}

const frontend = parseFrontendRegistry();

check("the frontend registry parses (guard against a silent no-op test)", () => {
  assert.ok(Object.keys(frontend).length >= 15,
    `parsed only ${Object.keys(frontend).length} frontend entries — the parser has drifted from the file`);
});

check("frontend and backend list the SAME event types", () => {
  assert.deepEqual(Object.keys(frontend).sort(), [...INBOX_EVENT_TYPE_LIST].sort());
});

check("frontend and backend agree on bucket, actionable and actions", () => {
  for (const type of INBOX_EVENT_TYPE_LIST) {
    const back = INBOX_EVENT_TYPES[type];
    const front = frontend[type];
    assert.equal(front.bucket, back.bucket, `${type}: bucket differs`);
    assert.equal(front.actionable, back.actionable === true, `${type}: actionable differs`);
    assert.deepEqual(front.actions, back.actions || [], `${type}: actions differ`);
    assert.equal(front.retired, back.retired === true, `${type}: retired differs`);
  }
});

check("the inbox row builds its buttons from the registry", () => {
  const item = read("rora-frontend/src/main/components/MainInboxItem.jsx");
  assert.ok(item.includes("getInboxEventActions"),
    "MainInboxItem must derive its action buttons from the registry");
  assert.ok(!/onAction\?\.\(event, "reject"\)/.test(item),
    "MainInboxItem still hardcodes a Reject button; a Verse invite would 400");
  assert.ok(!/onAction\?\.\(event, "accept"\)/.test(item),
    "MainInboxItem still hardcodes an Accept button");
});

check("every registry icon is imported by the row that renders it", () => {
  const item = read("rora-frontend/src/main/components/MainInboxItem.jsx");
  const iconMap = item.slice(item.indexOf("const ICON_MAP = {"), item.indexOf("export default"));
  for (const type of INBOX_EVENT_TYPE_LIST) {
    const icon = registrySource.match(
      new RegExp(`${type}:[\\s\\S]{0,220}?icon:\\s*"(\\w+)"`)
    )?.[1];
    assert.ok(icon, `${type} has no icon in the frontend registry`);
    assert.ok(new RegExp(`\\b${icon}\\b`).test(iconMap),
      `icon '${icon}' (${type}) is missing from MainInboxItem's ICON_MAP`);
  }
});

check("the filter tabs cover every bucket", () => {
  const tabs = [...registrySource.matchAll(/\{\s*key:\s*"([a-z]+)",\s*label:/g)].map((m) => m[1]);
  for (const bucket of INBOX_BUCKETS) {
    if (bucket === "platform") continue; // platform notices surface under All
    assert.ok(tabs.includes(bucket), `no filter tab for the '${bucket}' bucket`);
  }
});

// ── 7. Emission wiring: the new surfaces actually call the emitters ──

check("Verse post likes and comments emit inbox events", () => {
  const svc = read("backend-logic/roraArch/services/profileVerseLibraryService.js");
  assert.ok(svc.includes("emitVersePostLiked"), "toggleLike must notify the Verse owner");
  assert.ok(svc.includes("emitVersePostUnliked"), "an unlike must retract its notification");
  assert.ok(svc.includes("emitVersePostCommented"), "createComment must notify the Verse owner");
  assert.ok(svc.includes("emitMentionsFromText"), "Verse post comments must resolve @mentions");
});

check("a reply can find the comment author it is replying to", () => {
  const svc = read("backend-logic/roraArch/services/profileVerseLibraryService.js");
  const parentSelect = svc.match(/select\("id, verse_id, ([^"]*)parent_comment_id"\)/);
  assert.ok(parentSelect, "parent comment lookup not found");
  assert.ok(parentSelect[1].includes("user_id"),
    "the parent comment lookup must select user_id or a reply has no one to notify");
});

check("joining a Verse notifies its owner", () => {
  const verse = read("backend-logic/verseArch/verseService.js");
  const inboxSvc = read("backend-logic/roraArch/services/inboxService.js");
  assert.ok(inboxSvc.includes("export async function notifyVerseJoined"));
  // Both join paths must notify. `joinPath` is the discriminator each call
  // passes, so counting those counts call sites rather than the destructure
  // that precedes each one.
  const joinPaths = [...verse.matchAll(/joinPath:\s*"(\w+)"/g)].map((m) => m[1]);
  assert.ok(joinPaths.includes("direct_entry"), "direct Verse entry must notify the owner");
  assert.ok(joinPaths.includes("invite_accept"), "invite accept must notify the owner");
});

check("mentions resolve case-insensitively", () => {
  const identity = read("backend-logic/roraArch/models/identityModel.js");
  assert.ok(/export async function resolveUsernames/.test(identity),
    "identityModel must own the mention resolver");
  assert.ok(identity.includes("ilike"),
    "the resolver must be case-insensitive; an exact match misses every mixed-case handle");

  const content = read("backend-logic/roraArch/services/mainContentService.js");
  assert.ok(!content.includes("model.resolveUsernames("),
    "mainContentService still uses the exact-case resolver");
});

check("the join-request decision has exactly one authority", () => {
  const controller = read("backend-logic/roraArch/mainController.js");
  assert.ok(!/join-request(s)?\/(approve|decline)/.test(controller),
    "a second approve/decline route would bypass the inbox action's ownership check");
  assert.ok(controller.includes('router.post("/verses/:verseId/join-request"'));
  assert.ok(controller.includes('router.get("/messages/unread-summary"'),
    "the Messages dock badge needs its endpoint");
});

// ── Report ──────────────────────────────────────────────────────────

let failed = 0;
for (const result of results) {
  if (result.ok) {
    console.log(`  PASS  ${result.name}`);
  } else {
    failed += 1;
    console.log(`  FAIL  ${result.name}\n        ${result.message}`);
  }
}
console.log(`\n${results.length - failed}/${results.length} checks passed`);
process.exit(failed > 0 ? 1 : 0);
