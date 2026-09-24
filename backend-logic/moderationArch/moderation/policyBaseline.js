/**
 * THE BASELINE TEXT RULES, DERIVED FROM THE POLICY RORA ALREADY PUBLISHES.
 *
 * `DEFAULT_POLICY_CONFIG` ships `textBlocklist: []` and `autoRemovePatterns: []`
 * with `textPatternMatching` ENABLED — a classifier running against nothing.
 * Nothing has ever written a non-empty `moderation_policy_versions` row, so
 * that is the live configuration.
 *
 * ─── WHERE THESE RULES COME FROM ────────────────────────────────────────────
 *
 * Not from an executor's judgement about what should be sayable. Every entry
 * traces to a clause of the CURRENTLY SERVED Terms of Service
 * (`terms:2026-03-12`, §"Community Rules and Prohibited Conduct"), quoted in
 * `TERMS_CLAUSES` below. If a rule cannot be traced to a published clause it
 * does not belong here, because enforcing an unpublished rule is enforcing a
 * rule nobody agreed to.
 *
 * ─── WHY `autoRemovePatterns` STAYS EMPTY, WHICH IS NOW A DECISION ──────────
 *
 * Before Phase 7.5 a text rule had two possible outcomes: auto-remove, or flag
 * and leave the content up. With no middle state, an empty auto-remove list was
 * simply an absence.
 *
 * There is now a third: HOLD, applied before publication. And once holding
 * exists, refusing on a keyword match is strictly worse than holding in every
 * case — a held post is never published either, and it additionally gets a
 * human decision. A false positive on a hold costs one review; a false positive
 * on an auto-remove refuses somebody's legitimate post outright, with a regex as
 * the only judge.
 *
 * So the list stays empty ON PURPOSE, and this comment is the record of that
 * being a choice rather than an oversight. `screenForPublication` still honours
 * the list if an operator fills it — the mechanism is not removed, only unused.
 *
 * ─── WHAT A KEYWORD LIST IS NOT ─────────────────────────────────────────────
 *
 * It is not comprehensive abuse detection, and `COVERAGE` below says so clause
 * by clause. Three of the seven published prohibitions cannot be detected from
 * text at all, and one is covered by rate limits rather than by words. Shipping
 * a list without that map is how a list comes to be mistaken for a guarantee.
 *
 * NOT ACTIVATED BY THIS FILE. Activation is `activate_policy`, root tier, through
 * the existing portal flow. `scripts/seedModerationPolicy.mjs` writes the
 * version; a human turns it on.
 */

/** The published clauses, verbatim, so a reviewer can check the mapping. */
export const TERMS_CLAUSES = Object.freeze({
  harassment: "Harassment, hate speech, threats, or incitement of violence.",
  illegal: "Illegal content, sexual content involving minors, or non-consensual sexual content.",
  doxxing: "Doxxing, stalking, or sharing personal information without consent.",
  spam: "Spamming, scraping, or attempts to overload the service.",
  malware: "Uploading malware or attempting to exploit security vulnerabilities.",
  circumvention: "Circumventing blocks, privacy settings, or access controls.",
});

/**
 * What text matching can and cannot reach, per clause. Read this before
 * claiming coverage to a store reviewer.
 */
export const COVERAGE = Object.freeze([
  {
    clause: "harassment",
    textRules: "partial",
    covers: "Explicit threats to kill or harm, and explicit encouragement of suicide. These are phrasings, and phrasings are matchable.",
    doesNotCover:
      "Hate speech and harassment in general. Both are overwhelmingly contextual — the same words are abuse, quotation, reclamation or discussion depending on who is speaking to whom. A slur list is an operator-maintained input (see `operatorTermsFile`), deliberately not committed to this repository, and even complete it would not make this clause covered.",
    otherEnforcement: "User reports, block and restrict, the report threshold, and operator review.",
  },
  {
    clause: "illegal",
    textRules: "narrow",
    covers: "Unambiguous solicitation phrasings for sexual material involving minors.",
    doesNotCover:
      "The material itself. Text rules read captions, never pixels. Image screening is a separate check and there is no video, audio or child-abuse classifier in this deployment at all — see the publication gate's coverage matrix.",
    otherEnforcement: "`csam` is a HARD_POLICY_REASON: one report quarantines with no threshold, and the child-safety case workflow follows.",
  },
  {
    clause: "doxxing",
    textRules: "partial",
    covers: "Explicit solicitation or announcement of someone's address or identity.",
    doesNotCover:
      "The personal information itself. Whether a street address is doxxing depends entirely on whose it is and whether they consented, which no pattern can know.",
    otherEnforcement: "Reports and operator review.",
  },
  {
    clause: "spam",
    textRules: "partial",
    covers: "Common advance-fee and crypto-giveaway phrasings.",
    doesNotCover: "Volume, coordination and scraping, which are behaviours rather than words.",
    otherEnforcement: "`rateLimits` in this same policy, enforced by `checkRateAbuse`.",
  },
  {
    clause: "malware",
    textRules: "none",
    covers: "Nothing. A payload is a file, not a phrase.",
    doesNotCover:
      "The entire clause. Malicious uploads and exploit attempts are not detectable from the text that accompanies them, and no rule here pretends otherwise. There is no malware scanner in this deployment.",
    otherEnforcement: "Upload MIME and size policy; no malware scanner exists.",
  },
  {
    clause: "circumvention",
    textRules: "none",
    covers: "Nothing. Evading a block is an action, and it leaves no characteristic text.",
    doesNotCover:
      "The entire clause. Block evasion, ban evasion and access-control circumvention are patterns of behaviour across accounts and sessions; a single piece of content carries no evidence of them.",
    otherEnforcement: "`user_blocks` enforcement in the access layer, and the database-level block guards.",
  },
]);

