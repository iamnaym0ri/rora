// WHO MAY SEE MATURE MATERIAL — the decision, and the ways it must not be talked out of.
//
//   node tests/contentEligibility.contract.mjs
//
// Every case here is one the brief names: under 16, 16–17, an eligible adult,
// unknown age, the birthday boundary, a corrected age, and a stale stored
// derivative. The last one is the interesting one — see the block on
// `age_band` — because it is the case where trusting the obvious column gives
// the wrong answer for an account that has not written a row since it turned 18.

import assert from "node:assert/strict";
import {
  ADULT_AGE, CONTENT_CLASSIFICATIONS, classifyContent, mayAccess, mayEnableMaturePreference,
  mergeClassification, readEnforcedClassification, restrictedPlaceholder, shouldBlur, viewerEligibility,
} from "../roraArch/contracts/contentEligibility.js";

const NOW = new Date("2026-09-23T12:00:00.000Z");
/** A birthday exactly `years` and `days` before NOW. */
const born = (years, days = 0) => {
  const d = new Date(NOW);
  d.setUTCFullYear(d.getUTCFullYear() - years);
  d.setUTCDate(d.getUTCDate() - days);
  return d.toISOString().slice(0, 10);
};
const account = (birth_date, extra = {}) => ({ birth_date, ...extra });

// ── The vocabulary ──────────────────────────────────────────────────────────

assert.deepEqual(CONTENT_CLASSIFICATIONS, ["general", "mature", "prohibited"]);
assert.equal(ADULT_AGE, 18, "mature access is an 18 boundary, not the 16 account minimum");

// Unrecognised is unclassified, never `general`. "I do not know this value" and
// "this is fine" must not be the same answer.
for (const junk of [undefined, null, "", "adult", "nsfw", 1, {}, []]) {
  assert.equal(readEnforcedClassification({ contentClassification: junk }), null);
}
for (const known of CONTENT_CLASSIFICATIONS) {
  assert.equal(readEnforcedClassification({ contentClassification: known }), known);
}

// ── Classification: author warning versus enforced decision ─────────────────

{
  const plain = classifyContent({});
  assert.equal(plain.effective, "general");
  assert.equal(plain.adultOnly, false);
  // A post nothing has looked at is UNASSESSED, not approved. This is the
  // distinction the Vision worker loses today when a missing key marks the job
  // `skipped` and writes no subject-state row at all.
  assert.equal(plain.assessed, false, "no classification means nobody has looked, not that it passed");
}

{
  // A legacy post from before the warning existed carries no key and is
  // unchanged by all of this — it renders exactly as it always has.
  const legacy = classifyContent({ blocks: [], contentPolicy: {} });
  assert.equal(legacy.effective, "general");
  assert.equal(legacy.authorWarning, false);
}

{
  const marked = classifyContent({ contentWarning: true });
  assert.equal(marked.authorWarning, true);
  assert.equal(marked.effective, "mature", "the control is labelled 'Mark as NSFW'; that is adult semantics");
  assert.equal(marked.adultOnly, true);
  assert.equal(marked.assessed, false, "an author's own mark is not an assessment of it");
}

{
  // Enforced wins when it is stronger, and an author's unmarked post that a
  // moderator has classified stays classified.
  const overridden = classifyContent({ contentWarning: false, contentClassification: "mature" });
  assert.equal(overridden.effective, "mature");
  assert.equal(overridden.assessed, true);

  // ...and when the author's mark is the stronger of the two, it still counts.
  const authorStronger = classifyContent({ contentWarning: true, contentClassification: "general" });
  assert.equal(authorStronger.effective, "mature", "a moderator saying 'general' does not erase the author's own warning");
}

// An author editing their post cannot lower an enforced classification.
assert.equal(mergeClassification({ contentClassification: "mature" }, { contentClassification: "general" }), "mature");
assert.equal(mergeClassification({ contentClassification: "mature" }, {}), "mature");
assert.equal(mergeClassification({}, { contentClassification: "mature" }), "mature", "an author may raise it");
// A moderator may, because a restore after review has to be expressible.
assert.equal(mergeClassification({ contentClassification: "mature" }, { contentClassification: "general" }, { byModerator: true }), "general");
assert.equal(mergeClassification({ contentClassification: "prohibited" }, { contentClassification: "general" }), "prohibited");

// ── Viewer eligibility, from the account record only ────────────────────────

const anonymous = viewerEligibility(null, NOW);
assert.equal(anonymous.mayViewMature, false);
assert.equal(anonymous.anonymous, true);

// Unknown age is not adulthood — and it is reported as unknown rather than as
// "under 18", so a caller can route the person to the birthday flow instead of
// simply refusing them.
const unknown = viewerEligibility(account(null), NOW);
assert.equal(unknown.mayViewMature, false);
assert.equal(unknown.ageKnown, false);
assert.equal(unknown.reason, "age_unknown");

// Under the account minimum at all.
const under16 = viewerEligibility(account(born(15)), NOW);
assert.equal(under16.mayViewMature, false);

// The band this phase exists for: old enough for an account, not old enough for
// mature material.
for (const age of [16, 17]) {
  const teen = viewerEligibility(account(born(age)), NOW);
  assert.equal(teen.ageKnown, true, `${age} has a known age`);
  assert.equal(teen.isAdult, false);
  assert.equal(teen.mayViewMature, false, `${age} must not receive mature content`);
  assert.equal(teen.reason, "under_18");
}

