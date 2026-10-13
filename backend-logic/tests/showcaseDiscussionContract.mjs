// Showcase Work discussion — adapter contract.
//
// Proves, from source truth, that the Round 2 discussion is a THIN adapter over
// the canonical shared comment store rather than a second comments system: no
// Showcase-owned table, no duplicated moderation policy, no anonymous write
// path, no per-comment author lookup, and a route surface that can only ever
// address a thread inside the Verse it named.

import assert from "node:assert/strict";
import fs from "node:fs";

const serviceSrc = fs.readFileSync(new URL("../verseArch/recipes/showcaseRuntimeService.js", import.meta.url), "utf8");
const routesSrc = fs.readFileSync(new URL("../verseArch/recipes/showcaseRoutes.js", import.meta.url), "utf8");
const sqlSrc = fs.readFileSync(new URL("../scripts/sql/2026-08-10_showcase_discussion_authority.sql", import.meta.url), "utf8");
const readerSrc = fs.readFileSync(new URL("../verseArch/recipes/readerRuntimeService.js", import.meta.url), "utf8");
const operationSrc = fs.readFileSync(new URL("../verseArch/recipes/discussionOperation.js", import.meta.url), "utf8");
const discussionUi = fs.readFileSync(
  new URL("../../rora-frontend/src/blocks/features/showcase/ShowcaseDiscussion.jsx", import.meta.url), "utf8");
const hookSrc = fs.readFileSync(
  new URL("../../rora-frontend/src/blocks/features/showcase/useShowcaseRuntime.js", import.meta.url), "utf8");

let passed = 0;
let failed = 0;

function check(name, run) {
  try {
    run();
    passed += 1;
    process.stdout.write(`  ✓ ${name}\n`);
  } catch (error) {
    failed += 1;
    process.stderr.write(`  ✗ ${name}\n      ${error?.message || error}\n`);
  }
}

check("storage is the canonical shared comment table, not a Showcase-owned one", () => {
  assert.ok(serviceSrc.includes('from("rora_comments")'), "reads the shared store");
  assert.ok(sqlSrc.includes("public.rora_comments"), "writes the shared store");
  // No new table, view or type is created anywhere in the migration.
  assert.equal(/CREATE\s+(TABLE|MATERIALIZED\s+VIEW|VIEW|TYPE)/i.test(sqlSrc), false,
    "the discussion migration must create no storage of its own");
  for (const forbidden of ["showcase_comments", "showcase_threads", "showcase_discussion_rows"]) {
    assert.equal(serviceSrc.includes(forbidden), false, `invented store ${forbidden}`);
    assert.equal(sqlSrc.includes(forbidden), false, `invented store ${forbidden}`);
  }
});

check("moderation and block lists are the SHARED primitives, not a second policy", () => {
  assert.ok(serviceSrc.includes('import { filterComments, moderateSharedContent } from "../../moderationArch/moderationHooks.js"'));
  assert.ok(serviceSrc.includes('import { getBidirectionalBlockedIds } from "../../roraArch/models/blockModel.js"'));
  assert.ok(serviceSrc.includes('moderateSharedContent("comment"'), "the shared comment moderation hook is used");
  // Reader's own helpers are never imported — the visual and functional layers
  // stay separate even though the store is shared.
  assert.equal(serviceSrc.includes("readerRuntimeService"), false, "no Reader service import");
  assert.equal(discussionUi.includes("verse-reader"), false, "no Reader stylesheet import");
  assert.equal(/\brd-[a-z]/.test(discussionUi), false, "no Reader class vocabulary in the Showcase skin");
});

check("native adapters retain their own RPCs through the shared operation boundary", () => {
  assert.ok(readerSrc.includes('recipe: "reader"'), "Reader selects its own native authority");
  assert.ok(operationSrc.includes("create_reader_comment_v1"), "legacy Reader RPC remains authoritative");
  assert.ok(operationSrc.includes("create_showcase_comment_v1"), "legacy Showcase RPC remains authoritative");
  assert.equal(serviceSrc.includes("create_reader_comment_v1"), false, "Showcase must not call Reader's RPC");
});

