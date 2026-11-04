# Release 2.2.5 — Verse-like outcomes and C-PRIV verification checkpoint

PLATFORM-SWEEP r3 / server-fix-continue, execution server-mw1lcp54-ny21y.a1.
Base `1d51dae636d6a45458155d8a45d4c71813ff6eda`, server-work #1938,
message `ede54731-aa45-4fc0-9268-591a8d4e2730`. Source is the commit containing
this report on `server/platform-sweep-22-r`; exact pushed SHA is in the handoff.

## Outcome

PS-FUNC-API-086 and PS-FUNC-API-087 are **fixed-unverified**: implementation and
isolated verification complete; independent review, combined release and live
observation remain. The first addresses the coordinator-confirmed Android1936
count error. The second records additional reproduced errors in the same like
operation, fixed under the owner's confirmed-bug rule.

C-PRIV's existing fixes pass the scoped isolated regression checks. No privacy
implementation defect was reproduced, so no privacy implementation was changed.
071/734/735/736/737 remain **fixed-unverified** for the outstanding live and
installed observations. 071 is now formalized in findings.json under its
original ID; its earlier finding and repair remain in release-2-2-3-source.md.
The other originating IDs are retained explicitly below; none is closed here.
No owner acceptance is claimed.

Start check: context, directives and AGENTS read; exact clean base fetched;
push dry-run passed. All 12 supplied artifacts match their hashes. Group updates
1936/1937 were read together once. Android source
`21ca37e9198fa6386af759a5e4bf9d29ef0a08ad` was fetched; its
`verse-engagement-count-request.json` supplied the precise confirmed bug.
No client source or intermediate legal request was merged. The final cumulative
binding cadence carries. W09's listed Hub restoration and W26 at #1938 carry
unchanged; they are not redone.

## 086: optional counts must not invent a result

The created-Verse `applyVerseLike` ignored the error returned by its exact head
count and converted a missing count to zero. Predefined `getLikeCount` explicitly
returned zero on error. A rejected query instead escaped after the write and
turned a committed toggle into HTTP 500. Missing, negative or unsafe counts
also had no truthful unavailable representation.

`verseLikeCount.js` now performs the optional read for both stores. It accepts
nonnegative safe integers (including decimal integer strings, matching the
existing W04 count validation), and returns null for returned errors, rejection,
missing/null counts or invalid values. Logs carry a fixed context and message,
never query values or the database error payload.

Successful numeric responses retain `{liked,likeCount}` exactly, including a
real zero. A committed operation whose count is unavailable returns HTTP 200
`{liked,likeCount:null,countsUnavailable:true}`. Recommendation events, inbox
behavior and cache invalidation remain on the existing path; the count failure
does not cause a second write. The unused exported predefined batch helper also
returns nullable counts instead of silently inventing zero.

The three affected entry points are:

- `POST /rora/main/verses/:verseId/like` (created or predefined card);
- `POST /rora/main/profile/verses/:verseId/like` (profile publication);
- `POST /rora/main/verses/like` (legacy predefined verseKey).

Authentication, card visibility, membership and other authority checks are
unchanged. The count continues to measure the existing like rows; this is not
a change to the population counted or a new privacy decision. A Verse ID or
predefined key is never treated as a canonical post ID.

## 087: failures before and after a predefined like commit

The same baseline had three further false-success cases: the predefined lookup,
insert and delete all ignored returned database errors. The regression fixtures
reproduced HTTP 200 without the requested persisted outcome. Created-Verse
negative controls already returned 500 correctly.

The predefined path now checks each result before proceeding to metadata or
events. A failed lookup never causes a speculative insert. A failed insert or
delete does not claim success, update advisory metadata or emit an event.

An additional two negative controls reproduced a failed metadata-cache update
turning an already committed insert/delete into HTTP 500. That auxiliary update
is now caught and logged; the response still reads authoritative like rows and
reports the committed result. The optional metadata cache may remain stale after
its failed update; no new cache repair system is claimed or introduced.

There is no new idempotency or serialization guarantee. Concurrent toggles keep
their prior semantics; count reads are not an atomic snapshot with the write.
A lost network response remains an unknown outcome. Clients must use their
existing status/read recovery and must not blindly repeat a toggle.

## Client contract

`walkthrough-2026-11-04.12` adds `counts.verseLikeMutation` only, plus the version.
Five desired examples are added; all previous 62 examples and every other
contract section, including W09, W22, W24 and W26, remain unchanged.

Android applies `liked` from a successful ACK, preserves the last known total
when `likeCount` is null/unavailable, and accepts an actual numeric zero. It
refreshes the existing authorized
`GET /rora/main/verses/engagement?ids=<verse IDs>` quietly. A missing count is
not a mutation failure and must not cause a resend or a new error toast.
Comment/share totals continue through that existing engagement read. No new
Verse PostCounts shape or endpoint is introduced. Remaining board/Verse total
projection work stays in the scheduled P3 pass.

## C-PRIV: fresh fixture checks and carried live gaps

The real handlers, model query code, moderation filter and owner projection run
against isolated table/provider doubles. Requests contain synthetic signed-in
contexts. These do not test a real cookie/session, reverse proxy, production
RLS, media bytes, portal operator decision or physical UI. Their evidence class
is **fixture**, not installed or live.

