// Track A / A2a — outreach drafts: contract, service, guard and flags.
//
// Fully offline. The service and guard are built from their injectable
// factories against an in-memory model that mirrors the SQL semantics that
// matter here — every transition is conditional on `status = 'active'`, a bind
// is conditional on an unbound active row, and nothing can be deleted. The
// real-database proof of the same semantics (and of the migration) is
// `tests/outreachDrafts.pgproof.mjs`.

import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";

process.env.RORA_DATA_KEY_ACTIVE = "t1";
process.env.RORA_DATA_KEY_T1 = randomBytes(32).toString("base64");

const contract = await import("../verseArch/outreach/outreachDraftContract.js");
const { makeOutreachDraftService, STALE_RESERVATION_MS } = await import("../verseArch/outreach/outreachDraftService.js");
const { makeOutreachDraftGuard, verseIdInList } = await import("../verseArch/outreach/outreachDraftGuard.js");
const flags = await import("../verseArch/outreach/outreachDraftFlags.js");
const { inviteTokenHash } = await import("../roraArch/contracts/inviteToken.js");
const { versePreviewAccess } = await import("../verseArch/contracts/versePreviewAccess.js");

const DAY = 24 * 60 * 60 * 1000;
const OPERATOR = 7;
const iso = (ms) => new Date(ms).toISOString();
const silentLogger = { info() {}, warn() {}, error() {} };

// ── fakes ───────────────────────────────────────────────────────────────────

