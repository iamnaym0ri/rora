/**
 * Verse Membership Payload — what a Verse tells Main about ONE member's
 * standing in it.
 *
 * WHY THIS REPLACES THE SUBACCOUNT SNAPSHOT. The Overview's job has always been
 * "see every Verse you belong to in one place, without hopping into each one."
 * It answered that with a `verse_sub_accounts` row, which worked when a Verse
 * was one of four founder templates and a subaccount was a real profile with a
 * bio, an avatar and a follower count.
 *
 * A self-verse breaks every one of those assumptions. Measured on the live
 * database: 106 self-verse subaccounts, none empty, none nameless — and 50 with
 * no avatar at all. They are not blank, they are THIN and identical, because a
 * Reader archive or a Channel Hub has no reason to ask a member for a profile.
 * Worse, the snapshot is built subaccount-first, so a membership with no
 * subaccount row produces no card whatsoever.
 *
 * So the unit stops being "your profile in a Verse" and becomes "your
 * MEMBERSHIP of a Verse": who you are there, what is waiting for you, what the
 * Verse is, and the few things you can do about it from outside.
 *
 * ── The one rule for `controls` ─────────────────────────────────────────────
 *
 *   The Overview can change YOUR RELATIONSHIP to a Verse, and can TELL you what
 *   the Verse needs from you. It cannot change the Verse.
 *
 * Everything that needs context the card cannot show — approving a join
 * request, resolving a report, editing a room, assigning a role, touching
 * design — is an `attention` row: a count and a way in. Approving a join
 * request is a judgement about a person; making it from a card that shows you
 * nothing about that person is how a wrong call gets made quickly. The rule is
 * written here rather than in a review comment so the next control anyone adds
 * has a test to fail.
 *
 * ── Recipe awareness ────────────────────────────────────────────────────────
 *
 * `facts` and `attention` are projected per recipe, through the registry at the
 * bottom of this file, with a generic profile for recipes that have no entry
 * yet. That shape is deliberately the same one `joinedVerseFeed.js` uses for
 * the Feed section: Main is learning to be recipe-aware in two places at once,
 * and it should learn one vocabulary, not two.
 */

/*
 * ── Version 2 ───────────────────────────────────────────────────────────────
 *
 * Two things the Overview asked for that v1 could not answer.
 *
 * 1. EVERY CARD SAYS THE SAME THINGS. The five orbit cards each showed whatever
 *    their recipe happened to declare, so one card carried follower counts, the
 *    next carried nothing at all, and no two were comparable at a glance. A card
 *    now always carries the same six things — who you are there (avatar, name,
 *    handle), how many members the Verse has, how much CONTENT it holds, and its
 *    own picture. `contentKey` below is what makes the third of those possible:
 *    every recipe names one countable thing as its content, so "Works 3" and
 *    "Posts 2.9K" are the same field with the recipe's own word for it.
 *
 * 2. THE WIDGET AND THE SUBACCOUNT ARE ONE THING. They used to be two stacked
 *    panels — a membership widget over a profile surface that tried to re-render
 *    the Verse's native look inside a 380px column. The subaccount is now DATA
 *    on the one widget, and the widget carries `details`: the extra fields worth
 *    knowing, gated on whether you own the Verse or merely belong to it.
 */
export const MEMBERSHIP_PAYLOAD_VERSION = 2;

/** Roles the payload gates on. `verse_memberships.role` is a DB-closed set. */
export const VIEWER_ROLE = Object.freeze({
  OWNER: "owner",
  MOD: "mod",
  MEMBER: "member",
});

const ROLE_RANK = Object.freeze({ owner: 3, mod: 2, member: 1 });

/** Whether the viewer's role satisfies a declared minimum. */
export function roleAtLeast(role, minimum) {
  const have = ROLE_RANK[String(role || "").trim().toLowerCase()] || 0;
  const need = ROLE_RANK[String(minimum || "").trim().toLowerCase()] || 0;
  return have > 0 && have >= need;
}

/**
 * The CLOSED control vocabulary.
 *
 * Closed on purpose. An open vocabulary is how "just this one action" becomes
 * a moderation console on a 180px card. Each entry declares the minimum role,
 * whether it is destructive, and whether it changes the Verse — and
 * `changesVerse: true` is not a thing any entry is allowed to be. The contract
 * test asserts that, so the rule at the top of this file cannot be broken by
 * adding a row here.
 */
