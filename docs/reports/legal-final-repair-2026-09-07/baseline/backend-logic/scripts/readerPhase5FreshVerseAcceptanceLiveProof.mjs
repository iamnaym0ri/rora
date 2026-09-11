// Reader recipe (editorial_journal.reader) - Phase 5 fresh-verse acceptance live proof.
//
// This runs against the real Supabase configured in backend-logic/.env and
// cleans up every row it writes. It exercises the real create/enter/post
// handlers where practical, plus Resource Core and public share resolution.
//
// Run from backend-logic/: node scripts/readerPhase5FreshVerseAcceptanceLiveProof.mjs

import { supabase } from "../shared/db.js";
import {
  createVerseInstance,
  verse as enterVerse,
  createAestheticPost,
  updateAestheticPost,
  getFeed,
  getFeedItem,
} from "../verseArch/verseService.js";
import { createResource, listResources } from "../verseArch/resources/verseResourceService.js";
import { resolveShare } from "../shareArch/shareService.js";
import { SHARE_TYPES } from "../shareArch/shareTypes.js";

const OWNER_USER_ID = 28;
const VISITOR_USER_ID = null;
const stamp = Date.now().toString(36);
const slug = `reader-p5-${stamp}`;
const workTitle = "A Field Guide to Quiet Archives";
const privateTitle = "Private Reader Draft";

const ownerUser = {
  id: OWNER_USER_ID,
  username: "reader_phase5_owner",
  name: "Reader Phase 5 Owner",
  pfp: null,
  banner: null,
  bio: null,
};

const steps = [];
const touchedPostIds = new Set();
let verseId = null;
let publicPostId = null;
let privatePostId = null;

function ok(label, condition, detail = "") {
  const pass = Boolean(condition);
  steps.push({ label, pass });
  process.stdout.write(`${pass ? "[PASS]" : "[FAIL]"} ${label}${detail ? ` - ${detail}` : ""}\n`);
}

function makeRes() {
  return {
    locals: {},
    statusCode: 200,
    headers: {},
    payload: undefined,
    setHeader(name, value) {
      this.headers[name] = value;
      return this;
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.payload = payload;
      return this;
    },
  };
}

function makeRuntimeContext(id, userId = OWNER_USER_ID) {
  return {
    userId,
    verseType: "aesthetic_club",
    verseId: Number(id),
    mode: "self-verse",
    source: {
      userIdFrom: userId == null ? "absent" : "auth",
      verseTypeFrom: "phase5-proof",
      verseIdFrom: "phase5-proof",
    },
    subaccount: null,
    manifest: null,
  };
}

function makeReq({ method = "POST", originalUrl = "/", body = {}, query = {}, params = {}, user = ownerUser, ctx = null, files = [] } = {}) {
  return {
    headers: { "x-request-id": `reader-phase5-${stamp}` },
    method,
    originalUrl,
    body,
    query,
    params,
    user,
    files,
    verseCtx: ctx,
  };
}

function allObjects(value, out = []) {
  if (!value || typeof value !== "object") return out;
  if (!Array.isArray(value)) out.push(value);
  for (const child of Array.isArray(value) ? value : Object.values(value)) {
    if (child && typeof child === "object") allObjects(child, out);
  }
  return out;
}

function findPayloadObjectById(payload, id) {
  const target = String(id);
  return allObjects(payload).find((obj) => String(obj.id ?? obj.postId ?? obj.post_id ?? "") === target) || null;
}

async function callCreateVerse() {
  const res = makeRes();
  await createVerseInstance(
    makeReq({
      originalUrl: "/verses/create",
      body: {
        template_key: "aesthetic_club",
        builder_config: {
          name: "Reader Phase Five Live Proof",
          slug,
          tagline: "A small live Reader archive proof.",
          description: "A quiet archive for testing first-use Reader publishing.",
          privacy: "public",
          hero: { type: "palette", value: "#c2a35e" },
          archetype: "editorial_journal",
          recipe: "reader",
          variant: "research_archive",
          recipeStarter: "research_archive",
          tone: "archival",
        },
      },
    }),
    res
  );
  if (res.statusCode !== 201) {
    throw new Error(`createVerseInstance failed (${res.statusCode}): ${JSON.stringify(res.payload)}`);
  }
  return res.payload;
}

