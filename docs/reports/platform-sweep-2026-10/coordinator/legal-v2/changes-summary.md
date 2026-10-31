# Legal texts v2: what changed and why (consolidated 31 Oct 2026)

Draft for the owner and the coordinator. Nothing here is published or committed.

## Bases

| Document | Served today (`catalog.current`) | Upcoming (`catalog.upcoming` / `release.json`) | v2 draft built on |
|---|---|---|---|
| Privacy | `privacy:2026-09-05`, plus the live interim section "Safety checks on images and videos" (`#safety-checks-interim`, `interim-privacy-note.md`) | `privacy:2026-09-09.r6` (intended); the catalog also holds newer `r7` and `r8` | `r8` = r6 + 7 paragraphs |
| Terms | `terms:2026-03-12` | `terms:2026-09-08.r5` | `r5` |

**v2 supersedes the interim section.** Everything the interim section says (the known-content check, nudity screening, the sealed copy, suspension and the NCMEC report, nobody at Rora viewing the material) is restated in fuller form in p15 and p16. When v2 is activated, the interim section is no longer needed.

Source abbreviations: **P4** = `docs/part4-owner-decisions.md`, **P5** = `docs/part5-cs-addendum.md`, **D8** = `register/legal-d8.md`, **NC** = `ncmec-facts-check.md`, **CTY** = `register/countries.md`, **ST** = `register/state-list-16-16.md`, **PR** = `progress.md` (entry number), **PF** = `legal/provider-facts-2026-10-31.md`, **CU** = the coordinator's consolidated update of 31 Oct (items 1–9), **L1D** = server `child-safety-l1-disclosures.md`, **R2** = server `phase3-round2.md`. Contracts are the server's `contracts/*.json` at `origin/server/platform-sweep` `cd266dfe`.

## Consolidated update of 31 Oct: what changed in this pass

| CU item | Change in the drafts |
|---|---|
| Owner principle | Wording made proportionate. "Authorised staff", "moderators" and the review and attestation language became "the operator". The portal paragraph (p6), the operational-records paragraph (p3), the deletion steps (p10, t16), the rights procedure (p11) and the retention list (p10) were shortened to what is built. The "In brief" list now opens with "Rora is a small service. Its owner runs it …" |
| 1 Providers | p8 filled from PF and the owner's decisions:<br>- Railway US (California), DPA in its terms;<br>- OVH;<br>- Vercel "hosts the Rora website under its standard terms" (no DPA claim);<br>- Cloudflare global network, DPA in its terms;<br>- Arachnid: only its public privacy statement (Manitoba, Canada);<br>- Google Vision doesn't store or train;<br>- FCM may hold undelivered messages for up to 28 days;<br>- Apple under its developer agreement;<br>- LiveKit relays and keeps no call media;<br>- Resend US, 30 days, DPA;<br>- GIPHY through Rora's server, no user IP;<br>- Spotify under its own terms, including its own purposes;<br>- OpenAI no training by default, up to 30 days of abuse monitoring;<br>- Anthropic no training, 30-day deletion;<br>- Sentry US, DPA accepted, 30 days on the current plan.<br>The GIPHY sentence was also added to p4 |
| 2 Retention | Calls 90 days (a report keeps its own copy); erasure within 30 days after the recovery deadline; expired push registrations 90 days; nudity results 30 days; TAKE IT DOWN records 3 years after closure; parent-link log 1 year after the link ends; reported DMs preserved as the reported message + up to 100 earlier (30 days) + up to 50 later (7 days), kept at least 1 year; the known-material check keeps a clearance fingerprint (24 h, deleted within 7 days), never the file. The earlier "nudity scores" claim was removed (not confirmed as built) |
| 3 Minor mode | DMs and calls: accounts the teen follows in Verses; in Main, friends the teen added or accepted; blocks always win (p17, p18, t23, t25). DMs are worded as "can receive only from", and calls as "can call and be called by only", which is no wider than what is built. 31 Oct (server review R3C-4): group conversations with more than two people, in Main or a Verse, are stated as an exception (in a Verse group, each send checks only the recipients' own direct-message settings, not the teen's follow list) |
| 4 Child safety | Added the "A child is being groomed or exploited" reason and its DM preservation; Verse reports go straight to Rora's review, never to Verse moderators (p6, p16, t7, t11, t13). **Removed the automated-reporting sentence and its placeholder.** The text now says the operator files each report with the account and upload details and fingerprints, and the file is not opened or sent |
| 5 Sending | Added: the message looks sent to the sender while being checked; recipients get nothing (no message, push or preview) until checks pass; a block removes it like a moderation removal; a scanner failure shows "Couldn't be sent". The rolling re-scan wording was cut to one sentence: "Stored images and videos may be re-checked later against updated lists." Nothing about scan-while-composing is claimed |
| 6 Interim notice | Noted above: v2 supersedes `#safety-checks-interim` |
| 7 DMCA | t12 describes the email notice process (elements of a notice, the review route) and keeps a repeat-infringer clause. No designated agent is named and no registration is claimed |
| 8 Postal address | All postal-address placeholders dropped; email is the contact for legal and privacy notices (p1, p14, t1, t20) |
| 9 Placeholders | The business-name placeholder was dropped: "Rora is run by its owner, Joshua Nyamori …". Only the effective-date and notice-date placeholders remain (see `open-facts.md`) |