export const CONTROL = Object.freeze({
  ENTER:        Object.freeze({ key: "enter",        label: "Enter",            minRole: "member", destructive: false, ownerAllowed: true }),
  MUTE:         Object.freeze({ key: "mute",         label: "Mute",             minRole: "member", destructive: false, ownerAllowed: true }),
  UNMUTE:       Object.freeze({ key: "unmute",       label: "Unmute",           minRole: "member", destructive: false, ownerAllowed: true }),
  SET_DEFAULT:  Object.freeze({ key: "set-default",  label: "Make default",     minRole: "member", destructive: false, ownerAllowed: true }),
  PIN:          Object.freeze({ key: "pin",          label: "Pin to Overview",  minRole: "member", destructive: false, ownerAllowed: true }),
  UNPIN:        Object.freeze({ key: "unpin",        label: "Unpin",            minRole: "member", destructive: false, ownerAllowed: true }),
  // Dormant: still a member, stops participating. Reversible, self-scoped.
  DEACTIVATE:   Object.freeze({ key: "deactivate",   label: "Go dormant",       minRole: "member", destructive: true,  ownerAllowed: false }),
  REACTIVATE:   Object.freeze({ key: "reactivate",   label: "Come back",        minRole: "member", destructive: false, ownerAllowed: false }),
  LEAVE:        Object.freeze({ key: "leave",        label: "Leave Verse",      minRole: "member", destructive: true,  ownerAllowed: false }),
  // The one owner action that needs no context the card cannot show: an invite
  // is about a link, not about a person or a piece of content.
  INVITE:       Object.freeze({ key: "invite",       label: "Invite people",    minRole: "owner",  destructive: false, ownerAllowed: true }),
  // REFERRAL, and deliberately not a second kind of invite. An invite mints a
  // credential for a door that would otherwise be shut; a referral hands out a
  // link to a Verse that already admits everyone, and carries only credit. So
  // its floor is `member`, not `owner`: nobody needs the owner's permission to
  // recommend something anyone can already walk into.
  SHARE:        Object.freeze({ key: "share",        label: "Share this Verse", minRole: "member", destructive: false, ownerAllowed: true }),
});

export const CONTROL_KEYS = Object.freeze(Object.values(CONTROL).map((c) => c.key));

/**
 * Attention rows are READ-ONLY by construction — they carry a count and a way
 * into the Verse, and no mutation. This is the half of the rule that says the
 * Overview may tell you what the Verse needs from you.
 */
export const ATTENTION = Object.freeze({
  MODERATION_QUEUE: Object.freeze({ key: "moderation-queue", label: "Reports waiting",  minRole: "mod",   section: "moderation" }),
  ACCESS_REQUESTS:  Object.freeze({ key: "access-requests",  label: "Access requests",  minRole: "owner", section: "members" }),
  SETUP_INCOMPLETE: Object.freeze({ key: "setup-incomplete", label: "Setup steps left", minRole: "owner", section: "setup" }),
});

// ── Recipe projection ───────────────────────────────────────────────────────

/**
 * What each recipe puts on the card as `facts` — the two or three things a
 * member of THAT kind of Verse would want to know at a glance.
 *
 * `factKeys` names counters the service knows how to read; the projector is
 * data, not code, so a new recipe is one entry rather than a branch in the
 * service. `subaccountFacet` says whether the viewer's subaccount profile is a
 * PUBLIC FACE in that Verse: a Channel Hub member has a display identity others
 * see in chat, while a Reader subscriber's "profile" is an artifact of the
 * plumbing. It no longer decides whether the facet is BUILT — the card always
 * shows who you are there — only how the widget labels it.
 *
 * `contentKey` / `contentLabel` are the recipe's own word for the one thing it
 * accumulates. Every recipe names one, because every card shows one: an archive
 * says "Works", a wall says "Works", a room network says "Channels", a feed says
 * "Posts". Without a declared answer here the card had to guess, and mostly
 * showed nothing.
 *
 * `identityMetricKeys` is a separate capability declaration. Verse facts and
 * subaccount metrics are not interchangeable: a Channel Hub may contain seven
 * channels while its member identity has no Posts or Boards scoreboard. An
 * empty list means the widget renders the identity itself and no inherited
 * social counters.
 *
 * `ownerSignalKeys` does the same job for role-gated operational details.
 * Membership growth and reports are Verse-wide concepts; newly-added content
 * exists only for recipes backed by the post/work counter, while pending
 * channel access belongs to Channel Hub alone.
 */