The current `heldPostReads` suite now has eight additional transition cases:
seven read surfaces observe the same released post becoming human-held, then
removed, then released again; the recipe case also checks anonymous/member
metadata and unavailable-read recovery. These test fresh authority rather than
only independent static examples. Prior privacy, membership, blocks, lifecycle,
Only-me, removal, read-failure and own-hold tests remain green. The existing
client response fixture is unchanged. Internal moderation annotations retain
the reviewed contract; the author UI must continue to render a hold as posted.

| Original ID | Fresh isolated evidence | Required combined-release observation |
|---|---|---|
| PS-SEC-API-071 | Persona profile list plus prior feed/focus/sibling controls; other viewers lose held/removed content while the author keeps permitted own content | Authorized account 28/30 other-viewer reads in an already shared test Verse: held, private, removed and released controls; no content or media reference for denied rows |
| PS-FUNC-API-734 | Board preview, detail and saved reads transition together; own removal redacts content/media, own hold stays renderable | Author board/detail/saved rendering, alongside the other owner's denied read; ordinary deletion alone does not prove moderation removal |
| PS-FUNC-API-735 | Own Overview posts and panel transitions, with the existing cross-account 403 controls | Author Overview moderation removal notice contains no original content/media; own hold still renders as posted |
| PS-FUNC-API-736 | Reader/Showcase publication filter preserves author human-held metadata only; removed/unavailable metadata absent; restoration reopens permitted read | Suitable owner-controlled human-held Reader/Showcase work, read by its author and the other permitted test account; no new hold created in this turn |
| PS-SEC-API-737 | Own Overview boards re-evaluate a saved other-author preview; existing block/lifecycle/private/failure negatives remain | Signed-in board preview denial and released positive control, using only the two authorized owner accounts |

The source implementation and its earlier reviews carry from the 2.2.3 repair;
release-receipt-2-2-4.md section 4 identifies exactly these remaining gaps.
**Live fixture availability and outcomes are UNKNOWN.** This turn performs no
production read/write or portal/phone action. Lack of a live fixture does not
justify a new product patch or a claim of verification.

At the combined-release verification gate, the coordinator should either bind
these observations to suitable owner-controlled fixtures under the existing
rules or explicitly carry the accepted isolated proof and remaining gap. A
portal state change is a production action and must be in the authorized grant;
held-media release requires the owner's word. Never select a restricted safety
report reason or manufacture prohibited material. Phone observations belong in
the one final parity pass. Log and reverse any separately authorized social
steps; if no eligible fixture exists, retain UNKNOWN without closure.

## Verification

| Evidence file | Result and scope |
|---|---|
| `baseline.txt` | Exact-base service behavior, new HTTP regressions: 17 failed / 40 passed, including the expected count and predefined error failures; passing zero and created-write controls |
| `cache-baseline.txt` | Before the auxiliary-cache fix: 2 failed / 57 passed; both committed predefined operations incorrectly returned 500 |
| `counts.txt` | 62/62 across 2 Vitest files; actual card/profile/legacy handlers, isolated IO; 26 new cases |
| `privacy.txt` | 63/63 across 2 Vitest files; 8 new moderation-transition cases; response fixture unchanged |
| `contracts.txt` | 12/12 package probes; 67 desired examples, not implementation proof |
| `validated-inputs.json` | 12/12 supplied input artifact hashes |
| `checks.txt` | Syntax, scoped secret scan, bindings, contract preservation, whitespace and deployment guard checks |
| `legal-readiness.json` | Same four carried readiness issues; activation remains false |

Total: **125 distinct passing Vitest cases across four files, 34 new**. No whole
suite or build is claimed. Tests use the existing sanitized runner which blocks
dotenv loading and supplies inert fixture values. No production credential or
backend `.env` is read. No migration, SQL or dependency change is needed.

## Release and remaining work

This is a server-work checkpoint, not a complete server-source or release grant.
Include the backend delta with the reviewed 2.2.5 package, then verify Verse-like
positive and unavailable outcomes in the permitted release checks. Source
rollback is the prior reviewed backend tree; no data rollback is required.
Existing migration31–37 grant requirements remain unchanged.

Next: P3 069 portal labels/projections/rebuild (check_go governs the build), 067
create-gate detail, remaining board/Verse counts and 061 route-less logs. Calls'
server needs and the next E2EE groundwork step remain last, OFF. C-PRIV live
verification remains on the combined release checklist. W09's existing listed
Hub counts remain restored; Reader/Showcase discussion placeholders and081/080b
remain excluded/deferred, with no new discovery, markers or SQL.

MAIN UI TOUCHED: none. SWEEP-SOCIAL ledger delta: 0; no reversal needed.
Skills used: none applicable. No phone, install, build, deploy, variable change,
user email, production action, secret-value read, external-provider test or
other-role edit. Preservation evidence and forbidden replay/deploy exclusions
remain intact. No changed source file is already legally bound; all357 bindings remain valid
and unchanged. No client fold; activationAllowed remains false.

Report: /home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/release-2-2-5-privacy-counts.md
Evidence: /home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-5-privacy-counts/
Contract: /home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/contracts/walkthrough-225-contract.json
Context: /home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/context.md
