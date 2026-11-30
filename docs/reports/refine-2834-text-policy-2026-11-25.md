# #2834: private spaces free, public text extreme-only (server build; not deployed)

Owner decision, 25 Nov 2026; it replaces the scope of PS-SAFE-API-011 (29 Oct). Server role, `server/refine`.

> **Revised by #2836 (same build):** public text now has three levels (extreme refused; insults aimed at someone and graphic sexual language refused; everyday swearing allowed under a density limit), the duplicate-text refusal answers `content_refused` with `refusal: "duplicate_text"`, and the §6 wording below is superseded by the revised `draft-notices.json`. The note in §3 that clients show a 422's `data.message` was wrong for Verse post comments and Channel Hub. See `refine-2836-public-text-levels-2026-11-25.md`.

- **Built:** code `f35d63dab` (term lists), `5baf43ad7` (policy, gate, spam limits, post-write pass, post gate, legal re-hash), `b15b984a5` (DM media). Report commit on top.
- **Not done, by instruction:** no deploy, no migration, nothing published. It ships as one server release after the owner's yes.
- **No client change.** `rora-frontend` is untouched, so the store AAB (`release/2.2.19z.7`) is unaffected.

## 1. Surface map (before → after)

| Surface | Before | After |
|---|---|---|
| Main DMs, 1:1 and group: send, staged send, edit, forward | 392-entry list, refuse or hold. A post-write blocklist flag and rate flag. | **No check**: no refusal, no hold, no matching, no rate flag. |
| Verse DMs, Look Into sends, Verse replies from Messages | Same as Main DMs | **No check** (even inside a public Verse) |
| DM media | L1 at stage (Arachnid + PhotoDNA). L2 Vision prescreen at stage. Vision again at send (admission). | **L1 only.** No prescreen. The worker skips Vision when every participant is a known adult. A 16–17 or unknown-age participant keeps Vision (pending the owner). |
| Public Verse surfaces: chat, Channel Hub, post comments, Reader/Showcase discussions, Verse card comments | List, refuse or hold | **Extreme list, refused**, plus spam limits on new writes |
| Verse profiles: settings, Reader profile and curator, Channel Hub profile | List, refuse or hold | Public Verse: **extreme list**, no spam limit. Invite-only Verse: **no check**. |
| Every text surface of an invite-only Verse | List, refuse or hold. Post-write text flags. Identity-field check. | **No check** anywhere, post-write included |
| Main comments | List, refuse or hold | **Extreme list** and spam limits |
| Main bio | List, refuse or hold | **Extreme list** |
| Posts in Main and public Verses (also Reader and Showcase works) | Post gate: held on a 15-phrase blocklist; regex refuse | **Extreme list, refused**. No text hold. Media unchanged. |
| Posts in an invite-only Verse | Same as public | **No text check.** Media unchanged. |
| Unchanged | | Reports, block, DM privacy settings, minor-mode defaults, L1 everywhere, NCMEC, child-safety cases, media screening of public content, post-write flags on public content (flag only, stays visible) |

**Which Verses count as invite-only.** The catalog's own rule: a first-generation Verse, or a visibility other than `public` or `unlisted`. An unlisted Verse is readable by anyone with the link, so it gets the public rule. If a Verse can't be resolved (missing, or a read error), the public rule applies.

**Which Verse a write belongs to:**
- a post comment uses the post's own Verse (`rora_posts.verse_id`), whatever the request claims;
- chat, settings and recipe routes use the Verse their handler binds the write to.

The proof checks both.

**Files:**
- `moderationArch/textSafety/textPolicy.js` (new) and `textSpamLimits.js` (new);
- `middlewares/textScreeningGate.js`;
- `moderation/decisionService.js` (`privateText`, `skipRateChecks`) and `moderationHooks.js`;
- `moderation/publicationGate.js` and `publicationEditGate.js`, and the post-gate callers (`verseService.js`, `showcaseRuntimeService.js`);
- `messagingService.js` (the forward no longer screens), `profileSaveService.js`, `verseModel.js`;
- `shared/stagedMediaUpload.js`;
- the worker: `rora_embed_worker.py` (`dm_suitability_skip`), `media_assessment.py` (`suitability_skip`), `media_result.py` (the `notScreened` marker).

## 2. The list (no terms here)

Built by `refine-2834-text-policy-2026-11-25/build_terms_extreme.py`, from the 30 Oct lists at `9fe9f857a`. It is reproducible. Every entry refuses. The matching rules are unchanged: whole words, NFKC and case folding, whole-term matching for CJK, Hangul followed by a particle.