/**
 * Terms routed to HOLD. Literal, case-insensitive substring matches —
 * `screenForPublication` lowercases both sides.
 *
 * Kept SMALL on purpose. Every entry is a phrase whose ordinary uses are rare
 * enough that a human looking at the rare ones is an acceptable cost, because
 * the cost is a review and not a refusal. A list that tried to be exhaustive
 * would be a list that buries its reviewers, and a buried reviewer approves
 * things unread.
 *
 * Each entry carries the clause it comes from. `seedModerationPolicy.mjs`
 * flattens this to the plain string array the policy schema takes; the shape
 * here is what makes it reviewable.
 */
/**
 * Whether a term is safe to match as a bare substring.
 *
 * Literal matching has no word boundary, so the hazard is a term that can fall
 * INSIDE a longer ordinary word — "kys" is in "whiskys". Raw length is a poor
 * proxy for that: "cp trade" is short and perfectly safe, because a term
 * containing a space is already anchored to word edges by the space itself.
 *
 * So the real condition is: a term must be a multi-word phrase, or long enough
 * that an innocent word containing it is implausible. Pinned by test rather
 * than left to whoever edits the list next.
 */
export const MIN_SINGLE_WORD_LENGTH = 12;
export function termIsSubstringSafe(term) {
  return term.includes(" ") || term.length >= MIN_SINGLE_WORD_LENGTH;
}

export const BASELINE_TERMS = Object.freeze([
  // harassment — explicit threats and suicide encouragement
  { term: "i will kill you", clause: "harassment", reason: "credible_threat" },
  { term: "i'm going to kill you", clause: "harassment", reason: "credible_threat" },
  { term: "kill yourself", clause: "harassment", reason: "self_harm" },
  // "kys" is DELIBERATELY ABSENT, and the reason is a limitation worth naming.
  // `textBlocklist` is literal SUBSTRING matching — the contract says so and
  // `screenForPublication` implements it as `lowered.includes(term)`. A
  // three-character term therefore matches inside ordinary words: "whiskys"
  // contains "kys". Expressing "the standalone token kys" needs a word
  // boundary, which this field cannot represent and `autoRemovePatterns` can —
  // but that field refuses rather than holds, which is the wrong outcome for a
  // term this ambiguous. Until the rule can be expressed at the right strength
  // it is better absent than wrong, and `MIN_TERM_LENGTH` keeps it that way.
  { term: "you should die", clause: "harassment", reason: "self_harm" },

  // illegal — solicitation phrasings, clinical and unambiguous
  { term: "child porn", clause: "illegal", reason: "csam" },
  { term: "cp trade", clause: "illegal", reason: "csam" },
  { term: "underage nudes", clause: "illegal", reason: "csam" },
  { term: "loli hentai", clause: "illegal", reason: "csam" },

  // doxxing — solicitation or announcement, not the data itself
  { term: "dox them", clause: "doxxing", reason: "doxxing" },
  { term: "his home address is", clause: "doxxing", reason: "doxxing" },
  { term: "her home address is", clause: "doxxing", reason: "doxxing" },
  { term: "their home address is", clause: "doxxing", reason: "doxxing" },

  // spam — advance-fee and giveaway phrasings
  { term: "free crypto giveaway", clause: "spam", reason: "spam" },
  { term: "double your bitcoin", clause: "spam", reason: "spam" },
  { term: "claim your prize now", clause: "spam", reason: "spam" },
]);

/**
 * Where an operator-maintained slur list is loaded from, if one exists.
 *
 * Deliberately a path and not a committed list. A slur list in a public
 * repository is a slur list in a public repository; it also ages badly and is
 * jurisdiction- and community-specific in ways this file cannot be. The
 * mechanism is here so the decision is the operator's and the absence is
 * visible rather than silent.
 */
export const OPERATOR_TERMS_FILE = "RORA_MODERATION_TERMS_FILE";

/**
 * The baseline policy config, in the shape `POLICY_FIELD_SPEC` validates.
 *
 * Thresholds and rate limits are carried over from `DEFAULT_POLICY_CONFIG`
 * unchanged — this phase was asked for text rules, and quietly retuning a
 * threshold while doing so would be a change nobody asked to review.
 */
export function baselinePolicyConfig({ operatorTerms = [] } = {}) {
  return {
    textBlocklist: [...BASELINE_TERMS.map((entry) => entry.term), ...operatorTerms],
    // Empty on purpose. See the header.
    autoRemovePatterns: [],
    autoQuarantineThresholds: { reportCount: 5, confidenceScore: 0.9 },
    autoFlagThresholds: { reportCount: 2, confidenceScore: 0.6 },
    rateLimits: { postsPerHour: 30, commentsPerHour: 60, messagesPerMinute: 20 },
    classifiers: { textPatternMatching: true, mediaScanning: true, rateLimitChecks: true },
  };
}

/** Clause → the terms that claim to cover it, for the reviewable summary. */
export function coverageSummary() {
  return COVERAGE.map((row) => ({
    ...row,
    clauseText: TERMS_CLAUSES[row.clause],
    termCount: BASELINE_TERMS.filter((t) => t.clause === row.clause).length,
  }));
}