function makeWorld({ start = Date.parse("2026-09-21T12:00:00Z") } = {}) {
  let clock = start;
  const now = () => clock;
  const advance = (ms) => { clock += ms; };
  const drafts = new Map();
  const verses = new Map();
  let nextDraftId = 1;
  const clone = (row) => (row ? { ...row } : null);
  const failures = { insert: null, bind: 0, transition: null, probe: null };
  const discards = [];

  const model = {
    async probeDraftTable() { if (failures.probe) throw failures.probe; return true; },
    async insertReservation(row) {
      if (failures.insert) throw failures.insert;
      for (const existing of drafts.values()) {
        if (existing.verse_slug === row.verse_slug || existing.preview_token_hash === row.preview_token_hash) {
          throw Object.assign(new Error("duplicate"), { code: "23505" });
        }
      }
      const created = now();
      const draft = {
        id: nextDraftId++, verse_id: null, ...row, status: "active",
        created_at: iso(created), expires_at: iso(created + 30 * DAY), ended_at: null, ended_reason: null,
      };
      drafts.set(draft.id, draft);
      return clone(draft);
    },
    async bindVerse({ draftId, verseId }) {
      if (failures.bind > 0) { failures.bind -= 1; throw new Error("bind unavailable"); }
      const draft = drafts.get(draftId);
      if (!draft || draft.status !== "active" || draft.verse_id != null) return null;
      draft.verse_id = verseId;
      return clone(draft);
    },
    // Check-and-set with no await in between: atomic, like the SQL update.
    async transitionDraft({ draftId, toStatus, reason, endedAt }) {
      if (failures.transition) throw failures.transition;
      const draft = drafts.get(Number(draftId));
      if (!draft || draft.status !== "active") return null;
      Object.assign(draft, { status: toStatus, ended_reason: reason, ended_at: endedAt });
      return clone(draft);
    },
    async fetchDraftByTokenHash(hash) {
      for (const draft of drafts.values()) if (draft.preview_token_hash === hash) return clone(draft);
      return null;
    },
    async fetchDraftById(id) { return clone(drafts.get(Number(id))); },
    async listDraftsByCreator(userId) {
      return [...drafts.values()].filter((d) => d.created_by_user_id === userId).reverse().map(clone);
    },
    async listOverdueActive({ nowIso }) {
      return [...drafts.values()].filter((d) => d.status === "active" && d.expires_at <= nowIso).map(clone);
    },
    async listStaleUnbound({ beforeIso }) {
      return [...drafts.values()].filter((d) => d.status === "active" && d.verse_id == null && d.created_at < beforeIso).map(clone);
    },
    async listRecentlyEnded({ sinceIso }) {
      return [...drafts.values()].filter((d) => ["expired", "discarded"].includes(d.status) && d.ended_at >= sinceIso).map(clone);
    },
    async listRedactableNames({ beforeIso, limit = 500 }) {
      return [...drafts.values()]
        .filter((d) => d.status !== "active" && d.ended_at && d.ended_at < beforeIso
          && d.community_public_name !== "(removed)")
        .slice(0, limit)
        .map(clone);
    },
    // Conditional, exactly like the SQL update: active rows and already
    // redacted rows match nothing and change nothing.
    async redactCommunityName({ draftId }) {
      const draft = drafts.get(Number(draftId));
      if (!draft || draft.status === "active" || draft.community_public_name === "(removed)") return null;
      draft.community_public_name = "(removed)";
      return clone(draft);
    },
    async listExcludedDraftCoordinates() {
      return [...drafts.values()].filter((d) => d.status !== "claimed").map((d) => ({ verse_id: d.verse_id, verse_slug: d.verse_slug }));
    },
    async findUnclaimedDraftForVerse({ verseId, verseSlug }) {
      return [...drafts.values()].find((d) => d.status !== "claimed"
        && ((verseId && d.verse_id === verseId) || (verseSlug && d.verse_slug === verseSlug))) || null;
    },
  };
  // No delete of any kind exists on the model — a hard delete is not expressible.

  const TERMINAL = new Set(["archived", "discarded", "deleted", "removed"]);
  const createVerse = ({ slug, ownerUserId = OPERATOR }) => {
    const verse = { verse_id: 100 + verses.size, slug, status: "active", owner_user_id: ownerUserId, visibility: "invite_only" };
    verses.set(verse.verse_id, verse);
    return verse;
  };
  const fetchVerseById = async (id, { includeTerminal = false } = {}) => {
    const verse = verses.get(Number(id));
    if (!verse) return null;
    if (!includeTerminal && TERMINAL.has(verse.status)) return null;
    return { ...verse };
  };
  const fetchVerseBySlug = async (slug) => {
    for (const verse of verses.values()) if (verse.slug === slug) return { verse_id: verse.verse_id };
    return null;
  };
  // The lifecycle authority's contract: owner-gated, status-only, idempotent.
  const discardVerse = async ({ verseId, actorUserId, origin, detail }) => {
    const verse = verses.get(Number(verseId));
    if (!verse) return { ok: false, code: "verse_not_found" };
    if (Number(verse.owner_user_id) !== Number(actorUserId)) return { ok: false, code: "not_verse_owner" };
    // Idempotent, exactly like `verseLifecycleService.discardVerse`.
    if (verse.status === "discarded") return { ok: true, changed: false };
    discards.push({ verseId, actorUserId, origin, detail });
    verse.status = "discarded";
    return { ok: true, changed: true };
  };

  let guardInvalidations = 0;
  const service = makeOutreachDraftService({
    model, discardVerse, fetchVerseById, fetchVerseBySlug, now,
    sleep: async () => {},
    logger: silentLogger,
    onDraftSetChanged: () => { guardInvalidations += 1; },
  });
  return {
    now, advance, drafts, verses, model, failures, discards, service, createVerse,
    guardInvalidations: () => guardInvalidations,
  };
}

async function reserveAndBind(world, { communityName = "Salt Line Writers", recipeKey = "editorial_journal.reader" } = {}) {
  const reserved = await world.service.reserveDraft({ operatorUserId: OPERATOR, communityName, recipeKey });
  expect(reserved.ok).toBe(true);
  const verse = world.createVerse({ slug: reserved.draft.verse_slug });
  const bound = await world.service.bindDraftVerse({ draft: reserved.draft, verseId: verse.verse_id });
  expect(bound.ok).toBe(true);
  return { ...reserved, verse, draft: bound.draft };
}

// ── token ───────────────────────────────────────────────────────────────────

