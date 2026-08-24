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

export const MEMBERSHIP_PAYLOAD_VERSION = 1;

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
 * service. `subaccountFacet` says whether the viewer's subaccount profile is
 * worth showing at all: a Channel Hub member has a real display identity that
 * others see in chat, while a Reader subscriber's "profile" is an artifact of
 * the plumbing and showing it is noise.
 */
const RECIPE_PROFILES = Object.freeze({
  channel_hub: Object.freeze({
    recipeKey: "channel_hub",
    label: "Room Network",
    factKeys: Object.freeze(["rooms", "channels", "members"]),
    subaccountFacet: true,
    unreadKind: "messages",
    surfaces: Object.freeze({ profile: true, feed: false, activity: true }),
  }),
  hearth: Object.freeze({
    recipeKey: "hearth",
    label: "Hearth",
    factKeys: Object.freeze(["members", "drops"]),
    subaccountFacet: true,
    unreadKind: "activity",
    surfaces: Object.freeze({ profile: true, feed: true, activity: true }),
  }),
  open_hours: Object.freeze({
    recipeKey: "open_hours",
    label: "Open Hours",
    factKeys: Object.freeze(["members", "next_ritual"]),
    subaccountFacet: true,
    unreadKind: "activity",
    surfaces: Object.freeze({ profile: true, feed: true, activity: true }),
  }),
  reader: Object.freeze({
    recipeKey: "reader",
    label: "Reader",
    factKeys: Object.freeze(["works", "topics"]),
    // A Reader subscriber has no public face in the archive. Showing an empty
    // profile facet would fill the card with the absence of a thing that was
    // never asked for.
    subaccountFacet: false,
    unreadKind: "activity",
    surfaces: Object.freeze({ profile: false, feed: true, activity: true }),
  }),
  showcase_wall: Object.freeze({
    recipeKey: "showcase_wall",
    label: "Showcase Wall",
    factKeys: Object.freeze(["works", "series"]),
    subaccountFacet: false,
    unreadKind: "activity",
    surfaces: Object.freeze({ profile: false, feed: true, activity: true }),
  }),
  collection_atlas: Object.freeze({
    recipeKey: "collection_atlas",
    label: "Collection Atlas",
    factKeys: Object.freeze(["entries", "sections"]),
    subaccountFacet: false,
    unreadKind: "activity",
    surfaces: Object.freeze({ profile: false, feed: true, activity: true }),
  }),
  discovery_loop: Object.freeze({
    recipeKey: "discovery_loop",
    label: "Discovery Loop",
    factKeys: Object.freeze(["posts", "members"]),
    subaccountFacet: true,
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
  subaccountFacet: true,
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
} = {}) {
  const out = [];
  const dormant = String(standing || "").trim().toLowerCase() === "dormant";
  const isOwner = String(role || "").trim().toLowerCase() === VIEWER_ROLE.OWNER;

  // Entering is the point of the card. A dormant member must come back first —
  // offering "Enter" to someone the Verse will not admit is a lie the card can
  // check cheaply.
  if (!dormant) out.push({ ...CONTROL.ENTER, primary: true });

  out.push(muted ? { ...CONTROL.UNMUTE } : { ...CONTROL.MUTE });

  if (!isDefault) out.push({ ...CONTROL.SET_DEFAULT });
  out.push(isPinned ? { ...CONTROL.UNPIN } : { ...CONTROL.PIN });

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
    attention: [],
    controls: [],
  };
}
