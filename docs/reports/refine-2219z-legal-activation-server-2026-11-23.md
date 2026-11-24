# The 2 Dec legal activation, with no new notice (#2692, was #2662): server report

Owner, 23 Nov: "Let's finish the December [activation] with no notice." Privacy r18 and terms r11 take effect on
**2 December 2026 at 00:00 UTC**. Branch `server/refine`, pushed `[skip ci]`. No deploy, no migration, no production
write, no legal text changed.

## Summary

| | Before | Now (on `server/refine`) |
|---|---|---|
| Requirements true | 4 of 14 | **6 of 14** (`advance_notice`, `deployed_scheduling` closed with evidence) |
| `activationAllowed` | false | false (flips only when all 14 are true, in the arming release) |
| The switch on 2 Dec | **did not exist**: activation was a manual script (`activateLegalCatalog.mjs`, a September artifact) plus a deploy | **automatic**: the essential job `legal_activation`, proven on a disposable stack (8/8) |
| Open | 10 | 8: six owner facts, one text approval (`age_and_regions`), one end-to-end intake (`admin_data_handling`) |

The switch is fail-closed. On 2 Dec it moves the selection only if `release.json` records all 14 requirements and
`activationAllowed: true`. Otherwise it changes nothing, and the operator inbox gets the scheduler's maintenance alert
(after 10 minutes of failure, then every 6 hours), so the date can't pass silently.

## 1. The 14 requirements

Zone for every date below: UTC.

