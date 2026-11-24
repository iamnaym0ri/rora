// Release 2.2.16 (owner brief 12 Nov 2026, item 2; wording owner-approved 12 Nov, "Approve as drafted", same 2 December
// date, no new notice): Privacy Policy r12 is r11 plus ONLY the four provider sign-up paragraphs below and ONE appended
// changelog line. A provider sign-up now starts with the provider and asks for the birthday at profile setup, so the
// r11 sentence "The birthday check runs before we start an email verification or a sign-up through Google, Discord or
// Apple" no longer describes Rora. Like r10 and r11 it keeps the 2 December 2026 effective date and does not restart
// the notice. The terms stay r10. This pins all of it mechanically, and pins the new claims to the code that does them.
import fs from "node:fs";
import crypto from "node:crypto";
import { describe, expect, test } from "vitest";

const read = (p) => fs.readFileSync(new URL(`../../${p}`, import.meta.url), "utf8");
const catalog = JSON.parse(read("shared/legal/catalog.json"));
const release = JSON.parse(read("shared/legal/release.json"));
const sha = (text) => crypto.createHash("sha256").update(text, "utf8").digest("hex");

const R11 = { id: "privacy:2026-11-10.r11:d28d9ff3fd6170fe", sha256: "d28d9ff3fd6170fed64232cb1f815f30fd63336fd36542c43134bfb331f6893a" };
const R12 = "privacy:2026-11-12.r12:f93cf4653bf70133";
const TERMS = "terms:2026-11-07.r10:061447ce159b0e4f";
// Owner-approved text (12 Nov 2026), verbatim, keyed "section:paragraph".
const APPROVED = {
  "p2:0": "Before you register. If you sign up with email, we ask for your birthday first, to check that you are old enough; if you sign up through Google, Discord or Apple, we ask for it at profile setup (see \"Registering\"). The screen uses a session cookie and a short-lived decision record so that the result stays consistent and can't be retried at once with a different date. The decision record holds a session-based identifier, the result, an expiry time, a protected comparison value (for an eligible result) and, once issued, a link to your sign-up token. After an under-age result in a sign-up through a provider, a second record holds that result for the provider account, under a protected value derived from it. Neither record holds your birthday, email, IP address or sign-in provider identity. Checking the birthday you submit is still processing personal information, and ordinary connection and security records can exist before an account is created.",
  "p2:1": "Registering. The birthday check runs before we start an email verification. A sign-up through Google, Discord or Apple (including continuing with a provider account that no Rora account uses) starts with the provider: we receive the provider's account details, and your birthday if you let Google share it, before the age check, which runs at profile setup. We hold them only for that pending sign-up, and delete them at once if you are under the minimum age, or when the pending sign-up expires. Continuing gives us your email, username, sign-in details and full date of birth. If you use a password, we store only a hash of it. Unfinished registrations can leave short-lived verification and provider records. Signing in to an existing account through a provider lets us look for the linked account; it never creates a new account without the sign-up checks. A waitlist submission contains your email and anything optional you choose to add.",
  "p4:1": "Sign-in providers. If you sign in with Google, Discord or Apple, the provider gives us the identifiers and account information the connection allows, such as your email, name or profile image, and, if you let Google share it when you sign up, your birthday, which is used only for the age check and as your account's birthday. Rora keeps the link and sign-in state for that connection. If you signed in with Apple and your account is erased, we revoke Rora's Apple sign-in authorization as part of the erasure.",
  "p10:12": "• Unfinished sign-up and sign-in: pending sign-up tokens last 30 minutes, and a provider sign-up's details (with any birthday the provider shared) are deleted with them, or at once if you are under the minimum age; verification and reset codes last 10 minutes. An eligible birthday decision expires after 30 minutes; a rejection marker expires after 24 hours, applies to the session and, in a sign-up through a provider, to that provider account, and can't be replaced with a different birthday while active."
};
// The r11 paragraphs they replace, verbatim.
const REPLACED = {
  "p2:0": "Before you register. We ask for your birthday first, to check that you are old enough. The screen uses a session cookie and a short-lived decision record so that the result stays consistent and can't be retried at once with a different date. The decision record holds a session-based identifier, the result, an expiry time, a protected comparison value (for an eligible result) and, once issued, a link to your sign-up token. It does not hold your birthday, email, IP address or sign-in provider identity. Checking the birthday you submit is still processing personal information, and ordinary connection and security records can exist before an account is created.",
  "p2:1": "Registering. The birthday check runs before we start an email verification or a sign-up through Google, Discord or Apple. Continuing gives us your email, username, sign-in details and full date of birth. If you use a password, we store only a hash of it. Unfinished registrations can leave short-lived verification and provider records. Signing in to an existing account through a provider lets us look for the linked account; it never creates a new account without the sign-up checks. A waitlist submission contains your email and anything optional you choose to add.",
  "p4:1": "Sign-in providers. If you sign in with Google, Discord or Apple, the provider gives us the identifiers and account information the connection allows, such as your email, name or profile image. Rora keeps the link and sign-in state for that connection. If you signed in with Apple and your account is erased, we revoke Rora's Apple sign-in authorization as part of the erasure.",
  "p10:12": "• Unfinished sign-up and sign-in: pending sign-up tokens last 30 minutes; verification and reset codes last 10 minutes. An eligible birthday decision expires after 30 minutes; a rejection marker expires after 24 hours and can't be replaced with a different birthday while active."
};
const CHANGELOG = "12 November 2026: one correction to the version of 10 November 2026, with the same 2 December 2026 effective date. A sign-up through Google, Discord or Apple now starts with the provider and asks for your birthday at profile setup (or uses the one you let Google share), so we receive the provider's account details before the age check; we hold them only for the pending sign-up and delete them at once if you are under the minimum age (see \"Information you provide\", \"Information from other people and services\" and \"Retention, deletion and remaining copies\"). The earlier text said the birthday check runs before a sign-up through a provider. The correction makes the description match how Rora works. Nothing else changed.";
const sectionsOf = (id) => JSON.parse(catalog.documents[id].contentText).sections;

