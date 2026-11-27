// WHERE RORA IS AVAILABLE: INTERIM NOTICE ON TERMS r13 AND PRIVACY r20 (release 2.2.19z.12, owner 26 Nov 2026, #2861)
// =================================================================================================================
// The documents armed for 2 December 2026 (Terms r13 §t22 "Where Rora is available"; Privacy r20 §p1's bullet and
// §p19 "Where Rora is available") list 12 countries. Since 2.2.19z.11 sign-up is also open from the Philippines, and
// since 2.2.19z.12 from Malaysia for people aged 18 or older (signupRegions.json countries and adultOnlyCountries),
// and since 2.2.19z.13 from Kenya for people aged 18 or older. The owner chose option (a) of the 2.2.19z.11 receipt (an
// API-served notice, no re-arm) and approved each sentence, word for word (#2861; #2870 for Kenya).
//
// Served by the API's public legal catalog (GET /rora/main/legal/catalog → interimNotices, via publicInterimNotices),
// deliberately NOT in shared/legal/catalog.json (every client bundles that file: phone freeze). It lists only r13 and
// r20, so it shows on the upcoming documents (/legal/upcoming) now and on /terms and /privacy from 2 December. The
// frozen legal readers (CurrentPolicy.jsx, UpcomingPolicy.jsx) place every served notice after the document's
// overview; they have no per-section anchor, so the notice names §t22 / §p1 / §p19 in `note` only. An added notice,
// not a new version: no document id, hash, release.json or acceptance changes; no email, push or overlay.
import crypto from "node:crypto";

const PARAGRAPHS = Object.freeze([
  "Since 26 November 2026, new accounts can also be created from the Philippines, and from Malaysia by people aged 18 or older.",
  // 2.2.19z.13 (owner, 27 Nov 2026, #2870): the approved Kenya sentence, word for word, after the PH/MY one.
  "Since 27 November 2026, new accounts can also be created from Kenya by people aged 18 or older.",
]);

// Over the paragraphs joined by a blank line (UTF-8), as for the catalog's notices.
const SHA256 = crypto.createHash("sha256").update(PARAGRAPHS.join("\n\n"), "utf8").digest("hex");
const TITLE = "Where Rora is available";
const SOURCE = "Owner, 26 Nov 2026 (#2861): option (a) of the 2.2.19z.11 receipt, the API-served interim notice; the sentence approved word for word. Owner, 27 Nov 2026 (#2870): the Kenya sentence, word for word";
const note = (sections) => `An added notice shown with the listed document, not a new version: no document id, hash or acceptance changes. It qualifies ${sections} "Where Rora is available" (the 12-country list). Served by the API's public legal catalog; not in shared/legal/catalog.json. sha256 is over the paragraphs joined by a blank line (UTF-8).`;

export const COUNTRIES_TERMS_NOTICE = Object.freeze({
  id: "countries-terms",
  kind: "terms",
  appliesTo: Object.freeze(["terms:2026-11-24.r13:83469c3a9122a890"]), // in force from 2 December 2026
  title: TITLE,
  paragraphs: PARAGRAPHS,
  sha256: SHA256,
  source: SOURCE,
  acceptance: "none",
  note: note("section t22"),
});

export const COUNTRIES_PRIVACY_NOTICE = Object.freeze({
  id: "countries-privacy",
  kind: "privacy",
  appliesTo: Object.freeze(["privacy:2026-11-24.r20:11fe6c6431bf82a6"]), // in force from 2 December 2026
  title: TITLE,
  paragraphs: PARAGRAPHS,
  sha256: SHA256,
  source: SOURCE,
  acceptance: "none",
  note: note("the p1 bullet and section p19"),
});

/** The two notices, by id, for publicInterimNotices (mediaArch/knownContent/photoDnaNotice.js). */
export const COUNTRIES_NOTICES = Object.freeze({
  [COUNTRIES_TERMS_NOTICE.id]: COUNTRIES_TERMS_NOTICE,
  [COUNTRIES_PRIVACY_NOTICE.id]: COUNTRIES_PRIVACY_NOTICE,
});