describe("preview token", () => {
  it("is 32 random bytes base64url, hashed under its OWN domain, with a six-character tail", () => {
    const token = contract.generatePreviewToken();
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(contract.isWellFormedPreviewToken(token)).toBe(true);
    expect(contract.previewTokenTail(token)).toBe(token.slice(-6));
    const hash = contract.previewTokenHash(token);
    expect(hash).toBeTruthy();
    expect(hash).toBe(contract.previewTokenHash(token));
    // Domain separation: the same bytes are a different lookup as an invite.
    expect(hash).not.toBe(inviteTokenHash(token));
    expect(contract.PREVIEW_TOKEN_LOOKUP_LABEL).not.toBe("verse_invite");
  });

  it("rejects malformed tokens before any lookup", () => {
    for (const bad of ["", "short", `${"a".repeat(42)}!`, "a".repeat(44), null, 12, `${"a".repeat(42)}/`]) {
      expect(contract.isWellFormedPreviewToken(bad)).toBe(false);
    }
  });

  it("seals the raw token bound to the draft's slug; another slug cannot open it", () => {
    const token = contract.generatePreviewToken();
    const sealed = contract.sealPreviewToken({ token, verseSlug: "d-bcdfghjk" });
    expect(sealed).not.toContain(token);
    expect(contract.revealPreviewToken({ sealed, verseSlug: "d-bcdfghjk" })).toBe(token);
    expect(() => contract.revealPreviewToken({ sealed, verseSlug: "d-zzzzzzzz" })).toThrow();
    const columns = contract.previewTokenColumns({ token, verseSlug: "d-bcdfghjk" });
    expect(Object.values(columns).some((value) => value === token)).toBe(false);
  });

  it("builds the canonical recipient path /p/:token", () => {
    expect(contract.previewPath("abc")).toBe("/p/abc");
  });
});

// ── neutral slug and inputs ─────────────────────────────────────────────────

describe("neutral slug and draft inputs", () => {
  it("generates d- plus eight consonants, never derived from a name", () => {
    for (let i = 0; i < 200; i += 1) {
      const slug = contract.generateDraftSlug();
      expect(slug).toMatch(contract.DRAFT_SLUG_PATTERN);
      expect(slug).toMatch(/^d-[bcdfghjklmnpqrstvwxz]{8}$/);
    }
  });

  it("accepts only the public name, one of the three recipes and a description", () => {
    const ok = contract.readDraftIdentity({ name: " Salt Line ", recipeHint: "gallery_showcase.showcase_wall", description: "A photo collective." });
    expect(ok).toEqual({ communityName: "Salt Line", recipeKey: "gallery_showcase.showcase_wall", description: "A photo collective." });
    expect(contract.readDraftIdentity({ name: "", recipeHint: "editorial_journal.reader", description: "x" }).error[1]).toBe("name_required");
    expect(contract.readDraftIdentity({ name: "x".repeat(41), recipeHint: "editorial_journal.reader", description: "x" }).error[1]).toBe("name_required");
    expect(contract.readDraftIdentity({ name: "A", recipeHint: "hearth.room", description: "x" }).error[1]).toBe("recipe_required");
    expect(contract.readDraftIdentity({ name: "A", recipeHint: "chat_community.channel_hub", description: "" }).error[1]).toBe("description_required");
    expect(contract.readDraftIdentity({ name: "A", recipeHint: "chat_community.channel_hub", description: "x".repeat(1001) }).error[1]).toBe("description_too_long");
  });

  it("detects any uploaded file in multer's shapes", () => {
    expect(contract.requestCarriesFiles(undefined)).toBe(false);
    expect(contract.requestCarriesFiles({})).toBe(false);
    expect(contract.requestCarriesFiles({ heroImage: [] })).toBe(false);
    expect(contract.requestCarriesFiles({ heroImage: [{ originalname: "x.png" }] })).toBe(true);
    expect(contract.requestCarriesFiles([{ originalname: "x.png" }])).toBe(true);
  });
});

// ── access, read-time expiry ────────────────────────────────────────────────