check("every read and write re-proves the WORK's own visibility", () => {
  for (const fn of ["listShowcaseDiscussion", "createShowcaseDiscussionComment"]) {
    const body = serviceSrc.slice(serviceSrc.indexOf(`export async function ${fn}`));
    const scoped = body.slice(0, body.indexOf("\n}\n") + 3);
    assert.ok(scoped.includes("resolveShowcaseRuntimeAuthority"), `${fn} resolves Showcase authority`);
    assert.ok(scoped.includes("fetchWorkRow(context, workId)"), `${fn} re-proves the Work is readable`);
  }
  // fetchWorkRow is the fail-closed gate: same Verse, same visibility policy.
  const gate = serviceSrc.slice(serviceSrc.indexOf("async function fetchWorkRow"));
  assert.ok(gate.includes("evaluateSelfVersePostVisibility"));
  assert.ok(gate.includes("SHOWCASE_WORK_NOT_FOUND"), "a denied Work is indistinguishable from a missing one");
});

check("there is NO per-Work discussion flag, so existing Works need no backfill", () => {
  assert.equal(serviceSrc.includes("discussionEnabled"), false, "eligibility is visibility, not a stored flag");
  assert.equal(sqlSrc.includes("discussionEnabled"), false);
  assert.ok(sqlSrc.includes("no backfill is required"), "the decision is recorded in the migration");
});

check("both routes require authentication and take the Work id from the PATH", () => {
  assert.ok(routesSrc.includes('router.get(\n  "/:id/showcase/works/:workId/discussion",\n  requireAuth,'));
  assert.ok(routesSrc.includes('router.post(\n  "/:id/showcase/works/:workId/discussion",\n  requireAuth,'));
  // No anonymous/public discussion route exists at all.
  const publicBlock = routesSrc.slice(routesSrc.indexOf('router.get("/showcase/public'), routesSrc.indexOf("/:id/showcase/runtime"));
  assert.equal(publicBlock.includes("discussion"), false, "the public boundary exposes no thread");
  assert.equal(routesSrc.includes('optionalAuth,\n  publicRateLimit("showcase-public", 60, 60), async (req, res) => {\n    try {\n      const result = await listShowcaseDiscussion'), false);
});

check("the write route accepts content and the optional paired operation key only", () => {
  const post = routesSrc.slice(routesSrc.indexOf('router.post(\n  "/:id/showcase/works/:workId/discussion"'));
  assert.ok(post.includes('new Set(["text", "parentId", "operationId"])'), "exact-key validation");
  assert.ok(post.includes('nativeDiscussionOperation(req, "showcase_wall")'), "operation header/body pairing is enforced");
  assert.ok(post.includes("SHOWCASE_COMMENT_INVALID"));
  // The actor is never read from the body.
  assert.equal(/req\.body\?\.(userId|actorId|subaccountId|authorId)/.test(post), false,
    "identity must come from the session, never the payload");
});