**Deliberately left out under the owner principle** (true, but either unverified or more than the text needs):
- LiveKit Cloud call telemetry (up to 60 days per PF): it is still unverified whether Rora uses LiveKit Cloud. The text says only what the owner chose: LiveKit relays the media and keeps none.
- OpenAI and LiveKit regions: the owner hasn't verified them, so no region is claimed. The international-processing section covers them.
- Railway log retention: it depends on the plan, which isn't stated.
- Vercel's AI-training setting: the owner turned it off, and the text makes no training claim either way.
- The GIPHY proxying conflict with GIPHY's best practices: an accepted risk (PS-LEGAL-API-913), not a privacy fact.
- Provider profile photos and link-preview images: the earlier placeholder sentence was dropped. p15 talks only about uploads, which stays true either way.
- An off-server backup copy: 036's off-host destination (O-4) isn't live, so p10 keeps r8's true description that the copies sit on the same server and would not survive its loss. Update the text when the off-host copy ships.
- The old managed Supabase project: not mentioned. The owner is deleting it (O-12). If it still holds Rora data on the effective date, add a sentence or delete it first.
- The OVH row comes from the batch brief (D7 "OVH VPS") and the register (R-025 "OVH cutover", PS-OPS-DOCS-038 "the data plane is self-hosted"), not from PF. It states no region and no DPA.

## Privacy Policy (v2 against r8)

| Section | Change | Why (source, decision) |
|---|---|---|
| p1 | "Run by its owner"; email for all notices; "In brief" summary | `operator_identity`, `contact_and_market_scope` (D8 §3); CU 8, 9 |
| p2 | Apple sign-in; birthday locked after sign-up; missing birthday asked at next sign-in; no phone number, no payment data (an optional phone field on TAKE IT DOWN requests) | P4 703, 16-5 (902); P5 CS-5; NC §1; takedown fixtures |
| p3 | Sign-up IP as a rate-limit key only; session /24 network, device label and time; country and state not stored; upload IP and user agent only on a match; push token and time zone; Sentry error reports (server-side, scrubbed) | NC §1; signup-gates and quiet-hours contracts; PR #222; `logPrivacy.js` |
| p4 | Apple, with token revocation at erasure; store age signals; GIPHY through Rora's server | P4 703; R2 §1.6; PF (GIPHY) |
| **p15 (new)** | Safety checks: L1 Arachnid before storage; L2 Vision on a reduced copy, after L1; PDF, audio-artwork and video-cover checks; allow-listed types; sending behaviour; what is kept; re-check sentence; text refused or held (7 languages); blurred review with logged top-level opening | P4 E1, 011, B1/010; P5 CS-1, CS-6.5; D8 §2 row 3; L1D; held-text contract; CU 2, 5 |
| **p16 (new)** | Match handling; the grooming reason; Verse reports to Rora only; the DM preservation window; report contents filed by the operator; nobody views the material | L1D; NC §1, §4; P5 CS-3, CS-4 (not live), §3; CU 2, 4 |
| **p17 (new)** | DMs encrypted in transit and at rest but readable by Rora; the teen messaging rule; calls encrypted in transit and not recorded, relayed by LiveKit with no media kept; call records 90 days | P5 §2, CS-2; PF (LiveKit); CU 2, 3 |
| p5 | Generic legal basis instead of EU/UK framing; child-safety legal obligations | CTY (EU, EEA and UK excluded) |
| p6 | Banned encryption sentence removed; one-operator portal paragraph; Verse moderators never get child-safety reports | P5 §2; P4 B1; CU principle, 4 |
| p7 | Minor mode: no personalised feed | P4 16-7; minor-mode contract |
| p8 | Named providers with their facts; no ads, purchases, precise location or sale, for everyone; CDN paragraph limited to what Rora's server does | D8 §2–3; P4 O-6, C3, 16-10; PF; CU 1 |
| p10 | Simplified deletion steps with "erased within 30 days after the deadline"; legal hold; retention list with every period set; backups per r8 (same server) | P4 008; R2 §1; CU 2; L1D |
| p11 | Operator-only export; shorter procedure | P4 E3 |
| p12 | Encryption paragraph without the banned phrase | P5 §2 |
| p13 | Store age signal, lowest-age rule, unknown age, revocation, birthday lock, not identity verification | P4 16-1 to 16-5; P5 CS-5; ST note |
| **p18 (new)** | Minor mode (CU 3 rule) and the Texas parent link; log kept 1 year after the link ends | P4 16-6 to 16-12; PR #219, #214; contracts; CU 2, 3 |
| **p19 (new)** | 12 countries; 18+ in Mississippi and Tennessee | CTY; ST; P4 §5, 16-11 |
| **p20 (new)** | TAKE IT DOWN form, 48 hours, copies by fingerprint, record kept 3 years after closure | P4 012; PR #1368; CU 2 |
| p14 | 30 days' notice in the app and by email; store significant-change notices; inbox checked daily, handled personally | D8 §3; P4 16-4; PF (checked daily) |