const RECIPE_PROFILES = Object.freeze({
  channel_hub: Object.freeze({
    recipeKey: "channel_hub",
    label: "Room Network",
    factKeys: Object.freeze(["rooms", "channels", "members"]),
    contentKey: "channels",
    contentLabel: "Channels",
    subaccountFacet: true,
    identityMetricKeys: Object.freeze([]),
    ownerSignalKeys: Object.freeze(["new-members", "reports-open", "access-pending"]),
    unreadKind: "messages",
    surfaces: Object.freeze({ profile: true, feed: false, activity: true }),
  }),
  hearth: Object.freeze({
    recipeKey: "hearth",
    label: "Hearth",
    factKeys: Object.freeze(["members", "drops"]),
    contentKey: "drops",
    contentLabel: "Drops",
    subaccountFacet: true,
    identityMetricKeys: Object.freeze([]),
    ownerSignalKeys: Object.freeze(["new-members", "new-content", "reports-open"]),
    unreadKind: "activity",
    surfaces: Object.freeze({ profile: true, feed: true, activity: true }),
  }),
  open_hours: Object.freeze({
    recipeKey: "open_hours",
    label: "Open Hours",
    factKeys: Object.freeze(["members", "next_ritual"]),
    contentKey: "posts",
    contentLabel: "Posts",
    subaccountFacet: true,
    identityMetricKeys: Object.freeze(["posts"]),
    ownerSignalKeys: Object.freeze(["new-members", "new-content", "reports-open"]),
    unreadKind: "activity",
    surfaces: Object.freeze({ profile: true, feed: true, activity: true }),
  }),
  reader: Object.freeze({
    recipeKey: "reader",
    label: "Reader",
    factKeys: Object.freeze(["works", "topics"]),
    contentKey: "works",
    contentLabel: "Works",
    // A Reader subscriber has no public face in the archive.
    subaccountFacet: false,
    identityMetricKeys: Object.freeze([]),
    ownerSignalKeys: Object.freeze(["new-members", "new-content", "reports-open"]),
    unreadKind: "activity",
    surfaces: Object.freeze({ profile: false, feed: true, activity: true }),
  }),
  showcase_wall: Object.freeze({
    recipeKey: "showcase_wall",
    label: "Showcase Wall",
    factKeys: Object.freeze(["works", "series"]),
    contentKey: "works",
    contentLabel: "Works",
    subaccountFacet: false,
    identityMetricKeys: Object.freeze([]),
    ownerSignalKeys: Object.freeze(["new-members", "new-content", "reports-open"]),
    unreadKind: "activity",
    surfaces: Object.freeze({ profile: false, feed: true, activity: true }),
  }),
  collection_atlas: Object.freeze({
    recipeKey: "collection_atlas",
    label: "Collection Atlas",
    factKeys: Object.freeze(["entries", "sections"]),
    contentKey: "entries",
    contentLabel: "Entries",
    subaccountFacet: false,
    identityMetricKeys: Object.freeze([]),
    ownerSignalKeys: Object.freeze(["new-members", "new-content", "reports-open"]),
    unreadKind: "activity",
    surfaces: Object.freeze({ profile: false, feed: true, activity: true }),
  }),
  discovery_loop: Object.freeze({
    recipeKey: "discovery_loop",
    label: "Discovery Loop",
    factKeys: Object.freeze(["posts", "members"]),
    contentKey: "posts",
    contentLabel: "Posts",
    subaccountFacet: true,
    identityMetricKeys: Object.freeze(["posts"]),
    ownerSignalKeys: Object.freeze(["new-members", "new-content", "reports-open"]),
    unreadKind: "activity",
    surfaces: Object.freeze({ profile: true, feed: true, activity: true }),
  }),
});

/**
 * The profile for a recipe with no entry.
 *
 * It is a real profile, not an error state. A recipe that ships before its
 * Overview entry does should still get a working card — members, activity, and
 * the full control set — rather than a blank one. The alternative (an
 * allowlist) is how the OLD registry ended up rendering a "Messages" panel on a
 * Reader archive that has no messaging: an unknown recipe fell into the
 * four-founder default and inherited claims that were false for it.
 */