describe("preview access", () => {
  it("an active, bound, unexpired draft previews; unknown and malformed tokens fail", async () => {
    const world = makeWorld();
    const { token, draft } = await reserveAndBind(world);
    const ok = await world.service.resolvePreview({ token });
    expect(ok.ok).toBe(true);
    expect(ok.draft.id).toBe(draft.id);
    expect((await world.service.resolvePreview({ token: contract.generatePreviewToken() })).reason).toBe("not_found");
    expect((await world.service.resolvePreview({ token: "nope" })).reason).toBe("invalid");
  });

  it("READ-TIME EXPIRY: past expires_at fails even while the row still says active", async () => {
    const world = makeWorld();
    const { token, draft } = await reserveAndBind(world);
    world.advance(30 * DAY + 1);
    expect(world.drafts.get(draft.id).status).toBe("active");
    const result = await world.service.resolvePreview({ token });
    expect(result).toEqual({ ok: false, reason: "expired" });
    expect(contract.isDraftPreviewReadable(world.drafts.get(draft.id), world.now())).toBe(false);
    expect(contract.effectiveDraftStatus(world.drafts.get(draft.id), world.now())).toBe("expired");
  });

  it("expired, discarded and claimed drafts fail; an unbound reservation fails", async () => {
    const world = makeWorld();
    const a = await reserveAndBind(world);
    await world.service.discardDraft({ draftId: a.draft.id, operatorUserId: OPERATOR });
    expect((await world.service.resolvePreview({ token: a.token })).reason).toBe("discarded");

    const b = await reserveAndBind(world, { communityName: "B" });
    world.drafts.get(b.draft.id).status = "expired";
    expect((await world.service.resolvePreview({ token: b.token })).reason).toBe("expired");

    const c = await reserveAndBind(world, { communityName: "C" });
    world.drafts.get(c.draft.id).status = "claimed";
    expect((await world.service.resolvePreview({ token: c.token })).reason).toBe("claimed");

    const reserved = await world.service.reserveDraft({ operatorUserId: OPERATOR, communityName: "D", recipeKey: "chat_community.channel_hub" });
    expect((await world.service.resolvePreview({ token: reserved.token })).reason).toBe("expired");
  });

  it("never previews a Verse whose owner or slug no longer matches the draft", async () => {
    const world = makeWorld();
    const { token, verse } = await reserveAndBind(world);
    world.verses.get(verse.verse_id).owner_user_id = 999;
    expect((await world.service.resolvePreview({ token })).reason).toBe("verse_mismatch");
  });

  it("the slug preview route still denies outsiders an invite_only draft Verse", async () => {
    const verse = { verse_id: 5, owner_user_id: OPERATOR, status: "active", visibility: "invite_only" };
    const access = (extra = {}) => versePreviewAccess({ verse, membership: async () => null, ...extra });
    expect(await access({ userId: null })).toBe("denied");
    expect(await access({ userId: 12 })).toBe("denied");
    expect(await access({ userId: OPERATOR })).toBe("full");
  });
});

// ── transitions ─────────────────────────────────────────────────────────────

describe("conditional transitions", () => {
  it("a terminal draft never moves again", async () => {
    const world = makeWorld();
    const { draft } = await reserveAndBind(world);
    const first = await world.service.discardDraft({ draftId: draft.id, operatorUserId: OPERATOR });
    expect(first.ok).toBe(true);
    expect(first.changed).toBe(true);
    const endedAt = world.drafts.get(draft.id).ended_at;
    world.advance(31 * DAY);
    const report = await world.service.expireOverdue();
    expect(report.expired).toBe(0);
    expect(world.drafts.get(draft.id)).toMatchObject({ status: "discarded", ended_reason: "operator_discarded", ended_at: endedAt });
    expect(await world.model.transitionDraft({ draftId: draft.id, toStatus: "claimed", reason: "claimed", endedAt: iso(world.now()) })).toBeNull();
  });

  it("concurrent discard and expiry cannot both win", async () => {
    for (let trial = 0; trial < 25; trial += 1) {
      const world = makeWorld();
      const { draft } = await reserveAndBind(world);
      world.advance(30 * DAY + 1);
      const [discard, expiry] = await Promise.all([
        world.service.discardDraft({ draftId: draft.id, operatorUserId: OPERATOR }),
        world.service.expireOverdue(),
      ]);
      const winners = [discard.changed === true, expiry.expired === 1].filter(Boolean).length;
      expect(winners).toBe(1);
      expect(["discarded", "expired"]).toContain(world.drafts.get(draft.id).status);
      expect(world.discards.length).toBe(1);
    }
  });

  it("the operator cannot discard another operator's draft; a claimed draft answers 409", async () => {
    const world = makeWorld();
    const { draft } = await reserveAndBind(world);
    expect((await world.service.discardDraft({ draftId: draft.id, operatorUserId: 8 })).httpStatus).toBe(404);
    world.drafts.get(draft.id).status = "claimed";
    expect((await world.service.discardDraft({ draftId: draft.id, operatorUserId: OPERATOR })).httpStatus).toBe(409);
  });
});