## Terms of Service (v2 against r5)

| Section | Change | Why (source, decision) |
|---|---|---|
| t1 | Run by its owner; email for legal notices; TAKE IT DOWN available without agreeing | CU 8, 9; P4 012 |
| t2 | 16+, 18+ in Mississippi and Tennessee; lowest-age rule; unknown age = minor mode; revocation; birthday lock | P4 A3, 16-1 to 16-5, 16-11; P5 CS-5 |
| **t22 (new)** | 12 countries and the state rule | P4 §5 G-1; CTY |
| **t23 (new)** | Minor mode (CU 3 rule) and the Texas parent tools. Drafting addition: "don't link an account that isn't your parent's or guardian's" (a suggestion; the owner may delete it) | P4 §4; PR #219; CU 3 |
| t3 | Sign-in methods, including Apple | P4 703 |
| t4 | Banned encryption sentence replaced with "not a confidential storage service" | P5 §2 |
| t6 | The license covers checks, re-checks, preservation, reporting and blurred review copies | P4 E1, B1 |
| t7 | Verse owners and moderators don't receive child-safety reports | CU 4 |
| `community-rules-and-prohibited-conduct` (was t8) | Kept the id the guidelines page needs; links to the guidelines; nudity; text refused or held | `CommunityGuidelines.jsx`; P4 030, 011 |
| t9 | Nudity is checked before others can see a file | P4 B1 |
| **t24 (new)** | Safety checks as a condition of use, the sending behaviour, the re-check sentence. Drafting addition: don't evade the checks (a suggestion) | P4 E1; P5 CS-1; CU 5 |
| **t25 (new)** | DMs readable by Rora; calls encrypted in transit and not recorded; teen call rule by reference | P5 §2, CS-2; CU 3 |
| t10 | Immediate suspension on a known-content match, preservation, NCMEC | L1D |
| t11 | The grooming reason; in-call reporting; inbox checked daily | CU 4; PF |
| t12 | Copyright notices by email; repeat-infringer clause; no agent named | CU 7; P4 E2 (deferred) |
| t13 | TAKE IT DOWN; child-safety reasons; Verse reports to Rora; DM preservation | P4 012; P5 CS-3; CU 4 |
| t16 | Erasure within 30 days after the deadline; Apple revoke; legal hold | P4 008, 703; CU 2 |
| t17 | Known-content match as a suspension ground | L1D |
| t20 | Legal notices to the email address | CU 8 |
| t21 | At least 30 days' notice in the app and by email; store significant-change notices | D8 §3; P4 §3, 16-4 |
| t19 | Unchanged from r5 except one phrase: the non-US paragraph no longer lists "the EEA, United Kingdom and Switzerland" (applicable law already covers them). Against the SERVED terms (2026-03-12, no cap) the US liability limit is NEW, so the notice email and the /legal/upcoming summary state it | `release.json` `liability_choice: true` |
| t5, t14, t15, t18 | Plain-language edits only | Task brief |

## `release.json` requirements: where the text meets them