async function callEnterVerse(createdVerseId) {
  const res = makeRes();
  await enterVerse(
    makeReq({
      originalUrl: `/verses/enter/${createdVerseId}`,
      params: { verseId: String(createdVerseId) },
      body: { verseName: slug },
      ctx: makeRuntimeContext(createdVerseId),
    }),
    res
  );
  if (res.statusCode !== 200) {
    throw new Error(`enterVerse failed (${res.statusCode}): ${JSON.stringify(res.payload)}`);
  }
  return res.payload;
}

async function createReference(payload) {
  const out = await createResource({ verseId, userId: OWNER_USER_ID }, payload, null);
  if (!out.ok) throw new Error(`createResource failed: ${out.code || ""} ${out.error || ""}`.trim());
  return out.resource;
}

async function callCreateWork({ visibility = "public", title = workTitle, excerpt = "A public note for the Reader Phase 5 proof.", resourceIds = [] } = {}) {
  const res = makeRes();
  await createAestheticPost(
    makeReq({
      originalUrl: "/verses/aesthetic/posts/create",
      body: {
        meta: {
          verseId,
          verseType: "aesthetic_club",
          caption: "This body-lite text stands in for the first Reader work.",
          visibility,
          hashtags: ["papers"],
          contentFamily: "text_only",
          layoutFamily: "column",
          focusMode: "reader",
          reader: {
            kind: "work",
            title,
            excerpt,
            topic: "Papers",
            featured: false,
            sourceLabel: "Phase 5 proof",
            resourceIds,
          },
        },
      },
      ctx: makeRuntimeContext(verseId),
    }),
    res
  );
  if (!res.payload?.ok) {
    throw new Error(`createAestheticPost failed (${res.statusCode}): ${JSON.stringify(res.payload)}`);
  }
  touchedPostIds.add(Number(res.payload.postId));
  return res.payload;
}

async function callUpdateWork(postId, resourceIds) {
  const res = makeRes();
  await updateAestheticPost(
    makeReq({
      originalUrl: "/verses/aesthetic/posts/update",
      body: {
        meta: {
          postId,
          verseId,
          verseType: "aesthetic_club",
          caption: "Updated body-lite text after the first edit.",
          visibility: "public",
          hashtags: ["papers"],
          contentFamily: "text_only",
          layoutFamily: "column",
          focusMode: "reader",
          reader: {
            excerpt: "Updated public excerpt for share previews.",
            featured: true,
            resourceIds,
          },
        },
      },
      ctx: makeRuntimeContext(verseId),
    }),
    res
  );
  if (!res.payload?.ok) {
    throw new Error(`updateAestheticPost failed (${res.statusCode}): ${JSON.stringify(res.payload)}`);
  }
  return res.payload;
}

async function callFeed() {
  const res = makeRes();
  await getFeed(
    makeReq({
      method: "GET",
      originalUrl: "/verses/feed",
      query: { verseType: "aesthetic_club", verseId: String(verseId), contentFamily: "text_only", limit: "20" },
      ctx: makeRuntimeContext(verseId),
    }),
    res
  );
  if (res.statusCode !== 200) throw new Error(`getFeed failed (${res.statusCode}): ${JSON.stringify(res.payload)}`);
  return res.payload;
}

async function callFeedItem(postId) {
  const res = makeRes();
  await getFeedItem(
    makeReq({
      method: "GET",
      originalUrl: "/verses/feed/item",
      query: { postId: String(postId), verseType: "aesthetic_club", verseId: String(verseId) },
      ctx: makeRuntimeContext(verseId),
    }),
    res
  );
  if (res.statusCode !== 200) throw new Error(`getFeedItem failed (${res.statusCode}): ${JSON.stringify(res.payload)}`);
  return res.payload;
}

