// AI-ASSISTED VERSE SETUP: INTERIM NOTICE ON THE POLICY IN FORCE (release 2.2.19z.8, owner 25 Nov 2026, #2828)
// ============================================================================================================
// The Privacy Policy in force until 2 December 2026 (privacy:2026-09-05) says nothing about AI, while Verse setup
// already sends the description to Anthropic and the app's consent sheet names Anthropic. This notice closes that gap
// until the switch: it is privacy r20's own sentences, word for word (p8: the Anthropic bullet, the OpenAI bullet and
// the "AI-assisted Verse setup." paragraph), which the owner approved as part of r20. No sentence points to a section
// the 2026-09-05 policy lacks, so none was adjusted.
//
// It lists ONLY the policy in force now. r20 holds the same text, so the notice retires itself when the 2 December
// switch selects r20; nothing about that switch changes (documents, hashes, release.json, the notice row).
//
// Served by the API's public legal catalog (GET /rora/main/legal/catalog → interimNotices, via publicInterimNotices),
// like the PhotoDNA notice, and deliberately NOT in shared/legal/catalog.json: every client build bundles that file,
// so adding it there would change the phone builds (frozen byte for byte, rora-frontend/PHONE-FREEZE.md). The legal
// reader (rora-frontend/src/pages/legal/CurrentPolicy.jsx, useServedInterimNotices) adds served notices to the page.
// An added notice, not a new version: no acceptance, email, push or overlay.
import crypto from "node:crypto";

export const AI_SETUP_NOTICE_ID = "ai-setup-interim";

// privacy:2026-11-24.r20:11fe6c6431bf82a6, section p8, verbatim (asserted against shared/legal/catalog.json in
// tests/aiSetupNotice.test.mjs).
const PARAGRAPHS = Object.freeze([
  "• Anthropic receives the description and setup drafts you submit when you ask Rora to plan a Verse (AI-assisted setup, using Anthropic's Claude models). Anthropic doesn't use this to train its models, and it deletes it within 30 days unless it has to keep it longer to enforce its usage rules or because the law requires it. If its safety systems flag a request under those rules, it can keep the request and the reply for up to 2 years.",
  "• OpenAI received the description and setup drafts for AI-assisted setup until November 2026, when setup moved to Anthropic. Rora sends OpenAI nothing now. By default, OpenAI doesn't use API data to train its models; it may keep that data for up to 30 days for abuse monitoring, or longer if the law requires it.",
  "AI-assisted Verse setup. About AI setup, in Create Verse, explains that your creative description and generated setup drafts go to Anthropic to plan a Verse. The setup name, account details, private conversations and uploaded visuals are not added to the model input, but details you write into the description are. This is separate from recommendation learning. Optional aesthetic image naming, new AI trend discovery and AI analysis of operational incident text are paused. An embedding service may compute numerical features of images or text; that is not training a general-purpose model, and Rora's content permission does not allow unrelated model training or advertising use of your work.",
]);

export const AI_SETUP_NOTICE = Object.freeze({
  id: AI_SETUP_NOTICE_ID,
  kind: "privacy",
  appliesTo: Object.freeze([
    "privacy:2026-09-05:067c5d437baa43d7", // the policy in force until 2 December 2026, and only that one
  ]),
  title: "AI-assisted Verse setup",
  paragraphs: PARAGRAPHS,
  // Over the paragraphs joined by a blank line (UTF-8), as for the catalog's notices.
  sha256: crypto.createHash("sha256").update(PARAGRAPHS.join("\n\n"), "utf8").digest("hex"),
  source: "Owner, 25 Nov 2026 (#2828, \"Add note then\"): privacy r20 p8's own sentences, word for word (the Anthropic bullet, the OpenAI bullet and the \"AI-assisted Verse setup.\" paragraph), approved by the owner as part of r20",
  acceptance: "none",
  note: "An added notice shown with the listed document, not a new version: no document id, hash or acceptance changes. It lists only the current policy, so it retires itself when the 2 December policy (r20, which carries the same sentences) takes effect. Served by the API's public legal catalog; not in shared/legal/catalog.json. sha256 is over the paragraphs joined by a blank line (UTF-8).",
});

/** The interim notices the API always serves in addition to the catalog's own: { "ai-setup-interim": … }. */
export const SERVED_INTERIM_NOTICES = Object.freeze({ [AI_SETUP_NOTICE_ID]: AI_SETUP_NOTICE });