const adult = viewerEligibility(account(born(18, 1)), NOW);
assert.equal(adult.mayViewMature, true);

// ── The birthday boundary ───────────────────────────────────────────────────

// The day before an eighteenth birthday, and the day of it. An off-by-one here
// either lets a 17-year-old through or holds an adult out, and both are wrong.
assert.equal(viewerEligibility(account(born(18)), NOW).mayViewMature, true, "on the eighteenth birthday, permitted");
assert.equal(viewerEligibility(account(born(17, 364)), NOW).mayViewMature, false, "the day before, not permitted");

// ── A stale stored derivative must not decide anything ──────────────────────

{
  // `ageDerivativeRecheck` early-returns while RORA_PROTECTED_FIELDS is off —
  // the current default — so `age_band` and `is_minor` are only refreshed when
  // the account row is next written. An account that turned 18 and has not
  // posted since still carries `is_minor: true`. Deriving from the date gets
  // this right; reading the column does not.
  const stale = account(born(19), { age_band: "16_17", is_minor: true });
  assert.equal(viewerEligibility(stale, NOW).mayViewMature, true, "the date is the authority, not the cached band");

  // And the reverse: a stale column claiming adulthood for someone who is not.
  const staleOther = account(born(17), { age_band: "18_24", is_minor: false });
  assert.equal(viewerEligibility(staleOther, NOW).mayViewMature, false, "a stale adult band cannot grant access");
}

{
  // A corrected birthday takes effect on the next read, because there is no
  // cached answer to invalidate. This is the same property, stated from the
  // other direction.
  const before = viewerEligibility(account(born(30)), NOW);
  assert.equal(before.mayViewMature, true);
  const afterCorrection = viewerEligibility(account(born(16)), NOW);
  assert.equal(afterCorrection.mayViewMature, false, "a correction restricts immediately");
}

{
  // The sealed representation, for the rollout mode where the date is not
  // readable on a request path.
  const sealed = { birth_date: null, birth_date_enc: "x", age_band: "16_17", is_minor: true };
  assert.equal(viewerEligibility(sealed, NOW).mayViewMature, false);
  const sealedAdult = { birth_date: null, birth_date_enc: "x", age_band: "25_34", is_minor: false };
  assert.equal(viewerEligibility(sealedAdult, NOW).mayViewMature, true);
  const sealedUnder = { birth_date: null, birth_date_enc: "x", age_band: "under_16", is_minor: true };
  assert.equal(viewerEligibility(sealedUnder, NOW).mayViewMature, false);
}

// ── Access: the payload decision ────────────────────────────────────────────

const general = classifyContent({});
const mature = classifyContent({ contentWarning: true });
const prohibited = classifyContent({ contentClassification: "prohibited" });
const teen = viewerEligibility(account(born(16)), NOW);

assert.equal(mayAccess(general, teen).allowed, true, "ordinary content is not blocked for a 16-year-old");
assert.equal(mayAccess(general, anonymous).allowed, true, "anonymous public browsing is not disabled globally");
assert.equal(mayAccess(mature, teen).allowed, false);
assert.equal(mayAccess(mature, teen).reason, "under_18");
assert.equal(mayAccess(mature, unknown).allowed, false, "unknown age is refused mature material");
assert.equal(mayAccess(mature, anonymous).allowed, false);
assert.equal(mayAccess(mature, adult).allowed, true);

// An adult opt-in authorises mature material. It never authorises material that
// is not permitted at all.
assert.equal(mayAccess(prohibited, adult).allowed, false);
assert.equal(mayAccess(prohibited, adult).reason, "prohibited_content");

// ── Display: blur, which only applies to content already permitted ──────────

assert.equal(shouldBlur(general, adult, false), false);
assert.equal(shouldBlur(mature, adult, false), true, "the preference defaults to hiding");
assert.equal(shouldBlur(mature, adult, true), false, "an adult who opted in sees it");
// The toggle is not the authority. A teen with the flag somehow on still blurs,
// and `mayAccess` has already kept the body out of the payload anyway.
assert.equal(shouldBlur(mature, teen, true), true);
assert.equal(mayEnableMaturePreference(teen), false, "the write is refused too, not only the read");
assert.equal(mayEnableMaturePreference(unknown), false);
assert.equal(mayEnableMaturePreference(adult), true);

// ── The placeholder carries nothing ─────────────────────────────────────────

{
  const item = {
    id: 42, cursor: "c-42", text_content: "secret", caption: "secret", media: ["https://example.invalid/x.jpg"],
    author: { id: 7, username: "someone" }, metadata: { contentWarning: true },
  };
  const safe = restrictedPlaceholder(item, "under_18");
  assert.equal(safe.id, 42, "the row keeps its place so pagination still works");
  assert.equal(safe.cursor, "c-42");
  assert.equal(safe.restricted, true);
  assert.equal(safe.restrictedReason, "under_18");
  // Nothing else survives. Serialised and searched, so a field added later that
  // happens to carry a body cannot slip through unnoticed.
  const serialised = JSON.stringify(safe);
  for (const leak of ["secret", "example.invalid", "someone", "contentWarning"]) {
    assert.equal(serialised.includes(leak), false, `placeholder must not carry ${leak}`);
  }
  assert.deepEqual(
    Object.keys(safe).sort(),
    ["contentUnavailable", "cursor", "id", "restricted", "restrictedReason", "sensitive"],
    "the placeholder's whole shape is pinned, so a field added later cannot quietly carry a body",
  );
}

console.log("contentEligibility.contract: all assertions passed");