async function cleanup() {
  if (!verseId) return 0;

  const postIds = [...touchedPostIds].filter((id) => Number.isFinite(id));
  if (postIds.length) {
    await supabase.from("verse_embedding_jobs").delete().in("post_id", postIds);
    await supabase.from("rora_posts").delete().in("id", postIds);
  }

  const byVerseTables = [
    "verse_resource_links",
    "verse_resources",
    "verse_chat_channels",
    "verse_chat_rooms",
    "verse_owner_audit_events",
    "verse_recipe_instances",
    "verse_sub_accounts",
    "verse_memberships",
    "verses",
  ];
  for (const table of byVerseTables) {
    await supabase.from(table).delete().eq("verse_id", verseId);
  }

  let residue = 0;
  if (postIds.length) {
    const { count: jobCount } = await supabase
      .from("verse_embedding_jobs")
      .select("*", { count: "exact", head: true })
      .in("post_id", postIds);
    const { count: postCount } = await supabase
      .from("rora_posts")
      .select("*", { count: "exact", head: true })
      .in("id", postIds);
    residue += Number(jobCount || 0) + Number(postCount || 0);
    process.stdout.write(`${Number(jobCount || 0) === 0 ? "[PASS]" : "[FAIL]"} residue verse_embedding_jobs: ${jobCount || 0}\n`);
    process.stdout.write(`${Number(postCount || 0) === 0 ? "[PASS]" : "[FAIL]"} residue rora_posts: ${postCount || 0}\n`);
  }

  for (const table of byVerseTables) {
    const { count } = await supabase
      .from(table)
      .select("*", { count: "exact", head: true })
      .eq("verse_id", verseId);
    residue += Number(count || 0);
    process.stdout.write(`${Number(count || 0) === 0 ? "[PASS]" : "[FAIL]"} residue ${table}: ${count || 0}\n`);
  }

  return residue;
}