| Category | en | es | fr | de | ja | ko | zh-Hant | Total |
|---|---|---|---|---|---|---|---|---|
| Identity slurs (the 30 Oct refuse tier) | 210 | 6 | 5 | 8 | 4 | 5 | 4 | 242 |
| Hate speech aimed at a protected group | 59 | 5 | 8 | 4 | 3 | 0 | 0 | 79 |
| Violent or terroristic threats | 24 | 5 | 5 | 6 | 4 | 4 | 3 | 51 |
| Harassment urging self-harm ("kys"-type) | 15 | 5 | 5 | 4 | 3 | 2 | 3 | 37 |
| Child-exploitation solicitation (the policy baseline's 4) | 4 | | | | | | | 4 |

- **Operator file:** the refuse canary, and the nonsense hold canary. The hold canary is **the only hold entry**: no real term holds.
- **Out of the list:** ordinary swearing, insults and crude language (never listed). Also out: 106 of the 30 Oct hold-tier entries, which are ambiguous, reclaimed, or everyday words in another language. Matching ignores language.
- **Promoted:** 9 unambiguous self-harm phrases from the hold tier.
- **Left out on purpose:** the Japanese, Korean and Chinese "die" forms and a Chinese "kill you" fragment. CJK matching is substring matching, so they would hit ordinary sentences. Those languages get unambiguous phrasings instead.
- **Version:** every file is `*-2026-11-25.1`.

### What a word list can't catch (plainly)

- **Context:** quoting, news reporting, counter-speech and reclaimed use are refused the same as abuse. Abuse in ordinary words passes.
- **Spelling games:** misspellings, inserted symbols, leetspeak, look-alike characters beyond NFKC, and words split across messages.
- **New or coded hate:** dog whistles, emoji codes, sarcasm.
- **Text that isn't text:** text inside images.
- **Threats and harassment without a listed phrase.**
- **Languages beyond the seven.**
- **CJK limit:** a listed CJK phrase inside a longer sentence still matches, because CJK matching is substring matching. One limit is recorded in the tests.
- **No native-speaker review:** the curated phrases in es, fr, de, ja, ko and zh-Hant are not native-reviewed. Korean and Chinese have no hate entries.
- **What stays the main tool:** reports, blocks and the operator's review.

## 3. Spam limits: proposed thresholds

Public new writes only: comments, chat and Channel Hub, discussions, card comments. Not edits, not profile saves, never DMs or invite-only Verses. The counters are per account, across all public surfaces, in the existing rate-limit store (Redis in production).

- **The same text:** 3 copies in 10 minutes are posted. The 4th is refused:
  - `422 duplicate_text`, "You've already posted this a few times. Write something new, or try again in a few minutes."
  - Matching is after the screening's own normalisation.
  - Texts under 10 characters are never counted ("lol", "nice", an emoji).
- **Flood:** 20 writes in 30 seconds are posted. The next ones wait for the window to end:
  - `429 slow_down` with `Retry-After` (at most 30 s), "You're posting very fast. Wait a few seconds, then try again."
- **Retries:** a retry of the same operation (Idempotency-Key, action key) counts once.
- **Unchanged:** the existing per-route limits (for example comment 20/60 s, room chat 60/60 s).
- **How the message reaches users:** the clients already pass a 429's server message through, and show `data.message` for a 422. Not device-checked.

## 4. Held queue

`held_texts` has **0 rows** (production, read-only, 25 Nov), so no DM or invite-only item is held. The existing moderation states on DMs are media decisions, which this change doesn't touch.

**Proposal:** re-read the queue at release. Any DM or invite-only row still undecided is released through the portal's existing Release, because under the new rule it would have been delivered. Public rows are decided as today.

## 5. Proof

- **Disposable stack: 24/24 PASS** (`tests/textPolicyStack.dockerproof.mjs`; evidence `refine-2834-text-policy-2026-11-25/stack-proof.json`).
  - At `b15b984a5`, 0 uncommitted files.
  - Stack: postgres:17, PostgREST v14.12 (through the real supabase-js client) and Redis 7.4 (the store that answered was Redis).
  - It runs the **real gate instances** taken off the real routers, at their real paths, with the real resolver, list and limits. A stand-in handler writes the delivery.
  - Results:
    - canary in a Main DM, a Verse DM inside a public Verse, and Look Into → delivered;
    - canary in a public Main comment → 422 with the existing message;
    - swearing → posted;
    - canary in an invite-only Verse (chat, post comment with a false public claim, discussion, card, Tech by type) → posted;
    - canary in a public Verse (chat, post comment with a false invite-only claim), an unlisted Verse, and Aesthetic by type → refused;
    - spam: 3 duplicates posted and the 4th refused (across surfaces, case-folded); short replies never counted; 20 posted and the 21st 429 with Retry-After; 30 identical DMs and 25 invite-only messages all delivered;
    - the post gate: public refused, invite-only published.
- **Unit tests:**
  - full backend vitest: **424 files, 5866 tests, 0 failed**;
  - new: `textPolicyScope.test.mjs` 21, covering scope, the four cases, spam and the post-write options;
  - updated: the term list, gate, hold, replay, prescreen and post-gate tests.
- **Contracts:** `publicationGate`, `recipePublication` and `modMediaSafetyPublicationGate` pass under node.
- **Worker:**
  - `dm_media_csam_only_contract.py`: 5 OK, including the real participant SQL on a disposable postgres:17. Covered: adults 1:1 and group → skip; a 16–17 participant, unknown age, missing row, missing message or unreadable DB → Vision kept. The result is releasable by the DB predicate.
  - 8 existing worker proofs OK.
  - `specialist_and_result_contract` fails here and at base (Pillow isn't installed on this host).
- **Not run:** two pgproofs that use the held fixture (`publicationGateEdits`, `mainAcceptanceContent`) were updated, but need the current-schema template (a decrypted recovery point).
- **Legal:**
  - 7 bound sources re-hashed in `sourceBindings` only. `assertLegalArtifactIntegrity({verifySources:true})` PASS.
  - `catalog.json` is byte-identical to `9fe9f857a`.
  - The 2 Dec inspection gives the same result at base and branch: due, r13 + r20, `issues: []`.

## 6. Draft wording (for the owner; nothing published)

Full JSON: `refine-2834-text-policy-2026-11-25/draft-notices.json`. These are two API-served notices, the ai-setup-interim pattern. They can't go in `catalog.json`, which is frozen in every client.

**A. Privacy: on the policy in force and on r20.** It replaces the in-force notices' "Text checks" paragraph and the Vision sentence, and r20 s0 p7, s4 p0/p2/p10–12 and s6 p0, as far as DMs and holds go.
1. From [release date], Rora checks less of what you write and send. This notice replaces what this policy and its other added notices say about text checks, held messages and nudity checks in direct messages. Everything else they say about safety checks still applies.
2. Direct messages. The text of direct messages is not checked at all: nothing you write in a direct message, a group conversation, a Look Into message or a Verse direct message is refused, held for review or matched against a word list. Images and videos you send in direct messages are still checked against known child sexual abuse material before they are stored. They are not sent to Google Cloud Vision for a nudity check, unless someone in the conversation is 16 or 17 or their age isn't known.
3. Invite-only Verses. The text in an invite-only Verse (posts, comments, chat, Channel Hub, discussions and profiles) is not checked. Images and videos there are checked as before.
4. Public spaces. In public Verses, in Main comments and posts, and in profile bios and Verse profiles, text is checked only for the most serious abuse: slurs, hate speech against a protected group, violent or terrorist threats, harassment that urges someone to harm themselves, and requests for sexual material involving children. That text is refused, and you see "This message can't be sent". Ordinary swearing and insults are not refused, and nothing is held for review. Posting the same text several times in a few minutes, or posting very fast, is limited for a short time.
5. Reports and blocks work everywhere, including in direct messages and invite-only Verses. The operator can still read a direct message when reviewing a report, when preserving a conversation linked to a child-safety report or match, or when answering a lawful request.

**B. Terms: on r13 (from 2 Dec).** The Terms in force (2026-03-12) say nothing about checks.
1. From [release date], what "Community standards", "Mature subjects and explicit content", "Safety checks on what you share" and "Messages and calls" say about text checks, held messages and nudity checks is narrowed as follows. Everything else in them still applies.
2. The text of direct messages and of invite-only Verses is not checked, and nothing is held for review. In public spaces, only slurs, hate speech, threats, harassment that urges self-harm and requests for sexual material involving children are refused before they are posted, and repeated or very fast posting is limited for a short time. Every image and video is still checked against known child sexual abuse material before it is stored; images and videos in direct messages are checked for nudity only when someone in the conversation is 16 or 17 or their age isn't known.
3. These Terms and the community standards still apply everywhere, including in direct messages and invite-only Verses, and you can report or block anyone there.

**Pages:**
- `/child-safety` makes no claim about text checks or Vision. No change needed.
- `/community-guidelines` today shows the current Terms' rules, with no check claims. **From 2 Dec it renders r13's "Community standards" sentence:** "Slurs and direct threats can't be sent… borderline text is held". It is a client page, so a served notice can't attach to it. See Unresolved.

## 7. Release shape (after the yes)

- **Server only:**
  - the API (`prod-pin` and `rel.mjs`, check_go `api-deploy`) with the two notices wired;
  - the **embed worker** (check_go `embed-worker-deploy`).
- No migration, no website deploy, no phone release.
- The push dispatcher is unchanged.

## 8. Unresolved (owner decisions or out of scope)

1. **The wording (§6):** the owner's yes is needed before anything is published.
2. **The 16–17 exception:** built ON, pending the owner's confirmation. Removing it later is a one-line worker change.
3. **`/community-guidelines` from 2 Dec:** it quotes r13's hold and DM-refusal sentence. Fixing it needs a Terms r14 or a phone release. The recommendation is to accept it with the `/terms` notice until r14.
4. **The hold canary:** kept as the only hold entry. It is a nonsense token, and it keeps the now-dormant held-text review and release path provable. Removing it is one line in `operator.json`.
5. **Public Verse identity text** (Verse name, tagline, description) **and Reader notes:** these still go through the post-write 15-phrase blocklist, which refuses on doxxing and scam phrasings too. That is not extreme-only. Moving them to the extreme list is a small follow-up.
6. **Verse owners' "Moderation assist":** it no longer adds text flags in an invite-only Verse. This follows "no text check" literally.
7. **Least-privilege worker role:** if the worker ever runs as `rora_media_worker` (no table access), the age read fails and Vision stays on for every DM (fail-safe). The live worker's role is not verified, because the worker is asleep.
8. **Main display names:** they were never on the pre-write text gate, and they still aren't. Only the post-write flag applies to them.