| # | Requirement | What it checks | Evidence | Who | State |
|---|---|---|---|---|---|
| 1 | operator_identity | The operator named in the documents | Recorded 8 Sep | owner | **true** (unchanged) |
| 2 | contact_and_market_scope | Launch markets and published contact; any required local representative | Live: t22 names the 12 countries, sign-up refuses elsewhere (`signupRegions.json`), contact `rora-contact@` in both documents. Not evidenced: no local representative is needed in the 12 countries at Rora's size, and store availability = the 12 | owner | **true** (release 2.2.19z.3; owner 24 Nov (#2750): "Approve for the switch, no notice." O1 confirmed: "Rora is offered only in the 12 listed countries, and at its size no local representative or contact appointment is required in any of them.") |
| 3 | liability_choice | The t19 wording | Owner approved 8 Sep | owner | **true** (unchanged) |
| 4 | origin_and_cdn | Raw origins closed; restricted media never in shared cache; removal reaches the CDN | Live 23 Nov 21:4xZ: a request straight to the Railway edge (`--resolve api.rorasocial.com:<railway edge>`) gets **403 `origin_not_allowed`** (`/health` 200, as designed). Through Cloudflare, API routes are `cf-cache-status: DYNAMIC` and `/legal/catalog` is `no-store`. Private media are domain routes on the API host, so the API bypass rule covers them. The data VPS has no public route. **Not evidenced:** the zone's cache rules (both Cloudflare tokens get 403), and a public warm HIT plus removal denial | owner, or server in a release window | open: **O2** |
| 5 | retained_copies | Copies outside the database (backups, local) checked when an account is erased | Since 2.2.19z.4 (#2752) the system checks each completed erasure in five categories (managed media, staff records, backups, provider derivatives, historical copies) and alerts only on an exception. The 7 erasures: 6 pass every category and wait only for the documented 30-day provider window (verified by the system 6 Dec x1, 12 Dec x3, 15 Dec x2); the 7th (copies_found, staff records 3: 6 Nov erasure before the manifest named verse_outreach_drafts.created_by_user_id) was fixed by the owner-approved anonymisation in 2.2.19z.5 and re-checked by the system (migration 74). Backups are checked against the data VPS listing (published after each daily run) | owner | **true** (release 2.2.19z.5; owner 24 Nov (#2780): "let's go with the recommendation for the three decisions": close on the system check now) |
| 6 | schema_and_workers | Migrations and workers in place | Recorded earlier | — | **true** (unchanged) |
| 7 | deployed_scheduling | The scheduled executors run in production with retry and email alerts; and (#2692) the switch happens by itself | Live: all 16 essential jobs ran in the last minute at 21:26:52–53Z (60 s leases), the purge executor completed 7 erasures, and failing jobs email the operator (`maintenanceOperatorAlert.js`: 3 failures over 10 min, then every 6 h). The switch: §3, dry run 8/8 | server | **closed (true)**. Goes live with the API release that carries it |
| 8 | provider_configuration | The providers named in r18 p8 match the accounts actually in use (plan, region, DPA) | r18 p8 names Railway (US, California, DPA), OVH, Vercel, Cloudflare (DPA), Arachnid, Google (Vision, sign-in, Age Signals, FCM; DPA), Apple, Discord, LiveKit, Resend (US, 30 days, DPA), GIPHY, Spotify, Anthropic, OpenAI (until Nov), Sentry (US, DPA, 30 days). These are console facts | owner | **true** (release 2.2.19z.3; owner 24 Nov (#2750): "Approve for the switch, no notice." O4 confirmed: the r18 p8 providers as shown, carried unchanged in r19) |
| 9 | mailbox_delivery | One recorded round trip through the public contact address | The owner, 24 Nov (#2766, time corrected by #2767): an outside address emailed `rora-contact@rorasocial.com`, the owner replied from that inbox, and the reply arrived at the outside address; reported at **about 19:26Z on 24 Nov**. Before that, the owner's reply to the TAKE IT DOWN alert proved the inbox receives. The owner's own words are the evidence (no mailbox access) | owner | **true** (owner 24 Nov, #2766/#2767; recorded on `server/refine`, ships with the arming release: 12 of 14, open O3 `retained_copies` and O8 `admin_data_handling`) |
| 10 | absence_and_removal | Who checks intake and covers absences; the 48-hour removal duty gets alerts | Production: TAKE IT DOWN intake emails the platform mailbox (`takedown_alerts` job ok). rora-Server: `RORA_LEGAL_ALERT_SEND=true`, and the private legal-case watch runs every 5 min again (**F1 resolved 24 Nov**, owner's option (b), #2745: 3 consecutive runs 08:03–08:15Z, deadline dry run, alert path to the operator; `docs/reports/refine-f1-legal-case-watch-2026-11-24.md`). Not evidenced: the written cover arrangement | owner | **true** (release 2.2.19z.3; owner 24 Nov (#2750): "Approve for the switch, no notice." O6 confirmed, the cover statement: "I check intake at least twice daily, aim to complete valid intimate-image removals within 24 hours and never later than 48, and name a backup before any absence."; F1 resolved #2749) |
| 11 | age_and_regions | Age and region rules in the code match the documents | Code (2.2.19z data `f1adfff94`): 16+, and 18+ in MS, TN, TX, UT and LA. **r11 t2/t22 and r18 p1/p13/p19 name only MS and TN**, so on 2 Dec the documents would be wrong for TX, UT and LA. Needs the §4b diff | owner approves the wording | **true** (release 2.2.19z.3; owner 24 Nov (#2750): "Approve for the switch, no notice." O7: §4b and §4a approved and landed as privacy r19 + terms r12, same 2 Dec date) |
| 12 | advance_notice | Notice before the new pair applies | §2 | owner decision #2692 | **closed (true)** |
| 13 | admin_data_handling | Private intake works end to end; audit writer | **End to end in production (#2804):** TAKE IT DOWN request TD-93R7XSP9EZ came in through the website intake at 03:25:36Z on 24 Nov (good-faith statement confirmed; owner alerted at 03:25:36Z), and the owner decided it in the admin portal at **23:11:32Z** (status `removed`, decision note recorded, removal record complete with 0 outstanding, `takedown_request_decided` audit entry). The portal refused the first three tries with its own validation (note required, then subjects invalid twice) before the recorded decision. Private case register (rora-Server) watch healthy (F1 resolved) | owner | **true** (owner 24 Nov, #2804; recorded on `server/refine`, ships with the arming release: **14 of 14**; `activationAllowed` stays false until then) |
| 14 | reviewedFinalDocuments | The owner reviewed the final r11 and r18 texts | Recorded through r18 | owner | **true** (release 2.2.19z.3; owner 24 Nov (#2750): "Approve for the switch, no notice." the owner confirmed the r19/r12 wording); 2.2.19z.5 (#2780): the owner approved the r20/r13 wording (an automatic check verifies each completed erasure; legal-text-diff.md of 2.2.19z.4) |

`release.json` on `server/refine`: `advance_notice` and `deployed_scheduling` are now `true`. Integrity:
`assertLegalArtifactIntegrity({verifySources:true})` PASS, with 358 bindings (5 re-recorded, plus the new service).

## 2. `advance_notice`: the basis

The owner decided on 23 Nov that `/legal/upcoming` and the changelog are the notice: no email, no in-app notice and no
new date. The events behind the date are in the live record (`legal_upcoming_notice`, read 23 Nov):
- **Published:** 31 Oct 2026 15:47:40Z. Web deploy `dpl_ALwXMC7j` went live on rorasocial.com and app.rorasocial.com
  with `/legal/upcoming` and the "Read the updated …" links (receipt `2734f9873`).
- **Emailed:** 15:48:41Z to 15:49:18Z, 43 of 43 accounts, through Resend.
- **In the apps:** the legal pages since release 2 (applied 31 Oct; `upcomingLegal.js` `describeUpcoming`).
- **Interval:** 31 days. `record_legal_notice_v1` derives **2026-12-02** (15:49:18Z + 31 d, rounded up to the next
  UTC midnight).
- **Corrections:** r10 to r18 (7–22 Nov) are on `/legal/upcoming` with the same date. Each has a dated changelog
  paragraph, each by owner or coordinator decision ("no notice restart").

**The requirement's own rule doesn't ask for more.** Its definition (`legal-final-repair-2026-09-07/release-actions.md`)
says: "Thirty calendar days is a proposed reasonable interval from actual notice events, not a universal minimum." The
original notice had 31 days and an email. The in-force documents ask for "reasonable notice (for example, in-app
notice)" (terms 2026-03-12) and "notice in-app if changes are material" (privacy 2026-09-05). Both happened.

**The residual, for the record (not a blocker):** the later corrections were published only on the website and in the
changelog:
- r15 names Anthropic: 16 days before 2 Dec;
- r18 adds device copies: 10 days before;
- the §4 diff would have fewer.

r11 t21 and r18 promise "in the app and by email at least 30 days in advance". That is a promise about **later**
versions, which applies once r11 and r18 are in force. It isn't a claim about this one.

**Not a new notice:** on 2 Dec every account is asked to agree to the documents in force. `/legal/upcoming` has said
this since 31 Oct: "When the update applies to your account, Rora will ask you to agree … and will show you the exact
versions at that moment." That is the existing legal gate (`acceptedAll: false` for the new pair). No message is sent.

## 3. `deployed_scheduling`: the switch at 00:00 UTC on 2 December

**What existed:** `checkLegalActivationDue.mjs`, a read-only check. Activation itself was manual:
`activateLegalCatalog.mjs` with a September `activate.sql` (r5/r6), plus a deploy that installs `catalog.next.json`.
Nothing would have switched on its own.

**What is built** (commit `6a99de077`):
- `shared/legal/releaseGuard.mjs` `inspectScheduledActivation`. **Due** from `effectiveDate` 00:00:00.000 UTC, the
  same UTC boundary `record_legal_notice_v1` derives the date with: 1 Dec 18:00 in Chicago is already due. **Ready**
  only when all of these hold:
  - `activationAllowed` and all 14 requirements are true;
  - `catalog.upcoming` is the reviewed `intendedSelection`, with the same ids, sha256 and `documentHashes`;
  - both documents carry the same `effectiveDate`;
  - the database notice row names the same pair and date.
- `backend-logic/roraArch/services/legalActivationService.js` (new, bound), run by the essential job
  **`legal_activation`** (`accountLifecycleScheduler.js`, 60 s lease cadence, one holder). It does one compare-and-swap,
  `UPDATE legal_current_documents SET (r11, r18) WHERE singleton AND (terms, privacy) = (the bundled pair)`, through the
  backend's own `service_role` grant. That grant already exists (live: `service_role` has INSERT, SELECT and UPDATE),
  so **no migration**. Outcomes:
  - before the date: nothing;
  - after the switch: nothing;
  - due but not ready: the job fails with `legal_activation_blocked` and the operator is alerted;
  - an unexpected selection is never overwritten.
- **Request paths follow the database selection** (`contracts/legalCatalog.js` `createLegalSelection`): the build may
  present its bundled pair always, and the upcoming pair only once it is due and ready.
  - `GET /rora/main/legal/catalog`: `current` is the database pair, and `upcoming` is null once it is selected.
  - Consent status: the new pair is required, and `requiredVersions` follows it.
  - `validateShownLegal`; the birthday routes' `X-Rora-Privacy-Document`.
  - **Answers before the switch are unchanged.** `accept_legal_documents_v2` still holds every acceptance to the
    database pair.

**Dry run on a disposable stack (not production):** `node tests/legalScheduledActivation.pgproof.mjs` **8/8**.
- **The stack:** PostgreSQL 17 and PostgREST v14.12, with the repo's own legal SQL (2026-09-06 assent authority and
  catalog seed, 2026-09-09 upcoming notice).
- **The state:** brought to the live state: r11 + r18, 31 days, the 31 Oct events, and the date **derived** by
  `record_legal_notice_v1` = 2026-12-02.
- **The code:** the real backend supabase client as `service_role`, the real `startAccountLifecycleScheduler` and its
  lease, and the real job. Only the job's clock is shifted.
- **Run 1** at job clock 2026-12-01T23:59:35Z: nothing changed.
- **Run 2** came **by itself** one lease interval later, at **2026-12-02T00:00:36Z**: `legal_current_documents` became
  r11 + r18. The lease summary is `{activated:1}`, with no error.
- `service_role` reads the new pair through PostgREST (the D-066 runtime identity). `anon` can neither read nor
  PATCH it (401).
- After the switch, accepting the old pair gets `legal_version_stale` and the new pair is recorded. A later run does
  nothing.
- **Not armed** (today's `release.json`): at 00:00Z the job fails with `legal_activation_blocked`, the alert hook is
  called, and the selection is unchanged.

Evidence line:
`{"zone":"UTC","runs":[{"jobClock":"2026-12-01T23:59:35.024Z","result":{"activated":0}},{"jobClock":"2026-12-02T00:00:36.045Z","result":{"activated":1}}]}`

**Latency:** the switch lands between 00:00:00 and about 00:01:00 UTC (one tick plus one lease interval). Until then
the old pair stays fully in force; nothing is half-switched.

**What else the switch needs (not server):**
1. **Clients must present the database pair (android/imac, shared client; a phone bundle change).**
   - Today `rora-frontend/src/pages/legal/currentLegal.js` bakes `catalog.current` at build time. After the switch, an
     old bundle shows the legal gate (the new pair is required) but submits the old ids: 409 `legal_version_stale`, in
     a loop. Sign-up refuses the same way.
   - **Contract:** `GET /rora/main/legal/catalog` `current` is the pair in force. Clients use it for `shownLegal`,
     `X-Rora-Privacy-Document`, `/terms`, `/privacy` and the history labels whenever the bundle carries those
     documents (it carries r11 and r18). They fall back to the bundled pair when unreadable.
   - Must ship in the **website** and in **2.2.19z** before 2 Dec 00:00Z. Installed 2.2.19y test phones loop at the
     gate until updated.
2. **The arming release on or before 1 Dec:** `release.json` with all 14 true and `activationAllowed: true`, by an API
   deploy (`prod-pin`). The switch code itself can ship unarmed in 2.2.19z. Unarmed, it does nothing until 2 Dec and
   then alerts.
3. **Optional collection stays off after the switch.** Audience metrics use `assertLegalReleaseReady`, which also
   needs the bundled `catalog.current` = the new pair. They stay off until a later deploy updates `catalog.json`. That
   is the conservative default, and it is a separate decision.

## 4. Text: two diffs for the owner (approved 24 Nov, landed as privacy r19 + terms r12 in release 2.2.19z.3)

Both would land the way r10 to r18 did:
- new revisions, **privacy r19** and **terms r12**, with the **same 2 December 2026 date** and one dated changelog
  paragraph each;
- the notice record repointed by a step-L19 SQL (with a pgproof), without restarting the notice;
- `intendedSelection` and `documentHashes` updated, and `reviewedFinalDocuments` false until the owner confirms the
  wording. The switch then checks the new pair.

### 4a. A5: one sentence in r18 p15 ¶8 (the coordinator welcomed it)

r18 p15 ¶8 ends: "Posts and other uploads are shown to other people only after the checks have passed." Since 8 Nov
(`sfw-2026-11-08.2`, `embed-worker/media_policy.py:16-37`), an image or video that Google gives no answer for
publishes once the known-material check is clear, recorded as `unchecked`. **Add after that sentence:**

> "If Google gives no answer for an image or video, the nudity check counts as passed once the known-material check
> has passed, and the result is recorded as unchecked."

This also squares the same paragraph's "If a check can't run, you see 'Couldn't be sent'", which remains true for the
known-material check and the other failures.

### 4b. Texas, Utah and Louisiana 18+ (`age_and_regions`; from #2668)

These are the 5 paragraphs in `docs/reports/refine-2219z-18plus-backer-demo30-server-2026-11-23.md` §1 "Legal text";
the bold words are new:
1. r18 p1 ¶6: "…and at least 18 in Mississippi**, Tennessee, Texas, Utah and Louisiana**."
2. r18 p13 ¶0: "…and at least 18 in Mississippi**, Tennessee, Texas, Utah and Louisiana** (see "Where Rora is
   available")…"
3. r18 p19 ¶1: "US states. In Mississippi**, Tennessee, Texas, Utah and Louisiana**, state law requires parental consent
   for under-18 accounts **or app use**, so Rora is available there only to people aged 18 or older. …"
4. r11 t2 ¶0: "In Mississippi**, Tennessee, Texas, Utah and Louisiana**, where state law requires parental consent for
   under-18 accounts **or app use**, you must be at least 18."
5. r11 t22 ¶1: "In Mississippi**, Tennessee, Texas, Utah and Louisiana**, Rora is available only to people aged 18 or
   older: …"

**Proposed changelog paragraphs** (the date is filled in when the wording is approved):
- **r19:** "<date> November 2026: one change to the version of 22 November 2026, with the same 2 December 2026
  effective date. Sign-up in Texas, Utah and Louisiana is now for people aged 18 or older, as in Mississippi and
  Tennessee; and "Safety checks on uploads and messages" now says that an image or video Google gives no answer for
  is shown once the known-material check has passed. Nothing else changed."
- **r12:** "<date> November 2026: one change to the version of 14 November 2026, with the same 2 December 2026
  effective date. In Texas, Utah and Louisiana, as in Mississippi and Tennessee, Rora is available only to people aged
  18 or older. Nothing else changed."

## 5. Owner steps (deadline: 1 Dec 2026)

1. **O1 contact_and_market_scope:**
   - Confirm in one line: "Rora is offered only in the 12 listed countries, and at its size no local representative or
     contact appointment is required in any of them."
   - Select the same 12 countries in both store consoles at submission.
2. **O2 origin_and_cdn:** in the Cloudflare dashboard, confirm the two cache rules are live in this order: "Rora API
   — Default Bypass", then "Rora Public Media — CDN Cache" (`GET|HEAD /media/v1/o/*`). Alternatively, the coordinator
   lets the server prove a public warm HIT and a removed-object denial in a release window (a test write with account
   28).
3. **O3 retained_copies:** in the admin portal (Deletion requests), verify the 7 completed erasures, checking for copies
   held elsewhere. This also clears the `deletion_review_pending` state of `essential.account_deletion`.
4. **O4 provider_configuration:** confirm "the providers, regions and terms in r18 'Service providers and other
   recipients' match my accounts". Check the Railway region, the DPAs accepted at Railway, Cloudflare, Google, Resend
   and Sentry, and Sentry's 30-day plan.
5. **O5 mailbox_delivery:** from an outside address, email `rora-contact@rorasocial.com`, reply from the inbox, and
   confirm the reply arrived. Tell the coordinator the time.
6. **O6 absence_and_removal:**
   - A one-line cover statement. The September recommendation: "I check intake at least twice daily, aim to complete
     valid intimate-image removals within 24 hours and never later than 48, and name a backup before any absence."
   - ~~Decide **F1** below.~~ Done: the owner chose (b) on 24 Nov (#2745); resolved the same day (§6).
7. **O7 age_and_regions:** approve the §4b wording, and the §4a sentence if wanted. The server then lands r19 and r12
   with the step-L19 SQL and its proof.
8. **O8 admin_data_handling:** one TAKE IT DOWN intake end to end, either submitted by the owner on the website and
   decided in the portal, or a coordinator-allowed test write as account 28 in the arming release.

When all of these are recorded, the server flips the remaining flags and `activationAllowed: true` in the arming
release, on or before 1 Dec.

## 6. Findings (not fixed: outside this request, or the operator's)

- **F1: RESOLVED 24 Nov 2026** (owner's option (b), #2745; `docs/reports/refine-f1-legal-case-watch-2026-11-24.md`). The email sender loads its database setting
  lazily (`ef2f4fafc`), the checkout runs `origin/main` + that fix, a crashed run's empty lock from 5 Nov was removed, and
  the unit has run successfully every 5 minutes since 08:03Z. The original finding:
- **F1: the private legal-case deadline watch on rora-Server has failed every 5 minutes since 19 Nov 23:47Z.**
  - `rora-legal-case-watch.service` runs from `~/projects/rora` (`a1a0f6749`). It imports `shared/db.js` (through the
    email sender), which needs `SUPABASE_URL`. `~/projects/rora/backend-logic/.env` no longer exists.
  - Its `watch-status.json` was last written on 5 Nov.
  - Option (a): the operator restores that file. Option (b): the server makes the email sender's database import lazy
    and moves that checkout forward, which needs the owner's word because it changes a legal timer.
  - Production TAKE IT DOWN alerts are unaffected (`takedown_alerts` job ok).
- **F2:** `essential.account_deletion` has been `deletion_review_pending` since 7 Nov: the 7 erasures await the owner's
  verification (O3). This is by design, but it is the legal record `retained_copies` waits on.
- **F3:** `infra/cloudflare/README.md` names `necap9ra.up.railway.app` as the origin. That host now answers a Railway
  fallback 404, while the custom-domain route still works and is locked (403). The doc is stale; nothing is exposed.

## 7. Tests (only what covers the change)

- `SUPABASE_URL=http://127.0.0.1:9 SUPABASE_SERVICE_ROLE_KEY=x npx vitest run tests/legalScheduledActivation.test.mjs`
  (new): **16/16**.
- `node tests/legalScheduledActivation.pgproof.mjs` (docker postgres:17 + postgrest/postgrest:v14.12): **8/8**.
- **Final regression** (same env, after the flag flips), over the suites that load the changed bound files: **17 files,
  166/166**. The files: `legalScheduledActivation`, `legalAuthBoundary`, `legalRelease`, `legalCompletion`,
  `audienceLegalBoundary`, `birthdayPolicy`, `signupBirthday`, `list03AuthReadsParallel`, `photoDnaNotice`,
  `legalR18Correction`, `legalR11Correction`, `takedownRequests`, `cs6Recheck`, `legalActivationDue`, `mediaRuntime`,
  `essentialScheduler` (the scheduler's own embedded-Postgres test) and `maintenanceOperatorAlert`.
  - On the first pass, `legalCompletion` failed to load: its `vi.mock` of `releaseGuard.mjs` lacked the new export.
    The mock now keeps the guard's other exports.
- `node --test tests/legalArtifactGuard.test.mjs`: **2/2**.
- `assertLegalArtifactIntegrity({verifySources:true})`: PASS (358 bindings).

## Commits

- `6a99de077` feat: the scheduled switch, tests and dry run.
- The flag flips and this report (next commit).