// ── partial failure ─────────────────────────────────────────────────────────

describe("partial failure never leaves an unmarked Verse", () => {
  it("a record that cannot be bound after creation closes the Verse through the lifecycle authority", async () => {
    const world = makeWorld();
    const reserved = await world.service.reserveDraft({ operatorUserId: OPERATOR, communityName: "Salt Line", recipeKey: "editorial_journal.reader" });
    const verse = world.createVerse({ slug: reserved.draft.verse_slug });
    world.failures.bind = 99; // every bind attempt fails
    const bound = await world.service.bindDraftVerse({ draft: reserved.draft, verseId: verse.verse_id });
    expect(bound.ok).toBe(false);
    const closed = await world.service.closeUnboundVerse({ draft: reserved.draft, verseId: verse.verse_id });
    expect(closed.discarded).toBe(true);
    expect(world.verses.get(verse.verse_id).status).toBe("discarded");
    expect(world.drafts.get(reserved.draft.id)).toMatchObject({ status: "discarded", ended_reason: "record_failed" });
    expect(world.discards[0]).toMatchObject({ verseId: verse.verse_id, actorUserId: OPERATOR, origin: "operator_cleanup" });
  });

  it("a transient bind failure is retried rather than discarding a good draft", async () => {
    const world = makeWorld();
    const reserved = await world.service.reserveDraft({ operatorUserId: OPERATOR, communityName: "Salt Line", recipeKey: "editorial_journal.reader" });
    const verse = world.createVerse({ slug: reserved.draft.verse_slug });
    world.failures.bind = 2;
    const bound = await world.service.bindDraftVerse({ draft: reserved.draft, verseId: verse.verse_id });
    expect(bound.ok).toBe(true);
    expect(world.drafts.get(reserved.draft.id).verse_id).toBe(verse.verse_id);
    expect(world.discards).toHaveLength(0);
  });

  it("a request that dies mid-generation is reconciled by the expiry job through the reserved slug", async () => {
    const world = makeWorld();
    const reserved = await world.service.reserveDraft({ operatorUserId: OPERATOR, communityName: "Salt Line", recipeKey: "chat_community.channel_hub" });
    const verse = world.createVerse({ slug: reserved.draft.verse_slug }); // born, never bound
    // Hidden by the guard through its reserved slug even before reconciliation.
    const coords = await world.model.listExcludedDraftCoordinates();
    expect(coords.some((row) => row.verse_slug === verse.slug && row.verse_id == null)).toBe(true);
    world.advance(STALE_RESERVATION_MS + 1000);
    const report = await world.service.expireOverdue();
    expect(report.reconciled).toBe(1);
    expect(report.reconciledVerses).toBe(1);
    expect(world.verses.get(verse.verse_id).status).toBe("discarded");
    expect(world.drafts.get(reserved.draft.id)).toMatchObject({ status: "discarded", ended_reason: "creation_incomplete" });
  });

  it("a generation that failed before creation just ends its reservation", async () => {
    const world = makeWorld();
    const reserved = await world.service.reserveDraft({ operatorUserId: OPERATOR, communityName: "Salt Line", recipeKey: "editorial_journal.reader" });
    const result = await world.service.abandonReservation({ draft: reserved.draft });
    expect(result.ended).toBe(true);
    expect(result.closure.attempted).toBe(false);
    expect(world.drafts.get(reserved.draft.id)).toMatchObject({ status: "discarded", ended_reason: "creation_failed" });
  });

  it("an unreachable store is reported before any spend", async () => {
    const world = makeWorld();
    world.failures.probe = new Error("relation does not exist");
    expect(await world.service.storeAvailable()).toBe(false);
    world.failures.insert = new Error("down");
    expect((await world.service.reserveDraft({ operatorUserId: OPERATOR, communityName: "A", recipeKey: "editorial_journal.reader" })).ok).toBe(false);
  });
});

// ── expiry job ──────────────────────────────────────────────────────────────