check("author identity is batched and safe-projected — no N+1, no private fields", () => {
  const loader = serviceSrc.slice(serviceSrc.indexOf("async function loadCommentAuthors"));
  const scoped = loader.slice(0, loader.indexOf("\n}\n") + 3);
  // Exactly two queries for the whole page, issued together.
  assert.ok(scoped.includes("Promise.all"), "the two identity reads are batched");
  assert.equal((scoped.match(/supabase\.from\(/g) || []).length, 2, "two reads for the whole page");
  assert.ok(scoped.includes("projectArtist("), "reuses the existing allowlist projection");
  // The projection is an allowlist, so these cannot travel even by accident.
  const projector = serviceSrc.slice(serviceSrc.indexOf("function projectShowcaseComment"));
  const projected = projector.slice(0, projector.indexOf("\n}\n") + 3);
  for (const forbidden of ["email", "auth_", "password", "storagePath", "profiledata"]) {
    assert.equal(projected.includes(forbidden), false, `comment projection leaks ${forbidden}`);
  }
});

check("the thread payload is bounded and paginated", () => {
  assert.ok(serviceSrc.includes("const DISCUSSION_PAGE_MAX = 20"));
  assert.ok(serviceSrc.includes("const DISCUSSION_REPLY_FANOUT = 100"));
  assert.ok(serviceSrc.includes("const DISCUSSION_TEXT_MAX = 2000"));
  assert.ok(serviceSrc.includes("encodeDiscussionCursor"), "load-more is cursor based");
  assert.ok(serviceSrc.includes("SHOWCASE_DISCUSSION_CURSOR_INVALID"), "a forged cursor is rejected");
});

check("the surface fetches a thread only for an open Work, and never polls", () => {
  assert.ok(hookSrc.includes("if (!workId || isPublic) { setDiscussion(EMPTY_DISCUSSION); return; }"),
    "no open Work means no thread request");
  for (const forbidden of ["setInterval", "setTimeout(fetchDiscussion", "EventSource", "WebSocket"]) {
    assert.equal(hookSrc.includes(forbidden), false, `discussion must not ${forbidden}`);
  }
  // The draft survives a failed post.
  const post = hookSrc.slice(hookSrc.indexOf("const postDiscussionComment"));
  const scoped = post.slice(0, post.indexOf("}, [base"));
  assert.ok(scoped.includes("busy: false, error:"), "a failure reports and keeps the draft");
  assert.equal(scoped.includes('text: "" }));\n    } catch'), false, "a failure must not clear the draft");
});

check("comment text is rendered as text, never as markup", () => {
  assert.equal(discussionUi.includes("dangerouslySetInnerHTML"), false);
  assert.ok(discussionUi.includes("{comment.text}"), "text is a plain React child");
});

check("the migration is service_role only and creates no anonymous path", () => {
  assert.ok(sqlSrc.includes("SECURITY DEFINER"));
  assert.ok(sqlSrc.includes("SET search_path = public, pg_temp"), "search_path is pinned");
  assert.ok(sqlSrc.includes("REVOKE ALL ON FUNCTION public.create_showcase_comment_v1"));
  assert.ok(/GRANT EXECUTE ON FUNCTION public\.create_showcase_comment_v1[^;]*TO service_role;/.test(sqlSrc));
  assert.equal(/GRANT[^;]*create_showcase_comment_v1[^;]*TO (anon|authenticated)/.test(sqlSrc), false);
});

check("the Work view counter reuses the applied shared primitive", () => {
  // `rora_posts.view_count` + `record_post_view` already exist and are LIVE —
  // Showcase adds no counter, no column and no migration of its own.
  assert.ok(serviceSrc.includes("verseModel.recordPostView("), "uses the shared primitive");
  assert.equal(/CREATE .*view_count/i.test(sqlSrc), false, "no Showcase-owned counter column");
  for (const invented of ["showcase_views", "showcase_view_count", "record_showcase_view"]) {
    assert.equal(serviceSrc.includes(invented), false, `invented counter ${invented}`);
  }
  // a view is gated by the SAME read authority as everything else
  const fn = serviceSrc.slice(serviceSrc.indexOf("export async function recordShowcaseWorkView"));
  const scoped = fn.slice(0, fn.indexOf("\n}\n") + 3);
  assert.ok(scoped.includes("resolveShowcaseRuntimeAuthority"));
  assert.ok(scoped.includes("fetchWorkRow(context, workId)"),
    "a Work the viewer cannot read must not have its count moved");
  // and the route is an explicit authenticated POST, never a read
  assert.ok(routesSrc.includes('"/:id/showcase/works/:workId/view",\n  requireAuth,'));
  assert.ok(routesSrc.includes('rateLimit("showcase-view"'), "view writes are rate limited");
});

check("the surface records a view only when a Work is opened", () => {
  assert.ok(hookSrc.includes("if (!workId || isPublic || !ready) return;"),
    "no open Work means no view call");
  assert.ok(hookSrc.includes("viewedRef.current.has(String(workId))"),
    "one call per Work per session");
  // the collection never records views
  const plate = fs.readFileSync(
    new URL("../../rora-frontend/src/blocks/features/showcase/ShowcaseWorkPlate.jsx", import.meta.url), "utf8");
  assert.equal(plate.includes("/view"), false, "a plate must not record a view");
});

process.stdout.write(`\nShowcase discussion adapter contract — ${passed}/${passed + failed} passed\n`);
if (failed > 0) process.exitCode = 1;
