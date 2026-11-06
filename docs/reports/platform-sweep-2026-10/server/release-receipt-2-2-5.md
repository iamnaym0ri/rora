# Release 2.2.5 — installed release verification

6 November 2026. PLATFORM-SWEEP r3, `server-verify-release`, execution
`server-mw5fkst1-ysz1g`, causation `90600d08-fc1b-4829-8965-0292e19cc3b8`.

**Verdict: scoped release-verified**, under the 6 November owner disposition.
Both development-signed phone installs bind to the approved release. Fresh
health and bounded database reads corroborate the live deployment and completed
operations. The four accepted UI findings below remain open for the owner's
small fix round. No new P1 or server defect was established by these checks.
The Feed/Forward timeout diagnosis and some row-level correlations remain
UNKNOWN because the available identities cannot read those logs or rows.
This verdict does not turn those unknowns into passes, approve a store submission,
activate legal v2, or authorize another production or phone action.

## Source and evidence boundary

| Component | Exact identity |
| --- | --- |
| Release-source | `ddfbe34e8a03efd6bb8284e139cfc19375f7c678` |
| Shared client | `a3fd4f77098a7b9865c4294d12def5a1f222f693` |
| iOS native | `d2c298e715dafa0a30bcee6260f50e8eefd36601` |
| Owner-granted live API/prod-pin | `868614a3c9e0fd38f6a840324501eeb134aa8393` |
| API deployment, receipt-carried | `e0edeccd-8900-422e-9cb6-0977bb8891ad` |
| Worker/web source | `9f9cb21075d0e6c768a476b542d782cb301e5328` |
| Worker / web deployment, receipt-carried | `577d7bc1-b4c8-4cbf-b1f7-10e4aa77bcfb` / `dpl_9bKbUgsGzEN8S937oeyaDy6HpXJU` |
| Android installed receipt | `cac35b01d2b852e0c767edd398c483c0693be8d3`, #2119 |
| iOS installed receipt | `1a915ab00027f2b984bfc2ece8bda0117ff5a873`, #2118 |

Both installed reports were read before verification. All **16 supplied Git
artifact hashes** match the fetched exact commits (`evidence/release-2-2-5-release-verification/inputs.json`).
The APK and app ZIP `receipt://` artifacts are not accessible to this server
toolset; their binary hashes and device readbacks are explicitly carried from
those hash-verified reports, not independently downloaded or reinstalled here.

Deploy-verified #2112 at `1c7d9f3f5ce67424ec503a8bea5afa9e6af83b33` carries:
migrations31–42 catalog/hash and D-066 runtime-read reconciliation, six direct
association URLs, all three served privacy pages and notices, G-0, version,
357 legal bindings with activationAllowed=false, main unchanged, provider
deployment metadata and rollback chain. Its exact operator receipts are
`213f9013757eb28a08b5a49463a4807e2567bd4d` and
`c9f168872788876c62354c691bb503ab2969e988`. Those broad checks were not replayed.
See `release-2-2-5-deploy-verification.md` for fresh versus carried proof there.

## Installed proof and preservation

| Phone | Artifact and install | Preserved state / limits |
| --- | --- | --- |
| A16, account30 | APK18,610,117 bytes; SHA256 `da584c737ec685d0896845d6412e9801ad76a245fff3b259924936e9707311bd`; one in-place install19:28:15Z; installed hash readback exact;152/152 assets | Account/session retained, five unrelated journal rows exact. Final seven drafts, zero actions/mutations; journal `cd6bee1158387607e71557abfe9204118189ed2f80d1ef433a0796e3a6c28129`. Empty Main metadata/new empty comment draft are disclosed in the peer report. Home/lock released. Development signature, not Play signing. |
| iPhone, account28 | App ZIP SHA256 `7158e3e8c56e7c22b4d2ab625a262b0629a6744bf19665888d276619d5e5702f`; one in-place install;154/154 assets; development1.0.0(1) | Original12 values and both historical unknowns preserved;13 final rows, with the known call-intent slot now60. Final durable/working hash `6cd05c41b54cdc8153864ce55d36d16527175f67ab458134b00e904e848d3468`;20:18:57.653Z account28, /me200, Feed cards, no dialogs. Call60 local intent still nonterminal is751, not discarded. Not an App Store archive. |

Carried installed positives include scoped cold/warm link routing, author-visible
text creation before ACK, normal post rendering, successful removal and focus
close, GIF-sheet keyboard bounds, pick-time staging/reuse, policy-respecting
Save controls and paired two-way call audio. Android owner acceptance closes the
427/W-08 island check; no further island check is requested. The iPhone island
was not independently completed. A forwarded recipient delivery, continuous
background audio, every GIF surface and Android final device Save are not claimed.
The iPhone saved its generated image; Android cancelled its chooser. iPhone
generated original/saved copies remain in Photos under the peer's stated limits.

## Calls59/60 and Feed/Forward diagnosis

Peer authenticated reads identify call59 as ended at19:29:29.548762Z after an
unanswered90-second lifetime, and call60 as answered at20:13:42.707395Z then ended
at20:17:08.952069Z, recorded lifetime218 seconds, `canJoin=false` for both. Call60
has owner-confirmed two-way audio and an end card3m38s. The exact hang-up actor is
not established by the server evidence. Android was installing during call59's
start; recipient ringing is not retroactively proven.