describe("expiry job", () => {
  it("expires overdue drafts, closes each Verse by discard, and is idempotent", async () => {
    const world = makeWorld();
    const a = await reserveAndBind(world, { communityName: "A" });
    const b = await reserveAndBind(world, { communityName: "B" });
    world.advance(10 * DAY);
    const c = await reserveAndBind(world, { communityName: "C" }); // not yet due
    world.advance(20 * DAY + 1);

    const first = await world.service.expireOverdue();
    expect(first).toMatchObject({ expired: 2, closed: 2, closeFailed: 0 });
    expect(world.drafts.get(a.draft.id)).toMatchObject({ status: "expired", ended_reason: "expired" });
    expect(world.drafts.get(b.draft.id).status).toBe("expired");
    expect(world.drafts.get(c.draft.id).status).toBe("active");
    expect(world.verses.get(a.verse.verse_id).status).toBe("discarded");

    const second = await world.service.expireOverdue();
    expect(second).toMatchObject({ expired: 0, closed: 0, reclosed: 0, closeFailed: 0 });
    // No hard delete: every row and every Verse still exists.
    expect(world.drafts.size).toBe(3);
    expect(world.verses.size).toBe(3);
  });

  it("finishes a closure a previous run could not complete", async () => {
    const world = makeWorld();
    const a = await reserveAndBind(world);
    world.advance(30 * DAY + 1);
    // Simulate: the transition succeeded but the Verse closure did not.
    await world.model.transitionDraft({ draftId: a.draft.id, toStatus: "expired", reason: "expired", endedAt: iso(world.now()) });
    expect(world.verses.get(a.verse.verse_id).status).toBe("active");
    const report = await world.service.expireOverdue();
    expect(report.reclosed).toBe(1);
    expect(world.verses.get(a.verse.verse_id).status).toBe("discarded");
  });

  it("never closes a Verse its creator no longer owns", async () => {
    const world = makeWorld();
    const a = await reserveAndBind(world);
    world.verses.get(a.verse.verse_id).owner_user_id = 555; // e.g. an A2b handover
    world.advance(30 * DAY + 1);
    await world.service.expireOverdue();
    expect(world.verses.get(a.verse.verse_id).status).toBe("active");
    expect(world.discards).toHaveLength(0);
  });
});

// ── operator projection ─────────────────────────────────────────────────────

describe("name retention (R3)", () => {
  it("retires a community name 90 days after the draft ends, and keeps the row", async () => {
    const world = makeWorld();
    const kept = await reserveAndBind(world, { communityName: "Salt Line Writers" });
    world.advance(30 * DAY + 1);
    await world.service.expireOverdue();               // ends it
    expect(world.drafts.get(kept.draft.id).status).toBe("expired");
    expect(world.drafts.get(kept.draft.id).community_public_name).toBe("Salt Line Writers");

    world.advance(89 * DAY);
    const before = await world.service.expireOverdue();
    expect(before).toMatchObject({ namesDue: 0, namesRedacted: 0 });
    expect(world.drafts.get(kept.draft.id).community_public_name).toBe("Salt Line Writers");

    world.advance(1 * DAY + 1);
    const after = await world.service.expireOverdue();
    expect(after).toMatchObject({ namesDue: 1, namesRedacted: 1 });

    const row = world.drafts.get(kept.draft.id);
    expect(row.community_public_name).toBe("(removed)");
    // The record survives: same id, same timestamps, same lifecycle.
    expect(row).toMatchObject({
      id: kept.draft.id,
      verse_id: kept.verse.verse_id,
      verse_slug: kept.draft.verse_slug,
      status: "expired",
      ended_reason: "expired",
      created_at: kept.draft.created_at,
      expires_at: kept.draft.expires_at,
    });
    expect(row.ended_at).toBeTruthy();
    expect(world.drafts.size).toBe(1);
  });

  it("is idempotent: a second run redacts nothing", async () => {
    const world = makeWorld();
    await reserveAndBind(world, { communityName: "Harbour Frames" });
    world.advance(30 * DAY + 1);
    await world.service.expireOverdue();
    world.advance(91 * DAY);

    const first = await world.service.redactEndedNames();
    expect(first).toMatchObject({ due: 1, redacted: 1, lostRace: 0 });
    const second = await world.service.redactEndedNames();
    expect(second).toMatchObject({ due: 0, redacted: 0, lostRace: 0 });
  });

  it("never touches a live draft, however old", async () => {
    const world = makeWorld();
    const live = await reserveAndBind(world, { communityName: "Quiet Coast Collective" });
    // Older than the retention window but still active: expiry has not run.
    world.advance(200 * DAY);
    const due = await world.model.listRedactableNames({
      beforeIso: new Date(world.now() - 90 * DAY).toISOString(),
    });
    expect(due).toHaveLength(0);
    expect(await world.model.redactCommunityName({ draftId: live.draft.id })).toBeNull();
    expect(world.drafts.get(live.draft.id).community_public_name).toBe("Quiet Coast Collective");
  });

  it("retires a discarded draft's name on the same clock as an expired one", async () => {
    const world = makeWorld();
    const built = await reserveAndBind(world, { communityName: "The Frame Club" });
    await world.service.discardDraft({ draftId: built.draft.id, operatorUserId: OPERATOR });
    expect(world.drafts.get(built.draft.id).status).toBe("discarded");
    world.advance(91 * DAY);
    const report = await world.service.expireOverdue();
    expect(report.namesRedacted).toBe(1);
    expect(world.drafts.get(built.draft.id).community_public_name).toBe("(removed)");
  });
});