| Requirement | State | Text | Still needs (outside the text) |
|---|---|---|---|
| operator_identity | true | p1, t1 | — |
| contact_and_market_scope | false | p1, p14, p19; t1, t22 | — |
| liability_choice | true | t19 | — |
| origin_and_cdn | false | p8 CDN, p10 | O-7 Cloudflare cache-rule and purge verification. The text only describes what Rora's server does, so it stays true either way |
| retained_copies | false | p10 | Copy-review attestations (008 flow at the release) |
| schema_and_workers | true | — | — |
| deployed_scheduling | false | p10 ("retried") | Purge executor in production |
| provider_configuration | false | p8 | None for the text. Sentry DPA accepted; OVH and the old Supabase project noted above |
| mailbox_delivery | false | p14 | Round trip done 31 Oct (PF); flip the flag with the record |
| absence_and_removal | false | p14, t11 ("checked daily", handled personally) | The owner confirms that this matches the record |
| age_and_regions | false | p13, p18, p19; t2, t22, t23 | 031/405 store bridges and the gates live |
| advance_notice | false | p14, t21 | The two DATE facts |
| admin_data_handling | false | p6 | Server release |
| reviewedFinalDocuments | true | — | Must be re-earned for v2 |

## Contradictions between the current texts and the decided behaviour

**Served texts (privacy 2026-09-05 with the interim section, terms 2026-03-12):**
1. The known-content check (live since release 1) is now disclosed by the interim section. The served texts still don't describe the text filter, the CS-1 scanning, minor mode, the gates or TAKE IT DOWN. Most of these aren't live yet; v2 covers them all, so their shipped state must be checked before activation.
2. Served privacy says deletion is "by contacting us (beta: manual processing)". Decided: in-app deletion with 30-day recovery, then erasure within 30 days (P4 008, CU 2).
3. Served terms: "If you are under 18, you represent that you have permission from a parent …". Decided: no parental-consent path, Mississippi and Tennessee 18+, minor mode (P4 A3, 16-11).
4. Served terms: "Your continued use after changes means you accept". Decided: at least 30 days' notice (D8 §3).
5. Served texts: no country limit. Decided: 12 countries (CTY).

**Upcoming texts (privacy r6/r8, terms r5):**
6. r8 p13 lets teens widen their own settings. Decided: minor mode is enforced (P4 16-6/16-7).
7. r8 p8 describes the image-safety service vaguely. Decided: named, on every image and video (D8 §2 row 3).
8. r8 p10 and r5 t16 promise 30-day cleanup while no purge has ever completed (D8 §2 row 1). v2 promises erasure within 30 days after the deadline, so the 008 flow and the purge executor must be live.
9. r5 t13's TAKE IT DOWN promises depend on 012 being live and verified.
10. r8 p11's "in-product export" vs the decided operator-only export (P4 E3).
11. r8 p6, r8 p12 and r5 t4 name a stronger kind of encryption that Rora doesn't offer. The owner's rule bans that wording (P5 §2); v2 removes all three.
12. r5 t12 is built around a DMCA agent question. Decided: deferred (CU 7); v2 uses email only.
13. r8 p5 is written for EU/UK law, but those markets are excluded (CTY).
14. **Binding hazard:** `/community-guidelines` throws unless the current Terms have section id `community-rules-and-prohibited-conduct`. r5 lacks it; v2 keeps it.
15. `release.json` still intends privacy r6, though r7 and r8 are newer; the selection and the 8 bindings must move to the v2 entries.

**Resolved since the first pass:** the "follow vs friends" difference between P4/P5 and the minor-mode contract is settled by CU 3 (follows in Verses, friends in Main, blocks win).

## Pages outside the catalog (observations only, not drafted)

- `ChildSafety.jsx`:
  - "That report is made by a designated person" is consistent with CU 4 (the operator files reports).
  - "preserved for a year from the date of that report" vs L1's "at least one year from the match".
  - No mention of DM preservation or the grooming reason.
  - Omits the Mississippi and Tennessee 18+ rule.
- `CommunityGuidelines.jsx`:
  - The intimate-image link goes to `/contact#intimate-image-removal` rather than `/takedown-request`.
  - Nothing says calls aren't recorded or that a call report carries only account and call details (P5 §2).

## Before activation: shipped behaviour must match these texts

The drafts state the following as fact. Each must be live and verified on the effective date, or its sentence changes:
- CS-1 (PDF, audio-artwork and video-cover checks, type allow-list);
- the sending behaviour (CU 5: looks sent, recipients get nothing until clear, block = removal, "Couldn't be sent");
- CS-2 (teen call rule, in-call report);
- CS-3 (DM preservation window) and the grooming reason;
- Verse child-safety reports routed only to Rora;
- 011 hold path;
- 012 copy removal;
- 008 review flow and the 30-day erasure;
- 014 minor mode with the CU 3 rule;
- 903 quiet hours;
- 904 parent link;
- 901/905 gates (these need G-0, O-8);
- 902 birthday lock;
- 031/405 store bridges;
- 703 Sign in with Apple (O-15);
- the Sentry DSN set;
- G-2 store availability set to the 12 countries;
- the retention periods in CU 2 running in production.