const GENERIC_PROFILE = Object.freeze({
  recipeKey: "*",
  label: "Verse",
  factKeys: Object.freeze(["members"]),
  // The four founder Verses land here — they have no compiled recipe at all —
  // and a founder Verse is a feed. Measured live: the Aesthetics Verse holds
  // 2,916 posts and its card said nothing about any of them.
  contentKey: "posts",
  contentLabel: "Posts",
  subaccountFacet: true,
  // Unknown self-recipes inherit no social scoreboard. A future recipe opts
  // into a metric explicitly when that concept genuinely exists in its model.
  identityMetricKeys: Object.freeze([]),
  ownerSignalKeys: Object.freeze(["new-members", "reports-open"]),
  unreadKind: "activity",
  // Generous on purpose. An unknown recipe showing one panel too many is a
  // smaller wrong than one showing too few — and the OLD failure was the
  // opposite kind: a template-keyed registry handed every unknown recipe the
  // four-founder default, including a Messages panel for messaging it did not
  // have. A recipe that wants fewer says so by getting an entry above.
  surfaces: Object.freeze({ profile: true, feed: true, activity: true }),
});

/** The presentation profile for a recipe key. Never null. */
export function resolveRecipeProfile(recipeKey) {
  const key = String(recipeKey || "").trim().toLowerCase();
  return RECIPE_PROFILES[key] || GENERIC_PROFILE;
}

export function isKnownRecipe(recipeKey) {
  const key = String(recipeKey || "").trim().toLowerCase();
  return Object.prototype.hasOwnProperty.call(RECIPE_PROFILES, key);
}

// ── Control resolution ──────────────────────────────────────────────────────

/**
 * Which controls this viewer gets, in render order.
 *
 * The three inputs that actually decide it:
 *   · `role`      — an owner cannot leave or go dormant (the backend already
 *                   refuses with VERSE_OWNER_CANNOT_LEAVE; offering the button
 *                   and then refusing it is worse than not offering it)
 *   · `standing`  — dormant swaps Deactivate for Reactivate, and drops Enter
 *   · `isPredefined` — a founder Verse has no invite and no leave path
 *
 * Returns descriptors, not handlers. The client owns behaviour; this owns the
 * answer to "may they, and should they see it".
 */
export function resolveControls({
  role,
  standing = "active",
  isPredefined = false,
  isDefault = false,
  isPinned = false,
  muted = false,
  // Referrals exist only where they can lead somewhere. A public Verse admits
  // anyone, so the link works; an invite-only or unlisted Verse would hand out
  // a link that either bounces the recipient or quietly undoes the owner's
  // choice not to be found. The card must not offer either.
  visibility = null,
} = {}) {
  const out = [];
  const dormant = String(standing || "").trim().toLowerCase() === "dormant";
  const isOwner = String(role || "").trim().toLowerCase() === VIEWER_ROLE.OWNER;

  // Entering is the point of the card. A dormant member must come back first —
  // offering "Enter" to someone the Verse will not admit is a lie the card can
  // check cheaply.
  if (!dormant) out.push({ ...CONTROL.ENTER, primary: true });

  out.push(muted ? { ...CONTROL.UNMUTE } : { ...CONTROL.MUTE });

  // Release 2.2.18 (owner item 10): offered on the default Verse too, where the same control turns the default off
  // (DELETE /verses/subaccounts/default; the client reads the direction from the card's isDefault).
  out.push(isDefault ? { ...CONTROL.SET_DEFAULT, label: "Remove default" } : { ...CONTROL.SET_DEFAULT });
  out.push(isPinned ? { ...CONTROL.UNPIN } : { ...CONTROL.PIN });

  // Any member of a public self-Verse may refer, the owner included — an owner
  // sharing their own Verse outward is the ordinary case, and it is a
  // different act from minting an access token for a private one.
  if (!isPredefined && !dormant && String(visibility || "").trim().toLowerCase() === "public") {
    out.push({ ...CONTROL.SHARE });
  }

  if (isOwner) {
    // Self-verse owners only: a founder Verse has no invite plane.
    if (!isPredefined) out.push({ ...CONTROL.INVITE });
  } else {
    out.push(dormant ? { ...CONTROL.REACTIVATE } : { ...CONTROL.DEACTIVATE });
    if (!isPredefined) out.push({ ...CONTROL.LEAVE });
  }

  return out.map((control, index) => ({
    key: control.key,
    label: control.label,
    destructive: control.destructive === true,
    primary: control.primary === true,
    order: index,
  }));
}