describe("operator panel projection", () => {
  it("re-reveals the link for live drafts only, and never exposes the hash or seal", async () => {
    const world = makeWorld();
    const live = await reserveAndBind(world, { communityName: "Live" });
    const gone = await reserveAndBind(world, { communityName: "Gone" });
    await world.service.discardDraft({ draftId: gone.draft.id, operatorUserId: OPERATOR });
    const rows = await world.service.listForOperator({ operatorUserId: OPERATOR });
    const byName = Object.fromEntries(rows.map((row) => [row.communityName, row]));
    expect(byName.Live.previewPath).toBe(`/p/${live.token}`);
    expect(byName.Live.status).toBe("active");
    expect(byName.Gone.previewPath).toBeNull();
    expect(byName.Gone.status).toBe("discarded");
    for (const row of rows) {
      expect(JSON.stringify(row)).not.toMatch(/preview_token_(hash|sealed)/);
      expect(row).not.toHaveProperty("verse_id");
    }
    world.advance(30 * DAY + 1);
    const later = await world.service.listForOperator({ operatorUserId: OPERATOR });
    expect(later.find((row) => row.communityName === "Live")).toMatchObject({ status: "expired", previewPath: null });
  });
});

// ── exclusion guard ─────────────────────────────────────────────────────────

describe("exclusion guard", () => {
  const rows = [
    { verse_id: 1, slug: "real-one", owner_user_id: 3 },
    { verse_id: 2, slug: "d-bcdfghjk", owner_user_id: OPERATOR },
    { verse_id: 3, slug: "d-unbound1", owner_user_id: OPERATOR },
    { verse_id: 4, slug: "operator-public", owner_user_id: OPERATOR },
  ];
  const coordinates = [{ verse_id: 2, verse_slug: "d-bcdfghjk" }, { verse_id: null, verse_slug: "d-unbound1" }];

  it("is inert with the flag off: no query, rows untouched", async () => {
    let loads = 0;
    const guard = makeOutreachDraftGuard({
      loadCoordinates: async () => { loads += 1; return coordinates; },
      findDraft: async () => { loads += 1; return null; },
      enabled: () => false,
      operatorIds: () => new Set([OPERATOR]),
      logger: silentLogger,
    });
    expect(await guard.filterRows(rows)).toBe(rows);
    expect(await guard.exclusionForOwner(OPERATOR)).toEqual({ all: false, ids: [] });
    expect(await guard.isDraftVerse({ verseId: 2 })).toBe(false);
    expect(await guard.hidesVerse({ verseId: 2 })).toBe(false);
    expect(loads).toBe(0);
  });

  it("hides bound drafts by id and unbound reservations by slug, nothing else", async () => {
    const guard = makeOutreachDraftGuard({
      loadCoordinates: async () => coordinates,
      findDraft: async () => null,
      enabled: () => true,
      operatorIds: () => new Set([OPERATOR]),
      logger: silentLogger,
    });
    expect((await guard.filterRows(rows)).map((row) => row.verse_id)).toEqual([1, 4]);
    expect(await guard.hidesVerse({ verseId: 2 })).toBe(true);
    expect(await guard.hidesVerse({ slug: "d-unbound1" })).toBe(true);
    expect(await guard.hidesVerse({ verseId: 4, slug: "operator-public" })).toBe(false);
    expect(await guard.exclusionForOwner(OPERATOR)).toEqual({ all: false, ids: [2] });
    expect(verseIdInList([2, 2, "x", 5])).toBe("(2,5)");
  });

  it("caches briefly and refreshes on invalidate", async () => {
    let current = [];
    let loads = 0;
    let clock = 0;
    const guard = makeOutreachDraftGuard({
      loadCoordinates: async () => { loads += 1; return current; },
      findDraft: async () => null,
      enabled: () => true,
      operatorIds: () => new Set(),
      now: () => clock,
      logger: silentLogger,
    });
    expect(await guard.hidesVerse({ verseId: 2 })).toBe(false);
    current = [{ verse_id: 2, verse_slug: "d-bcdfghjk" }];
    expect(await guard.hidesVerse({ verseId: 2 })).toBe(false); // cached
    guard.invalidate();
    expect(await guard.hidesVerse({ verseId: 2 })).toBe(true);
    clock += 31_000;
    await guard.hidesVerse({ verseId: 2 });
    expect(loads).toBe(3);
  });

  it("falls back to the last good set, and otherwise to hiding operator-owned Verses only", async () => {
    let fail = false;
    let clock = 0;
    const guard = makeOutreachDraftGuard({
      loadCoordinates: async () => { if (fail) throw new Error("down"); return coordinates; },
      findDraft: async () => { throw new Error("down"); },
      enabled: () => true,
      operatorIds: () => new Set([OPERATOR]),
      now: () => clock,
      logger: silentLogger,
    });
    expect((await guard.filterRows(rows)).map((row) => row.verse_id)).toEqual([1, 4]);
    fail = true;
    clock += 60_000;
    expect((await guard.filterRows(rows)).map((row) => row.verse_id)).toEqual([1, 4]); // last good set

    const cold = makeOutreachDraftGuard({
      loadCoordinates: async () => { throw new Error("down"); },
      findDraft: async () => { throw new Error("down"); },
      enabled: () => true,
      operatorIds: () => new Set([OPERATOR]),
      logger: silentLogger,
    });
    // Owner-aware surfaces withhold every operator-owned Verse, never another user's.
    expect((await cold.filterRows(rows)).map((row) => row.verse_id)).toEqual([1]);
    // A surface without owner information keeps its rows (invite_only is the barrier there).
    expect((await cold.filterRows(rows, { ownerKey: null })).map((row) => row.verse_id)).toEqual([1, 2, 3, 4]);
    expect(await cold.exclusionForOwner(OPERATOR)).toEqual({ all: true, ids: [] });
    expect(await cold.exclusionForOwner(3)).toEqual({ all: false, ids: [] });
    expect(await cold.isDraftVerse({ verseId: 9, ownerId: OPERATOR })).toBe(true);
    expect(await cold.isDraftVerse({ verseId: 9, ownerId: 3 })).toBe(false);
  });
});