async function main() {
  const created = await callCreateVerse();
  verseId = Number(created?.verse?.verse_id);
  ok("create: fresh Reader verse created through create handler", Number.isFinite(verseId) && verseId > 0, `verseId=${verseId}`);
  ok("create: response recipeKey is reader", created?.verse?.recipeKey === "reader");
  ok("create: recipe instance response is reader", created?.recipe_instance?.recipe_key === "reader");

  const { data: recipeInstance } = await supabase
    .from("verse_recipe_instances")
    .select("id, archetype_key, recipe_key, variant_key, starter_key, status")
    .eq("verse_id", verseId)
    .eq("status", "active")
    .maybeSingle();
  ok("persist: active verse_recipe_instances row exists", recipeInstance?.recipe_key === "reader", recipeInstance?.id ? `id=${recipeInstance.id}` : "");

  const entered = await callEnterVerse(verseId);
  const enteredManifest = entered?.verse?.manifest;
  const features = entered?.verse?.routes?.feed?.features || [];
  ok("enter: manifest.recipe.key is reader", enteredManifest?.recipe?.key === "reader");
  ok("enter: readerArchive is the runtime feature", features.length === 1 && features[0]?.type === "readerArchive");
  ok("enter: generic feed/chat surfaces are absent", !features.some((f) => f?.type === "feed") && !entered?.verse?.routes?.messages);

  const publicLink = await createReference({
    resource_type: "link",
    title: "Reader Phase 5 Source Link",
    description: "A public source link for the fresh Reader proof.",
    url: "https://example.com/reader-phase5",
    visibility: "public",
    scope_type: "verse",
  });
  const membersNote = await createReference({
    resource_type: "text",
    title: "Reader Phase 5 Member Note",
    description: "A members-only supporting note.",
    visibility: "members",
    metadata: { body: "This note should not appear to anonymous visitors." },
    scope_type: "verse",
  });
  ok("references: owner created public link reference", publicLink?.resourceType === "link" && publicLink?.id);
  ok("references: owner created members-only text note", membersNote?.resourceType === "text" && membersNote?.id);

  const ownerResources = await listResources({ verseId, userId: OWNER_USER_ID }, { scope_type: "verse", limit: 20 });
  const visitorResources = await listResources({ verseId, userId: VISITOR_USER_ID }, { scope_type: "verse", limit: 20 });
  ok("references: owner shelf sees both references", ownerResources.ok && ownerResources.resources.length >= 2);
  ok("visitor: public shelf hides members-only reference", visitorResources.ok
    && visitorResources.resources.some((r) => r.id === publicLink.id)
    && !visitorResources.resources.some((r) => r.id === membersNote.id));

  const createdWork = await callCreateWork({ resourceIds: [publicLink.id, membersNote.id] });
  publicPostId = Number(createdWork.postId);
  ok("publish: owner published first Reader work", Number.isFinite(publicPostId) && publicPostId > 0, `postId=${publicPostId}`);
  ok("publish: create response preserves attached references", (createdWork.post?.metadata?.reader?.resourceIds || []).length === 2);

  const privateWork = await callCreateWork({
    visibility: "private",
    title: privateTitle,
    excerpt: "A private draft used to prove share denial.",
    resourceIds: [],
  });
  privatePostId = Number(privateWork.postId);
  ok("permissions: owner can create a private Reader work", Number.isFinite(privatePostId) && privatePostId > 0, `postId=${privatePostId}`);

  const updatedWork = await callUpdateWork(publicPostId, [publicLink.id]);
  ok("edit: Reader work edit preserves title", updatedWork.post?.metadata?.reader?.title === workTitle);
  ok("feature: edit toggles featured on", updatedWork.post?.metadata?.reader?.featured === true);
  ok("attach: edit can remove one attached reference", (updatedWork.post?.metadata?.reader?.resourceIds || []).length === 1);

  const feed = await callFeed();
  const feedWork = findPayloadObjectById(feed, publicPostId);
  ok("feed: Reader work appears in feed/latest payload", feedWork?.reader?.title === workTitle || feedWork?.metadata?.reader?.title === workTitle);
  ok("feed: visibility projection is available", feedWork?.visibility === "public");

  const feedItem = await callFeedItem(publicPostId);
  const itemPost = feedItem?.post || findPayloadObjectById(feedItem, publicPostId);
  ok("focusPostId: feed item carries reader title", itemPost?.reader?.title === workTitle || itemPost?.metadata?.reader?.title === workTitle);
  ok("focusPostId: feed item carries attached resource id only", Array.isArray(itemPost?.reader?.resourceIds || itemPost?.metadata?.reader?.resourceIds));

  const sharePayload = await resolveShare({ type: SHARE_TYPES.VERSE_POST, id: String(publicPostId) });
  ok("share: public work share title uses Reader title", sharePayload?.title === workTitle);
  ok("share: public work share description uses Reader excerpt", String(sharePayload?.description || "").includes("Updated public excerpt"));
  ok("share: public work destination keeps focusPostId", JSON.stringify(sharePayload?.destination || {}).includes("focusPostId"));

  let privateShareBlocked = false;
  try {
    await resolveShare({ type: SHARE_TYPES.VERSE_POST, id: String(privatePostId) });
  } catch (err) {
    privateShareBlocked = err?.status === 403 || /private|not public|not shareable|blocked/i.test(String(err?.message || err?.code || ""));
  }
  ok("share: private work is not shareable", privateShareBlocked);
}

main()
  .catch((err) => {
    process.stderr.write(`\n[CRASH] ${err?.stack || err?.message || err}\n`);
    steps.push({ label: "run", pass: false });
  })
  .finally(async () => {
    const residue = await cleanup().catch((err) => {
      process.stderr.write(`[CLEANUP-CRASH] ${err?.stack || err?.message || err}\n`);
      return 1;
    });
    const passed = steps.filter((step) => step.pass).length;
    const allPass = steps.every((step) => step.pass) && residue === 0;
    process.stdout.write(`\nReader Phase 5 fresh-verse acceptance live proof - ${passed}/${steps.length} checks passed, residue=${residue}\n`);
    process.stdout.write(`${allPass ? "GREEN" : "NOT GREEN"}\n`);
    process.exit(allPass ? 0 : 1);
  });