describe("legal r12: r11 plus only the provider sign-up correction", () => {
  test("the noticed r11 privacy bytes are unchanged", () => {
    const doc = catalog.documents[R11.id];
    expect(doc.sha256).toBe(R11.sha256);
    expect(sha(doc.contentText)).toBe(R11.sha256);
  });

  test("r12 is intact, has r11's effective date and its text equals its structured content", () => {
    const doc = catalog.documents[R12];
    expect(doc.kind).toBe("privacy");
    expect(doc.version).toBe("2026-11-12.r12");
    expect(sha(doc.contentText)).toBe(doc.sha256);
    expect(R12).toBe(`privacy:${doc.version}:${doc.sha256.slice(0, 16)}`);
    expect(doc.contentText).toBe(JSON.stringify(doc.content));
    expect(doc.effectiveDate).toBe(catalog.documents[R11.id].effectiveDate);
    expect(doc.effectiveDate).toBe("2026-12-02");
  });

  test("every section and paragraph equals r11 except the four approved paragraphs and one appended changelog line", () => {
    const before = sectionsOf(R11.id);
    const after = sectionsOf(R12);
    expect(after.length).toBe(before.length);
    const changed = [];
    before.forEach((section, i) => {
      const next = after[i];
      expect(next.id).toBe(section.id);
      expect(next.title).toBe(section.title);
      expect(Object.keys(next).sort()).toEqual(Object.keys(section).sort());
      if (section.id === "changes") {
        expect(next.paragraphs.slice(0, section.paragraphs.length)).toEqual(section.paragraphs);
        expect(next.paragraphs.length).toBe(section.paragraphs.length + 1);
        expect(next.paragraphs.at(-1)).toBe(CHANGELOG);
        return;
      }
      expect(next.paragraphs.length).toBe(section.paragraphs.length);
      section.paragraphs.forEach((p, j) => {
        const key = `${section.id}:${j}`;
        if (key in APPROVED) { expect(p).toBe(REPLACED[key]); expect(next.paragraphs[j]).toBe(APPROVED[key]); changed.push(key); }
        else expect(next.paragraphs[j]).toBe(p);
      });
    });
    expect(changed.sort()).toEqual(Object.keys(APPROVED).sort());
    expect(CHANGELOG).toMatch(/^12 November 2026: one correction to the version of 10 November 2026, with the same 2 December 2026 effective date\./);
    expect(CHANGELOG).toMatch(/Nothing else changed\.$/);
    expect(catalog.documents[R12].contentText).not.toContain("The birthday check runs before we start an email verification or a sign-up through Google, Discord or Apple.");
  });

  test("each new claim matches the code that does it", () => {
    const service = read("backend-logic/roraArch/services/authOnboardingService.js");
    const eligibility = read("backend-logic/roraArch/services/signupEligibilityService.js");
    const contract = read("backend-logic/roraArch/contracts/providerSignup.js");
    const model = read("backend-logic/roraArch/models/signupEligibilityModel.js");
    // "we receive the provider's account details ... before the age check, which runs at profile setup"
    expect(service).toMatch(/const pending = await authModel\.createPendingSignup\(\{[\s\S]*?ownerKey: sessionKey, providerBirthDateEnc/);
    expect(service).toMatch(/export async function oauthPendingSignupStatus/);
    // "and your birthday if you let Google share it": Google only, behind the operator switch, only when granted.
    expect(service).toMatch(/provider !== "google" \|\| !googleBirthdayEnabled\(\) \? null : completeProviderBirthday\(profile\.birthday\)/);
    // "delete them at once if you are under the minimum age": every owned provider signup row, at once.
    expect(model).toMatch(/from\("pending_signups"\)\.delete\(\)\s*\.eq\("owner_key", ownerKey\)/);
    expect(eligibility).toMatch(/await rejectOwnedProviderSignups\(key\)/);
    // "a second record holds that result for the provider account, under a protected value derived from it": a keyed
    // token, recorded as a rejection with no birthday.
    expect(contract).toMatch(/export function providerIdentityKey/);
    expect(eligibility).toMatch(/if \(key\) await model\.recordDecision\(key, null, true\);/);
    // "or when the pending sign-up expires": the 30-minute pending signup, pruned by the essential jobs.
    expect(read("backend-logic/scripts/sql/PLATFORM_SWEEP_2026-11-12_52_provider_signup_owner.sql")).toMatch(/30-minute expires_at default/);
  });

  // Release 2.2.17a: restated. r13 (r12 plus the owner-approved store-verification sentence, legalR13Correction.test.mjs)
  // superseded r12 as the selected upcoming privacy policy with the same 2 December date; r12's own bytes stay pinned.
  test("the release selects r13 (r12's successor) privacy and r10 terms (not activated); the catalog announces them as upcoming", () => {
    const R13 = "privacy:2026-11-13.r13:8ab24fac9a24518a";
    // Release 2.2.19: restated to the successor pair (r11 terms + r14 privacy; legalR14Correction.test.mjs).
    // Release 2.2.19k: restated to the successor pair (r11 terms + r16 privacy; legalR16Correction.test.mjs).
    // Release 2.2.19q (List 01 S6): restated to the successor pair (r11 terms + r17 privacy; legalR17Correction.test.mjs).
    // Release 2.2.19u (List 03 part 4): restated to the successor pair (r11 terms + r18 privacy; legalR18Correction.test.mjs).
    // Release 2.2.19z.3 (owner O7, 24 Nov) and 2.2.19z.5 (#2780): restated to the successor pair (r13 terms + r20 privacy; legalR20Correction.test.mjs).
    expect(release.intendedSelection).toEqual({ terms: "terms:2026-11-24.r13:83469c3a9122a890", privacy: "privacy:2026-11-24.r20:11fe6c6431bf82a6" });
    expect(release.documentHashes).toEqual({ terms: catalog.documents["terms:2026-11-24.r13:83469c3a9122a890"].sha256, privacy: catalog.documents["privacy:2026-11-24.r20:11fe6c6431bf82a6"].sha256 });
    expect(release.effectiveDate).toBe("2026-12-02");
    expect(release.activationAllowed).toBe(true); // armed by 2.2.19z.6 (#2807): the job switches at 00:00 UTC on 2 Dec, not before
    expect(release.requirements.reviewedFinalDocuments).toBe(true);
    expect(catalog.upcoming).toEqual({ terms: "terms:2026-11-24.r13:83469c3a9122a890", privacy: "privacy:2026-11-24.r20:11fe6c6431bf82a6" });
  });

  test("the three privacy notices that cover r9, r10 and r11 also cover r12; the current-only notices are unchanged", () => {
    for (const key of ["backups-interim", "provider-gifs-privacy", "cloudflare-edge-check"]) {
      const list = catalog.interimNotices[key].appliesTo;
      expect(list.indexOf(R12)).toBe(list.indexOf(R11.id) + 1);
    }
    for (const key of ["safety-checks-interim", "release-2-interim", "deletion-interim"]) {
      expect(catalog.interimNotices[key].appliesTo).toEqual([catalog.current.privacy]);
    }
  });
});