// ── flags ───────────────────────────────────────────────────────────────────

describe("flag and operator gate", () => {
  it("is off by default and on only for 1/true/on", () => {
    expect(flags.outreachDraftsEnabled({})).toBe(false);
    for (const value of ["0", "false", "off", "yes", ""]) expect(flags.outreachDraftsEnabled({ RORA_OUTREACH_DRAFTS_ENABLED: value })).toBe(false);
    for (const value of ["1", "true", "on", " TRUE "]) expect(flags.outreachDraftsEnabled({ RORA_OUTREACH_DRAFTS_ENABLED: value })).toBe(true);
  });

  it("the operator allowlist is explicit, and both gates are required", () => {
    const env = { RORA_OUTREACH_DRAFTS_ENABLED: "true", RORA_OUTREACH_OPERATOR_USER_IDS: "7, 12,abc,-3" };
    expect([...flags.outreachOperatorIds(env)]).toEqual([7, 12]);
    expect(flags.canManageOutreachDrafts(7, env)).toBe(true);
    expect(flags.canManageOutreachDrafts(8, env)).toBe(false);
    expect(flags.canManageOutreachDrafts(7, { ...env, RORA_OUTREACH_DRAFTS_ENABLED: "" })).toBe(false);
    expect(flags.canManageOutreachDrafts(7, { RORA_OUTREACH_DRAFTS_ENABLED: "true" })).toBe(false);
  });
});