Fresh audit aggregates after19:27Z: two calls created, two ended, one answered,
two provider-room closure timestamps. These corroborate the two peer-identified
calls but are not fresh SQL reads of those IDs. Direct59/60 rows and even the
all-call state helper were refused42501. No stuck active state is shown in the
two authenticated phone histories. The webhook event table has **zero rows**:
there is no retained retry backlog; that does not prove that a particular webhook
was received or processed. Provider closure is corroborated separately by the
two closure timestamps.

The attempt1 iPhone Feed showed a read-error at19:38:50.619Z while /me returned200;
Forward's friends read also timed out. The client default deadline is12 seconds
(`rora-frontend/src/axios.jsx:26`), unless overridden by the bounded build setting.
/me200 proves a working session read, not successful Feed/friends requests.
The later Feed loaded on retry2, but no latency fix or cause follows from that.
Railway deploymentLogs for the exact API deployment and19:20–20:25Z returned
**Not Authorized** (`logs.json`). No raw logs were saved, privilege fallback
attempted or production setting read. Exact request durations/statuses, counts
endpoint error frequency and the timeout's transport/database/server cause are
**UNKNOWN**. The owner/operator can provide a sanitized read-only route/status/
duration/error-code extract for that interval; no phone replay is needed.

751 has a narrower source-supported client explanation: `useCallController.js:50`
clears `callSession` on inactivity without clearing its connection notice; the
state-poll effect at:212 requires `callSession.id`. After backgrounding, local
media is off and that effect no longer reconciles the stored call intent. This
matches the terminal server history plus stale Connected/local nonterminal
state. It does not establish a server call-lifecycle fault.

## Fresh live reads

SQL was executed only through dedicated `rora_audit_ro`, with privileged fallback
disabled. Three transactions used `BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY`
and rolled back. **39 diagnostic SELECTs**, including failed probes, are recorded
verbatim with parameters/results in `catalog.json` (30), `followup.json` (8) and
`quiescence.json` (1). The existing helper also records/checks the read-only role
and applies per-query savepoints and a30-second statement timeout. No personal
data rows or credential values are reported.

| Check | Fresh result and practical limit |
| --- | --- |
| Health20:37:08Z | HTTP200; deployedSha868614a3; statusok; Supabase/sessionStore/Redis healthy; all19 workersok, including account_deletion, blocked_calls, moderation_media and media_recheck. |
| Known content | Ready; Arachnid enabled; PhotoDNA off/not configured. Window9 scans, successRate1, p50=342ms/p95=816ms; matcher-error/not-ready holds0; lastError null. Readiness metadata only, no variable values. |
| Provider GIFs since final API deployment16:56:22Z | One clearance created; two total retained. Five admissions released in the same interval across all media; this is not a count of five provider GIFs. iPhone pickerGIF356 released immediately, and the operator's GIF+text355 proof carries. |
| Provider no-L2 rule | Source32's provider-only release requires canonical provider/stage/owner/hash clearance, no human/hold decision and null assessment;33 separately validates mixed-object exemptions. Live catalog proof carries from #2112. Fresh per-admission assessment correlation is unavailable; do not infer it from clearance totals. Ordinary uploadedGIF358 is not a verified picker-GIF proof. Mixed Hub isolation remains075. |
| Admission/queue state, all retained | Released70, awaiting_review4, cancelled1, refused1. Existing manual holds remain; no instruction to release them. Jobs done105/skipped75 with no other status rows. Stages published96/cleaned7 with no other status rows; five created since16:56:22Z. |
| Re-check / withholds | Essential media_recheck healthy, control row count1; modeON carried from receipt/#2112 because mode read42501. Object-withhold count0. No scan/backfill triggered. |
| Text receipts | Two created since16:56:22Z, three total; validated primary key `(user_id, operation_id)` enforces one receipt per key. Phone3515 and3516 each have one successful keyed create and reversal. Concurrent/retry negatives carry from the accepted disposable/fixture proofs; no production replay. |
| Image-save policy | All85 retained Verse policy valuestrue after restoration. Android authenticated owner write/read changed off then restoredtrue, revision2; viewer disabled Save when off. This verifies the082 policy defect with installed and live evidence. |
| Share refusal | GET crawler cards for removed/private sweep posts3515/3516/3517 return200 generic Rora title, identical generic-description hash, no sweep caption. A generic card does not prove absence; authenticated peer404 receipts prove cleanup. Broad public-positive/cache coverage remains carried fixture scope. |
| Counts | Android3516 like/comment161 showed fresh1/1 then0/0 and reversed. The optional counter-failure fixture passes carry. No fresh logs-based endpoint-error count is available; no assertion of zero endpoint errors or all-surface realtime closure. |
| Account deletion | All request rows arepurged, count2, so no nonpurged/due request remains in that aggregate. Verification rows2; completed2, alerted2, verified0. essential.account_deletionok. Both old test deletions completed automatically; operator review of the two completed verification items remains. No new deletion or email. |

