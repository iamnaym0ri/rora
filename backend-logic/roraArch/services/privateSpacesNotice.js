// PRIVATE SPACES AND PUBLIC TEXT: INTERIM NOTICES (release 2.2.19z.9, owner 25 Nov 2026, #2834/#2836/#2840)
// =============================================================================================================
// The owner approved the wording on 25 Nov ("Yes go ahead with the wording"): the two drafts of
// docs/reports/refine-2834-text-policy-2026-11-25/draft-notices.json (revised for #2836), word for word, with
// [release date] filled with the release's date (25 November 2026). From this release, DM text is not checked, DM media
// between adults is matched for known child sexual abuse material only, invite-only Verses' text is not checked,
// and public text has three levels. The documents (privacy 2026-09-05 and r20, Terms r13) said otherwise; these
// notices say what changed, as the ai-setup-interim notice did for AI setup.
//
// Served by the API's public legal catalog (GET /rora/main/legal/catalog → interimNotices, via publicInterimNotices),
// deliberately NOT in shared/legal/catalog.json (every client bundles that file: phone freeze). The legal readers add
// served notices to the listed documents (CurrentPolicy.jsx, UpcomingPolicy.jsx, useServedInterimNotices). An added
// notice, not a new version: no document id, hash, release.json or acceptance changes; no email, push or overlay.
//
//   private-spaces-interim  privacy: the policy in force (2026-09-05) and r20 (in force from 2 December 2026);
//   private-spaces-terms    terms: r13 only (the Terms in force, 2026-03-12, say nothing about checks), so it shows
//                           on the upcoming r13 page now and on /terms from 2 December.
import crypto from "node:crypto";

export const PRIVATE_SPACES_RELEASE_DATE = "25 November 2026";

const PRIVACY_PARAGRAPHS = Object.freeze([
  "From 25 November 2026, Rora changes what it checks in what you write and send: direct messages and invite-only Verses are checked less, and public text is checked as described below. This notice replaces what this policy and its other added notices say about text checks, held messages and nudity checks in direct messages. Everything else they say about safety checks still applies.",
  "Direct messages. The text of direct messages is not checked at all: nothing you write in a direct message, a group conversation, a Look Into message or a Verse direct message is refused, held for review or matched against a word list. Images and videos you send in direct messages are still checked against known child sexual abuse material before they are stored. They are not sent to Google Cloud Vision for a nudity check, unless someone in the conversation is 16 or 17 or their age isn't known.",
  "Invite-only Verses. The text in an invite-only Verse (posts, comments, chat, Channel Hub, discussions and profiles) is not checked. Images and videos there are checked as before.",
  "Public spaces. In public Verses, in Main comments and posts, and in profile bios and Verse profiles, text is checked automatically before it is posted, on Rora's own servers. It is refused if it contains the most serious abuse (slurs, hate speech against a protected group, violent or terrorist threats, harassment that urges someone to harm themselves, and requests for sexual material involving children), swearing used as an insult aimed at someone, or graphic sexual language. Everyday swearing is allowed, but a short text made mostly of swear words is refused. Nothing is held for review. Posting the same text several times in a few minutes, or posting very fast, is limited for a short time.",
  "Reports and blocks work everywhere, including in direct messages and invite-only Verses. The operator can still read a direct message when reviewing a report, when preserving a conversation linked to a child-safety report or match, or when answering a lawful request.",
]);

const TERMS_PARAGRAPHS = Object.freeze([
  "From 25 November 2026, what \"Community standards\", \"Mature subjects and explicit content\", \"Safety checks on what you share\" and \"Messages and calls\" say about text checks, held messages and nudity checks is replaced as follows. Everything else in them still applies.",
  "The text of direct messages and of invite-only Verses is not checked, and nothing is held for review. In public spaces, text is refused before it is posted when it contains slurs, hate speech, threats, harassment that urges self-harm or requests for sexual material involving children, when it uses swearing as an insult aimed at someone, when it is graphic sexual language, or when it is mostly swear words. Everyday swearing is allowed, and repeated or very fast posting is limited for a short time. Every image and video is still checked against known child sexual abuse material before it is stored; images and videos in direct messages are checked for nudity only when someone in the conversation is 16 or 17 or their age isn't known.",
  "These Terms and the community standards still apply everywhere, including in direct messages and invite-only Verses, and you can report or block anyone there.",
]);

// Over the paragraphs joined by a blank line (UTF-8), as for the catalog's notices.
const digest = (paragraphs) => crypto.createHash("sha256").update(paragraphs.join("\n\n"), "utf8").digest("hex");
const SOURCE = "Owner, 25 Nov 2026 (#2840, \"Yes go ahead with the wording\"): draft-notices.json (#2834, revised for #2836), word for word, [release date] = 25 November 2026";
const NOTE = "An added notice shown with the listed documents, not a new version: no document id, hash or acceptance changes. Served by the API's public legal catalog; not in shared/legal/catalog.json. sha256 is over the paragraphs joined by a blank line (UTF-8).";

export const PRIVATE_SPACES_PRIVACY_NOTICE = Object.freeze({
  id: "private-spaces-interim",
  kind: "privacy",
  appliesTo: Object.freeze(["privacy:2026-09-05:067c5d437baa43d7", "privacy:2026-11-24.r20:11fe6c6431bf82a6"]),
  title: "Changes to safety checks",
  paragraphs: PRIVACY_PARAGRAPHS,
  sha256: digest(PRIVACY_PARAGRAPHS),
  source: SOURCE,
  acceptance: "none",
  note: NOTE,
});

export const PRIVATE_SPACES_TERMS_NOTICE = Object.freeze({
  id: "private-spaces-terms",
  kind: "terms",
  appliesTo: Object.freeze(["terms:2026-11-24.r13:83469c3a9122a890"]),
  title: "Changes to safety checks",
  paragraphs: TERMS_PARAGRAPHS,
  sha256: digest(TERMS_PARAGRAPHS),
  source: SOURCE,
  acceptance: "none",
  note: NOTE,
});

/** The two notices, by id, for publicInterimNotices (mediaArch/knownContent/photoDnaNotice.js). */
export const PRIVATE_SPACES_NOTICES = Object.freeze({
  [PRIVATE_SPACES_PRIVACY_NOTICE.id]: PRIVATE_SPACES_PRIVACY_NOTICE,
  [PRIVATE_SPACES_TERMS_NOTICE.id]: PRIVATE_SPACES_TERMS_NOTICE,
});