/**
 * Which attention rows this viewer sees.
 *
 * A count of zero is DROPPED rather than rendered as "0 reports waiting": the
 * row exists to pull attention, and a row that says there is nothing to attend
 * to is furniture. `null` (not measured) is dropped too, for the reason the
 * rest of this codebase keeps re-learning — absence is not zero.
 */
export function resolveAttention({ role, counts = {} } = {}) {
  const rows = [];
  for (const entry of Object.values(ATTENTION)) {
    if (!roleAtLeast(role, entry.minRole)) continue;
    const raw = counts[entry.key];
    const count = Number(raw);
    if (raw == null || !Number.isFinite(count) || count <= 0) continue;
    rows.push({ key: entry.key, label: entry.label, count, section: entry.section });
  }
  return rows;
}

// ── Details ─────────────────────────────────────────────────────────────────

/**
 * The extra fields the fused widget shows below the headline numbers.
 *
 * A CLOSED VOCABULARY, like `controls`, and for the same reason: this is the
 * block that will attract "just one more number" forever. Each entry declares
 * the minimum role that may see it, which is what makes the owner half of the
 * widget owner-only without a branch at the render site.
 *
 * The owner rows are the Insights answers the Overview can give HONESTLY from
 * outside the Verse — a count and a date, both read straight from the tables
 * the poll already touches. The Command Panel's Insights page reads the
 * telemetry rollups instead, and those are Verse-scoped, owner-gated and
 * (measured) empty on this deployment; re-plumbing them through Main to show
 * "not measured" five ways is worse than counting the rows.
 *
 * Order here is render order.
 */
export const DETAIL = Object.freeze({
  // Everyone: what the Verse is, and what you are in it.
  YOUR_ROLE:      Object.freeze({ key: "your-role",      label: "Your role",      minRole: "member" }),
  VISIBILITY:     Object.freeze({ key: "visibility",     label: "Visibility",     minRole: "member" }),
  RUN_BY:         Object.freeze({ key: "run-by",         label: "Run by",         minRole: "member" }),
  JOINED:         Object.freeze({ key: "joined",         label: "You joined",     minRole: "member" }),
  // Owners: the running of the place.
  NEW_MEMBERS:    Object.freeze({ key: "new-members",    label: "Joined this week",   minRole: "owner" }),
  NEW_CONTENT:    Object.freeze({ key: "new-content",    label: "Added this week",    minRole: "owner" }),
  REPORTS_OPEN:   Object.freeze({ key: "reports-open",   label: "Open reports",       minRole: "owner" }),
  ACCESS_PENDING: Object.freeze({ key: "access-pending", label: "Waiting to join",    minRole: "owner" }),
});

export const DETAIL_KEYS = Object.freeze(Object.values(DETAIL).map((d) => d.key));

/**
 * Which detail rows this viewer sees, in declaration order.
 *
 * SAME HONESTY RULE AS `facts`, with one deliberate difference. A detail is
 * dropped when it was not measured (`null`/`undefined`/empty string) and KEPT
 * when it was measured as zero — "Open reports 0" is a useful sentence for
 * someone running a Verse, where a zero ATTENTION row was only furniture,
 * because attention exists to pull you somewhere and there is nowhere to go.
 */
export function resolveDetails({ role, values = {} } = {}) {
  const rows = [];
  for (const entry of Object.values(DETAIL)) {
    if (!roleAtLeast(role, entry.minRole)) continue;
    const raw = values[entry.key];
    if (raw == null) continue;
    if (typeof raw === "string" && !raw.trim()) continue;
    if (typeof raw === "number" && !Number.isFinite(raw)) continue;
    rows.push({ key: entry.key, label: entry.label, value: raw });
  }
  return rows;
}

/**
 * A payload with nothing in it but the truth that it could not be built.
 *
 * Used when a Verse row is unreadable. It still carries the verse id and a
 * reason, so the card can say "this Verse could not be reached" instead of
 * vanishing — a Verse disappearing from your Overview is a much more alarming
 * thing to see than one that admits it is having a problem.
 */
export function unavailablePayload({ verseId, reason = "unavailable" }) {
  return {
    version: MEMBERSHIP_PAYLOAD_VERSION,
    verseId: verseId ?? null,
    available: false,
    reason: String(reason || "unavailable"),
    identity: null,
    viewer: null,
    activity: null,
    facts: [],
    details: [],
    attention: [],
    controls: [],
  };
}
