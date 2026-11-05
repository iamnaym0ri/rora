# Corrected 2.2.5 iPhone parity — changes required

Task imac-parity-client / imac-mw3ahsos-i7uu1.a2, owner retry. Client source
8c98051d0a7a0ff542072ba0e45e53c285f914c7 (#2054), base
5d5127165aa171777ca312deecc40ab9542c054c (#2046). Android docs receipt
eea4c066439fb418719295ebcd19a0776e6f3ff4 is product-identical. Native source
remains d2c298e715dafa0a30bcee6260f50e8eefd36601. Server f780f221 PASS #2053 carries.
Causation 2242c73a-cdeb-45db-8742-e398695fe3e0.
Criteria: PLATFORM-SWEEP revision 3; owner CS-6 rule #286, 1 November;
the targeted coordinator note for this execution; reliability/accessibility audit
pinned 2026-10-28. This is source, fixture and installed/live evidence as labeled.

## Verdict

**CHANGES REQUIRED for PS-FUNC-IOS-746 and the remaining PS-UX-IOS-742 consumer.**
The single authorized new text-only Private (Only-me) post in existing owner Verse
138 (Grunge V) closed its composer but never appeared in its author's profile.
Its POST returned HTTP400. The frozen request used `verseId: "grunge-v"`, the
layout slug, rather than canonical numeric138. Its status lookup returned404 on
the current R2.2.4 API. No second POST, blind retry, discard or deletion occurred.

PS-FUNC-IOS-745's legacy200 compatibility correction passes independent focused
fixtures, but this phone attempt received400, so its requested live success proof
is incomplete. C731 cold direct-link deletion and internal post swipe also remain
unverified: there is no confirmed new test-post ID to open/delete. Missing proof
is not a separate defect. Other half sheets, Save/zoom, incoming island and calls
remain assigned to post-release proofs by the coordinator.

## Exact reproduction and findings

Account28's original Aesthetic draft remains untouchable. After verifying its
preservation, use an existing owned Verse with a separate empty composer scope:
Grunge V, numeric138, slug `grunge-v`. The authenticated read of the owner's
existing Verse list identified that ownership. Native OS link opened
`/verse/grunge-v/profile`; native “Create your first post” opened postCuration.
Its caption was empty. Enter `[sweep-test] iPhone 225 author parity 20261105`,
choose Review, select Private with the native picker, and tap Post exactly once.
No media, new membership, other counterparty, Main post or call was used.

**746 / P2, canonical Verse identity lost at the shared composer boundary.**
`Verse.jsx:151` already receives `canonicalVerseId`, but ordinary overlays at
`:675` receive `payload.id`. `postCuration.jsx:182,186,242` uses that prop for its
saved scope, stage target and outgoing metadata. The actual frozen operation
`f7fa063d-9353-47aa-8acf-6a7507b1667e` records target
`{kind:verse_post, verseType:aesthetic_club, verseId:grunge-v}`. The serialized
multipart meta also has that slug. The normal self-Verse runtime requires its
numeric ID; numeric138 was available. Correct the shared boundary and keep all
membership, authorization, canonical-type and uncertainty checks intact. Test
with a named self-Verse whose layout ID differs from the numeric runtime ID.
This is an existing path encountered on a touched composer, not asserted to be
introduced by the narrow correction.

**742 / P2, immediate author presentation remains incomplete for this return surface.**
The changed `postCuration.jsx:877` now presents before acknowledgement, closes
and emits POST_CREATED. But `AestheticProfile.jsx:464-490` builds its timeline
only from data/route/fetched posts; it never subscribes to or merges authoredPosts.
Consequently the actual return view still says zero posts / Create your first
post. Repair this scoped consumer as well as the canonical target; test the
actual composer-return pair before ACK and through success/refusal/removal.
Do not hide a failed operation or weaken the no-duplicate fence.

Native tap and passive Inspector observations: POST request at host
09:19:03.066777Z (device walltime09:19:03.168060Z),576 request-body bytes;
HTTP400 at09:19:03.893295Z; status GET404 at09:19:04.284217Z.
The first composer-closed observation was device09:19:03.354Z, before the reply,
with no test caption on the author surface. It remained absent through
09:19:18.384Z. No upload/percentage/scan copy appeared. The passive receipt kept
`ok:false` and the response keys, not the exact error string. A later body lookup
could not recover it, so no exact server error or definitive noncommit is claimed.
The native recording and screenshots remain private; their hashes are published.

## Build, source and CI verification

The retry first checked remote branches, previous #2056 blocked delivery, device
state, installed5d512716 assets and fresh account28 preservation. Prior attempt1
had built/installed nothing. The unlocked Home screen was safe to launch Rora.
One signed build and ONE ordinary in-place install were then completed under
relay check_go, each with retry state_verified. No successful stage was repeated.

- Source: all nine supplied artifact hashes; product-identical docs; server
  backend/shared/infra/embed-worker identity to f780f221;357/357 bindings, exactly
  three changed/354 unchanged and unchanged metadata/activationAllowed=false.
  These independent attempt1 checks carry unchanged.
- Hosted: all ten required jobs green on exact8c98051d, one configured non-required
  skip; runs41994228319/41994228285/41994228181 independently read in attempt1.
  No hosted rerun or exception.
- Independent fixture:95 focused Node tests pass,0fail, including actual deferred
  author callback, bounded direct legacy200, typed receipts, unsupported404 and
  no-resend/remount behavior. Android143Node/16React/3negative controls are peer
  evidence, not additional iMac runs.
- Build: exact lockfile npm ci; intact npm run build:mobile with17isolation,
  18operations and9813freeze checks;69 text assets/9154007bytes and0forbidden
  private-plane findings. Capacitor sync and signed Xcode build pass.
- Installed: Xcode26.3/iOS SDK26.2, Debug1.0.0(1), iPhone family[1], strict
  codesign, SIWA/age/three Associated Domains entitlements; privacy includes
  PhoneNumber. All154 installed assets hash-match the built artifact. Entry
  `index-CJ_7se_s.js`. ZIP SHA256
  fdd99b7c52ebb6289dd88ff01c267c442e7b88f232b5ac0cdde836d56359305b.
  No App Store validation/upload or release installation claim.

Evidence: evidence/client-parity-8c98051d/attempt2/{build-install,preservation,
post-attempt,frames,source-review}.json and focused-tests.txt. Attempt1 receipts
remain in the parent evidence folder; its automation stop was cleared by this
owner retry and is not the current stop.

## Preservation, reversal and follow-up

Final fresh read09:23:36.280Z: account28, /me200, Main Feed, BODY, no dialog.
All11 original rows are byte-identical, including #2009
`draft:aesthetic:1:1:new` SHA256
b5a5fb885d2aa15cff1382c27a4430d5cfc8c3c257d4714e7a6bd74c6187f87b.
Final12rows are7drafts/4actions/1mutation, working=durable SHA256
61db9bf80c57fd9c85e8ed44a25a4afc66237b7a9884852fefa90e5e531f24f6.
The one additional action is `composer-stage:rora:aesthetics:postDraft:grunge-v`;
the matching local composer draft retains this turn's test caption/private setting.
No confirmed post ID exists for reversal. Preserve both records; server should
reconcile account28, Verse138, exact caption/time/operation read-only, then give an
exact cleanup outcome. Do not treat an empty profile or a missing receipt as
proof of noncommit. This request is separate from historical #2009 reconciliation.

VoiceOver/text-size/network/account settings were not changed. Own WDA runner47351
and forwards47349/47350 stopped; final status has no runner/forwards. Five inherited
untracked paths preserved. No product code or native change, deployment, production
SQL/env change, user email, store action or prior recovery replay.
MAIN UI TOUCHED: none. Skills used: rora-iphone (native input, fresh-screen checks,
exclusive device lock; authorized SWEEP-SOCIAL is the owner-specified exception).

Android: fix746 and complete742 on this real composer/return consumer; preserve
745's accepted fixture correction; publish one corrected source with required CI.
Coordinator: retain C731/swipe and the legacy200 live proof for the next targeted
pass, keep other post-release cases separate, route the new read-only reconciliation
to server. A later retry must inspect the installed8c artifact and this attempt's
markers; do not reinstall8c or resend either retained operation.

Out-of-scope observations: Owned-list UI GET timed out twice while a separate
same-account read succeeded; a warm cross-Verse link reused previous identity138
when opening collector and got400, while a cold collector link reached the
expected unsupported-layout fallback. Recorded as unresolved follow-up, not added
to this narrow implementation task and not silently marked pass.
