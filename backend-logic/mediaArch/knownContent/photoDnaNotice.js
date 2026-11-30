// PHOTODNA PUBLIC NOTICE (PhotoDNA switch-on Part 2, owner brief 11 Nov 2026)
// ============================================================================
// Wording: Microsoft's licence (s.8) limits it to the sentence drafted in
// docs/reports/platform-sweep-2026-10/server/legal-226.md, and this is that sentence, verbatim. The title only names
// the technology. The owner approves the final text.
//
// Served ONLY while PhotoDNA is configured (photoDnaConfig(env).state === "configured": all three PHOTODNA_* variables
// set and valid), by the API's public legal catalog (GET /rora/main/legal/catalog → interimNotices). The owner's one
// variable apply therefore turns the scanning and this notice on together, and removing the variables (one apply)
// takes both away.
//
// It is deliberately NOT in shared/legal/catalog.json: every client build bundles that file, including the phone app
// and the phone/tablet website, which are frozen byte for byte at 2.2.13 (rora-frontend/PHONE-FREEZE.md). The frozen
// legal pages render only the bundled notices, so showing this one on a page needs an owner-approved client change
// (see docs/reports/photodna-switch-on-2026-11-11.md, Part 2).
//
// After 2 December: it lists r12 as well (release 2.2.16; r12 superseded r11 as the upcoming version with the same
// effective date), r13 (release 2.2.17a; r13 superseded r12 the same way), r14 (release 2.2.19), r15 (release
// 2.2.19g; r15 superseded r14 the same way), r16 (release 2.2.19k; r16 superseded r15 the same way) and r17 (release
// 2.2.19q; r17 superseded r16 the same way), the Privacy Policy in force from then (none names Microsoft), so it stays
// served with it for as long as PhotoDNA is configured, until a later version includes a provider line. The sentence
// itself is unchanged.
import crypto from "node:crypto";
import { photoDnaConfig } from "./matchers/photoDna.js";
import { SERVED_INTERIM_NOTICES } from "../../roraArch/services/aiSetupNotice.js";
import { PRIVATE_SPACES_NOTICES } from "../../roraArch/services/privateSpacesNotice.js";
import { COUNTRIES_NOTICES } from "../../roraArch/services/countriesNotice.js";

export const PHOTODNA_NOTICE_ID = "photodna-hash-check";

const PARAGRAPHS = Object.freeze([
  "Rora uses PhotoDNA technology licensed by Microsoft at no cost. When an image is uploaded, only a non-reversible hash of it, never the image, is sent to Microsoft to check it against lists of known child sexual abuse material.",
]);

export const PHOTODNA_NOTICE = Object.freeze({
  id: PHOTODNA_NOTICE_ID,
  kind: "privacy",
  appliesTo: Object.freeze([
    "privacy:2026-09-05:067c5d437baa43d7", // the policy in force until 2 December 2026
    "privacy:2026-11-10.r11:d28d9ff3fd6170fe", // the upcoming policy until release 2.2.16 superseded it
    "privacy:2026-11-12.r12:f93cf4653bf70133", // the upcoming policy until release 2.2.17a superseded it (release 2.2.16)
    "privacy:2026-11-13.r13:8ab24fac9a24518a", // the upcoming policy until release 2.2.19 superseded it (release 2.2.17a)
    "privacy:2026-11-14.r14:6ce9a23332a3b49e", // the upcoming policy until release 2.2.19g superseded it (release 2.2.19, owner-directed)
    "privacy:2026-11-16.r15:4bb7f029bb1569cf", // the upcoming policy until release 2.2.19k superseded it (release 2.2.19g, owner-approved B8)
    "privacy:2026-11-19.r16:852be77135ca3afa", // the upcoming policy until release 2.2.19q superseded it (release 2.2.19k, owner-directed: the account switch)
    "privacy:2026-11-21.r17:1f7635730ad0538c", // the upcoming policy until release 2.2.19u superseded it (release 2.2.19q, List 01 S6: GIPHY-direct GIFs)
    "privacy:2026-11-22.r18:16df9baed99b52cd", // the upcoming policy until release 2.2.19z.3 superseded it (release 2.2.19u, List 03: device copies of conversations and media)
    "privacy:2026-11-24.r19:4dc0b774ac8195d3", // the upcoming policy until release 2.2.19z.5 superseded it (release 2.2.19z.3, owner-approved O7: TX/UT/LA 18+, unchecked images)
    "privacy:2026-11-24.r20:11fe6c6431bf82a6", // the policy in force from 2 December 2026 (release 2.2.19z.5, #2780: an automatic check verifies each completed erasure)
  ]),
  title: "PhotoDNA",
  paragraphs: PARAGRAPHS,
  // Over the paragraphs joined by a blank line (UTF-8), as for the catalog's notices.
  sha256: crypto.createHash("sha256").update(PARAGRAPHS.join("\n\n"), "utf8").digest("hex"),
  source: "PhotoDNA switch-on (owner brief, 11 Nov 2026), Part 2: the licence-bound sentence of round 2.2.6 S-09 (legal-226.md), Microsoft's licence s.8. Final text: owner approval pending.",
  acceptance: "none",
  note: "An added notice, not a new version: no document id, hash or acceptance changes. Served by the API's public legal catalog only while PhotoDNA is configured (all three PHOTODNA_* variables set), so it switches on and off with the scanning. Not in shared/legal/catalog.json. sha256 is over the paragraphs joined by a blank line (UTF-8).",
});

/** The interim notices that depend on the runtime configuration: { "photodna-hash-check": … } or {}. */
export function conditionalInterimNotices(env = process.env) {
  return photoDnaConfig(env).state === "configured" ? { [PHOTODNA_NOTICE_ID]: PHOTODNA_NOTICE } : {};
}

/**
 * The catalog's own notices, plus the conditional ones and the always-served ones (release 2.2.19z.8: the AI setup
 * notice, aiSetupNotice.js; 2.2.19z.9: privateSpacesNotice.js; 2.2.19z.12: countriesNotice.js). An added notice
 * never replaces a catalog notice.
 */
export function publicInterimNotices(catalogNotices, env = process.env) {
  const own = catalogNotices && typeof catalogNotices === "object" ? catalogNotices : {};
  const added = Object.entries({ ...conditionalInterimNotices(env), ...SERVED_INTERIM_NOTICES, ...PRIVATE_SPACES_NOTICES, ...COUNTRIES_NOTICES })
    .filter(([id]) => !Object.hasOwn(own, id));
  return { ...own, ...Object.fromEntries(added) };
}