Harness mistakes are retained rather than hidden: initial probes used
`started_at`/`claimed_at` instead of actual SQL columns; corrected call query
uses `created_at` but is permission-denied. The attempted GIF assessment probe
used nonexistent `required_context` (actual policy is `required_capabilities`
plus canonical objects); its42703 is not a product failure or a no-L2 result.
The denied probes were not retried with a privileged identity or new grant.

## Test-content reconciliation — no server writes

This turn reconciles peer and grant receipts only; server social/write delta0.
Posts3515/3516/3517, comment161, messages356/357/358 and the two Android resources
were reversed by their creating peers. Android's final resource check at20:23:32
still showed the separately placed resource200; `viewer-final-purge.json` at
20:24:23.479 supersedes it with404/FILE_UNAVAILABLE/no URL. Its work-attached
resource was already404. Android policy is restoredtrue, the like/comment counts
returned to zero, generated Download files were removed and export cache was
empty. The server did not repeat a delete or query private content bodies.
Call histories59/60, the iPhone call60 intent, the owner's untagged message and
the disclosed iPhone Photos copies are not cleanup targets.

Historical account28 creates at4Nov21:11:14.350054Z (Verse1/persona1) and
5Nov09:19:03.066777Z (intended privateVerse138, operation
`f7fa063d-9353-47aa-8acf-6a7507b1667e`) remain **UNKNOWN**. The grant reconciled
identity-bound retained counts to0; that does not recover the original outcomes.
Both preserved journal entries remain exact. Never replay, issue new keys,
discard them or repeat completed3511/3512/3513 cleanup. Photo312/event1917,
Video323/event1928 and closed recovery evidence remain untouched.

## Open owner UI round — not release-blocking under the6Nov decision

| Register ID | Severity / owner | Evidence and fix direction |
| --- | --- | --- |
| PS-UX-IOS-750 | P2; Android, shared client | Caption lands, but some cold/warm/nested paths clip the focus Close/header in the iOS status bar. Correct safe-area and nested-scroll landing while preserving exact identity, Back and Remove; scoped iPhone proof after the owner round. |
| PS-FUNC-IOS-751 | P2; Android, shared client | Background clears media/session but leaves Connected and nonterminal intent60 despite terminal receipt. Clear stale connection UI when media stops; reconcile the exact authorized receipt on resume and complete only on proven terminal state. Preserve media-off and no blind rejoin/create/end/discard. |
| PS-FUNC-ANDROID-474 | P2; Android, shared client | Reader focus resolves attached IDs only from Verse-placement resources (`readerArchiveBlock.jsx:89`, `useReaderRuntime.js:327`); authorized attached-resource access succeeds while focus is empty. Resolve work-attached IDs through existing authorized ResourceCore reads, without broadening access. |
| PS-UX-ANDROID-475 | P3; Android, shared client | Text-only Aesthetic focus takes the empty media fallback at `AestheticPhonePostFocus.jsx:935` and shows Media unavailable. Omit the media frame for genuinely text-only posts; retain the fallback for actual unavailable attachments. |

The owner’s small UI fix round is coordinator-checked outside the relay. Existing
PS-FUNC-WEB-473 stays in2.2.6; it must not be folded into this round. PS466 dev-only
dependency triage remains separate. Peer IDs remain single objects in their
owning registers, not duplicated as new server findings.

## Register changes, remaining owner items and next action

- **Newly verified:** PS-FUNC-API-082 (W-22 persisted/read/enforced policy) and
  PS-FUNC-API-109 (722/461 keyed-create duplicate-prevention facet).109 does not
  resolve either historical unknown or the separate750 landing issue.
- **Pass carried/enriched:** PS-FUNC-WEB-078 website associations; scoped installed
  link delivery added, with750 UI geometry still open.
- **Partial proof added; status not promoted:**073 provider GIF scope,076 counts,
  077 share cards and095 direct-call cleanup. All-surface/provider-negative,
  broad positive share/cache and exact guest-hang-up attribution are not supplied
  by this installed run. All other existing register states carry unchanged.
- **Owner/operator:** review the two completed deletion verification items;
  supply sanitized Feed/Forward/count-route logs if completing that diagnosis;
  record worker577's heartbeat after its natural embedding batch (do not trigger
  a batch for proof). Existing re-checkON/provider metadata remain receipt-carried.
- **Owner release/store/legal:** decide the small UI round's concrete changes;
  retain separate Play/App Store registration, release-signing/archive/console
  and submission steps; legal activation staysfalse until its separate grant.
  Automated CyberTipline interface909 remains dependent on NCMEC. Seal/main
  reconciliation and branch archive/deletion remain separate owner-granted work.

No build, install, new CI, product change, migration, production mutation,
variable read/change, user email or new phone action occurred here. MAIN UI
TOUCHED:none. Skills used:none applicable. Publish one release-verified handoff
bound to original release-source ddf, with the live868 addendum explicit, then
end. Context: `docs/reports/platform-sweep-2026-10/server/context.md` at the
containing docs commit. Evidence folder: `evidence/release-2-2-5-release-verification/`.
