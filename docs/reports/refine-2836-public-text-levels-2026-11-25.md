# #2836: three levels for public text (server build on top of #2834; not deployed)

The owner, 25 Nov 2026, after #2834: "we filter extreme content while we moderately allow some swearing, we can find that middle ground." This delta applies to the same build as #2834 (`refine-2834-text-policy-2026-11-25.md`). Server role, `server/refine`.

- **Built:** `55b1d1fb8` (the levels, the gate and post gate wiring, the tests, the stack proof section 5) and `a0287472a` (the duplicate-text refusal's code, a #2834 fix). Report commit on top.
- **Not done, by instruction:** no deploy, nothing published. It ships with #2834 as one server release after the owner's yes.
- **No client change, no migration.** `rora-frontend` is untouched (store AAB safe). No legal-bound file changed (`assertLegalArtifactIntegrity({verifySources:true})` PASS, no re-hash needed).
- **DMs and invite-only Verses stay completely free:** `textPolicy.js` returns before any check, so none of the three levels runs there.

## 1. Level map (public text only)

Applies to public Verses (posts, comments, Channel Hub, discussions, chat, card comments, Verse profiles), Main comments and posts, and bios.

| Level | What | Before (#2834 build) | After (#2836) | The sender sees |
|---|---|---|---|---|
| 1 | Extreme list: slurs, hate speech, threats, "kys"-type harassment, child-exploitation solicitation | Refused | **Refused, unchanged** | "This message can't be sent" (posts: "This cannot be posted because it appears to break Rora's rules.") |
| 2 | Swearing used as an insult aimed at a person; graphic sexual language | Passed | **Refused** | "This looks aimed at someone. Rora doesn't allow insults or sexual comments directed at people." |
| 3 | Everyday swearing not aimed at anyone | Passed | **Passes**, within a density limit | over the limit: "Try that with a little less swearing." |
| | Spam (unchanged thresholds) | 4th identical text refused; flood slowed | Same | duplicate: the #2834 wording; flood: 429 as before |

Each refusal happens in place, before anything is stored. There is no hold, and no person reads the text.

**Order:** policy (DM / invite-only: stop), level 1, level 2, level 3, then the spam limits. A refused text is never counted as spam.

## 2. The rules and the thresholds (proposed)

Per language, a rule only pairs words of that language. A trailing `*` in the list matches continuations ("fuck*" covers "fucking"). Japanese and Chinese use `Intl.Segmenter` word boundaries:
- an entry must start where a word starts (so the Japanese for "shit" never matches inside the word for "promise");
- a katakana-only or one-character entry must also end where a word ends (so "fax" and "operate" don't match).

**Level 2, insult** (any of these):
- an **aimed phrase** ("fuck off", "stfu", "vete a la mierda", "ta gueule", "fick dich", "くたばれ", "幹你娘", …);
- a **vulgar label** within **4 words after** a person target (you, you're, ur, an @mention, tú, eres, toi, espèce de, du, お前, 너, 你, …). Every word in between must be a bridge word ("a", "such", "stupid", "es", "un", "は", "是", …) or a swear word. "you're a piece of shit" and "you stupid fucking bitch" are refused; "you know life's a bitch" passes;
- a **curse verb** within **2 words before** a target or possessive ("fuck you", "fuck your mom", "fuck all of you", "fick deine …"). "the fuck you …" is excluded.

**Level 2, sexual** (any of these):
- a **graphic sexual phrase** anywhere ("send nudes", "suck my dick", explicit acts), aimed or not, because teens read public spaces;
- a **sexual body word** within **2 words after** a target or possessive ("your tits").

**Level 3, density:** at least **3 swear words** that make up **more than half** the words (labels, phrases and sexual words count; a multi-word phrase counts once). For example:
- "fuck fuck fuck" (3/3) and "fuck this shit damn" (3/4) are refused;
- "oh shit damn" (2) passes;
- "damn, that was fucking close, holy shit" (3 of 7) passes.

**Thresholds** (`publicTextLevels.js`): `LEVEL_THRESHOLDS = { AIM_GAP: 4, CURSE_GAP: 2, BODY_GAP: 2 }`, `DENSITY = { MIN_SWEARS: 3, MIN_SHARE: 0.5 }`.

**The list** (`levels/public-levels.json`, version `public-levels-2026-11-25.1`; counts only, no terms):

| Category | en | es | fr | de | ja | ko | zh-Hant | Total |
|---|---|---|---|---|---|---|---|---|
| person targets | 11 | 11 | 7 | 3 | 15 | 18 | 6 | 71 |
| possessives | 2 | 2 | 5 | 6 | 0 | 2 | 0 | 17 |
| bridge words | 37 | 26 | 27 | 39 | 20 | 10 | 15 | 174 |
| swear words (density) | 36 | 31 | 28 | 16 | 16 | 17 | 18 | 162 |
| vulgar labels | 31 | 21 | 26 | 18 | 8 | 9 | 8 | 121 |
| curse verbs | 4 | 0 | 0 | 1 | 0 | 0 | 0 | 5 |
| aimed phrases | 11 | 13 | 9 | 9 | 5 | 5 | 7 | 59 |
| graphic sexual phrases | 50 | 17 | 12 | 7 | 10 | 3 | 5 | 104 |
| sexual body words | 9 | 4 | 3 | 2 | 2 | 1 | 3 | 24 |

**Precision choices (left out on purpose):**
- words that are everyday in another language or context: Spanish "con", French "chatte", Korean "보지" and "자지", "시발", "꺼져" and bare "년", Chinese bare "幹", "靠" and "屌", English "prick", "hoe", "balls" and "hell";
- Spanish articles as bridges, so "eres la puta ama" (praise) passes;
- possessives never pair with a label, so "tu mierda" ("your stuff") passes.

## 3. The response contract

- **Gate** (every public text route) and **Channel Hub profile saves:** `422 { ok:false, code:"content_refused", refusal:"aimed_at_someone" | "less_swearing", surface, error, message, guidelinesPath }`. `error` and `message` carry the level's wording.
- **Posts:** the post gate rejects with `safeReason` set to the level's wording. The routes answer `422 { error, code:"content_refused" }` as before.
- **Level 1 is byte-identical** (no `refusal` field).
- **Duplicate text (#2834 fix):** this was `code:"duplicate_text"`. It is now `code:"content_refused", refusal:"duplicate_text"`, with the same wording plus `guidelinesPath`.
  - Why: shipped clients recognise only `content_refused` as a definite refusal.
  - With the old code, a Verse post comment showed "Delivery could not be confirmed. Your draft is kept…", and Channel Hub showed "The message was rejected and was not sent."
  - The #2834 report's line "the clients … show data.message for a 422" was wrong for those surfaces.

**What shipped clients show (important):**
- Every shipped client (store AAB 2.2.19z.7, iPhone, website) replaces the text of any `content_refused` answer with its own fixed "This message can't be sent", plus the guidelines link (`rora-frontend/src/platform/textScreeningOutcome.js:7`, applied in `axios.jsx`).
- So today, levels 2 and 3 and the duplicate refusal are **refused in place with that fixed message**, as a definite refusal: the draft is kept and the client doesn't retry.
- The owner's two new sentences are in the server answer, but **a client only shows them after a one-line client change**: in `textScreeningOutcome.js`, use `data.error` when `data.refusal` is set.
- That file is shared phone code. It is under the phone freeze, so it needs owner approval and a phone release. It is **not done**.

## 4. Proof (fixtures and unit tests only; no real term went near production)

- **Unit:** `tests/publicTextLevels.test.mjs`, **14/14**:
  - the thresholds;
  - everyday swearing passes (15 texts, 7 languages);
  - aimed insults refused (27 texts, 7 languages);
  - graphic sexual language refused (10 texts);
  - density: 5 over the limit refused, 3 under it pass;
  - 17 look-alikes pass;
  - through the real gate: the exact body, level 1 unchanged, and all 57 texts delivered on `main_dm`, `verse_dm`, an invite-only Verse chat and an invite-only post comment;
  - a lexicon failure gives 503 (fail closed);
  - the post gate: public posts refused with the wording, invite-only posts published.
- **Disposable stack: 31/31 PASS** (`tests/textPolicyStack.dockerproof.mjs`; evidence `refine-2834-text-policy-2026-11-25/stack-proof.json`).
  - At `a0287472a`, 0 uncommitted files.
  - Stack: postgres:17, PostgREST v14.12 and Redis 7.4, with the **real gate instances off the real routers**.
  - The #2834 24 cases still pass, with the duplicate now `content_refused` / `duplicate_text`.
  - New:
    - everyday swearing posted in a Main comment, Verse chat, Verse post comment and bio;
    - aimed insults refused in a Main comment, a public Verse post comment, public chat with an @mention, and a bio, with 0 deliveries;
    - sexual language refused in chat and a comment;
    - over the density limit refused, under it posted;
    - the same 4 texts delivered 20/20 in a Main DM, a Verse DM in a public Verse and an invite-only Verse (chat, post comment, discussion);
    - posts: public aimed and dense posts refused with the wording, invite-only published, everyday swearing published.
- **Covering suites:** 27 vitest files that import the gate, the post gate, the profile save or the spam limits: **579/579**. `publicationGate`, `modMediaSafetyPublicationGate` and `recipePublication` contracts: exit 0.
- **Not run:** the full backend suite (it runs before the release head, as usual), and the post-gate pgproofs that need the current-schema template.

## 5. What this can't do (plainly)

- **Context:** the rules judge words and their distance, not meaning. A listed label right after "you" is refused even as a joke between friends, and an insult in ordinary words passes. Sarcasm, quoting and reclaimed use are judged by their words alone.
- **Misspellings and spacing tricks** ("f u c k", "fuk u" works, "f*ck you" does not), emoji and insults in ordinary words.
- **Third persons:** "fuck him" or "she's a bitch" is not aimed at you / your / @name, so it passes (owner's scope). Swearing that names no one passes, except the listed directed phrases ("stfu", "fuck off", …).
- **The limit counts words:** a long rant with many swear words but more ordinary words passes. A Japanese or Chinese text is counted in dictionary words.
- **No native review** outside English. Korean and Chinese lists are the smallest.
- Reports, blocks and the operator stay the main tools.

## 6. Draft wording (revised; for the owner)

The #2834 notices said "Ordinary swearing and insults are not refused" and "Rora checks less". Both are false after #2836. The revised text is in `refine-2834-text-policy-2026-11-25/draft-notices.json`. Changed paragraphs:

- **Privacy, paragraph 1:** "From [release date], Rora changes what it checks in what you write and send: direct messages and invite-only Verses are checked less, and public text is checked as described below. This notice replaces what this policy and its other added notices say about text checks, held messages and nudity checks in direct messages. Everything else they say about safety checks still applies."
- **Privacy, paragraph 4:** "Public spaces. In public Verses, in Main comments and posts, and in profile bios and Verse profiles, text is checked automatically before it is posted, on Rora's own servers. It is refused if it contains the most serious abuse (slurs, hate speech against a protected group, violent or terrorist threats, harassment that urges someone to harm themselves, and requests for sexual material involving children), swearing used as an insult aimed at someone, or graphic sexual language. Everyday swearing is allowed, but a short text made mostly of swear words is refused. Nothing is held for review. Posting the same text several times in a few minutes, or posting very fast, is limited for a short time."
- **Terms (r13), paragraph 1:** "…is narrowed as follows" becomes "…is replaced as follows".
- **Terms (r13), paragraph 2:** "The text of direct messages and of invite-only Verses is not checked, and nothing is held for review. In public spaces, text is refused before it is posted when it contains slurs, hate speech, threats, harassment that urges self-harm or requests for sexual material involving children, when it uses swearing as an insult aimed at someone, when it is graphic sexual language, or when it is mostly swear words. Everyday swearing is allowed, and repeated or very fast posting is limited for a short time. Every image and video is still checked against known child sexual abuse material before it is stored; images and videos in direct messages are checked for nudity only when someone in the conversation is 16 or 17 or their age isn't known."
- Paragraphs 2, 3 and 5 (privacy) and 3 (Terms) are unchanged.

**Forms:** `coord/assess-2219y` **f77738a5f** [skip ci] adds the levels to the §2.2 note, §5 and §6, "from the #2834 release on". No Data safety answer changes.

## 7. Unresolved

1. **The owner's two sentences on screen:** they need the one-line client change in §3 (a phone change under the freeze). Until then every client shows "This message can't be sent" for levels 2 and 3. Owner's call: accept that for the store build, or approve the change for a later phone release.
2. **The wording yes** (§6), as for #2834; nothing is published before it.
3. **The thresholds** (§2) are proposals: one constant each.
4. Carried from #2834: the 16–17 Vision exception; `/community-guidelines` showing r13's hold sentence from 2 Dec; the hold canary; public Verse identity fields on the 15-phrase blocklist; Main display names not on the pre-write gate (now also not checked for levels 2–3).
5. **Release shape unchanged:** API (`prod-pin`) + embed worker deploy, no migration, no web or phone release.
